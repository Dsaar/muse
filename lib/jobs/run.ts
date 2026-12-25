/**
 * Running one job, from queued to succeeded or failed. Each step is its own database
 * statement or transaction, and no transaction spans a Cloudinary call (invariant 5):
 *
 *   claim (queued → running)  →  wait briefly for the product read  →  save the brief
 *   →  start [network, at most once]  →  save the task id
 *   →  check every 2 s [network]  →  make private [network]  →  complete (running → succeeded + Asset)
 *
 * Every transition is a compare and set on the expected status (invariant 4): 0 rows
 * means another runner got there first, and this one stops. A start that can't be read
 * is never sent again (invariant 10); the job looks for its result at the deterministic
 * public id until the deadline, then completes or fails.
 *
 * Runs in after() and in scripts, so it never calls io(): there's no prerender here.
 */
import { buildBrief } from "@/lib/actions/brief";
import { generateRequest } from "@/lib/actions/generate";
import { checkGeneration, findResult, makePrivate, startGeneration, type CheckResult } from "@/lib/cloudinary/generation";
import { CloudinaryUnavailableError } from "@/lib/cloudinary/http";
import { isUniqueViolation } from "@/lib/data/errors";
import { awaitRead } from "@/lib/data/product-reads";
import { db } from "@/prisma/db";
import { touchChatOf } from "./queue";

/** How often a running job asks Cloudinary, and how long it waits in all. Generation takes 20 to 40 s. */
const POLL_MS = 2000;
export const JOB_DEADLINE_MS = 3 * 60_000;

/** The short codes a failed job can carry. The raw provider answer goes to the log. */
export type ErrorCode = "provider_refused" | "start_unknown" | "timeout" | "no_result" | "temporary_image" | "bad_result";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function log(generationId: string, what: string, error?: unknown) {
  console.error(`[job ${generationId}] ${what}`, error ?? "");
}

/** running → failed, with a short code and message. Billing adds the refund to this transaction. */
export async function failJob(userId: string, generationId: string, code: ErrorCode, message: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const job = await tx.orm.public.Generation.where({ id: generationId, userId }).first();
    if (!job) return false;
    const changed = await tx.orm.public.Generation.where({ id: generationId, userId, status: "running" }).updateAndCount({
      status: "failed",
      finishedAt: new Date(),
      errorCode: code,
      errorMessage: message.slice(0, 500) || code,
    });
    if (changed === 0) return false;
    await touchChatOf(tx, userId, job.messageId);
    return true;
  });
}

/**
 * The image is ready: make it private, read its facts, then running → succeeded and the
 * Asset row in one transaction. Safe to repeat: the rename is, and a second completion
 * finds 0 rows to change (or the Asset already there) and writes nothing.
 */
export async function finishJob(userId: string, generationId: string): Promise<void> {
  const result = await makePrivate(generationId);
  if (!result.found) {
    await failJob(userId, generationId, "no_result", "The task finished but no image was saved.");
    return;
  }
  if (!result.image) {
    await failJob(userId, generationId, "bad_result", "The image came back in a format we don't store.");
    return;
  }
  const image = result.image;

  try {
    await db.transaction(async (tx) => {
      const job = await tx.orm.public.Generation.where({ id: generationId, userId }).first();
      if (!job) return;
      const message = await tx.orm.public.Message.where({ id: job.messageId, userId }).first();
      if (!message) return;

      const changed = await tx.orm.public.Generation.where({ id: generationId, userId, status: "running" }).updateAndCount({
        status: "succeeded",
        finishedAt: new Date(),
      });
      if (changed === 0) return; // Someone else finished or failed it.

      await tx.orm.public.Asset.create({
        userId,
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
      await touchChatOf(tx, userId, message.id);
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

async function settle(userId: string, generationId: string, outcome: CheckResult): Promise<boolean> {
  switch (outcome.kind) {
    case "pending":
      return false;
    case "failed":
      await failJob(userId, generationId, "no_result", outcome.message);
      return true;
    case "temporary":
      await failJob(userId, generationId, "temporary_image", "The image wasn't saved: the API key may lack upload permission.");
      return true;
    case "done":
      await finishJob(userId, generationId);
      return true;
  }
}

/**
 * A job past its deadline: one last look, then complete or fail. Used by the runner and
 * by recovery for a runner that died. Leaves the job running when Cloudinary can't
 * answer, so the next recovery tries again.
 */
export async function resolveOverdue(userId: string, generationId: string): Promise<void> {
  const job = await db.orm.public.Generation.where({ id: generationId, userId, status: "running" }).first();
  if (!job) return;
  try {
    if (job.providerTaskId) {
      const outcome = await checkGeneration(job.providerTaskId);
      if (outcome.kind !== "pending" && (await settle(userId, generationId, outcome))) return;
    }
    if (await settle(userId, generationId, await lookForResult(generationId))) return;
  } catch (error) {
    log(generationId, "couldn't resolve an overdue job; leaving it for the next try", error);
    return;
  }
  await failJob(
    userId,
    generationId,
    job.providerTaskId ? "timeout" : "start_unknown",
    job.providerTaskId ? "No image within 3 minutes." : "The start's answer was lost and no image appeared.",
  );
}

/**
 * Runs one queued job to the end. Returns "skipped" when another runner already claimed
 * it, or it isn't queued (or isn't this user's).
 */
export async function runJob(userId: string, generationId: string): Promise<"ran" | "skipped"> {
  const startedAt = new Date();
  const claimed = await db.orm.public.Generation.where({ id: generationId, userId, status: "queued" }).updateAndCount({
    status: "running",
    startedAt,
  });
  if (claimed === 0) return "skipped";
  const deadline = startedAt.getTime() + JOB_DEADLINE_MS;

  let taskId: string | null = null;
  let sent = false;
  try {
    const job = await db.orm.public.Generation.where({ id: generationId, userId }).first();
    const message = job ? await db.orm.public.Message.where({ id: job.messageId, userId }).first() : null;
    const source = message ? await db.orm.public.Asset.where({ id: message.sourceAssetId, userId }).first() : null;
    if (!job || !message || !source) {
      await failJob(userId, generationId, "provider_refused", "The job's message or product photo is missing.");
      return "ran";
    }
    // The dev seed's photos are local files that Cloudinary has never seen: don't even ask.
    if (source.publicId.startsWith("dev-samples/")) {
      await failJob(userId, generationId, "provider_refused", "Dev sample photos can't be generated from.");
      return "ran";
    }

    // The brief (plan 07): the read's facts if it's ready within a few seconds, else none.
    const facts = await awaitRead(userId, source.publicId);
    const brief = buildBrief({ userPrompt: message.prompt, facts, slot: job.slot });
    // Saved before the start, so the stored text is exactly what Cloudinary receives.
    const saved = await db.orm.public.Generation.where({ id: generationId, userId, status: "running" }).updateAndCount({
      providerPrompt: brief.prompt,
      promptTemplate: brief.template,
    });
    if (saved === 0) return "ran"; // Recovery already resolved it: don't start.

    sent = true;
    const start = await startGeneration(generateRequest({ generationId, sourceAssetId: source.cloudinaryAssetId, prompt: brief.prompt }));
    if (start.kind === "refused") {
      log(generationId, `start refused: ${start.message}`);
      await failJob(userId, generationId, "provider_refused", start.message);
      return "ran";
    }
    taskId = start.taskId;
    await db.orm.public.Generation.where({ id: generationId, userId, status: "running" }).updateAndCount({ providerTaskId: taskId });
  } catch (error) {
    if (!sent) {
      log(generationId, "failed before the start was sent", error);
      await failJob(userId, generationId, "provider_refused", "The job couldn't be started.");
      return "ran";
    }
    // The start may or may not have reached Cloudinary. Never send it again: look for the result.
    if (!(error instanceof CloudinaryUnavailableError)) log(generationId, "unexpected error after the start", error);
    else log(generationId, "start answer lost; looking for the result instead", error);
  }

  while (Date.now() + POLL_MS < deadline) {
    await sleep(POLL_MS);
    try {
      const outcome = taskId ? await checkGeneration(taskId) : await lookForResult(generationId);
      if (await settle(userId, generationId, outcome)) return "ran";
    } catch (error) {
      log(generationId, "check failed; trying again", error); // A blip: the next tick tries again.
    }
  }
  await resolveOverdue(userId, generationId);
  return "ran";
}

/** Runs a prompt's jobs side by side. Never throws: each job logs its own trouble. */
export async function runJobs(userId: string, generationIds: string[]): Promise<void> {
  await Promise.all(
    generationIds.map((id) =>
      runJob(userId, id).catch((error) => {
        log(id, "runner crashed; recovery will pick it up", error);
      }),
    ),
  );
}
