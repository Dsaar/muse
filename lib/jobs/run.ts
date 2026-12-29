/**
 * Running one job, from queued to succeeded or failed. Each step is its own database
 * statement or transaction, and no transaction spans a Cloudinary call (invariant 5).
 * Two engines (lib/actions/plan.ts) share the claim, the saved prompt and the finish:
 *
 *   generation (Generate, Edit):
 *     claim (queued → running)  →  wait briefly for the product read (Generate only)  →  save the prompt
 *     →  start [network, at most once]  →  save the task id
 *     →  check every 2 s [network]  →  make private [network]  →  complete (running → succeeded + Asset)
 *
 *   effect (Background, Remove, plan 08):
 *     claim  →  save the transformation
 *     →  GET the signed derived URL every 2 s until 200 [network, safe to repeat: the same URL never counts twice]
 *     →  save it as generations/<id> [network]  →  complete
 *
 * Every transition is a compare and set on the expected status (invariant 4): 0 rows
 * means another runner got there first, and this one stops. A start that can't be read
 * is never sent again (invariant 10); the job looks for its result at the deterministic
 * public id until the deadline, then completes or fails.
 *
 * Every step scopes by the job's workspace (plan 09), so a job keeps running for its team
 * whoever pressed it and wherever they've switched to since.
 *
 * Runs in after() and in scripts, so it never calls io(): there's no prerender here.
 */
import { generateRequest } from "@/lib/actions/generate";
import { engineFor, needsProductRead, planJob, type Engine } from "@/lib/actions/plan";
import { checkEffect, saveEffect } from "@/lib/cloudinary/effects";
import { checkGeneration, findResult, makePrivate, startGeneration, type CheckResult, type FindResult } from "@/lib/cloudinary/generation";
import { CloudinaryUnavailableError } from "@/lib/cloudinary/http";
import { isUniqueViolation } from "@/lib/data/errors";
import { awaitRead } from "@/lib/data/product-reads";
import { db } from "@/prisma/db";
import { refundJob } from "./credits";
import { touchChatOf } from "./queue";

/** How often a running job asks Cloudinary, and how long it waits in all. Generation takes 20 to 40 s. */
const POLL_MS = 2000;
export const JOB_DEADLINE_MS = 3 * 60_000;
/** A generative effect that isn't ready in 90 s fails (AGENTS.md: silent failures). */
export const EFFECT_DEADLINE_MS = 90_000;

const deadlines: Record<Engine, number> = { generation: JOB_DEADLINE_MS, effect: EFFECT_DEADLINE_MS };

/** The short codes a failed job can carry. The raw provider answer goes to the log. */
export type ErrorCode = "provider_refused" | "start_unknown" | "timeout" | "no_result" | "temporary_image" | "bad_result";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function log(generationId: string, what: string, error?: unknown) {
  console.error(`[job ${generationId}] ${what}`, error ?? "");
}

/**
 * running → failed, with a short code and message, and the job's cost given back in the
 * same transaction (plan 12). Only the winner of the compare and set refunds, and the
 * unique (generationId, reason) on the ledger backs that up.
 */
export async function failJob(workspaceId: string, generationId: string, code: ErrorCode, message: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const job = await tx.orm.public.Generation.where({ id: generationId, workspaceId }).first();
    if (!job) return false;
    const changed = await tx.orm.public.Generation.where({ id: generationId, workspaceId, status: "running" }).updateAndCount({
      status: "failed",
      finishedAt: new Date(),
      errorCode: code,
      errorMessage: message.slice(0, 500) || code,
    });
    if (changed === 0) return false;
    await refundJob(tx, job);
    await touchChatOf(tx, workspaceId, job.messageId);
    return true;
  });
}

/** How a ready result becomes a private image at generations/<id>, with its facts. Safe to repeat. */
export type SaveResult = () => Promise<FindResult>;

/**
 * The image is ready: save it privately (rename, or copy the derived image), read its
 * facts, then running → succeeded and the Asset row in one transaction. Safe to repeat:
 * saving is, and a second completion finds 0 rows to change (or the Asset already there)
 * and writes nothing. The Asset's parent is the image the message acted on.
 */
export async function finishJob(workspaceId: string, generationId: string, save: SaveResult = () => makePrivate(generationId)): Promise<void> {
  const result = await save();
  if (!result.found) {
    await failJob(workspaceId, generationId, "no_result", "The task finished but no image was saved.");
    return;
  }
  if (!result.image) {
    await failJob(workspaceId, generationId, "bad_result", "The image came back in a format we don't store.");
    return;
  }
  const image = result.image;

  try {
    await db.transaction(async (tx) => {
      const job = await tx.orm.public.Generation.where({ id: generationId, workspaceId }).first();
      if (!job) return;
      const message = await tx.orm.public.Message.where({ id: job.messageId, workspaceId }).first();
      if (!message) return;

      const changed = await tx.orm.public.Generation.where({ id: generationId, workspaceId, status: "running" }).updateAndCount({
        status: "succeeded",
        finishedAt: new Date(),
      });
      if (changed === 0) return; // Someone else finished or failed it.

      await tx.orm.public.Asset.create({
        workspaceId,
        // Who pressed: the job's own person, so a teammate's retry is theirs.
        userId: job.userId,
        chatId: message.chatId,
        kind: "generated",
        generationId,
        parentId: message.sourceAssetId,
        publicId: image.publicId,
        cloudinaryAssetId: image.cloudinaryAssetId,
        version: image.version,
        width: image.width,
        height: image.height,
        format: image.format,
        bytes: image.bytes,
      });
      await touchChatOf(tx, workspaceId, message.id);
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error; // The Asset is already there: another runner won.
  }
}

/** What a job without a task id can learn: is its image at generations/<id> yet? */
async function lookForResult(generationId: string): Promise<CheckResult> {
  const found = await findResult(generationId);
  return found.found ? { kind: "done" } : { kind: "pending" };
}

async function settle(workspaceId: string, generationId: string, outcome: CheckResult, save: SaveResult): Promise<boolean> {
  switch (outcome.kind) {
    case "pending":
      return false;
    case "failed":
      await failJob(workspaceId, generationId, outcome.refused ? "provider_refused" : "no_result", outcome.message);
      return true;
    case "temporary":
      await failJob(workspaceId, generationId, "temporary_image", "The image wasn't saved: the API key may lack upload permission.");
      return true;
    case "done":
      await finishJob(workspaceId, generationId, save);
      return true;
  }
}

/** What a running job acts on and how it is checked and saved, from its rows. Null when a row is missing. */
async function loadJob(workspaceId: string, generationId: string) {
  const job = await db.orm.public.Generation.where({ id: generationId, workspaceId }).first();
  const message = job ? await db.orm.public.Message.where({ id: job.messageId, workspaceId }).first() : null;
  const source = message ? await db.orm.public.Asset.where({ id: message.sourceAssetId, workspaceId }).first() : null;
  if (!job || !message || !source) return null;
  return { job, message, source, engine: engineFor(message.kind) };
}

type Source = { publicId: string; version: number; format: string };

/** The save step for an engine: rename a generated image, or copy a derived image. */
function saverFor(engine: Engine, generationId: string, source: Source, transformation: string | null): SaveResult {
  if (engine === "effect" && transformation) return () => saveEffect(generationId, source, transformation);
  return () => makePrivate(generationId);
}

/**
 * A job past its deadline: one last look, then complete or fail. Used by the runner and
 * by recovery for a runner that died. Leaves the job running when Cloudinary can't
 * answer, so the next recovery tries again.
 */
export async function resolveOverdue(workspaceId: string, generationId: string): Promise<void> {
  const running = await db.orm.public.Generation.where({ id: generationId, workspaceId, status: "running" }).first();
  if (!running) return;
  const loaded = await loadJob(workspaceId, generationId);
  const engine = loaded?.engine ?? "generation";
  const transformation = engine === "effect" ? running.providerPrompt : null;
  const save = loaded ? saverFor(engine, generationId, loaded.source, transformation) : () => makePrivate(generationId);

  try {
    if (engine === "generation" && running.providerTaskId) {
      const outcome = await checkGeneration(running.providerTaskId);
      if (outcome.kind !== "pending" && (await settle(workspaceId, generationId, outcome, save))) return;
    }
    if (engine === "effect" && loaded && transformation) {
      const outcome = await checkEffect(loaded.source, transformation);
      if (outcome.kind !== "pending" && (await settle(workspaceId, generationId, outcome, save))) return;
    }
    if (await settle(workspaceId, generationId, await lookForResult(generationId), save)) return;
  } catch (error) {
    log(generationId, "couldn't resolve an overdue job; leaving it for the next try", error);
    return;
  }

  if (engine === "effect") {
    await failJob(
      workspaceId,
      generationId,
      transformation ? "timeout" : "start_unknown",
      transformation ? "No image within 90 seconds." : "The job stopped before it asked for anything.",
    );
    return;
  }
  await failJob(
    workspaceId,
    generationId,
    running.providerTaskId ? "timeout" : "start_unknown",
    running.providerTaskId ? "No image within 3 minutes." : "The start's answer was lost and no image appeared.",
  );
}

/**
 * Runs one queued job to the end. Returns "skipped" when another runner already claimed
 * it, or it isn't queued (or isn't in this workspace).
 */
export async function runJob(workspaceId: string, generationId: string): Promise<"ran" | "skipped"> {
  const startedAt = new Date();
  const claimed = await db.orm.public.Generation.where({ id: generationId, workspaceId, status: "queued" }).updateAndCount({
    status: "running",
    startedAt,
  });
  if (claimed === 0) return "skipped";

  let engine: Engine = "generation";
  let deadline = startedAt.getTime() + JOB_DEADLINE_MS;
  let check: () => Promise<CheckResult> = () => lookForResult(generationId);
  let save: SaveResult = () => makePrivate(generationId);
  let sent = false;
  try {
    const loaded = await loadJob(workspaceId, generationId);
    if (!loaded) {
      await failJob(workspaceId, generationId, "provider_refused", "The job's message or image is missing.");
      return "ran";
    }
    const { job, message, source } = loaded;
    engine = loaded.engine;
    deadline = startedAt.getTime() + deadlines[engine];
    // The dev seed's images are local files that Cloudinary has never seen: don't even ask.
    if (source.publicId.startsWith("dev-samples/")) {
      await failJob(workspaceId, generationId, "provider_refused", "Dev sample images can't be generated from.");
      return "ran";
    }

    // The brief (plan 07) uses the read's facts if it's ready within a few seconds. Only Generate reads.
    // The read belongs to whoever uploaded the photo, who may be a teammate (plan 09).
    const facts = needsProductRead(message.kind) ? await awaitRead(source.userId, source.publicId) : null;
    const planned = planJob({ kind: message.kind, userPrompt: message.prompt, slot: job.slot, facts, generationId, source });
    // Saved before the start, so the stored text is exactly what Cloudinary receives.
    const saved = await db.orm.public.Generation.where({ id: generationId, workspaceId, status: "running" }).updateAndCount({
      providerPrompt: planned.text,
      promptTemplate: planned.template,
    });
    if (saved === 0) return "ran"; // Recovery already resolved it: don't start.

    if (planned.engine === "effect") {
      // No separate start: the first GET of the derived URL is the request, and repeating it is safe.
      check = () => checkEffect(source, planned.text);
      save = saverFor("effect", generationId, source, planned.text);
    } else {
      sent = true;
      const start = await startGeneration(generateRequest({ generationId, sourceAssetId: source.cloudinaryAssetId, prompt: planned.text }));
      if (start.kind === "refused") {
        log(generationId, `start refused: ${start.message}`);
        await failJob(workspaceId, generationId, "provider_refused", start.message);
        return "ran";
      }
      const taskId = start.taskId;
      check = () => checkGeneration(taskId);
      await db.orm.public.Generation.where({ id: generationId, workspaceId, status: "running" }).updateAndCount({ providerTaskId: taskId });
    }
  } catch (error) {
    if (!sent) {
      log(generationId, "failed before anything was sent", error);
      await failJob(workspaceId, generationId, "provider_refused", "The job couldn't be started.");
      return "ran";
    }
    // The start may or may not have reached Cloudinary. Never send it again: look for the result.
    if (!(error instanceof CloudinaryUnavailableError)) log(generationId, "unexpected error after the start", error);
    else log(generationId, "start answer lost; looking for the result instead", error);
  }

  while (Date.now() + POLL_MS < deadline) {
    await sleep(POLL_MS);
    try {
      if (await settle(workspaceId, generationId, await check(), save)) return "ran";
    } catch (error) {
      log(generationId, "check failed; trying again", error); // A blip: the next tick tries again.
    }
  }
  await resolveOverdue(workspaceId, generationId);
  return "ran";
}

/** Runs a prompt's jobs side by side. Never throws: each job logs its own trouble. */
export async function runJobs(workspaceId: string, generationIds: string[]): Promise<void> {
  await Promise.all(
    generationIds.map((id) =>
      runJob(workspaceId, id).catch((error) => {
        log(id, "runner crashed; recovery will pick it up", error);
      }),
    ),
  );
}
