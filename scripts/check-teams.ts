/*
 * npm run check:teams
 *
 * Proves on the real database that a workspace is the only key to its chats (plan 09):
 * teammates see and continue a team's chats, every row records who acted, and chats from
 * any other workspace are not found. The database itself refuses a row whose workspace
 * differs from its chat's.
 *
 * No AI runs. Jobs are failed straight through the runner's compare and set steps, and
 * one teammate's job is run for real against a Cloudinary asset id that doesn't exist, so
 * its start is refused (422) after it saved its brief. Costs: 1 refused start.
 *
 * It uses three made-up users (user_check_teams_a, _b, _c) and one made-up team
 * (org_check_teams_1, members A and B). Clerk isn't asked: the session's orgId is what
 * lib/auth.ts turns into the workspace, so an Actor here is exactly what a member's
 * session gives. Their workspaces and user rows are deleted before and after.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { createChatWithUpload } from "../lib/data/chats";
import { finishRead, startRead } from "../lib/data/product-reads";
import { getChat, getDownloadUrl, getMessageStatus, getUsage, listChats } from "../lib/data/studio";
import { queuePrompt, queueRetry } from "../lib/jobs/queue";
import { failJob, runJob } from "../lib/jobs/run";
import { db } from "../prisma/db";

const USER_A = "user_check_teams_a";
const USER_B = "user_check_teams_b";
const USER_C = "user_check_teams_c";
const TEAM = "org_check_teams_1";

/** What each person's session gives in each workspace. */
/** Checks run with room to spare: credits are proven by npm run check:credits (plan 12). */
const roomy = { limit: 1000, historyCutoff: null };
/** The chat a createChatWithUpload call made (or found), or a thrown error. */
function created<T extends { kind: string }>(result: T): Extract<T, { kind: "created" }> {
  if (result.kind !== "created") throw new Error(`expected a chat, got ${result.kind}`);
  return result as Extract<T, { kind: "created" }>;
}
const personal = (userId: string) => ({ userId, workspaceId: userId, allowance: roomy });
const inTeam = (userId: string) => ({ userId, workspaceId: TEAM, allowance: roomy });

let failures = 0;
function report(ok: boolean, name: string, detail: string) {
  if (!ok) failures++;
  console.log(`${ok ? "✅" : "❌"} ${name}\n     ${detail}`);
}

/** Workspaces first (cascading to every chat in them), then the people (and their reads). */
async function cleanUp() {
  const workspaces = await db.orm.public.Workspace.where((w) => w.id.in([TEAM, USER_A, USER_B, USER_C])).deleteAndCount();
  const users = await db.orm.public.User.where((u) => u.id.in([USER_A, USER_B, USER_C])).deleteAndCount();
  return `${workspaces} workspace(s), ${users} user(s)`;
}

/** A photo Cloudinary has never heard of, uploaded by `userId` (uploads stay in the uploader's folder). */
function chatInput(userId: string, title: string) {
  return {
    upload: {
      publicId: `checks/teams-${userId}-${randomUUID()}`,
      cloudinaryAssetId: randomUUID().replace(/-/g, ""),
      version: 1,
      width: 10,
      height: 10,
      format: "png" as const,
      bytes: 100,
    },
    title,
    originalFilename: null,
    prompt: "A bottle on a beach",
    idempotencyKey: randomUUID(),
  };
}

/** queued → running → failed, through the runner's own compare and set steps. No network. */
async function failQueued(workspaceId: string, generationIds: string[]) {
  for (const id of generationIds) {
    await db.orm.public.Generation.where({ id, workspaceId, status: "queued" }).updateAndCount({ status: "running", startedAt: new Date() });
    await failJob(workspaceId, id, "provider_refused", "check:teams");
  }
}

/** The SQL state of an error, walking its causes. */
async function sqlStateOf(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run();
    return null;
  } catch (error) {
    for (let e: unknown = error; e && typeof e === "object"; e = (e as { cause?: unknown }).cause) {
      const state = (e as { sqlState?: unknown }).sqlState;
      if (typeof state === "string") return state;
    }
    throw error;
  }
}

async function main() {
  console.log(`Cleaning up any earlier run: ${await cleanUp()}\n`);
  try {
    // Setup: A has a Personal chat, and makes a team chat with the team open. A's photo has a ready read.
    const teamInput = chatInput(USER_A, "Team chat");
    const readId = (await startRead(USER_A, teamInput.upload.publicId))!;
    await finishRead(USER_A, readId, { product: "green glass bottle", category: "beverage", colors: ["green"], materials: ["glass"] });
    const own = created(await createChatWithUpload(personal(USER_A), chatInput(USER_A, "A's own chat")));
    const team = created(await createChatWithUpload(inTeam(USER_A), teamInput));
    await failQueued(USER_A, own.generationIds);
    await failQueued(TEAM, team.generationIds);
    const workspaceRows = await db.orm.public.Workspace.where((w) => w.id.in([TEAM, USER_A])).all();
    const teamChatRow = await db.orm.public.Chat.where({ id: team.chatId }).first();
    report(
      workspaceRows.find((w) => w.id === TEAM)?.kind === "team" &&
        workspaceRows.find((w) => w.id === USER_A)?.kind === "personal" &&
        teamChatRow?.workspaceId === TEAM &&
        teamChatRow.userId === USER_A,
      "1. A chat made with the team open is the team's, and records its creator",
      `workspaces ${workspaceRows.map((w) => `${w.id}=${w.kind}`).join(", ")}; chat in ${teamChatRow?.workspaceId}, by ${teamChatRow?.userId}`,
    );

    // 2. B, a member, sees it in the team, opens it and polls it.
    const bList = await listChats(TEAM, null, { userId: USER_B, isTeam: true, isAdmin: false });
    const opened = await getChat(TEAM, team.chatId);
    const bChat = opened === "too_old" ? null : opened;
    const firstMessage = bChat?.messages[0];
    const bPoll = firstMessage ? await getMessageStatus(TEAM, firstMessage.id) : null;
    report(
      bList.some((c) => c.id === team.chatId) && !bList.some((c) => c.id === own.chatId) && !!bChat && !!bPoll,
      "2. A teammate lists, opens and polls the team's chat, and never sees A's Personal chat there",
      `${bList.length} chat(s) in the team list; open: ${!!bChat}; poll: ${bPoll?.generations.map((g) => g.status).join("/")}`,
    );

    // 3. B continues it: the prompt is B's, in the team's workspace.
    const bPrompt = await queuePrompt(inTeam(USER_B), { chatId: team.chatId, prompt: "Now on snow", idempotencyKey: randomUUID() });
    const bMessage = bPrompt.kind === "queued" ? await db.orm.public.Message.where({ id: bPrompt.messageId }).first() : null;
    const bJobs = bPrompt.kind === "queued" ? await db.orm.public.Generation.where((g) => g.id.in(bPrompt.generationIds)).all() : [];
    report(
      bPrompt.kind === "queued" && bMessage?.userId === USER_B && bMessage.workspaceId === TEAM && bJobs.every((j) => j.userId === USER_B && j.workspaceId === TEAM),
      "3. A teammate's prompt in a team chat queues, and its message and jobs record them as the sender",
      `${bPrompt.kind}; message by ${bMessage?.userId} in ${bMessage?.workspaceId}; ${bJobs.length} job(s) by ${[...new Set(bJobs.map((j) => j.userId))].join(",")}`,
    );

    // 4. B's job runs for the team: its brief has the product read A's upload made. Cloudinary refuses the start.
    const [b1, b2] = bPrompt.kind === "queued" ? (bPrompt.generationIds as [string, string]) : ["", ""];
    const wrongRunner = await runJob(USER_B, b1); // B's Personal can't claim the team's job.
    await runJob(TEAM, b1);
    const b1Row = await db.orm.public.Generation.where({ id: b1 }).first();
    report(
      wrongRunner === "skipped" && b1Row?.status === "failed" && !!b1Row.providerPrompt?.includes("It is a green glass bottle"),
      "4. A teammate's job runs in the team, finds the uploader's product read, and can't be claimed from Personal",
      `from B's Personal: ${wrongRunner}; in the team: ${b1Row?.status} ${b1Row?.errorCode}, facts in brief: ${!!b1Row?.providerPrompt?.includes("It is a green glass bottle")}`,
    );
    await failQueued(TEAM, [b2]);

    // 5. B retries a failed job of A's: the retry is B's.
    const retry = await queueRetry(inTeam(USER_B), { generationId: team.generationIds[0]!, idempotencyKey: randomUUID() });
    const retryRow = retry.kind === "queued" ? await db.orm.public.Generation.where({ id: retry.generationId }).first() : null;
    report(
      retry.kind === "queued" && retryRow?.userId === USER_B && retryRow.workspaceId === TEAM && retryRow.retryOfId === team.generationIds[0],
      "5. A teammate retries someone else's failed job, and the retry records them",
      `${retry.kind}; retry by ${retryRow?.userId} in ${retryRow?.workspaceId}`,
    );
    if (retry.kind === "queued") await failQueued(TEAM, [retry.generationId]);

    // 6. Not found from anywhere else: A's Personal chat inside the team, the team's chat from Personal, and C entirely.
    const teamUpload = await db.orm.public.Asset.where({ chatId: team.chatId, kind: "upload" }).first();
    const lookups = {
      "A's Personal chat, in the team": await getChat(TEAM, own.chatId),
      "A's Personal chat, in B's Personal": await getChat(USER_B, own.chatId),
      "team chat, in A's Personal": await getChat(USER_A, team.chatId),
      "team chat, in C's Personal": await getChat(USER_C, team.chatId),
      "team poll, in A's Personal": firstMessage ? await getMessageStatus(USER_A, firstMessage.id) : "no message",
      "team download, in C's Personal": teamUpload ? await getDownloadUrl(USER_C, teamUpload.id, "4:5") : "no upload",
    };
    const cPrompt = await queuePrompt(personal(USER_C), { chatId: team.chatId, prompt: "mine", idempotencyKey: randomUUID() });
    const aFromPersonal = await queuePrompt(personal(USER_A), { chatId: team.chatId, prompt: "from Personal", idempotencyKey: randomUUID() });
    const cRetry = await queueRetry(personal(USER_C), { generationId: team.generationIds[1]!, idempotencyKey: randomUUID() });
    const leaked = Object.entries(lookups).filter(([, found]) => found !== null);
    report(
      leaked.length === 0 && cPrompt.kind === "not_found" && aFromPersonal.kind === "not_found" && cRetry.kind === "not_found",
      "6. Chats, polls, downloads, prompts and retries from any other workspace are not found",
      `${Object.keys(lookups).length - leaked.length}/${Object.keys(lookups).length} reads null${leaked.length ? ` (leaked: ${leaked.map(([k]) => k).join("; ")})` : ""}; C prompt ${cPrompt.kind}, A from Personal ${aFromPersonal.kind}, C retry ${cRetry.kind}`,
    );

    // 7. The database refuses a message whose workspace differs from its chat's (the composite key).
    const crossState = await sqlStateOf(() =>
      db.orm.public.Message.create({
        workspaceId: USER_A,
        userId: USER_A,
        chatId: team.chatId,
        kind: "generate",
        prompt: null,
        sourceAssetId: teamUpload!.id,
        variationCount: 1,
        idempotencyKey: randomUUID(),
      }),
    );
    const kindState = await sqlStateOf(() => db.orm.public.Workspace.create({ id: "user_check_teams_fake", kind: "team" }));
    report(
      crossState === "23503" && kindState === "23514",
      "7. The database refuses a row in another workspace than its chat (23503), and a team id that isn't an org id (23514)",
      `cross workspace: ${crossState}; user id as a team: ${kindState}`,
    );

    // 8. The same press repeats; two teammates pressing at once in one idle chat leave one queued prompt.
    const key = randomUUID();
    const raced = await Promise.all([
      queuePrompt(inTeam(USER_A), { chatId: team.chatId, prompt: "A's idea", idempotencyKey: key }),
      queuePrompt(inTeam(USER_B), { chatId: team.chatId, prompt: "B's idea", idempotencyKey: randomUUID() }),
    ]);
    const again = await queuePrompt(inTeam(USER_A), { chatId: team.chatId, prompt: "A's idea", idempotencyKey: key });
    const inFlight = await db.orm.public.Generation.where({ workspaceId: TEAM }).where((g) => g.status.in(["queued", "running"])).all();
    const kinds = raced.map((r) => r.kind).sort().join(",");
    const winner = raced.find((r) => r.kind === "queued");
    report(
      kinds === "busy,queued" && inFlight.length === 2 && (again.kind === "repeat" || (again.kind === "busy" && raced[0]!.kind === "busy")),
      "8. Two teammates pressing at once in one chat queue one prompt, and a repeat press repeats",
      `${raced.map((r) => r.kind).join(", ")}; ${inFlight.length} job(s) in flight; A's same key again: ${again.kind}`,
    );
    if (winner?.kind === "queued") await failQueued(TEAM, winner.generationIds);

    // 9. Credits are per workspace (plan 12 charges them): each pool's count is its own ledger's, B's Personal has none.
    const ledger = async (workspaceId: string) =>
      (await db.orm.public.CreditEntry.where({ workspaceId }).all()).filter((e) => e.reason === "charge" || e.reason === "refund").reduce((sum, e) => sum + e.delta, 0);
    const plan = { plan: "pro", monthlyGenerations: 200, maxVariations: 4, canBuy: null } as const;
    const [teamUsage, aUsage, bUsage] = await Promise.all([getUsage(TEAM, plan), getUsage(USER_A, plan), getUsage(USER_B, plan)]);
    const [teamLedger, aLedger] = await Promise.all([ledger(TEAM), ledger(USER_A)]);
    // Team jobs were charged to the team: every charge for a job in the team chat is in the team's ledger.
    const teamJobs = (await db.orm.public.Generation.where({ workspaceId: TEAM }).all()).map((g) => g.id);
    const teamJobCharges = await db.orm.public.CreditEntry.where((e) => e.generationId.in(teamJobs)).all();
    report(
      teamUsage.used === teamLedger && aUsage.used === aLedger && bUsage.used === 0 &&
        teamJobCharges.length > 0 && teamJobCharges.every((e) => e.workspaceId === TEAM),
      "9. Each workspace counts its own generations",
      `team ${teamUsage.used} (ledger ${teamLedger}), A's Personal ${aUsage.used} (ledger ${aLedger}), B's Personal ${bUsage.used}; ` +
        `${teamJobCharges.length} ledger entries for team jobs, all in the team's pool`,
    );
  } finally {
    console.log(`\nCleaning up: ${await cleanUp()} deleted`);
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
