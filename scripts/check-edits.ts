/*
 * npm run check:edits
 *
 * Proves on the real database that Edit, Background and Remove (plan 08) queue once,
 * stay with their owner and their chat, act only on results, link each new version to
 * the one it came from, and fail cleanly when Cloudinary refuses. Plan 10 adds Make 16:9:
 * once per image whoever presses, never on a fill, a new seed per retry, recovered as an
 * effect, with the unique index as the backstop. No AI runs: the done
 * variations here are made by finishJob with a save step that reports a made-up image,
 * so their Cloudinary ids point at nothing. An Edit's start is refused (422), and an
 * effect's derived URL is refused (no such image). Costs: a few refused starts and
 * refused delivery requests. No generations, no transformations.
 *
 * It uses two made-up users, user_check_edits_a and user_check_edits_b, each in their
 * Personal workspace, and deletes their workspaces and user rows before and after, even
 * when a check fails.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { EDIT_TEMPLATE } from "../lib/actions/edit";
import { BACKGROUND_TEMPLATE, REMOVE_TEMPLATE } from "../lib/actions/effects";
import { FILL_TEMPLATE } from "../lib/actions/fill";
import { resultPublicId, type FindResult } from "../lib/cloudinary/generation";
import { createChatWithUpload } from "../lib/data/chats";
import { insertFillMessage, queueEdit, queueFill, queueRetry } from "../lib/jobs/queue";
import { isUniqueViolation } from "../lib/data/errors";
import { setHeadline } from "../lib/data/headlines";
import { resumeStuck } from "../lib/jobs/recover";
import { finishJob, runJob } from "../lib/jobs/run";
import { versionLine } from "../lib/studio/versions";
import { db } from "../prisma/db";

const USER_A = "user_check_edits_a";
const USER_B = "user_check_edits_b";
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

/** A chat whose photo Cloudinary has never heard of, with its first prompt's 2 queued jobs. */
async function newChat(userId: string) {
  const made = await createChatWithUpload(personal(userId), {
    upload: {
      publicId: `checks/edits-${randomUUID()}`,
      cloudinaryAssetId: randomUUID().replace(/-/g, ""),
      version: 1,
      width: 10,
      height: 10,
      format: "png",
      bytes: 100,
    },
    title: "Check edits",
    originalFilename: null,
    prompt: "A bottle on a beach",
    idempotencyKey: randomUUID(),
  });
  return created(made);
}

/** A save step that reports a made-up image at generations/<id>, so finishJob runs for real without Cloudinary. */
const madeUp = (generationId: string) => async (): Promise<FindResult> => ({
  found: true,
  type: "authenticated",
  image: {
    publicId: resultPublicId(generationId),
    cloudinaryAssetId: randomUUID().replace(/-/g, ""),
    version: 1,
    width: 800,
    height: 1000,
    format: "png",
    bytes: 1000,
  },
});

/** Claims a queued job and completes it through finishJob. Returns the new Asset's id. */
async function complete(userId: string, generationId: string): Promise<string> {
  await db.orm.public.Generation.where({ id: generationId, userId, status: "queued" }).updateAndCount({ status: "running", startedAt: new Date() });
  await finishJob(userId, generationId, madeUp(generationId));
  const asset = await db.orm.public.Asset.where({ generationId, userId }).first();
  if (!asset) throw new Error(`finishJob made no asset for ${generationId}`);
  return asset.id;
}

const press = (chatId: string, kind: "edit" | "background" | "remove", sourceAssetId: string, prompt: string | null, idempotencyKey = randomUUID()) => ({
  chatId,
  kind,
  sourceAssetId,
  prompt,
  idempotencyKey,
});

async function main() {
  console.log(`Cleaning up any earlier run: ${await cleanUp()} user row(s)\n`);
  try {
    // Setup: one chat with 2 done variations (V1 of variation 1 and 2), and a second chat of the same user.
    const chat = await newChat(USER_A);
    const other = await newChat(USER_A);
    const [g1, g2] = chat.generationIds as [string, string];
    const v1 = await complete(USER_A, g1);
    const v1b = await complete(USER_A, g2);
    const otherAsset = await complete(USER_A, other.generationIds[0]!);
    const upload = await db.orm.public.Asset.where({ chatId: chat.chatId, kind: "upload" }).first();

    // 1. Edits act only on the user's results in this chat.
    const bEdit = await queueEdit(personal(USER_B), press(chat.chatId, "edit", v1, "make it gold"));
    const onUpload = await queueEdit(personal(USER_A), press(chat.chatId, "edit", upload!.id, "make it gold"));
    const crossChat = await queueEdit(personal(USER_A), press(chat.chatId, "edit", otherAsset, "make it gold"));
    const missing = await queueEdit(personal(USER_A), press(chat.chatId, "remove", randomUUID(), "the cup"));
    const written = await db.orm.public.Message.where({ chatId: chat.chatId, userId: USER_A }).all();
    report(
      [bEdit, onUpload, crossChat, missing].every((r) => r.kind === "not_found") && written.length === 1,
      "1. Another user's version, the product photo, another chat's version and a missing id are all not found, and nothing is written",
      `${[bEdit, onUpload, crossChat, missing].map((r) => r.kind).join(", ")}; ${written.length} message(s) in the chat`,
    );

    // 2. The same press twice at once: one message and one job.
    const key = randomUUID();
    const twice = await Promise.all([
      queueEdit(personal(USER_A), press(chat.chatId, "edit", v1, "make the headline gold", key)),
      queueEdit(personal(USER_A), press(chat.chatId, "edit", v1, "make the headline gold", key)),
    ]);
    const editMessages = await db.orm.public.Message.where({ chatId: chat.chatId, kind: "edit" }).all();
    const queued = twice.find((r) => r.kind === "queued");
    report(
      twice.map((r) => r.kind).sort().join(",") === "queued,repeat" && editMessages.length === 1 && queued?.kind === "queued" && queued.generationIds.length === 1,
      "2. One press sent twice at once makes one edit message with one job",
      `${twice.map((r) => r.kind).join(",")}, ${editMessages.length} edit message(s), variationCount ${editMessages[0]?.variationCount}`,
    );
    const editJob = queued?.kind === "queued" ? queued.generationIds[0]! : "";

    // 3. One job at a time per chat, for edits too.
    const busy = await queueEdit(personal(USER_A), press(chat.chatId, "remove", v1b, "the cup"));
    report(busy.kind === "busy", "3. A chat with a queued edit refuses another press", busy.kind);

    // 4. An Edit is an Image Generation task from the version: its start is refused here, and it saved edit-1 first.
    await runJob(USER_A, editJob);
    const editRow = await job(editJob);
    report(
      editRow?.status === "failed" &&
        editRow.errorCode === "provider_refused" &&
        editRow.promptTemplate === EDIT_TEMPLATE &&
        !!editRow.providerPrompt?.startsWith("Edit the advertisement in image [1]. Make only this change: make the headline gold"),
      "4. An Edit saves its edit-1 prompt before the start, and a refused start fails it",
      `${editRow?.status} ${editRow?.errorCode} (${editRow?.errorMessage?.slice(0, 80)}); ${editRow?.promptTemplate}`,
    );

    // 5. A failed edit retries in slot 1, like any job.
    const retry = await queueRetry(personal(USER_A), { generationId: editJob, idempotencyKey: randomUUID() });
    const retryId = retry.kind === "queued" ? retry.generationId : "";
    const retryRow = await job(retryId);
    report(retry.kind === "queued" && retryRow?.slot === 1 && retryRow.retryOfId === editJob, "5. A failed edit can be retried, in slot 1", `${retry.kind}, slot ${retryRow?.slot}`);
    await runJob(USER_A, retryId);

    // 6. Remove is an effect: it saves the exact transformation, and Cloudinary's refusal fails it with the reason.
    const remove = await queueEdit(personal(USER_A), press(chat.chatId, "remove", v1b, "the cup, left!"));
    const removeJob = remove.kind === "queued" ? remove.generationIds[0]! : "";
    const removeStart = Date.now();
    await runJob(USER_A, removeJob);
    const removeRow = await job(removeJob);
    report(
      removeRow?.status === "failed" &&
        removeRow.errorCode === "provider_refused" &&
        removeRow.promptTemplate === REMOVE_TEMPLATE &&
        removeRow.providerPrompt === "e_gen_remove:prompt_the%20cup%20left;remove-shadow_true" &&
        !!removeRow.errorMessage &&
        !removeRow.providerTaskId,
      "6. A Remove saves its transformation, asks the derived URL, and a refusal fails it with X-Cld-Error",
      `${removeRow?.status} ${removeRow?.errorCode} "${removeRow?.errorMessage}" in ${((Date.now() - removeStart) / 1000).toFixed(1)} s; ${removeRow?.providerPrompt}`,
    );
    const removeMessage = await db.orm.public.Message.where({ id: removeRow!.messageId }).first();
    report(removeMessage?.prompt === "the cup, left!", "   The message keeps the words as typed", JSON.stringify(removeMessage?.prompt));

    // 7. An effect job whose runner died before it asked for anything fails, and is never started again.
    const background = await queueEdit(personal(USER_A), press(chat.chatId, "background", v1, null));
    const backgroundJob = background.kind === "queued" ? background.generationIds[0]! : "";
    await db.orm.public.Generation.where({ id: backgroundJob, status: "queued" }).updateAndCount({ status: "running", startedAt: minutesAgo(5) });
    const picked = await resumeStuck(USER_A, background.kind === "queued" ? background.messageId : "");
    const backgroundRow = await job(backgroundJob);
    report(
      picked === 1 && backgroundRow?.status === "failed" && backgroundRow.errorCode === "start_unknown" && !backgroundRow.providerPrompt,
      "7. An overdue Background that never asked is failed by recovery, not started",
      `${picked} picked up, now ${backgroundRow?.status} ${backgroundRow?.errorCode}`,
    );

    // 8. A background job that runs saves background-1 with a seed, and with no words picks its own background.
    const background2 = await queueEdit(personal(USER_A), press(chat.chatId, "background", v1, null));
    const background2Job = background2.kind === "queued" ? background2.generationIds[0]! : "";
    await runJob(USER_A, background2Job);
    const background2Row = await job(background2Job);
    report(
      background2Row?.promptTemplate === BACKGROUND_TEMPLATE && /^e_gen_background_replace:seed_\d+$/.test(background2Row.providerPrompt ?? "") && background2Row.status === "failed",
      "8. A Background with no words saves e_gen_background_replace with its seed",
      `${background2Row?.providerPrompt}, ${background2Row?.status}`,
    );

    // 9. Versions: a succeeded edit is a new Asset whose parent is the version it came from, and an older version can branch.
    const toV2 = await queueEdit(personal(USER_A), press(chat.chatId, "edit", v1, "warmer light"));
    const v2 = await complete(USER_A, toV2.kind === "queued" ? toV2.generationIds[0]! : "");
    const toV3 = await queueEdit(personal(USER_A), press(chat.chatId, "remove", v2, "the shadow"));
    const v3 = await complete(USER_A, toV3.kind === "queued" ? toV3.generationIds[0]! : "");
    const branch = await queueEdit(personal(USER_A), press(chat.chatId, "edit", v1, "cooler light"));
    const v2b = await complete(USER_A, branch.kind === "queued" ? branch.generationIds[0]! : "");
    const parents = await db.orm.public.Asset.where((a) => a.id.in([v2, v3, v2b])).all();
    const parentOf = (id: string) => parents.find((a) => a.id === id)?.parentId;
    const v1Row = await db.orm.public.Asset.where({ id: v1 }).first();
    report(
      parentOf(v2) === v1 && parentOf(v3) === v2 && parentOf(v2b) === v1 && v1Row?.version === 1 && v1Row.bytes === 1000,
      "9. Each edit is a new Asset linked to its source; editing V1 again branches and leaves V1 as it was",
      `V2 ← V1 ${parentOf(v2) === v1}, V3 ← V2 ${parentOf(v3) === v2}, V2' ← V1 ${parentOf(v2b) === v1}`,
    );

    // 11. Make 16:9 (plan 10): once per image, whoever presses, never on a fill.
    const fill = (sourceAssetId: string, idempotencyKey = randomUUID()) => ({ chatId: chat.chatId, sourceAssetId, idempotencyKey });
    const fills = () => db.orm.public.Message.where({ chatId: chat.chatId, kind: "fill169" }).all();
    const fillB = await queueFill(personal(USER_B), fill(v1));
    const fillUpload = await queueFill(personal(USER_A), fill(upload!.id));
    const fillOther = await queueFill(personal(USER_A), fill(otherAsset));
    report(
      [fillB, fillUpload, fillOther].every((r) => r.kind === "not_found") && (await fills()).length === 0,
      "11. Make 16:9 on another workspace's version, the product photo or another chat's version is not found, and nothing is written",
      [fillB, fillUpload, fillOther].map((r) => r.kind).join(", "),
    );

    const race = await Promise.all([queueFill(personal(USER_A), fill(v1)), queueFill(personal(USER_A), fill(v1))]);
    const raceQueued = race.find((r) => r.kind === "queued");
    const raceRepeat = race.find((r) => r.kind === "repeat");
    const fillJob = raceQueued?.kind === "queued" ? raceQueued.generationIds[0]! : "";
    const fillMessage = raceQueued?.kind === "queued" ? raceQueued.messageId : "";
    report(
      !!raceQueued && raceRepeat?.kind === "repeat" && raceRepeat.messageId === fillMessage && (await fills()).length === 1,
      "    Two presses at once with different keys make one fill message and one job, and the other gets the same message",
      `${race.map((r) => r.kind).join(", ")}; ${(await fills()).length} fill message(s)`,
    );
    const fillRow0 = await db.orm.public.Message.where({ id: fillMessage }).first();
    report(fillRow0?.prompt === null && fillRow0.variationCount === 1 && fillRow0.sourceAssetId === v1, "    The fill message has no prompt, 1 variation, and V1 as its source", `${fillRow0?.prompt} ${fillRow0?.variationCount}`);

    const editWhileFill = await queueEdit(personal(USER_A), press(chat.chatId, "edit", v1b, "gold"));
    const fillWhileFill = await queueFill(personal(USER_A), fill(v1));
    const otherFillWhileFill = await queueFill(personal(USER_A), fill(v1b));
    report(
      editWhileFill.kind === "busy" && fillWhileFill.kind === "repeat" && fillWhileFill.messageId === fillMessage && otherFillWhileFill.kind === "busy",
      "    While it's queued, an edit or another image's fill is busy, and pressing again on V1 is a repeat",
      `edit ${editWhileFill.kind}, same image ${fillWhileFill.kind}, other image ${otherFillWhileFill.kind}`,
    );

    await runJob(USER_A, fillJob);
    const fillRow = await job(fillJob);
    report(
      fillRow?.status === "failed" &&
        fillRow.errorCode === "provider_refused" &&
        fillRow.promptTemplate === FILL_TEMPLATE &&
        /^b_gen_fill:seed_\d+,c_pad,w_1778,h_1000$/.test(fillRow.providerPrompt ?? "") &&
        !fillRow.providerTaskId,
      "    The fill runs as an effect: it saves fill-1 (16:9 of the 800 × 1000 source), and a refusal fails it",
      `${fillRow?.status} ${fillRow?.errorCode}; ${fillRow?.providerPrompt}`,
    );

    const afterFail = await queueFill(personal(USER_A), fill(v1));
    const fillRetry = await queueRetry(personal(USER_A), { generationId: fillJob, idempotencyKey: randomUUID() });
    const fillRetryId = fillRetry.kind === "queued" ? fillRetry.generationId : "";
    await runJob(USER_A, fillRetryId);
    const fillRetryRow = await job(fillRetryId);
    report(
      afterFail.kind === "repeat" &&
        afterFail.messageId === fillMessage &&
        fillRetryRow?.messageId === fillMessage &&
        fillRetryRow.slot === 1 &&
        !!fillRetryRow.providerPrompt &&
        fillRetryRow.providerPrompt !== fillRow?.providerPrompt &&
        (await fills()).length === 1,
      "    After a failure, Make 16:9 is still a repeat; Retry runs in the same message with a new seed",
      `${afterFail.kind}; retry ${fillRetryRow?.status}, ${fillRetryRow?.providerPrompt}`,
    );

    const toFillV2 = await queueFill(personal(USER_A), fill(v2));
    const filled = await complete(USER_A, toFillV2.kind === "queued" ? toFillV2.generationIds[0]! : "");
    const filledRow = await db.orm.public.Asset.where({ id: filled }).first();
    const editFill = await queueEdit(personal(USER_A), press(chat.chatId, "edit", filled, "gold"));
    const fillFill = await queueFill(personal(USER_A), fill(filled));
    report(
      filledRow?.parentId === v2 && editFill.kind === "not_found" && fillFill.kind === "not_found",
      "    A succeeded fill is a new Asset whose parent is its source, and it can't be edited or filled",
      `parent is V2 ${filledRow?.parentId === v2}; edit ${editFill.kind}, fill ${fillFill.kind}`,
    );

    const stuckFill = await queueFill(personal(USER_A), fill(v1b));
    const stuckFillJob = stuckFill.kind === "queued" ? stuckFill.generationIds[0]! : "";
    await db.orm.public.Generation.where({ id: stuckFillJob, status: "queued" }).updateAndCount({ status: "running", startedAt: minutesAgo(5) });
    const pickedFill = await resumeStuck(USER_A, stuckFill.kind === "queued" ? stuckFill.messageId : "");
    const stuckFillRow = await job(stuckFillJob);
    report(
      pickedFill === 1 && stuckFillRow?.status === "failed" && stuckFillRow.errorCode === "start_unknown",
      "    Recovery reads a fill as an effect: overdue and never asked, it fails and is not started",
      `${pickedFill} picked up, now ${stuckFillRow?.status} ${stuckFillRow?.errorCode}`,
    );

    let backstop = "no error";
    try {
      await db.transaction((tx) => insertFillMessage(tx, personal(USER_A), fill(v1)));
    } catch (error) {
      backstop = isUniqueViolation(error) ? "23505" : String(error);
    }
    report(backstop === "23505", "    A second fill message for V1, written past the queue, is refused by message_fill169_once", backstop);

    // 12. The headline (plan 10): set and cleared in place on a result of the workspace, nowhere else.
    const headlineOf = async (id: string) => (await db.orm.public.Asset.where({ id }).first())?.headline;
    const set = await setHeadline(USER_A, v1, "Built for rain");
    const afterSet = await headlineOf(v1);
    const byB = await setHeadline(USER_B, v1, "Not yours");
    const onPhoto = await setHeadline(USER_A, upload!.id, "Photo");
    const onFill = await setHeadline(USER_A, filled, "Fill");
    const missingHeadline = await setHeadline(USER_A, randomUUID(), "Missing");
    report(
      set && afterSet === "Built for rain" && !byB && !onPhoto && !onFill && !missingHeadline && (await headlineOf(v1)) === "Built for rain" && (await headlineOf(filled)) === null,
      "12. A headline is set on the workspace's result; another workspace, the photo, a fill and a missing id change nothing",
      `set ${set}, B ${byB}, photo ${onPhoto}, fill ${onFill}, missing ${missingHeadline}; V1 says ${JSON.stringify(await headlineOf(v1))}`,
    );
    const v1Before = await db.orm.public.Asset.where({ id: v1 }).first();
    const cleared = await setHeadline(USER_A, v1, null);
    const v1After = await db.orm.public.Asset.where({ id: v1 }).first();
    report(
      cleared && v1After?.headline === null && v1After.publicId === v1Before?.publicId && v1After.version === v1Before?.version,
      "    Clearing it sets null, and the image's pixels (public id, version) stay as they were",
      `cleared ${cleared}, now ${v1After?.headline}`,
    );
    let tooLong = "no error";
    try {
      await setHeadline(USER_A, v1, "x".repeat(81));
    } catch (error) {
      let state: unknown = null;
      for (let e: unknown = error; e && typeof e === "object" && !state; e = (e as { cause?: unknown }).cause) state = (e as { sqlState?: unknown }).sqlState;
      tooLong = typeof state === "string" ? state : String(error).slice(0, 120);
    }
    report(tooLong === "23514", "    81 characters written past the action are refused by asset_headline_length", tooLong);
  } finally {
    console.log(`\nCleaning up: ${await cleanUp()} user row(s) deleted`);
    await db.close();
  }

  // 10. The version strip's line (pure): from V1 to the selected version, then forward along the newest child.
  const a = (id: string, parentId: string | null) => ({ id, parentId });
  // Variation P1 → V2 → V3 → V4, a branch V2 → V3' made last, and a second variation Q1 → Q2. The upload is "up".
  const done = [a("P1", "up"), a("Q1", "up"), a("P2", "P1"), a("P3", "P2"), a("Q2", "Q1"), a("P4", "P3"), a("P3b", "P2")];
  const ids = (selected: string) => versionLine(done, selected).join(" ");
  const cases: [string, string][] = [
    ["P1", "P1 P2 P3b"],
    ["P2", "P1 P2 P3b"],
    ["P3", "P1 P2 P3 P4"],
    ["P4", "P1 P2 P3 P4"],
    ["P3b", "P1 P2 P3b"],
    ["Q1", "Q1 Q2"],
    ["missing", ""],
  ];
  for (const [selected, expected] of cases) {
    const got = ids(selected);
    report(got === expected, `10. Line for ${selected}`, got || "(none)");
  }

  console.log(failures ? `\n✗ ${failures} check(s) failed.` : "\n✓ Every check passed.");
  process.exitCode = failures ? 1 : 0;
}

main().catch(async (error) => {
  console.error(error);
  process.exitCode = 1;
  await db.close().catch(() => {});
});
