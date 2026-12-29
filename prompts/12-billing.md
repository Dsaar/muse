# 12 · Billing: Pro for a person, Team for a team, generations that are charged, refunded and never overspent

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Now connect real billing with Clerk Billing using the clerk billing skill, where a person buys Pro and a team admin buys Team. The Upgrade button opens Clerk's checkout, and limits and features come from the plan of whatever is open, Personal or a team, checked on the server every time. An unpaid team can invite people but not generate. Every paid action spends those monthly generations, gives them back when a job fails, and can never charge twice or go over the limit, even with a double click, a retry or five requests at once. Show the plan and generations left in the studio"

No design was attached. The UI below extends existing components (the credits pill, the composer, the plan cards), so every value maps to an existing token.

## Goal

A person on Free can press Upgrade in the studio or on `/pricing`, pay in Clerk's checkout drawer and be on Pro: 200 generations a month, up to 4 variations, full size downloads and every chat. A team admin can buy Team the same way for the open team: 600 generations a month shared by up to 5 people. A team without a plan can still invite people and open its chats, but it can't generate. Every request reads the open workspace's plan on the server from Clerk's signed session. Each paid action takes its generations from the workspace's monthly pool in the same transaction that queues the job. A failed job gives them back in the same transaction that marks it failed. A double click, a retry or five requests at once can never charge twice or go past the limit. The studio header always shows the plan and how many generations are left.

## Out of scope

- Billing webhooks. Nothing is stored about plans (Clerk owns them, AGENTS.md), so `has()` from the session token is enough. Webhooks become useful for emails, dunning or per subscription periods, and that's a later plan.
- Counting from Clerk's billing period. The pool stays a UTC calendar month (AGENTS.md: Cost safety). `periodStart()` is still the one place to change that later.
- A custom cancel, downgrade, invoice or payment method UI. Clerk's own profile pages do this. Billing is on, so `UserButton` → Manage account shows a Billing tab, and the team switcher → Manage shows the team's.
- Grants, top ups and a credit history page. The ledger already has room for them.
- Production Stripe. Dev uses Clerk's test gateway (card 4242 4242 4242 4242).
- Annual prices. Monthly only, matching the catalog.

## Decisions

Answered in the question panel:

- **HD download (your choice):** Free downloads are scaled to at most 640 px on the long edge (`c_limit,w_640,h_640` before `f_jpg/q_90`). Pro and Team get the stored size (816 × 1024 at 4:5, 1820 × 1024 at 16:9). It's a signed URL change, costs 0 and runs no AI. The preview stays the same for everyone.
- **Full history (your choice):** on a plan without `full_history` (Free, or a team without a plan), the sidebar lists chats active in the last 30 days. An older chat's link opens an upgrade note, not a 404 ("This chat is more than 30 days old. Upgrade to Pro to open it again."). Its rows stay saved and come back on upgrade. Pills, retries and polling on a hidden chat are refused with the same message. The note doesn't break ownership: another workspace's chat is still a 404, because the age check runs only after the workspace check finds the chat.
- **Studio UI (your choice):** the header pill shows the plan and generations left (`FREE · 7 LEFT`, `PRO · 186 LEFT`, `TEAM · 412 LEFT`, `TEAM · NO PLAN`). On Free, or in a team without a plan when you're its admin, an Upgrade button beside it opens Clerk's checkout. When a press needs more than is left, the composer says why, with the reset date and Upgrade.
- **Buying Team (your choice):** in Personal, the Team card's button opens Clerk's Create organization, which switches into the new team and comes back to `/pricing`, where the admin's Team button now opens checkout. A member who isn't an admin sees "Ask a team admin to subscribe".

Defaults picked (say if any should change):

- **The plan comes from `has()` on every request**, through `lib/entitlements.ts`. It reads the signed session token, so it's a server check with no network call. A plan change reaches the token within about a minute, or at once after checkout, because the button reloads the session. Calling Clerk's Backend API on every press was rejected: it's a network call per press, it has rate limits, and it would need its own timeout and fallback.
- **The open workspace picks the plan.** In Personal, `pro`, or else `free`. In a team (`orgId` set, which is checked first per the skill), `org:team`, or else no plan: 0 generations and 0 variations. Personal Pro never covers a team, and Team never covers anyone's Personal.
- **Features come from the catalog, not from `has({ feature })`.** Each plan's `features` in `lib/plans.ts` stay the one list. `npm run check:billing` proves Clerk's plans carry the same feature slugs, so the two can't drift without a failing check.
- **Plans in Clerk are created from the catalog**: `pro` (User Plans, $19 a month) and `team` (Organization Plans, $49 a month, 5 seats), each with `four_variations`, `hd_download` and `full_history`. They're made through the Clerk MCP's `patch_instance_config` (dry run first), which needs you to sign in to it again with `/mcp`. If that's refused, it's a 2 minute Dashboard task, and the check proves it either way. The default `free_user` and `free_org` plans stay and stand for Free and for a team without a plan.
- **Plan ids for checkout** come from Clerk's Backend API (`GET /v1/billing/plans`), looked up by slug in a `"use cache"` function with `cacheLife("hours")`, a 3 s timeout and zod. They aren't put in `.env`, so recreating a plan can't leave a stale id. If the lookup fails, the paid buttons say "Payments are unavailable. Try again soon." and do nothing.
- **Variations:** a chip picker (2, 3 or 4) replaces the fixed "2 variations" in the new chat panel and on the composer's Generate line. The default is 2 on every plan. 3 and 4 are disabled on Free with the Pro tag. The server refuses more than the plan's `maxVariations`. `GENERATE_VARIATIONS` becomes `DEFAULT_VARIATIONS`.
- **A press that needs more than is left is refused whole**, as `docs/data-model.md` already decided. For example, 4 variations with 3 left is refused with "3 generations left this month". The picker disables counts above what's left, so the refusal is the backstop.
- **Retry costs 1**, because the failure already refunded the job. A repeat Make 16:9 returns the existing fill and costs nothing, as in plan 10.
- **Headline, crop and download cost 0** and stay open to a team without a plan, so its existing ads can still be finished and downloaded.
- **Downgrades:** the count stays and only the limit changes (data model). Over the new limit, presses are refused until the 1st.
- **The new chat panel checks the pool before upload.** With 0 left, or with no plan in a team, Generate is disabled with the reason, and the photo can still be dropped. The server refuses either way.

## Context

- Skills loaded: `clerk-billing` and its references `b2b-patterns.md`, `billing-components.md` and `billing-webhooks.md`. Key points: check `orgId` before `has({ plan: 'org:team' })`. `<CheckoutButton planId for planPeriod onSubscriptionComplete newSubscriptionRedirectUrl>` comes from `@clerk/nextjs/experimental`, needs a signed in user, and throws with `for="organization"` and no active org. `has()` reads session claims, and checkout needs `session.reload()`. Billing gates org permissions by plan features. Plans are User or Organization and can't be moved between them.
- Installed: `@clerk/nextjs` 7.15.3, `@clerk/react` 6.22.4 (exports `CheckoutButton`, `usePlans`, `useSubscription` under `/experimental`), `@clerk/backend` 3.41.0 (`billing.getPlanList`, `getUserBillingSubscription`, `getOrganizationBillingSubscription`).
- The Clerk dev instance, read with the Backend API: Billing is on, and only `free_user` (`cplan_3Nod…`) and `free_org` (`cplan_3OAJ…`) exist. Pro and Team still have to be created.
- Code read: `lib/plans.ts`, `lib/entitlements.ts`, `lib/auth.ts`, `lib/jobs/queue.ts`, `lib/jobs/run.ts` (`failJob`), `lib/jobs/recover.ts`, `lib/data/chats.ts`, `lib/data/studio.ts` (`getUsage` hard codes `pro`), `lib/data/identity.ts`, `app/studio/actions.ts`, `components/ui/app-header.tsx` (`CreditsPill`), `components/studio/studio-header.tsx`, `empty-studio.tsx`, `composer.tsx`, `team-switcher.tsx`, `account-menu.tsx`, `components/pricing/*`, `app/pricing/page.tsx`, `prisma/contract.prisma` (`Usage`, `CreditEntry`, `Generation.cost`, `credit_entry_once_per_job`), `docs/data-model.md` (Credits: charge, repeat press, refund, plan change, audit).
- To read at build time: `node_modules/next/dist/docs/` on `"use cache"` and `cacheLife`, and the Clerk docs for `CheckoutButton` and `openCreateOrganization`.
- Builds on plan 06 (jobs, `cost`, the refund's place in `failJob`), plan 09 (per workspace pools, `requireWorkspace`), plan 10 (fill once per image, downloads) and plan 11 (the catalog, the pricing page).

## Design

- **Principle:** money moves with the work it pays for. The conditional charge and the job rows commit together, and so do the failure and the refund. The database's row lock, `WHERE` clause and unique indexes decide every race, not code that reads and then writes.

- **Data:** no migration. Every table, column and constraint already exists from plan 04: `Usage (workspaceId, periodStart)` with `used >= 0`, `CreditEntry` with reason rules and unique (`generationId`, `reason`), and `Generation.cost >= 0`. What changes is that the code now writes them. `npx prisma migration status` stays clean.

- **Entitlements** (`lib/entitlements.ts`, the only file that knows Clerk's plan keys):

  ```ts
  type Entitlements = {
    plan: "free" | "pro" | "team" | "none";    // none: a team without a plan
    monthlyGenerations: number;                  // from the catalog; 0 for none
    maxVariations: number;                       // 0 for none
    features: readonly PlanFeature[];            // from the catalog; [] for free and none
    isTeam: boolean;
    canBuy: "pro" | "team" | null;               // what Upgrade opens here: pro on Free, team for an admin of a team with no plan
    historyCutoff: Date | null;                  // now − 30 days without full_history
  };
  getEntitlements(session): Promise<Entitlements>   // auth() → orgId, orgRole, has()
  ```

  Admin is `orgRole === "org:admin"`. `Usage` (the view type) gains `plan`, `left` and `resetsOn`.

- **Flow: a paid press** (Generate, Edit, Background, Remove, Make 16:9, Retry):
  1. The action calls `requireWorkspace()`, then `getEntitlements()` from the same session, with no network call. It validates input with zod, including `variations ≤ maxVariations`. In a team with no plan, it answers "This team has no plan yet." before touching the database.
  2. [transaction] Same as today: lock the chat (`FOR NO KEY UPDATE`), check for a repeat key, then a fill that already exists, then busy, then `ensureActor`. New: the chat must be inside `historyCutoff`.
  3. [same transaction] **Charge**: one statement through `db.raw.sql`. A missing row is inserted only when the cost fits the limit, and an existing row is updated only when it still fits:

     ```sql
     INSERT INTO "Usage" ("workspaceId", "periodStart", "used", "granted")
     SELECT ${workspaceId}, ${period}::date, ${cost}, 0 WHERE ${cost} <= ${limit}
     ON CONFLICT ("workspaceId", "periodStart") DO UPDATE
       SET "used" = "Usage"."used" + EXCLUDED."used"
       WHERE "Usage"."used" + EXCLUDED."used" <= ${limit} + "Usage"."granted"
     RETURNING "used", "granted"
     ```

     No row back means not enough left. Return `{ kind: "no_credits", left }` (one read of the row for the message) and write nothing else. Concurrent presses in one workspace queue on the `Usage` row lock and see each other's committed `used`, under Postgres's READ COMMITTED.
  4. [same transaction] Insert the Message and its Generations with `cost = actionCost[kind]`, and one `charge` CreditEntry (`delta = cost`, this period, `generationId`) per job.
  5. Commit, then `after()` runs the jobs, as today. [network]
  - **New chat** (`createChatWithUpload`): the charge goes after `ensureActor` and before the Chat insert in the same transaction, so a refusal creates no chat. The upload check with Cloudinary stays outside the transaction.
  - **Retry** (`queueRetry`): it charges the retried job's cost (1). The lock on the failed job and the unique `retryOfId` already make two presses one retry.

- **Flow: a failure.** In `failJob`, in the same transaction as the compare and set `running → failed` (only the winner continues): if `cost > 0`, read this job's `charge` entry for its `periodStart`. Run `UPDATE "Usage" SET used = used - cost` for that period (the charge's period, not today's, so a job that fails just after midnight on the 1st refunds the month that paid). Insert a `refund` entry with `delta = -cost`. The unique (`generationId`, `reason`) makes a second refund impossible (23505, which rolls back), and a job that cost 0 (seeded, or from before billing) refunds nothing.

- **Flow: checkout.**
  1. The Upgrade button (header, composer note, `/pricing`) is a client component wrapping `<CheckoutButton planId for planPeriod="month" newSubscriptionRedirectUrl>`. `planId` comes from `lib/clerk/billing.ts` (`"use cache"`, Backend API, by slug) [network, cached, 3 s timeout], passed down as a prop.
  2. Clerk's drawer takes the card. Clerk owns the subscription.
  3. `onSubscriptionComplete` runs `await clerk.session?.reload()`, then `router.refresh()`, so the next server read sees `has({ plan })` true and the pill shows the new plan.
  - In Personal, the Team button calls `openCreateOrganization({ afterCreateOrganizationUrl: "/pricing" })`. Clerk makes the new team active, and `/pricing` then shows that admin a live Team checkout.

- **Flow: reads.** `getUsage(workspaceId, ent)` reads this period's row: `left = max(0, monthlyGenerations + granted − used)`, and `resetsOn` is the 1st of next month (UTC). `listChats` and `getChat` take `historyCutoff`. `getChat` returns `{ kind: "too_old" }` for a chat of this workspace older than the cutoff. The poll route gets the same cutoff. `getDownloadUrl` takes `hd` and adds the 640 px cap without it.

- **Invariants:**
  1. *Ownership*: the plan comes from the session's `orgId` and `has()`, never from input. The pool is keyed by the session's workspace. The too old note shows only after the workspace check finds the chat, so a stranger still gets a 404.
  2. *Credits only in a transaction*: the charge (step 3) and the refund run inside the job transactions, as one conditional statement, never read then write.
  3. *Idempotency*: a repeat key returns before the charge. A 23505 rolls the whole transaction back, charge included. Unique (`generationId`, `reason`) backs it up for money.
  4. *Forward only*: the refund runs only for the winner of `running → failed`.
  5. *No transaction across a network call*: the plan id lookup and checkout are outside every transaction, and `has()` makes no call.
  9. *Validate*: the variation count is zod `int 2..4` and then `≤ maxVariations`. The Clerk plan list is parsed with zod.
  10. *Timeouts*: the plan lookup has a 3 s `AbortSignal.timeout`, so it can't hang a page.
  - Touches the "Plans" line in AGENTS.md (now enforced) and "Cost safety" (Generate is 2 to 4 variations by plan, no longer always 2).

- **Failure modes:**
  - Clerk's plan lookup is down or slow: the paid buttons say payments are unavailable. Generating is unaffected, because `has()` makes no call.
  - The server dies after the charge commits but before `after()` runs: the job is queued and paid. Recovery runs it after 30 s (plan 06), and if it fails, it refunds.
  - The server dies during a failure: the status and the refund are one transaction, so either both happened or neither did, and recovery fails it again later with the refund.
  - Checkout succeeds but the session reload fails: the token refreshes within about a minute anyway. The pill is behind until then, and the next server check is right.
  - A plan is cancelled or downgraded mid month: the next request's token has the new plan, and the limit drops. Queued jobs keep running, because they're already paid.
  - Five presses at once in five chats with 3 left: they line up on the `Usage` row lock. The first three charge 1 each, and the other two get no row back and roll back.

- **Trade-offs:**
  - **Per request `has()` over webhooks plus a stored plan.** It's simpler, nothing goes stale in our database, and it matches "Clerk owns plans". The cost is up to about a minute of lag after a change outside the app. A stored plan from webhooks would be instant, but it duplicates Clerk's data, needs a public route outside `check:auth`, and adds replay and ordering problems.
  - **`CheckoutButton` on our own cards over `<PricingTable />`.** It keeps the plan 11 design and the one catalog. `<PricingTable />` can't match the design and would show Clerk's copy beside ours.
  - **Calendar month over Clerk's billing period.** It's already the documented rule, and `periodStart()` can change it alone later. Someone who upgrades late in a month gets a full pool for that month.

## Cost

- Per action, unchanged: Generate costs 1 per variation (now 2 to 4 by plan), Edit, Background, Remove and Make 16:9 cost 1 each, and Retry costs 1. Headline, crop and download cost 0.
- Checks: `check:credits`, `audit:credits` and `check:billing` spend 0 generations, because they work on the database and read Clerk's plan list.
- End to end budget: **6 real generations**. One Pro prompt with 4 variations, then one prompt with 2 variations in a subscribed team. Checkout uses Clerk's test card, so no money moves. I'll ask before going over.

## Steps

- [x] 1. **Plans in Clerk.** Create `pro` (user, $19 a month) and `team` (org, $49 a month, seat limit 5) with the three feature slugs, through the Clerk MCP (dry run, then apply). Add `npm run check:billing`: it reads `GET /v1/billing/plans` for both payer types and fails unless each paid catalog plan exists with the same slug, price, payer, features (and 5 seats for Team), then prints the plan ids. (check: `npm run check:billing` ✅, 0 spent)
- [x] 2. **Entitlements.** `getEntitlements()` in `lib/entitlements.ts` maps `orgId`, `orgRole` and `has()` onto the catalog. It covers the `none` team, `canBuy` and `historyCutoff`, and a pure `entitlementsFrom({ orgId, orgRole, has, now })` is used by the checks. `GENERATE_VARIATIONS` becomes `DEFAULT_VARIATIONS`. (check: `check:credits` part 1 covers every combination: Personal free and pro, team with and without `org:team`, admin and member. `npm run typecheck` ✅)
- [x] 3. **The charge.** `lib/jobs/credits.ts` gets `charge(tx, actor, cost, limit)` (the statement above) and `recordCharges(tx, …)`. The queue functions and `createChatWithUpload` take `{ limit, variations }`, set `cost`, and return `no_credits` with `left`. (check: `check:credits` part 2)
- [x] 4. **The refund.** In `failJob`, in the same transaction, refund the charge's period and insert the refund entry. (check: `check:credits` part 3)
- [x] 5. **`npm run check:credits`** proves on the database with 0 AI: a double click (same key twice, and in parallel) gives 1 charge. Five parallel prompts in five chats with 3 left give exactly 3 queued and 2 refused, with `used = limit`. Five parallel `failJob` calls on one job give 1 refund. Retry gives a refund then a charge. Make 16:9 pressed twice gives 1 charge. A team with no plan writes no rows. A new chat with 0 left creates no Chat row. A chat older than 30 days without `full_history` is refused. **`npm run audit:credits`**: `used` = Σ charge + refund, and `granted` = Σ grant + adjustment, per (workspace, period). Every paid job has one charge, and every failed paid job has one refund. It exits non zero on any mismatch. (check: both ✅, then `check:jobs`, `check:edits` and `check:teams` still ✅)
- [x] 6. **Actions and reads.** `createChat`, `sendPrompt`, `sendEdit`, `makeFill` and `retryGeneration` read entitlements and validate `variations`. They answer `no_credits` with "N generations left this month. Upgrade for more." (or "Resets 1 Jan." when nothing can be bought here) and a team without a plan with "This team has no plan yet." `getUsage` uses entitlements. `listChats`, `getChat` and the poll route apply `historyCutoff`, `/studio/[chatId]` shows the too old note, and the download route caps Free at 640 px. (check: `npm run check:auth` ✅, typecheck ✅, `check:effects` proves the capped download URL signs and answers 200)
- [x] 7. **Plan ids and the Upgrade button.** `lib/clerk/billing.ts` does `planIds()` (`"use cache"`, `cacheLife("hours")`, a 3 s timeout, zod). `components/billing/upgrade-button.tsx` is a client `CheckoutButton` wrapper that reloads the session and refreshes, wearing our `Button` (variant `action`). `components/billing/start-team-button.tsx` calls `openCreateOrganization`. (check: lint, typecheck)
- [x] 8. **Studio UI.** The pill becomes `PlanPill { plan, left }`: number always, plan name from `md`, the word LEFT from `xl` (the header is full, per AGENTS.md). Upgrade sits beside it from `md` when `canBuy` is set, and below `md` the pill itself links to `/pricing`. Variation chips go in the new chat panel and on the composer's Generate line, disabled above `maxVariations` or above what's left. A composer note shows at 0 left or with no plan in a team. (check: screenshots at 390, 768, 1024 and 1440 px with no overflow)
- [x] 9. **Pricing page.** Paid buttons are live. Signed out goes to sign up. On Free, Pro opens checkout. On your current plan, the button is "Current plan", disabled. On Team: in Personal it's Create a team, as an admin of a team with no plan it opens checkout, and as a member it's "Ask a team admin to subscribe". Notes become "Cancel anytime." and "Billed to the team." (check: screenshots at 390 and 1440 px, signed out, Free, Pro, team admin and team member)
- [x] 10. **Design system.** A Billing panel with every pill state, the Upgrade button, the composer notes and the too old chat note. (check: `/design-system` renders at 390 and 1440 px)
- [x] 11. **End to end in the browser** (Playwright, test users, Clerk's test card). A Free user sees `FREE · 10 LEFT` and only 2 variations. Upgrade opens the drawer, they pay with 4242, and the pill shows `PRO · 200 LEFT`. They make 4 variations: `PRO · 196`, 4 charge entries. They create a team: `TEAM · NO PLAN` and Generate refused, with an invite still sendable. As admin they subscribe to Team: `TEAM · 600`. One prompt with 2 variations: `TEAM · 598`, and Personal still at 196. (check: screenshots, ledger rows, `audit:credits` ✅. 6 real generations)
- [x] 12. **Docs.** Update `docs/data-model.md` (billing is live, the charge statement, entitlements and Usage view fields, `historyCutoff`), and propose the AGENTS.md lines. (check: read through)

## Files

- Create: `lib/jobs/credits.ts`, `lib/clerk/billing.ts`, `components/billing/upgrade-button.tsx`, `components/billing/start-team-button.tsx`, `components/billing/plan-pill.tsx` (or `CreditsPill` renamed in `components/ui/app-header.tsx`), `components/studio/old-chat-note.tsx`, `scripts/check-credits.ts`, `scripts/audit-credits.ts`, `scripts/check-billing.ts`, `app/design-system/_parts/billing-states.tsx`.
- Change: `lib/entitlements.ts`, `lib/plans.ts` (`DEFAULT_VARIATIONS`), `lib/actions/generate.ts`, `lib/jobs/queue.ts`, `lib/jobs/run.ts` (`failJob`), `lib/data/chats.ts`, `lib/data/studio.ts`, `lib/data/types.ts`, `lib/actions/presentation.ts` (download cap), `app/studio/actions.ts`, `app/studio/page.tsx`, `app/studio/[chatId]/*`, `app/api/messages/[messageId]/route.ts`, `app/api/assets/[assetId]/download/*`, `components/ui/app-header.tsx`, `components/studio/studio-header.tsx`, `empty-studio.tsx`, `composer.tsx`, `conversation.tsx`, `components/pricing/plan-actions.tsx`, `app/pricing/page.tsx`, `app/design-system/page.tsx`, `package.json` (3 scripts), `docs/data-model.md`, `prompts/README.md`.
- No new dependency: `CheckoutButton` ships in the installed `@clerk/nextjs`.

## Acceptance criteria

- WHEN a person in Personal is on Free THE APP SHALL allow 10 generations a UTC month, 2 variations per prompt, 640 px downloads and chats from the last 30 days.
- WHEN they complete Clerk checkout for Pro THE APP SHALL show `PRO · N LEFT` without a manual reload and allow 200 a month, up to 4 variations, full size downloads and every chat.
- WHEN a team has no plan THE APP SHALL refuse every paid action with "This team has no plan yet." and write no rows, and SHALL still let members invite people, open chats, set headlines and download.
- WHEN a team admin completes checkout for Team THE APP SHALL give that team 600 a month shared by its members, separate from each member's Personal pool.
- WHEN a paid action is queued THE APP SHALL charge its cost to the open workspace's pool in the same transaction, with one charge entry per job.
- WHEN a paid job fails THE APP SHALL refund its cost to the period it was charged in, in the same transaction as the failure, exactly once.
- WHEN the same press arrives twice, in sequence or at once, THE APP SHALL charge once.
- WHEN five presses arrive at once with fewer generations left than they need THE APP SHALL accept only those that fit and never let `used` exceed the limit plus grants.
- WHEN a press needs more than is left THE APP SHALL refuse it whole and say how many are left and when the pool resets.
- WHEN the studio loads THE APP SHALL show the open workspace's plan and generations left in the header.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`, `npm run check:auth`.
- `npx prisma migration status`: clean, no new migration.
- **The principle under race:** `npm run check:credits` (double click, 5 at once, 5 parallel failures, retry, fill twice, no plan team, too old chat). `npm run audit:credits` after it and after the end to end run.
- Existing: `check:jobs`, `check:edits`, `check:teams`, `check:brief`, `check:effects` (with the capped download).
- `npm run check:billing`: the plans in Clerk match the catalog.
- Browser: step 11 at 1440 px, and the header and pricing page at 390, 768 and 1024 px.
- Rows (Prisma 7 Studio): `Usage` for the test user (196 after 4) and the team (598). `CreditEntry`: 6 charges, plus a refund for any failure. Clerk Dashboard: the test user's Pro subscription and the team's Team subscription.

## Risks and open questions

- Clerk Billing is a beta. `CheckoutButton` is under `/experimental`, and the versions are pinned already. If the drawer misbehaves with our `clerk` CSS layer, it gets `checkoutProps.appearance` like the other Clerk components.
- Whether the Clerk MCP's `patch_instance_config` can set an organization plan's seat limit. If not, that one field is set in the Dashboard, and `check:billing` proves it.
- `openCreateOrganization` with `afterCreateOrganizationUrl`: to be confirmed in the installed version. The fallback is a link to the team switcher's Create team.
- How soon `has()` reflects a cancellation at period end. Clerk keeps the plan active until the period ends, which is the behavior we want.

## Result

Shipped as planned, with no migration (the `Usage` and `CreditEntry` tables from plan 04 already had every constraint the money needs). Spent **6 real generations**, the budget: one Pro prompt with 4 variations and one Team prompt with 2. All succeeded, so there were no refunds. Checkout used Clerk's development gateway ("Pay with test card"), so no money moved.

- **End to end, as the Dev test user.** Free with 1 left: Generate blocked with the note. Upgrade to Pro → Clerk's drawer → test card → the header read `PRO · 191 LEFT` without a manual reload. 4 variations → 4 charge entries, used 9 → 13. Start a team (Clerk's Create organization, back to `/pricing`) → `TEAM · NO PLAN`, Generate blocked, Subscribe for the admin, and an invitation still went through (then revoked). Subscribe this team → `TEAM · 600`. 2 variations → the team used 2 and Personal stayed at 13. `audit:credits` was clean after.
- **Checks.** `check:credits` 13/13 on the database: double click, 5 at once over the limit, 5 failures of one job, retry, fill twice, a team without a plan, an old chat, a refund in the month that paid. `check:billing` now also checks Team's seat limit and fails on any plan in Clerk the catalog doesn't know. `check:effects` proves the 640 px download. `check:jobs`, `check:edits` and `check:teams` still pass. No overflow at 1440, 1280, 1024, 768 and 390 px for Free, Pro, a team without a plan and a paid team, on `/studio` and `/pricing`.
- **How it differed from the plan, and why.**
  - Clerk's plans were made in the Dashboard: the Clerk MCP needed a new sign-in, and the Backend API can't create plans (405). `check:billing` caught Pro made twice in the Organization tab and Team at $81, which is why it now also fails on unknown plans.
  - The pill can't hold the plan name below 1280 px: in a team the switcher shares the header, and `TEAM · 598` overflowed at 768 and 1024. Below 1280 it's the number (a team without a plan shows 0), with the full sentence for screen readers and as a tooltip; from 1280 it reads in full. Upgrade sits beside it from 1280; below, the pill links to `/pricing`.
  - Lucide icons can't be passed from a server component to a client component, so the billing buttons take plain `bolt` and `arrow` props.
  - "Current plan" and the other unavailable pricing buttons are always the outline: yellow is only for the main action.
  - The audit found 2 seeded jobs failed on 28 Dec before refunds existed; with the user's approval they were refunded through `refundJob`.
- **One prompt that would have produced this:** "Connect Clerk Billing: Pro for a person, Team for a team admin, made from lib/plans.ts and proven by a check that fails on any plan Clerk has that the catalog doesn't. Read the open workspace's plan with has() on every request. Charge each job with one conditional statement in the transaction that queues it and refund in the transaction that fails it, prove races on the database, keep the pill to a number below 1280 px, and pass only plain props to client buttons."

## What we learned

A limit is only safe when the check and the spend are the same statement: `INSERT … SELECT … WHERE cost <= limit ON CONFLICT DO UPDATE … WHERE used + cost <= limit` lets Postgres's row lock line up any number of presses, and the ledger's unique (job, reason) makes a second charge or refund impossible rather than unlikely. The plan itself is better read than stored: `has()` from the session token is a server check with no network call, so nothing in our database can disagree with Clerk. And configuration made by hand needs a check as strict as code, including "nothing extra", because a plan in the wrong tab is a product someone can buy.
