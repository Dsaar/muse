/*
 * npm run check:deletion
 *
 * Proves deleting a chat and deleting an account (plan 13) on the real database, the real
 * Cloudinary account and real Clerk test users. No AI runs: results are the fixture photo
 * uploaded to where a real result lives (generations/<id>), and jobs move through the
 * runner's own compare and set steps.
 *
 * Chats use made-up workspaces (user_check_deletion_a, _b and org_check_deletion_1), as
 * check:teams does: a session's ids are exactly what these Actors carry.
 *
 * The account part uses two real +clerk_test users and a real Clerk team, so the only
 * admin check and the Clerk deletion run for real. It stops the deletion after each step
 * in turn, as if the server died there, and runs it again: the end state must not change.
 *
 * Costs: about 8 fixture uploads, 20 Admin API reads, 2 Clerk users and 1 Clerk team, all
 * deleted at the end. 0 generations.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { deleteAccount } from "../lib/account/delete-account";
import { findAs, resultPublicId } from "../lib/cloudinary/generation";
import { unixSeconds, uploadApiPost } from "../lib/cloudinary/http";
import { destroyImage, findUpload, uploadFolder, uploadPublicId } from "../lib/cloudinary/uploads";
import { createChatWithUpload } from "../lib/data/chats";
import { isAccountClosing, purgeChat, softDeleteChat, type Deleter } from "../lib/data/deletion";
import { AccountClosingError } from "../lib/data/identity";
import { finishRead, startRead } from "../lib/data/product-reads";
import { auditCredits } from "../lib/jobs/audit";
import { queuePrompt, type Payer } from "../lib/jobs/queue";
import { failJob, finishJob } from "../lib/jobs/run";
import { db } from "../prisma/db";

const USER_A = "user_check_deletion_a";
const USER_B = "user_check_deletion_b";
const TEAM = "org_check_deletion_1";
const FAKE_IDS = [USER_A, USER_B, TEAM];

/** Checks run with room to spare: credits are proven by npm run check:credits. */
const roomy = { limit: 1000, historyCutoff: null };
const payer = (userId: string, workspaceId = userId): Payer => ({ userId, workspaceId, allowance: roomy });
const deleter = (userId: string, workspaceId: string, isAdmin = false): Deleter => ({ userId, workspaceId, isTeam: workspaceId !== userId, isAdmin });

let failures = 0;
function report(ok: boolean, name: string, detail: string) {
  if (!ok) failures++;
  console.log(`${ok ? "✅" : "❌"} ${name}\n     ${detail}`);
}

// ---------- Cloudinary ----------

const fixture = readFile("scripts/fixtures/product.png");
/** Every image this run made, destroyed at the end whatever happens. */
const made: Array<{ publicId: string; type: "authenticated" | "upload" }> = [];

async function uploadFixture(publicId: string, type: "authenticated" | "upload", folder: string) {
  const answer = await uploadApiPost(
    "/image/upload",
    { asset_folder: folder, overwrite: "false", public_id: publicId, timestamp: unixSeconds(), type },
    new Blob([await fixture], { type: "image/png" }),
    "product.png",
  );
  if (answer.status !== 200) throw new Error(`Fixture upload to ${publicId} failed: HTTP ${answer.status}`);
  made.push({ publicId, type });
}

/** A product photo in the user's folder, as the browser would upload it, checked like Generate checks it. */
async function uploadPhoto(userId: string) {
  const uploadId = randomUUID();
  await uploadFixture(uploadPublicId(userId, uploadId), "authenticated", uploadFolder(userId));
  const found = await findUpload(userId, uploadId);
  if (!found.found) throw new Error("The fixture photo wasn't found after upload.");
  return found.upload;
}

/** True while Cloudinary still has the image (Admin API, not the CDN, which caches 404s by path). */
async function exists(publicId: string, type: "authenticated" | "upload" = "authenticated") {
  return (await findAs(type, publicId)).found;
}

// ---------- Database ----------

/** A photo Cloudinary has never heard of, for chats that are never purged. */
function fakeUpload(userId: string) {
  return {
    publicId: `checks/deletion-${userId}-${randomUUID()}`,
    cloudinaryAssetId: randomUUID().replace(/-/g, ""),
    version: 1,
    width: 10,
    height: 10,
    format: "png" as const,
    bytes: 100,
  };
}

function chatInput(upload: ReturnType<typeof fakeUpload>, title: string) {
  return { upload, title, originalFilename: null, prompt: "A bottle on a beach", idempotencyKey: randomUUID() };
}

function created<T extends { kind: string }>(result: T): Extract<T, { kind: "created" }> {
  if (result.kind !== "created") throw new Error(`expected a chat, got ${result.kind}`);
  return result as Extract<T, { kind: "created" }>;
}

async function toRunning(workspaceId: string, id: string) {
  await db.orm.public.Generation.where({ id, workspaceId, status: "queued" }).updateAndCount({ status: "running", startedAt: new Date() });
}

async function failQueued(workspaceId: string, ids: string[]) {
  for (const id of ids) {
    await toRunning(workspaceId, id);
    await failJob(workspaceId, id, "provider_refused", "check:deletion");
  }
}

/** One job succeeds with the fixture saved at generations/<id>, like a real result. */
async function succeedWithFixture(workspaceId: string, id: string) {
  await toRunning(workspaceId, id);
  await uploadFixture(resultPublicId(id), "authenticated", "generations");
  await finishJob(workspaceId, id, () => findAs("authenticated", resultPublicId(id)));
}

/** The error a call threw, or null. */
async function thrown(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
    return null;
  } catch (error) {
    return error;
  }
}

async function auditOf(workspaces: string[]) {
  return (await auditCredits()).filter((problem) => workspaces.includes(problem.workspaceId));
}

async function cleanUpFake() {
  const workspaces = await db.orm.public.Workspace.where((w) => w.id.in(FAKE_IDS)).deleteAndCount();
  const users = await db.orm.public.User.where((u) => u.id.in([USER_A, USER_B])).deleteAndCount();
  return `${workspaces} workspace(s), ${users} user(s)`;
}

// ---------- Clerk ----------

async function clerk(method: string, path: string, body?: unknown) {
  const response = await fetch(`https://api.clerk.com/v1${path}`, {
    method,
    headers: { Authorization: `Bearer ${process.env["CLERK_SECRET_KEY"]}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  return { status: response.status, body: (await response.json().catch(() => null)) as Record<string, unknown> | null };
}

async function clerkUser(name: string): Promise<string> {
  const stamp = Date.now();
  const answer = await clerk("POST", "/users", {
    email_address: [`check-deletion-${name}-${stamp}+clerk_test@example.com`],
    password: `Check-${stamp}-${randomUUID()}`,
    first_name: `Check${name}`,
  });
  if (answer.status !== 200 || typeof answer.body?.["id"] !== "string") throw new Error(`Clerk refused the test user: ${answer.status}`);
  return answer.body["id"];
}

// ---------- The checks ----------

async function chatChecks() {
  console.log("Chats\n");

  // A's Personal chat with a real photo, one saved result, one failed job with a public leftover.
  const photo = await uploadPhoto(USER_A);
  const readId = (await startRead(USER_A, photo.publicId))!;
  await finishRead(USER_A, readId, { product: "green glass bottle", category: "beverage", colors: ["green"], materials: ["glass"] });
  const chat = created(await createChatWithUpload(payer(USER_A), { ...chatInput(fakeUpload(USER_A), "Delete me"), upload: photo }));
  const [kept, failed] = chat.generationIds as [string, string];
  await succeedWithFixture(USER_A, kept);
  await failQueued(USER_A, [failed]);
  await uploadFixture(resultPublicId(failed), "upload", "generations");

  // 1. Another workspace can't see it: not found, the same as missing.
  const fromB = await softDeleteChat(deleter(USER_B, USER_B), chat.chatId);
  const fromTeam = await softDeleteChat(deleter(USER_A, TEAM, true), chat.chatId);
  report(fromB === "not_found" && fromTeam === "not_found", "1. Another workspace's delete is not found", `B's Personal: ${fromB}, A in a team: ${fromTeam}`);

  // 2. In a team: a teammate who neither started it nor is an admin is refused; an admin and the creator may.
  const t1 = created(await createChatWithUpload(payer(USER_A, TEAM), chatInput(fakeUpload(USER_A), "Team chat by A")));
  const t2 = created(await createChatWithUpload(payer(USER_B, TEAM), chatInput(fakeUpload(USER_B), "Team chat by B")));
  await failQueued(TEAM, [...t1.generationIds, ...t2.generationIds]);
  const member = await softDeleteChat(deleter(USER_B, TEAM), t1.chatId);
  const admin = await softDeleteChat(deleter(USER_B, TEAM, true), t1.chatId);
  const creator = await softDeleteChat(deleter(USER_B, TEAM), t2.chatId);
  report(
    member === "not_allowed" && admin === "deleted" && creator === "deleted",
    "2. A team chat: a plain teammate is refused, an admin and the creator may delete",
    `member ${member}, admin ${admin}, creator ${creator}`,
  );

  // 3. The owner deletes; a repeat finds nothing; the chat is a 404 at once.
  const first = await softDeleteChat(deleter(USER_A, USER_A), chat.chatId);
  const again = await softDeleteChat(deleter(USER_A, USER_A), chat.chatId);
  const press = await queuePrompt(payer(USER_A), { chatId: chat.chatId, prompt: null, variations: 2, idempotencyKey: randomUUID() });
  report(first === "deleted" && again === "not_found" && press.kind === "not_found", "3. Deleted once, a repeat is harmless, and presses find it gone", `first ${first}, again ${again}, press ${press.kind}`);

  // 4. A press racing the delete either queues first (and the purge waits for it) or finds the chat gone.
  const outcomes: string[] = [];
  let consistent = true;
  for (let round = 0; round < 5; round++) {
    const race = created(await createChatWithUpload(payer(USER_A), chatInput(fakeUpload(USER_A), `Race ${round}`)));
    await failQueued(USER_A, race.generationIds);
    const [pressed, removed] = await Promise.all([
      queuePrompt(payer(USER_A), { chatId: race.chatId, prompt: null, variations: 2, idempotencyKey: randomUUID() }),
      softDeleteChat(deleter(USER_A, USER_A), race.chatId),
    ]);
    const purge = await purgeChat(USER_A, race.chatId);
    outcomes.push(`${pressed.kind}/${removed}/${purge}`);
    if (removed !== "deleted") consistent = false;
    if (pressed.kind === "queued" && purge !== "waiting") consistent = false;
    if (pressed.kind !== "queued" && pressed.kind !== "not_found") consistent = false;
    if (pressed.kind === "queued") await failQueued(USER_A, pressed.generationIds);
  }
  report(consistent, "4. A press racing the delete queues first (the purge waits) or finds it gone", outcomes.join(", "));

  // 5. The purge waits while a job runs, then removes images first and rows after.
  const busy = created(await createChatWithUpload(payer(USER_A), chatInput(fakeUpload(USER_A), "Busy")));
  await softDeleteChat(deleter(USER_A, USER_A), busy.chatId);
  const waiting = await purgeChat(USER_A, busy.chatId);
  await failQueued(USER_A, busy.generationIds);
  const thenPurged = await purgeChat(USER_A, busy.chatId);
  report(waiting === "waiting" && thenPurged === "purged", "5. The purge waits for a running job, then goes ahead", `while running: ${waiting}, after: ${thenPurged}`);

  // 6. A's real chat: every image gone from Cloudinary, every row gone, the ledger kept.
  const charges = await db.orm.public.CreditEntry.where((c) => c.generationId.in(chat.generationIds)).all();
  const purged = await purgeChat(USER_A, chat.chatId);
  const imagesLeft = [await exists(photo.publicId), await exists(resultPublicId(kept)), await exists(resultPublicId(failed), "upload")];
  const rowsLeft = {
    chat: await db.orm.public.Chat.where({ id: chat.chatId }).first(),
    jobs: await db.orm.public.Generation.where((g) => g.id.in(chat.generationIds)).all(),
    assets: await db.orm.public.Asset.where({ chatId: chat.chatId }).all(),
    read: await db.orm.public.ProductRead.where({ publicId: photo.publicId }).first(),
  };
  const ledger = await db.orm.public.CreditEntry.where((c) => c.id.in(charges.map((e) => e.id))).all();
  report(
    purged === "purged" && imagesLeft.every((left) => !left),
    "6. The purge destroys the photo, the saved result and the public leftover",
    `purge ${purged}; still in Cloudinary: photo ${imagesLeft[0]}, result ${imagesLeft[1]}, leftover ${imagesLeft[2]}`,
  );
  report(
    !rowsLeft.chat && rowsLeft.jobs.length === 0 && rowsLeft.assets.length === 0 && !rowsLeft.read,
    "   ...then its chat, jobs, assets and the photo's product read",
    `chat ${Boolean(rowsLeft.chat)}, jobs ${rowsLeft.jobs.length}, assets ${rowsLeft.assets.length}, read ${Boolean(rowsLeft.read)}`,
  );
  report(
    charges.length > 0 && ledger.length === charges.length && ledger.every((entry) => entry.generationId === null),
    "   ...and the ledger keeps its entries with the job link cleared",
    `${ledger.length} of ${charges.length} entries kept, links cleared: ${ledger.every((entry) => entry.generationId === null)}`,
  );
  const again2 = await purgeChat(USER_A, chat.chatId);
  const problems = await auditOf(FAKE_IDS);
  report(again2 === "gone" && problems.length === 0, "7. Purging again is harmless, and the credit audit is clean", `again: ${again2}; ${problems.length} problem(s) ${problems.map((p) => p.what).join("; ")}`);
}

async function accountChecks() {
  console.log("\nAccount\n");
  const u = await clerkUser("u");
  const v = await clerkUser("v");
  const team = await clerk("POST", "/organizations", { name: `Check deletion ${Date.now()}`, created_by: u });
  const teamId = team.body?.["id"];
  const teamName = team.body?.["name"];
  if (team.status !== 200 || typeof teamId !== "string") throw new Error(`Clerk refused the test team: ${team.status}`);
  await clerk("POST", `/organizations/${teamId}/memberships`, { user_id: v, role: "org:member" });

  try {
    // U: a Personal chat with a saved result, a photo that never became a chat (with a read),
    // and a team chat whose photo stays in U's folder. V: a team chat of their own.
    const personalPhoto = await uploadPhoto(u);
    const personal = created(await createChatWithUpload(payer(u), { ...chatInput(fakeUpload(u), "U's own"), upload: personalPhoto }));
    const [personalResult, personalFailed] = personal.generationIds as [string, string];
    await succeedWithFixture(u, personalResult);
    await failQueued(u, [personalFailed]);
    const leftover = await uploadPhoto(u);
    const leftoverRead = (await startRead(u, leftover.publicId))!;
    await finishRead(u, leftoverRead, { product: "red mug", category: "kitchen", colors: ["red"], materials: ["ceramic"] });
    const teamPhoto = await uploadPhoto(u);
    const teamRead = (await startRead(u, teamPhoto.publicId))!;
    await finishRead(u, teamRead, { product: "blue bottle", category: "beverage", colors: ["blue"], materials: ["glass"] });
    const teamChat = created(await createChatWithUpload(payer(u, teamId), { ...chatInput(fakeUpload(u), "U's team chat"), upload: teamPhoto }));
    await failQueued(teamId, teamChat.generationIds);
    const vChat = created(await createChatWithUpload(payer(v, teamId), chatInput(fakeUpload(v), "V's team chat")));
    await failQueued(teamId, vChat.generationIds);

    // 8. The only admin of a team is refused before anything is touched.
    const refused = await deleteAccount(u);
    const untouched = (await db.orm.public.User.where({ id: u }).first())?.deletedAt === null && Boolean(await db.orm.public.Chat.where({ id: personal.chatId }).where((c) => c.deletedAt.isNull()).first());
    report(
      refused.kind === "sole_admin" && !refused.dataDeleted && refused.teams.includes(String(teamName)) && untouched,
      "8. A team's only admin is refused, and nothing is touched",
      `${refused.kind}${refused.kind === "sole_admin" ? ` (${refused.teams.join(", ")})` : ""}, untouched ${untouched}`,
    );
    await clerk("PATCH", `/organizations/${teamId}/memberships/${v}`, { role: "org:admin" });

    // 9. A Personal job in flight: the account is marked, nothing new starts, and the answer is "finishing".
    const second = created(await createChatWithUpload(payer(u), { ...chatInput(fakeUpload(u), "Still running") }));
    const finishing = await deleteAccount(u);
    const teamPress = await thrown(() => queuePrompt(payer(u, teamId), { chatId: teamChat.chatId, prompt: null, variations: 2, idempotencyKey: randomUUID() }));
    const newChat = await thrown(() => createChatWithUpload(payer(u), chatInput(fakeUpload(u), "Too late")));
    const personalPress = await queuePrompt(payer(u), { chatId: personal.chatId, prompt: null, variations: 2, idempotencyKey: randomUUID() });
    const closing = await isAccountClosing(u);
    report(finishing.kind === "finishing", "9. With a Personal job running, deletion waits", finishing.kind);
    report(
      teamPress instanceof AccountClosingError && newChat instanceof AccountClosingError && personalPress.kind === "not_found" && closing,
      "   ...and once marked, presses, new chats and uploads are refused",
      `team press ${teamPress instanceof AccountClosingError ? "refused" : String(teamPress)}, new chat ${newChat instanceof AccountClosingError ? "refused" : String(newChat)}, Personal press ${personalPress.kind}, upload guard ${closing}`,
    );
    await failQueued(u, second.generationIds);

    // 10. Crash after each step in turn, then run again: the same end state every time.
    const stops: string[] = [];
    for (const stopAfter of ["mark", "images", "rows"] as const) {
      const error = await thrown(() => deleteAccount(u, { stopAfter }));
      stops.push(`${stopAfter}: ${error instanceof Error ? error.message : "no stop"}`);
      if (stopAfter === "mark") {
        // A crash in the middle of the destroys: half of them already done.
        await destroyImage(personalPhoto.publicId, "authenticated");
      }
      if (stopAfter === "images") {
        const rowsStillThere = Boolean(await db.orm.public.Workspace.where({ id: u }).first());
        const imagesGone = !(await exists(resultPublicId(personalResult))) && !(await exists(leftover.publicId));
        stops.push(`(images gone ${imagesGone}, Personal rows still there ${rowsStillThere})`);
      }
    }
    const stillInClerk = (await clerk("GET", `/users/${u}`)).status;
    const done = await deleteAccount(u);
    report(
      stops.every((s) => !s.includes("no stop")) && stops.includes("(images gone true, Personal rows still there true)") && stillInClerk === 200 && done.kind === "deleted",
      "10. Stopped after each step, then run again, it finishes, with Clerk last",
      `${stops.join("; ")}; Clerk before the last run ${stillInClerk}; last run ${done.kind}`,
    );

    // 11. What's gone and what stays.
    const clerkAfter = (await clerk("GET", `/users/${u}`)).status;
    const personalRows = {
      workspace: await db.orm.public.Workspace.where({ id: u }).first(),
      chats: await db.orm.public.Chat.where({ workspaceId: u }).all(),
      usage: await db.orm.public.Usage.where({ workspaceId: u }).all(),
      ledger: await db.orm.public.CreditEntry.where({ workspaceId: u }).all(),
    };
    const tombstone = await db.orm.public.User.where({ id: u }).first();
    report(
      clerkAfter === 404 && !personalRows.workspace && personalRows.chats.length + personalRows.usage.length + personalRows.ledger.length === 0 && Boolean(tombstone?.deletedAt),
      "11. Clerk forgets them; the Personal workspace, chats, usage and ledger are gone; a bare tombstone stays",
      `Clerk ${clerkAfter}, workspace ${Boolean(personalRows.workspace)}, chats ${personalRows.chats.length}, usage ${personalRows.usage.length}, ledger ${personalRows.ledger.length}, tombstone deletedAt ${Boolean(tombstone?.deletedAt)}`,
    );
    const teamChatRow = await db.orm.public.Chat.where({ id: teamChat.chatId }).where((c) => c.deletedAt.isNull()).first();
    const teamMessages = await db.orm.public.Message.where({ chatId: teamChat.chatId, userId: u }).all();
    const teamPhotoThere = await exists(teamPhoto.publicId);
    const teamReadThere = Boolean(await db.orm.public.ProductRead.where({ publicId: teamPhoto.publicId }).first());
    const leftoverThere = await exists(leftover.publicId);
    const leftoverReadThere = Boolean(await db.orm.public.ProductRead.where({ publicId: leftover.publicId }).first());
    report(
      Boolean(teamChatRow) && teamMessages.length > 0 && teamPhotoThere && teamReadThere,
      "12. Their team chat stays with the team, with its photo in Cloudinary and its product read",
      `chat ${Boolean(teamChatRow)}, their messages ${teamMessages.length}, photo ${teamPhotoThere}, read ${teamReadThere}`,
    );
    report(!leftoverThere && !leftoverReadThere, "13. A photo that never became a chat is destroyed, with its read", `photo ${leftoverThere}, read ${leftoverReadThere}`);
    const problems = await auditOf([u, teamId]);
    report(problems.length === 0, "14. The credit audit is clean", `${problems.length} problem(s) ${problems.map((p) => p.what).join("; ")}`);
  } finally {
    await clerk("DELETE", `/organizations/${teamId}`);
    await clerk("DELETE", `/users/${v}`);
    await clerk("DELETE", `/users/${u}`);
    const workspaces = await db.orm.public.Workspace.where((w) => w.id.in([teamId, u, v])).deleteAndCount();
    const reads = await db.orm.public.ProductRead.where((r) => r.userId.in([u, v])).deleteAndCount();
    const users = await db.orm.public.User.where((x) => x.id.in([u, v])).deleteAndCount();
    console.log(`\nCleaning up the account part: Clerk team and users, ${workspaces} workspace(s), ${reads} read(s), ${users} user(s)`);
  }
}

async function main() {
  console.log(`Cleaning up any earlier run: ${await cleanUpFake()}\n`);
  try {
    await chatChecks();
    await accountChecks();
  } finally {
    const results = await Promise.all(made.map((image) => destroyImage(image.publicId, image.type).catch((error) => String(error))));
    const left = results.filter((r) => r !== "ok" && r !== "not found");
    console.log(`Cloudinary: ${made.length} image(s) made, all destroyed${left.length ? `, except ${left.length}: ${left.join(", ")}` : ""}`);
    console.log(`Cleaning up: ${await cleanUpFake()}`);
    await db.close();
  }
  console.log(failures === 0 ? "\n✓ Every check passed." : `\n✗ ${failures} check(s) failed.`);
  if (failures > 0) process.exitCode = 1;
}

main().catch(async (error) => {
  console.error(error);
  await db.close().catch(() => undefined);
  process.exit(1);
});
