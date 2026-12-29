/*
 * npm run check:credits
 *
 * Proves on the real database that generations can never be charged twice, refunded
 * twice or spent past the limit (plan 12), even with double clicks, retries and five
 * presses at once, and that the plan of the open workspace decides the limits.
 *
 * No AI runs and Cloudinary isn't asked. Jobs are claimed and failed through the runner's
 * own compare and set steps, and completed with a made-up image through finishJob.
 * Costs: 0.
 *
 * It uses two made-up users (user_check_credits_a, _b) and one made-up team
 * (org_check_credits_1). Their workspaces and user rows are deleted before and after.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { resultPublicId, type FindResult } from "../lib/cloudinary/generation";
import { createChatWithUpload } from "../lib/data/chats";
import { entitlementsFrom, periodStart } from "../lib/entitlements";
import { auditCredits } from "../lib/jobs/audit";
import { queueFill, queuePrompt, queueRetry, type Allowance, type Payer } from "../lib/jobs/queue";
import { failJob, finishJob } from "../lib/jobs/run";
import { db } from "../prisma/db";

const USER_A = "user_check_credits_a";
const USER_B = "user_check_credits_b";
const TEAM = "org_check_credits_1";
const WORKSPACES = [USER_A, USER_B, TEAM];

const roomy: Allowance = { limit: 1000, historyCutoff: null };
const personal = (userId: string, allowance: Allowance = roomy): Payer => ({ userId, workspaceId: userId, allowance });
const inTeam = (userId: string, allowance: Allowance): Payer => ({ userId, workspaceId: TEAM, allowance });

let failures = 0;
function report(ok: boolean, name: string, detail: string) {
  if (!ok) failures++;
  console.log(`${ok ? "✅" : "❌"} ${name}\n     ${detail}`);
}

async function cleanUp() {
  const workspaces = await db.orm.public.Workspace.where((w) => w.id.in(WORKSPACES)).deleteAndCount();
  const users = await db.orm.public.User.where((u) => u.id.in([USER_A, USER_B])).deleteAndCount();
  return `${workspaces} workspace(s), ${users} user(s)`;
}

function upload(userId: string) {
  return {
    publicId: `checks/credits-${userId}-${randomUUID()}`,
    cloudinaryAssetId: randomUUID().replace(/-/g, ""),
    version: 1,
    width: 10,
    height: 10,
    format: "png" as const,
    bytes: 100,
  };
}

/** A new chat with its first prompt's jobs queued (and charged). */
async function newChat(payer: Payer, variations = 2) {
  const made = await createChatWithUpload(payer, { upload: upload(payer.userId), title: "Credits", originalFilename: null, prompt: "A bottle", variations, idempotencyKey: randomUUID() });
  if (made.kind !== "created") throw new Error(`expected a chat, got ${made.kind}`);
  return made;
}

/** queued → running, as the runner's claim does. */
async function claim(workspaceId: string, generationId: string) {
  return db.orm.public.Generation.where({ id: generationId, workspaceId, status: "queued" }).updateAndCount({ status: "running", startedAt: new Date() });
}

/** Claims and fails jobs, so their chat is free again (and they're refunded). */
async function failAll(workspaceId: string, ids: string[]) {
  for (const id of ids) {
    await claim(workspaceId, id);
    await failJob(workspaceId, id, "provider_refused", "check:credits");
  }
}

const madeUp = (generationId: string) => async (): Promise<FindResult> => ({
  found: true,
  type: "authenticated",
  image: { publicId: resultPublicId(generationId), cloudinaryAssetId: randomUUID().replace(/-/g, ""), version: 1, width: 816, height: 1024, format: "png", bytes: 1000 },
});

async function used(workspaceId: string, period = periodStart(new Date())): Promise<number> {
  const row = await db.orm.public.Usage.where({ workspaceId, periodStart: period }).first();
  return row?.used ?? 0;
}

async function entries(workspaceId: string, reason: "charge" | "refund") {
  return db.orm.public.CreditEntry.where({ workspaceId, reason }).all();
}

async function main() {
  console.log(`Cleaning up first: ${await cleanUp()}\n`);
  try {
    // 1. The open workspace's plan decides the limits; a team counts only the team's plan.
    const now = new Date("2026-12-30T12:00:00Z");
    const has = (owned: string[]) => (p: { plan: string }) => owned.includes(p.plan);
    const free = entitlementsFrom({ orgId: null, orgRole: null, has: has([]), now });
    const pro = entitlementsFrom({ orgId: null, orgRole: null, has: has(["pro"]), now });
    const teamAdminNoPlan = entitlementsFrom({ orgId: TEAM, orgRole: "org:admin", has: has(["pro"]), now });
    const teamMemberNoPlan = entitlementsFrom({ orgId: TEAM, orgRole: "org:member", has: has([]), now });
    const team = entitlementsFrom({ orgId: TEAM, orgRole: "org:member", has: has(["org:team"]), now });
    const proInTeamPlan = entitlementsFrom({ orgId: null, orgRole: null, has: has(["org:team"]), now });
    report(
      free.plan === "free" && free.monthlyGenerations === 10 && free.maxVariations === 2 && free.canBuy === "pro" && free.historyCutoff?.toISOString() === "2026-11-30T12:00:00.000Z" &&
        pro.plan === "pro" && pro.monthlyGenerations === 200 && pro.maxVariations === 4 && pro.canBuy === null && pro.historyCutoff === null &&
        teamAdminNoPlan.plan === "none" && teamAdminNoPlan.monthlyGenerations === 0 && teamAdminNoPlan.canBuy === "team" &&
        teamMemberNoPlan.plan === "none" && teamMemberNoPlan.canBuy === null &&
        team.plan === "team" && team.monthlyGenerations === 600 && team.maxVariations === 4 && team.historyCutoff === null &&
        proInTeamPlan.plan === "free",
      "1. Entitlements come from the open workspace's plan only",
      `free ${free.monthlyGenerations}/${free.maxVariations} buys ${free.canBuy}; pro ${pro.monthlyGenerations}/${pro.maxVariations}; ` +
        `team without a plan (admin with Personal Pro) ${teamAdminNoPlan.plan} ${teamAdminNoPlan.monthlyGenerations} buys ${teamAdminNoPlan.canBuy}, member buys ${teamMemberNoPlan.canBuy}; ` +
        `team ${team.monthlyGenerations}/${team.maxVariations}; Personal with only a team plan: ${proInTeamPlan.plan}`,
    );

    // 2. A new chat charges its variations, one charge entry per job, in this period.
    const chat = await newChat(personal(USER_A), 4);
    const charges = await entries(USER_A, "charge");
    report(
      (await used(USER_A)) === 4 && charges.length === 4 && charges.every((c) => c.delta === 1 && chat.generationIds.includes(c.generationId ?? "")),
      "2. Generate charges 1 per variation, with one charge entry per job",
      `used ${await used(USER_A)}, ${charges.length} charge entries`,
    );
    await failAll(USER_A, chat.generationIds);

    // 3. A double click: the same key twice in a row and twice at once charge once.
    const key = randomUUID();
    const before3 = await used(USER_A);
    const [p1, p2] = await Promise.all([
      queuePrompt(personal(USER_A), { chatId: chat.chatId, prompt: "again", idempotencyKey: key }),
      queuePrompt(personal(USER_A), { chatId: chat.chatId, prompt: "again", idempotencyKey: key }),
    ]);
    const p3 = await queuePrompt(personal(USER_A), { chatId: chat.chatId, prompt: "again", idempotencyKey: key });
    const messages3 = await db.orm.public.Message.where({ workspaceId: USER_A, idempotencyKey: key }).all();
    report(
      [p1.kind, p2.kind].sort().join(",") === "queued,repeat" && p3.kind === "repeat" && messages3.length === 1 && (await used(USER_A)) - before3 === 2,
      "3. The same press twice at once, then again, charges once",
      `${p1.kind}, ${p2.kind}, then ${p3.kind}; ${messages3.length} message(s); used +${(await used(USER_A)) - before3}`,
    );
    const winner3 = p1.kind === "queued" ? p1 : p2.kind === "queued" ? p2 : null;
    if (winner3?.kind === "queued") await failAll(USER_A, winner3.generationIds);

    // 4. A failure refunds once, even when five runners fail the same job at once.
    const one = await queuePrompt(personal(USER_A), { chatId: chat.chatId, prompt: "fail me", idempotencyKey: randomUUID() });
    if (one.kind !== "queued") throw new Error(`expected queued, got ${one.kind}`);
    const [j1, j2] = one.generationIds as [string, string];
    await claim(USER_A, j1);
    const before4 = await used(USER_A);
    const fails = await Promise.all(Array.from({ length: 5 }, () => failJob(USER_A, j1, "provider_refused", "race")));
    const refunds4 = await db.orm.public.CreditEntry.where({ generationId: j1, reason: "refund" }).all();
    report(
      fails.filter(Boolean).length === 1 && refunds4.length === 1 && refunds4[0]?.delta === -1 && before4 - (await used(USER_A)) === 1,
      "4. Five failures of one job at once refund it once",
      `${fails.filter(Boolean).length} won, ${refunds4.length} refund entry, used −${before4 - (await used(USER_A))}`,
    );

    // 5. Retry charges 1 again (the failure gave it back); two presses make one retry and one charge.
    await failAll(USER_A, [j2]);
    const before5 = await used(USER_A);
    const retries = await Promise.all([
      queueRetry(personal(USER_A), { generationId: j1, idempotencyKey: randomUUID() }),
      queueRetry(personal(USER_A), { generationId: j1, idempotencyKey: randomUUID() }),
    ]);
    const retry = retries.find((r) => r.kind === "queued");
    const retryCharges = retry?.kind === "queued" ? await db.orm.public.CreditEntry.where({ generationId: retry.generationId, reason: "charge" }).all() : [];
    report(
      retries.map((r) => r.kind).sort().join(",") === "queued,repeat" && retryCharges.length === 1 && (await used(USER_A)) - before5 === 1,
      "5. Two Retry presses make one retry, charged once",
      `${retries.map((r) => r.kind).join(", ")}; ${retryCharges.length} charge; used +${(await used(USER_A)) - before5}`,
    );

    // 6. Make 16:9 pressed twice charges once (the second press returns the image's fill).
    if (retry?.kind !== "queued") throw new Error("no retry to complete");
    await claim(USER_A, retry.generationId);
    await finishJob(USER_A, retry.generationId, madeUp(retry.generationId));
    const version = await db.orm.public.Asset.where({ generationId: retry.generationId, workspaceId: USER_A }).first();
    if (!version) throw new Error("finishJob made no asset");
    const before6 = await used(USER_A);
    const fillPress = () => queueFill(personal(USER_A), { chatId: chat.chatId, sourceAssetId: version.id, idempotencyKey: randomUUID() });
    const fills = await Promise.all([fillPress(), fillPress()]);
    const fillAgain = await fillPress();
    report(
      fills.map((f) => f.kind).sort().join(",") === "queued,repeat" && fillAgain.kind === "repeat" && (await used(USER_A)) - before6 === 1,
      "6. Make 16:9 pressed twice at once, then again, charges once",
      `${fills.map((f) => f.kind).join(", ")}, then ${fillAgain.kind}; used +${(await used(USER_A)) - before6}`,
    );
    const fill = fills.find((f) => f.kind === "queued");
    if (fill?.kind === "queued") await failAll(USER_A, fill.generationIds);

    // 7. Five prompts at once in five chats with 5 left: 2 fit (2 each), 3 are refused, and the limit holds.
    const chats7 = [];
    for (let i = 0; i < 5; i++) chats7.push(await newChat(personal(USER_B)));
    await failAll(USER_B, chats7.flatMap((c) => c.generationIds));
    const limit7 = (await used(USER_B)) + 5;
    const tight = personal(USER_B, { limit: limit7, historyCutoff: null });
    const raced = await Promise.all(chats7.map((c) => queuePrompt(tight, { chatId: c.chatId, prompt: "race", idempotencyKey: randomUUID() })));
    const kinds = raced.map((r) => r.kind).sort();
    const refusedLeft = raced.flatMap((r) => (r.kind === "no_credits" ? [r.left] : []));
    report(
      kinds.join(",") === "no_credits,no_credits,no_credits,queued,queued" && (await used(USER_B)) === limit7 - 1 && refusedLeft.every((left) => left === 1),
      "7. Five presses at once never go past the limit",
      `${kinds.join(", ")}; used ${await used(USER_B)} of ${limit7}; refused with ${refusedLeft.join(", ")} left`,
    );
    for (const r of raced) if (r.kind === "queued") await failAll(USER_B, r.generationIds);

    // 8. A press that doesn't fit is refused whole: 4 variations with 3 left writes nothing.
    const limit8 = (await used(USER_B)) + 3;
    const messagesBefore8 = (await db.orm.public.Message.where({ workspaceId: USER_B }).all()).length;
    const four = await queuePrompt(personal(USER_B, { limit: limit8, historyCutoff: null }), { chatId: chats7[0]!.chatId, prompt: "four", variations: 4, idempotencyKey: randomUUID() });
    const chatsBefore8 = (await db.orm.public.Chat.where({ workspaceId: USER_B }).all()).length;
    const noChat = await createChatWithUpload(personal(USER_B, { limit: limit8, historyCutoff: null }), {
      upload: upload(USER_B),
      title: "Too many",
      originalFilename: null,
      prompt: null,
      variations: 4,
      idempotencyKey: randomUUID(),
    });
    report(
      four.kind === "no_credits" && four.left === 3 && noChat.kind === "no_credits" &&
        (await db.orm.public.Message.where({ workspaceId: USER_B }).all()).length === messagesBefore8 &&
        (await db.orm.public.Chat.where({ workspaceId: USER_B }).all()).length === chatsBefore8 &&
        (await used(USER_B)) === limit8 - 3,
      "8. A press that needs more than is left is refused whole, and a new chat isn't made",
      `prompt ${four.kind} (${four.kind === "no_credits" ? four.left : "?"} left), new chat ${noChat.kind}; no new messages or chats`,
    );

    // 9. A team without a plan (limit 0) can't make a chat or press in one, and nothing is written.
    const noPlan = inTeam(USER_A, { limit: 0, historyCutoff: null });
    const teamChat = await createChatWithUpload(noPlan, { upload: upload(USER_A), title: "Team", originalFilename: null, prompt: null, idempotencyKey: randomUUID() });
    const paidTeamChat = await newChat(inTeam(USER_A, roomy));
    await failAll(TEAM, paidTeamChat.generationIds);
    const usedTeam = await used(TEAM);
    const teamPress = await queuePrompt(inTeam(USER_B, { limit: 0, historyCutoff: null }), { chatId: paidTeamChat.chatId, prompt: "no plan", idempotencyKey: randomUUID() });
    report(
      teamChat.kind === "no_credits" && teamPress.kind === "no_credits" && (await used(TEAM)) === usedTeam &&
        (await db.orm.public.Chat.where({ workspaceId: TEAM }).all()).length === 1 && (await db.orm.public.Message.where({ workspaceId: TEAM }).all()).length === 1,
      "9. A team without a plan can't generate, and nothing is written",
      `new chat ${teamChat.kind}, prompt in a team chat ${teamPress.kind}; the team's used stays ${await used(TEAM)}`,
    );

    // 10. Pools are per workspace: the team's charges never touch A's Personal pool.
    const aBefore = await used(USER_A);
    const teamOk = await queuePrompt(inTeam(USER_A, roomy), { chatId: paidTeamChat.chatId, prompt: "team", idempotencyKey: randomUUID() });
    report(
      teamOk.kind === "queued" && (await used(USER_A)) === aBefore && (await used(TEAM)) === usedTeam + 2,
      "10. A team's generations come from the team's pool",
      `team +${(await used(TEAM)) - usedTeam}, A's Personal +${(await used(USER_A)) - aBefore}`,
    );
    if (teamOk.kind === "queued") await failAll(TEAM, teamOk.generationIds);

    // 11. Without full history, a chat last active over 30 days ago can't be pressed in or retried.
    await db.orm.public.Chat.where({ id: chats7[1]!.chatId, workspaceId: USER_B }).updateAndCount({ lastActivityAt: new Date(Date.now() - 31 * 86_400_000) });
    const cutoff = new Date(Date.now() - 30 * 86_400_000);
    const old = await queuePrompt(personal(USER_B, { limit: 1000, historyCutoff: cutoff }), { chatId: chats7[1]!.chatId, prompt: "old", idempotencyKey: randomUUID() });
    const oldRetry = await queueRetry(personal(USER_B, { limit: 1000, historyCutoff: cutoff }), { generationId: chats7[1]!.generationIds[0]!, idempotencyKey: randomUUID() });
    const full = await queuePrompt(personal(USER_B), { chatId: chats7[1]!.chatId, prompt: "old with Pro", idempotencyKey: randomUUID() });
    report(
      old.kind === "too_old" && oldRetry.kind === "too_old" && full.kind === "queued",
      "11. An old chat is closed without full history and open with it",
      `prompt ${old.kind}, retry ${oldRetry.kind}; with full history ${full.kind}`,
    );
    if (full.kind === "queued") await failAll(USER_B, full.generationIds);

    // 12. A refund goes to the period that was charged, not today's.
    const late = await queuePrompt(personal(USER_B), { chatId: chats7[2]!.chatId, prompt: "late", idempotencyKey: randomUUID() });
    if (late.kind !== "queued") throw new Error(`expected queued, got ${late.kind}`);
    const lastMonth = "2026-11-01";
    const thisMonth = periodStart(new Date());
    // Move the charge to last month, as if it had been queued on 30 November.
    await db.execute(db.raw.sql`UPDATE "Usage" SET used = used - 2 WHERE "workspaceId" = ${USER_B} AND "periodStart" = ${thisMonth}::date`.affectedCount().build());
    await db.execute(db.raw.sql`INSERT INTO "Usage" ("workspaceId", "periodStart", used) VALUES (${USER_B}, ${lastMonth}::date, 2)`.affectedCount().build());
    for (const id of late.generationIds) await db.orm.public.CreditEntry.where({ generationId: id, reason: "charge" }).updateAndCount({ periodStart: lastMonth });
    const thisBefore = await used(USER_B);
    await failAll(USER_B, late.generationIds);
    report(
      (await used(USER_B, lastMonth)) === 0 && (await used(USER_B)) === thisBefore,
      "12. A refund goes back to the month that paid",
      `November used ${await used(USER_B, lastMonth)}, December unchanged at ${await used(USER_B)}`,
    );

    // 13. The audit agrees: every counter matches its ledger, every paid job has its charge and refund.
    const problems = (await auditCredits()).filter((p) => WORKSPACES.includes(p.workspaceId));
    report(problems.length === 0, "13. The credit audit finds nothing wrong in these workspaces", problems.length ? problems.map((p) => p.what).join("; ") : "0 problems");
  } finally {
    console.log(`\nCleaning up: ${await cleanUp()} deleted`);
    await db.close();
  }
  console.log(failures ? `\n✗ ${failures} check(s) failed.` : "\n✓ Every check passed.");
  process.exitCode = failures ? 1 : 0;
}

main();
