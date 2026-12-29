/*
 * npm run check:jobs
 *
 * Proves on the real database that jobs start once, move forward only, retry once per
 * failure and recover when their runner dies (plan 06). There is no fake provider:
 * every job here points at a Cloudinary asset id that doesn't exist, so Cloudinary
 * refuses each start (422) and nothing is generated or billed. Costs: about 8 refused
 * starts and 2 Admin API lookups. No generations and no AI Vision reads: product reads
 * are written straight to the table (plan 07).
 *
 * It uses two made-up users, user_check_jobs_a and user_check_jobs_b, each in their Personal
 * workspace, and deletes their workspaces and user rows before and after, even when a check fails.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { BRIEF_TEMPLATE } from "../lib/actions/brief";
import { createChatWithUpload } from "../lib/data/chats";
import { awaitRead, failRead, failStaleReads, finishRead, readyFacts, startRead } from "../lib/data/product-reads";
import { queuePrompt, queueRetry } from "../lib/jobs/queue";
import { resumeStuck } from "../lib/jobs/recover";
import { runJob } from "../lib/jobs/run";
import { db } from "../prisma/db";

const USER_A = "user_check_jobs_a";
const USER_B = "user_check_jobs_b";
/** A Personal workspace: the user acts in their own id (plan 09). */
/** Checks run with room to spare: credits are proven by npm run check:credits (plan 12). */
const roomy = { limit: 1000, historyCutoff: null };
/** The chat a createChatWithUpload call made (or found), or a thrown error. */
function created<T extends { kind: string }>(result: T): Extract<T, { kind: "created" }> {
  if (result.kind !== "created") throw new Error(`expected a chat, got ${result.kind}`);
  return result as Extract<T, { kind: "created" }>;
}
const personal = (userId: string) => ({ userId, workspaceId: userId, allowance: roomy });

let failures = 0;
function report(ok: boolean, name: string, detail: string) {
  if (!ok) failures++;
  console.log(`${ok ? "✅" : "❌"} ${name}\n     ${detail}`);
}

/** Their Personal workspaces first (which cascades to every chat, job and asset in them), then the User rows (and their reads). */
async function cleanUp() {
  await db.orm.public.Workspace.where((w) => w.id.in([USER_A, USER_B])).deleteAndCount();
  return db.orm.public.User.where((u) => u.id.in([USER_A, USER_B])).deleteAndCount();
}

const job = (id: string) => db.orm.public.Generation.where({ id }).first();
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);

/** A chat whose product photo Cloudinary has never heard of, so every start is refused. */
function chatInput() {
  return {
    upload: {
      publicId: `checks/jobs-${randomUUID()}`,
      cloudinaryAssetId: randomUUID().replace(/-/g, ""),
      version: 1,
      width: 10,
      height: 10,
      format: "png" as const,
      bytes: 100,
    },
    title: "Check jobs",
    originalFilename: null,
    prompt: "A bottle on a beach",
    idempotencyKey: randomUUID(),
  };
}

async function main() {
  console.log(`Cleaning up any earlier run: ${await cleanUp()} user row(s)\n`);
  try {
    // 1. A new chat pressed twice: one chat, one message, two queued jobs.
    const input = chatInput();
    const [made, madeAgain] = await Promise.all([createChatWithUpload(personal(USER_A), input), createChatWithUpload(personal(USER_A), input)]);
    const first = created(made);
    const second = created(madeAgain);
    const chatId = first.chatId;
    const messages = await db.orm.public.Message.where({ userId: USER_A }).all();
    const jobs = await db.orm.public.Generation.where({ userId: USER_A }).all();
    const queuedOnce = [first, second].filter((r) => r.generationIds.length === 2).length;
    report(
      first.chatId === second.chatId && messages.length === 1 && jobs.length === 2 && jobs.every((j) => j.status === "queued") && queuedOnce === 1,
      "1. A new chat pressed twice queues one message with 2 jobs",
      `${messages.length} message(s), ${jobs.length} job(s), statuses ${jobs.map((j) => j.status).join("/")}, jobs handed to a runner ${queuedOnce} time(s)`,
    );
    const [g1, g2] = (first.generationIds.length ? first : second).generationIds as [string, string];
    const messageId = messages[0]!.id;

    // 2. Two runners race for one job: one claims it, one skips. The start is refused, so it fails.
    const raced = (await Promise.all([runJob(USER_A, g1), runJob(USER_A, g1)])).sort();
    const g1Row = await job(g1);
    report(
      raced.join(",") === "ran,skipped" && g1Row?.status === "failed" && g1Row.errorCode === "provider_refused" && !!g1Row.startedAt && !!g1Row.finishedAt,
      "2. Two runners on one job: one start, and a refused start fails the job",
      `runners ${raced.join(",")}; ${g1Row?.status} ${g1Row?.errorCode} (${g1Row?.errorMessage})`,
    );

    // 3. Status moves forward only.
    const again = await runJob(USER_A, g1);
    const backwards = await db.orm.public.Generation.where({ id: g1, status: "queued" }).updateAndCount({ status: "running", startedAt: new Date() });
    report(
      again === "skipped" && backwards === 0 && (await job(g1))?.status === "failed",
      "3. A failed job can't be claimed or moved back",
      `runJob ${again}, compare and set from queued changed ${backwards} row(s)`,
    );

    // 4. Ownership: user B can't run, prompt into or retry user A's jobs.
    const bRun = await runJob(USER_B, g2);
    const bPrompt = await queuePrompt(personal(USER_B), { chatId, prompt: "mine now", idempotencyKey: randomUUID() });
    const bRetry = await queueRetry(personal(USER_B), { generationId: g1, idempotencyKey: randomUUID() });
    report(
      bRun === "skipped" && bPrompt.kind === "not_found" && bRetry.kind === "not_found" && (await job(g2))?.status === "queued",
      "4. Another user's chat and jobs look like they don't exist",
      `run ${bRun}, prompt ${bPrompt.kind}, retry ${bRetry.kind}`,
    );

    // 5. One prompt at a time per chat, and only failed jobs retry.
    const busy = await queuePrompt(personal(USER_A), { chatId, prompt: "another", idempotencyKey: randomUUID() });
    const notFailed = await queueRetry(personal(USER_A), { generationId: g2, idempotencyKey: randomUUID() });
    report(busy.kind === "busy" && notFailed.kind === "not_failed", "5. A busy chat refuses a new prompt; a queued job can't be retried", `${busy.kind}, ${notFailed.kind}`);

    // 6. Recovery leaves a fresh queued job alone, and runs one whose runner never came.
    const fresh = await resumeStuck(USER_A, messageId);
    await db.orm.public.Generation.where({ id: g2 }).updateAndCount({ createdAt: minutesAgo(1) });
    const resumed = await resumeStuck(USER_A, messageId);
    const g2Row = await job(g2);
    report(
      fresh === 0 && resumed === 1 && g2Row?.status === "failed" && g2Row.errorCode === "provider_refused",
      "6. A job queued for over 30 s is resumed by the poll's recovery",
      `fresh: ${fresh} picked up; aged: ${resumed} picked up, now ${g2Row?.status} ${g2Row?.errorCode}`,
    );

    // 7. Two Retry presses (different keys) make one retry in the same slot; the same key again repeats.
    const keyOne = randomUUID();
    const retries = await Promise.all([queueRetry(personal(USER_A), { generationId: g1, idempotencyKey: keyOne }), queueRetry(personal(USER_A), { generationId: g1, idempotencyKey: randomUUID() })]);
    const sameKey = await queueRetry(personal(USER_A), { generationId: g1, idempotencyKey: keyOne });
    const retryRows = await db.orm.public.Generation.where({ retryOfId: g1 }).all();
    const ids = new Set(retries.map((r) => ("generationId" in r ? r.generationId : "")));
    report(
      retryRows.length === 1 && ids.size === 1 && retries.map((r) => r.kind).sort().join(",") === "queued,repeat" && sameKey.kind === "repeat" && retryRows[0]?.slot === g1Row?.slot,
      "7. Concurrent retries make exactly one new job in the same slot",
      `${retries.map((r) => r.kind).join(",")}, same key again: ${sameKey.kind}, ${retryRows.length} retry row(s), slot ${retryRows[0]?.slot}`,
    );
    const r1 = retryRows[0]!.id;

    // 8. A retry runs like any job, and a failed retry can be retried again (a chain).
    await runJob(USER_A, r1);
    const chained = await queueRetry(personal(USER_A), { generationId: r1, idempotencyKey: randomUUID() });
    report(
      (await job(r1))?.status === "failed" && chained.kind === "queued",
      "8. A failed retry can itself be retried",
      `retry ${(await job(r1))?.status}, next retry ${chained.kind}`,
    );

    // 9. A runner that died after its claim (running, no task id, no image) is failed after the deadline, never restarted.
    const r2 = (chained as { generationId: string }).generationId;
    await db.orm.public.Generation.where({ id: r2, status: "queued" }).updateAndCount({ status: "running", startedAt: minutesAgo(5) });
    const overdue = await resumeStuck(USER_A, messageId);
    const r2Row = await job(r2);
    report(
      overdue === 1 && r2Row?.status === "failed" && r2Row.errorCode === "start_unknown" && !r2Row.providerTaskId,
      "9. A job running past the deadline with nothing to show is failed, not started again",
      `${overdue} picked up, now ${r2Row?.status} ${r2Row?.errorCode}`,
    );

    // 10. With nothing in flight, a prompt queues; the same press twice at once queues it once.
    const key = randomUUID();
    const prompts = await Promise.all([
      queuePrompt(personal(USER_A), { chatId, prompt: "On a beach at sunset", idempotencyKey: key }),
      queuePrompt(personal(USER_A), { chatId, prompt: "On a beach at sunset", idempotencyKey: key }),
    ]);
    const queued = prompts.find((p) => p.kind === "queued");
    const allMessages = await db.orm.public.Message.where({ chatId }).all();
    report(
      prompts.map((p) => p.kind).sort().join(",") === "queued,repeat" && allMessages.length === 2,
      "10. A prompt in an idle chat queues 2 jobs, once, even pressed twice at once",
      `${prompts.map((p) => p.kind).join(",")}, ${allMessages.length} message(s) in the chat`,
    );
    if (queued?.kind === "queued") await Promise.all(queued.generationIds.map((id) => runJob(USER_A, id)));

    // Plan 07: the brief is saved before the start, and the product read is optional.
    // 11. A refused job still carries the exact brief it would have sent, and its template.
    const g1Saved = await job(g1);
    const g2Saved = await job(g2);
    report(
      g1Saved?.promptTemplate === BRIEF_TEMPLATE &&
        !!g1Saved.providerPrompt?.includes("The client wrote: A bottle on a beach") &&
        !g1Saved.providerPrompt.includes("It is a") &&
        g1Saved.providerPrompt.includes(`this territory: ${g1Saved.slot === 1 ? "Hero" : "Twist"}.`) &&
        g2Saved?.providerPrompt !== g1Saved.providerPrompt,
      `11. A refused job saved its brief (template ${BRIEF_TEMPLATE}, the user's words, its slot's territory, no facts without a read)`,
      `${g1Saved?.promptTemplate}, ${g1Saved?.providerPrompt?.length} characters, slots ${g1Saved?.slot} and ${g2Saved?.slot} differ`,
    );

    // 12. Two reads of one photo at once: one row.
    const photoId = input.upload.publicId;
    const starts = await Promise.all([startRead(USER_A, photoId), startRead(USER_A, photoId)]);
    const readRows = await db.orm.public.ProductRead.where({ publicId: photoId }).all();
    report(
      starts.filter((s) => s !== null).length === 1 && readRows.length === 1 && readRows[0]?.status === "reading",
      "12. Two reads of the same photo at once make one row",
      `${starts.map((s) => (s ? "made" : "already there")).join(", ")}; ${readRows.length} row(s), ${readRows[0]?.status}`,
    );
    const readId = starts.find((s) => s !== null)!;

    // 13. A null prompt queues; its job waits at most 12 s for a read still running, then goes ahead without facts.
    const empty = await queuePrompt(personal(USER_A), { chatId, prompt: null, idempotencyKey: randomUUID() });
    const [e1, e2] = empty.kind === "queued" ? (empty.generationIds as [string, string]) : ["", ""];
    const waitStart = Date.now();
    await runJob(USER_A, e1);
    const waited = (Date.now() - waitStart) / 1000;
    const e1Row = await job(e1);
    report(
      empty.kind === "queued" &&
        waited >= 10 &&
        waited < 20 &&
        e1Row?.status === "failed" &&
        e1Row.errorCode === "provider_refused" &&
        !!e1Row.providerPrompt?.includes("The client gave no direction") &&
        !e1Row.providerPrompt.includes("It is a"),
      "13. A null prompt queues and runs; a read still running delays the start at most 12 s and never fails it",
      `${empty.kind}; waited ${waited.toFixed(1)} s, then ${e1Row?.status} ${e1Row?.errorCode}, no facts line`,
    );

    // 14. A ready read's facts go into the next brief, with no wait.
    const facts = { product: "green glass bottle", category: "beverage", colors: ["green", "gold"], materials: ["glass"] } as const;
    const finished = await finishRead(USER_A, readId, { ...facts, colors: [...facts.colors], materials: [...facts.materials] });
    const readyStart = Date.now();
    await runJob(USER_A, e2);
    const e2Row = await job(e2);
    report(
      finished && Date.now() - readyStart < 8000 && !!e2Row?.providerPrompt?.includes("It is a green glass bottle, a beverage product, in green and gold, made of glass."),
      "14. A ready read's facts appear in the saved brief",
      `finished ${finished}; brief has the facts line: ${!!e2Row?.providerPrompt?.includes("It is a green glass bottle")}`,
    );

    // 15. Reads move forward only, and another user can't see or claim this one.
    const backToFailed = await failRead(USER_A, readId, "invalid_read");
    const bFacts = await readyFacts(USER_B, photoId);
    const bWaits = await awaitRead(USER_B, photoId, 0);
    const bStart = await startRead(USER_B, photoId);
    report(
      !backToFailed && bFacts === null && bWaits === null && bStart === null && (await readyFacts(USER_A, photoId))?.product === "green glass bottle",
      "15. A ready read can't be failed, and user B can't read or start user A's read",
      `fail after ready: ${backToFailed}; B sees ${JSON.stringify(bFacts)}, B start ${bStart}`,
    );

    // 16. A read stuck in "reading" for over 2 minutes is failed by the sweep, and jobs don't wait for it.
    const staleId = (await startRead(USER_A, `checks/stale-${randomUUID()}`))!;
    await db.orm.public.ProductRead.where({ id: staleId }).updateAndCount({ createdAt: minutesAgo(3) });
    const staleRow = await db.orm.public.ProductRead.where({ id: staleId }).first();
    const noWait = Date.now();
    const staleFacts = await awaitRead(USER_A, staleRow!.publicId);
    const noWaitMs = Date.now() - noWait;
    const swept = await failStaleReads();
    const sweptRow = await db.orm.public.ProductRead.where({ id: staleId }).first();
    report(
      staleFacts === null && noWaitMs < 1000 && swept >= 1 && sweptRow?.status === "failed" && sweptRow.errorCode === "vision_unavailable",
      "16. A stale read isn't waited for, and the sweep marks it failed",
      `waited ${noWaitMs} ms; swept ${swept}, now ${sweptRow?.status} ${sweptRow?.errorCode}`,
    );

    // 17. A blank prompt never reaches the table: the check constraint refuses it.
    let blankState: unknown = null;
    try {
      await queuePrompt(personal(USER_A), { chatId, prompt: "   ", idempotencyKey: randomUUID() });
    } catch (error) {
      for (let e: unknown = error; e && typeof e === "object"; e = (e as { cause?: unknown }).cause) {
        blankState ??= (e as { sqlState?: unknown }).sqlState ?? null;
      }
    }
    report(blankState === "23514", "17. The database refuses a blank prompt (23514)", `sqlState ${String(blankState)}`);
  } finally {
    console.log(`\nCleaning up: ${await cleanUp()} user row(s) deleted`);
    await db.close();
  }
  console.log(failures ? `\n✗ ${failures} check(s) failed.` : "\n✓ Every check passed.");
  process.exitCode = failures ? 1 : 0;
}

main().catch(async (error) => {
  console.error(error);
  process.exitCode = 1;
  await db.close().catch(() => {});
});
