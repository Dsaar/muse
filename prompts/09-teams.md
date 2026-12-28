# 09 · Teams (Clerk Organizations): create, invite, accept, switch, shared chats

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** Add teams with Clerk Organizations using the clerk skills. From the account menu a user can create a team, invite people, accept invitations and switch between Personal and their teams.

Everything they make belongs to whichever one is open in their session, teammates see and continue the team's chats with each prompt showing who sent it, and chats from anywhere else are not found. Keep everyone's existing chats as their Personal ones.

## Goal

A signed in user opens the team switcher next to their account menu and creates a team, invites people by email, accepts the invitations sent to them, and switches between Personal and each of their teams. The studio shows only the open workspace's chats. A chat made while a team is open belongs to the team. Every member can open it, keep prompting and editing in it, and see who sent each prompt (photo and name, "You" for their own). A chat from Personal, from another team, or from someone else's Personal is a 404. Everyone's existing chats stay in their Personal workspace, unchanged.

## Out of scope

- Billing for teams (an organization plan, seats). The team gets its own credit pool now (the Usage key), but its limit is the same placeholder plan as Personal until the billing plan.
- Clerk webhooks: `organization.deleted` (purge a team's chats and images), `organizationMembership.deleted`. A deleted team's chats become unreachable at once, because nobody's session can name it, and the purge comes with the webhook plan.
- Moving a chat between workspaces, sharing one chat outside its team, custom roles or permissions, verified domains, enterprise SSO.
- Live updates of a teammate's new messages. A teammate's turn appears when the chat is opened or refreshed. The existing one job per chat rule already stops two teammates from running jobs at once.
- A team settings page of our own. Clerk's organization profile (opened from the switcher) handles members, invitations, roles, renaming, leaving and deleting.

## Decisions

Answered in the question panel:

- **Credits belong to the workspace.** A team has its own monthly pool, shared by its members, like Clerk Billing's organization plans. `Usage` and `CreditEntry` are keyed by `workspaceId`. The header shows the open workspace's credits. Until billing, both kinds show the current placeholder plan, and nothing is charged.
- **The switcher is Clerk's `<OrganizationSwitcher />`, beside the account menu.** In the sidebar (1280 px and up) it's a row right above the user row. Below 1280 px it sits in the header, just left of the avatar. Clerk owns its menu: create team, Manage (members, invitations, roles, leave), pending invitations with Join, and Personal at the top.
- **Clerk's default roles.** Every member makes and continues the team's chats. Only admins (the creator, and whoever they promote) invite, remove and change roles. No custom roles.
- **Sender shown in team chats only.** Each user turn in a team chat shows the sender's Clerk photo and first name (or the email's local part when there's no name), and "You" for the viewer's own. Personal chats look as they do now.

Defaults picked (change any before approving):

- **A workspace is a Clerk id.** Personal is the user's id (`user_…`), and a team is the organization's id (`org_…`). The server reads it from the session on every request: `orgId ?? userId`. It never comes from the browser, a URL or a form.
- **Membership optional.** Organizations are turned on with Membership optional, so personal accounts stay and nobody is pushed through the choose-organization task. Clerk's default for new instances (Membership required) would break Personal.
- **A thin `Workspace` table**, like `User`. It is the foreign key target and the cascade root for everything in a workspace, so a later `organization.deleted` purge is one delete. It's inserted with the first write in it (insert, do nothing on conflict). Nothing else is copied from Clerk, not even the team name.
- **`userId` keeps meaning "who did it".** On `Chat` it's the creator, on `Message` the sender, on `Generation` whoever pressed (the retrier for a retry), on `Asset` the uploader or presser. Access goes only through `workspaceId`.
- **Author links stop cascading.** Deleting a `User` row must never delete a team's chats. Author foreign keys become `NO ACTION`. Account deletion (not built yet) will delete the person's Personal `Workspace`, which cascades their own chats, and keep the `User` row as a tombstone (`deletedAt`) when they authored team content.
- **Existing data becomes Personal.** The migration inserts one `personal` Workspace per existing User and sets `workspaceId = userId` on every chat, message, job, asset, usage and credit row.
- **Uploads stay in the uploader's folder.** Photos still go to `uploads/<userId>/<uuid>`, and `createChat` still rebuilds that path from the session user. The chat lands in the workspace open at the moment Generate is pressed. `ProductRead` stays per uploader, and jobs look it up with the photo `Asset`'s `userId` (the uploader), so a teammate's prompt still gets the read.
- **Switching goes to `/studio`.** `afterSelectOrganizationUrl`, `afterSelectPersonalUrl`, `afterCreateOrganizationUrl` and `afterLeaveOrganizationUrl` are all `/studio`, so nobody is left looking at a chat from the workspace they just left (it would now be a 404).
- **Names come from Clerk on each chat load.** One `users.getUserList({ userId: [...distinct senders] })` call per team chat load, with a 3 s timeout. If it fails or times out, turns show "Teammate" with the generic icon and the chat still loads. A sender no longer in the team still resolves by id. A deleted Clerk user shows "Former member". Photos come from `img.clerk.com`, allowed in `next.config.ts`.
- **Labels.** Clerk's "Personal account" becomes "Personal" through `localization`. "Organization" reads "Team" in the switcher and the organization profile through `localization` where Clerk exposes the key, and the plan lists any string it can't change.
- **Seed and checks.** The seed writes Personal chats as today, plus one foreign team chat in a made up `org_dev_other`, for the 404 test. A new `npm run check:teams` proves the workspace rules on the database (0 AI).

## Context

- Skills loaded: `clerk-orgs` (Membership optional vs required, `OrganizationSwitcher` props, default roles, system permissions not in the session token, `orgId` from `auth()`, invitations). To load while building: `clerk-nextjs-patterns`, `clerk-custom-ui` (switcher appearance), `prisma-8` (`references/migrations.md`: `migration plan --backfill`, `dataTransform`, self-emit).
- Installed: `@clerk/nextjs` 7.15.3 exports `OrganizationSwitcher`, `OrganizationProfile`, `CreateOrganization`, `InviteMembersButton`, `TaskChooseOrganization`. `OrganizationSwitcherProps` (in `@clerk/shared/dist/types/clerk.d.ts`) has `hidePersonal`, `afterSelectPersonalUrl`, `afterSelectOrganizationUrl`, `afterCreateOrganizationUrl`, `afterLeaveOrganizationUrl`, `organizationProfileMode`. `@clerk/backend` has `users.getUserList` and `organizations.getOrganizationMembershipList`.
- Code read: `lib/auth.ts`, `proxy.ts`, `app/studio/actions.ts`, `app/studio/layout.tsx`, `lib/data/studio.ts`, `lib/data/chats.ts`, `lib/data/product-reads.ts`, `lib/jobs/queue.ts`, `lib/jobs/run.ts`, `lib/jobs/recover.ts`, `lib/cloudinary/uploads.ts`, both route handlers, `components/studio/account-menu.tsx`, `studio-header.tsx`, `chat-sidebar.tsx`, `message-bubble.tsx`, `components/ui/avatar.tsx`, `prisma/contract.prisma`, `prisma/seed.ts`, `scripts/check-auth.mjs`, `docs/data-model.md`.
- Builds on plans 03 (auth and the account menu), 04 (the data model and composite foreign keys), 05 (uploads), 06 to 08 (jobs, reads, edits).
- Clerk MCP: needs signing in again (`/mcp`), so the instance's organization settings weren't read yet. Step 1 reads them.

## Design

- **Principle:** tenancy is one key from the session. Every row carries the workspace it belongs to, every query filters by it, and composite foreign keys make a child's workspace equal its chat's, so a cross workspace row can't even be written.

- **Data** (migration `teams`):
  - New enum `WorkspaceKind` (`personal`, `team`).
  - New table `Workspace`: `id` text primary key (the Clerk user or organization id), `kind`, `createdAt`, `deletedAt` (for the future webhook). Check `workspace_id_matches_kind`: `(kind = 'personal' AND id LIKE 'user\_%') OR (kind = 'team' AND id LIKE 'org\_%')`. Every test id in the scripts already starts with `user_`.
  - `Chat`: add `workspaceId` → Workspace (cascade). `userId` → User becomes `NO ACTION`. Unique (`id`, `workspaceId`) replaces (`id`, `userId`) as the children's target. The sidebar index becomes (`workspaceId`, `lastActivityAt` desc) where `deletedAt` is null.
  - `Message`: add `workspaceId`. The chat key becomes (`chatId`, `workspaceId`) → Chat (`id`, `workspaceId`), cascade. Unique (`id`, `workspaceId`) replaces (`id`, `userId`). `userId` → User, `NO ACTION` (the sender). Unique (`userId`, `idempotencyKey`) stays, so a press key is still per person.
  - `Generation`: add `workspaceId`. The message key becomes (`messageId`, `workspaceId`) → Message (`id`, `workspaceId`), cascade, which also serves polling. `userId` → User, `NO ACTION`.
  - `Asset`: add `workspaceId`. The chat key becomes (`chatId`, `workspaceId`) → Chat, cascade. `userId` → User, `NO ACTION`.
  - `Usage`: primary key (`workspaceId`, `periodStart`), `workspaceId` → Workspace (cascade). `userId` is dropped (only seeded rows exist, and their value moves to `workspaceId`).
  - `CreditEntry`: add `workspaceId` → Workspace (cascade), the pool it moved. `userId` becomes nullable, `NO ACTION` (who caused it, null for a team grant). The index (`workspaceId`, `periodStart`) replaces (`userId`, `periodStart`).
  - `ProductRead` and `User`: unchanged.
  - Migration: `npx prisma migration plan --name teams --backfill Chat.workspaceId --backfill Message.workspaceId --backfill Generation.workspaceId --backfill Asset.workspaceId --backfill Usage.workspaceId --backfill CreditEntry.workspaceId --delete Usage.userId`. The filled `migration.ts` first inserts one `personal` Workspace per User (`INSERT … SELECT id, 'personal' FROM "User"`), then each backfill sets `workspaceId = "userId"`, then sets not null and adds the keys. Read the planned SQL and move steps if the planner adds a foreign key before its backfill. One `db migrate` is one transaction, so a failure leaves the database as it was.

- **Flow:**
  1. **Session.** `requireWorkspace()` in `lib/auth.ts` calls `auth.protect()` and returns `{ userId, workspaceId: orgId ?? userId, isTeam: Boolean(orgId) }`. It replaces `requireUserId()` on the first line of every route handler, server action and session component (`check:auth` accepts either name; `requireUserId()` stays for callers that only need the person). `orgId` is in Clerk's signed session token only while the user is an active member.
  2. **Switch, create, accept.** In the browser, Clerk's switcher sets the active organization (or Personal) [network, Clerk], the session token is refreshed with the new `orgId`, and the switcher navigates to `/studio`. The layout and header read the new workspace.
  3. **Invite.** An admin opens Manage → Members → Invite in the switcher [network, Clerk]. Clerk emails the invitation. A person who already has an account sees it in their switcher under pending invitations and presses Join. A new person follows the email to `/sign-up`, where `<SignUp />` reads the ticket. Both end in `/studio`.
  4. **New chat.** `createChat`: `requireWorkspace()` → zod → `findUpload(userId, uploadId)` [network, Cloudinary, the uploader's folder] → [transaction] insert `User` and `Workspace` (do nothing on conflict), `Chat { workspaceId, userId }`, the photo `Asset`, the `Message` and its queued `Generation`s, all with `workspaceId` → `after()` → `runJobs(workspaceId, ids)`.
  5. **Continue a chat.** `sendPrompt`, `sendEdit`, `retryGeneration`: `requireWorkspace()` → zod → [transaction] insert the sender's `User` row (a teammate's first write), lock the chat by (`id`, `workspaceId`) `FOR NO KEY UPDATE`, repeat check by (`userId`, `idempotencyKey`), busy check, insert rows with `workspaceId` and the sender's `userId` → `after()` → run.
  6. **Jobs.** `runJob`, `failJob`, `finishJob`, `resolveOverdue`, `resumeStuck` and the sweeper scope by `workspaceId` instead of `userId`. `awaitRead` looks up the read with the photo `Asset`'s `userId` and `publicId`.
  7. **Read a chat.** `listChats(workspaceId)`, `getChat(workspaceId, chatId)` [database]. For a team chat, `senderProfiles(senderIds)` in `lib/clerk/people.ts` [network, Clerk, 3 s timeout, outside any transaction] maps each id to `{ name, imageUrl }`, and each user `Message` gets `sender: { name, image, isYou }`.
  8. **Poll and download.** `GET /api/messages/[id]` and `/api/assets/[id]/download` scope by `workspaceId`, so a teammate's poll also resumes that message's stuck jobs.

- **Invariants:**
  1. **Ownership changes wording, and needs your approval.** New text: "Every read and write of user data filters by the session's workspace (the open team's id, or the user's id for Personal). Not yours and not found look the same, a 404." Personal is `workspaceId = userId`, so it behaves exactly as today. A teammate's Personal chats and other teams' chats are other workspaces, so they're 404.
  2. Credits move only in a transaction: unchanged. When billing comes, the conditional charge hits `Usage (workspaceId, periodStart)`.
  3. Idempotency: unchanged. A press key is unique per sender. A repeat by the same person returns the existing message, and two teammates' presses have different keys and meet the chat lock.
  4. Status moves forward only: unchanged.
  5. No transaction across a network call: the Clerk name lookup runs after the database read, outside any transaction.
  6 to 8: unchanged. `generations/<generationId>` doesn't involve the workspace.
  9. Validate at every boundary: the workspace never comes from input. Clerk's profiles are parsed with zod before use.
  10. Every external call has a timeout: the Clerk lookup has 3 s, then the chat shows "Teammate".

- **Failure modes:**
  - The migration fails part way: one transaction, rolled back, the signature stays. Fix and run again.
  - Someone is removed from a team while signed in: their token keeps the old `orgId` until Clerk refreshes it (about a minute), and until then they can still read the team. After that, every team URL is a 404 and their sidebar shows their Personal chats once they switch or reload. Accepted, and noted in Risks.
  - Someone switches workspace between upload and Generate: the chat lands in the workspace open at Generate. The photo stays in the uploader's folder, which is fine, because access goes through the chat.
  - The Clerk lookup fails or is slow: "Teammate" labels, the chat still loads, nothing is retried.
  - A team is deleted in Clerk: its chats stay in the database and nobody can reach them, because no session can name the team. The `organization.deleted` webhook (out of scope) will purge them.
  - The server dies after queueing a teammate's job: the poll from any member resumes it after 30 s, or `npm run sweep` does, scoped by the job's own workspace.
  - Two teammates press at once in one chat: the chat lock lets one in, and the other gets "Wait for these variations to finish."

- **Trade-offs:** Chosen: `workspaceId` on every chat table, read from the session. Rejected: team routes like `/t/[slug]/studio`. They make links self describing, but they need slug checks on every page (the skill's `orgSlug === params.slug` rule), and you asked for the workspace open in the session to decide. Also rejected: `workspaceId` only on `Chat`, with children reaching it through joins. It saves four columns, but loses the one WHERE clause per query and the composite keys that make a cross workspace row impossible to write.

## Cost

- Creating, inviting, accepting and switching cost 0. Generating in a team costs what it costs in Personal (0 until billing), from the team's pool.
- Tests: `check:teams`, `check:jobs`, `check:edits` and `check:auth` spend 0. One end to end check in the browser: a teammate sends one prompt in a team chat, **2 real generations** (10 of the add-on's quota units). I'll ask before spending them.

## Steps

- [x] 1. **Clerk instance.** Read the development instance's organization settings (Clerk MCP, after you sign it in again, or the dashboard). Turn on Organizations with **Membership optional**, default roles, creator role `org:admin`, and note the seat cap per team. (check: `get_instance_config` shows organizations enabled and membership optional, and signing in still lands in Personal with no choose-organization task.)
- [x] 2. **Contract and migration.** Edit `prisma/contract.prisma` as in Design → Data, `npm run db:emit`, plan `teams` with the backfills, fill and order `migration.ts`, self-emit, read the SQL, `npx prisma db migrate`. (check: `npx prisma migration status` is clean, Workspace rows = User rows, every chat, message, job, asset, usage and credit row has `workspaceId = userId`, and the planned SQL has the check, the new composite keys and the `NO ACTION` author keys.)
- [x] 3. **Session.** `requireWorkspace()` in `lib/auth.ts`, and `check:auth` accepts it as the first line. (check: `npm run check:auth`.)
- [x] 4. **Data, jobs, actions and routes** switch to `workspaceId`: `lib/data/studio.ts`, `lib/data/chats.ts`, `lib/jobs/queue.ts`, `run.ts`, `recover.ts`, `lib/data/product-reads.ts` (lookup by the uploader), `app/studio/actions.ts`, both route handlers, the layout, the header, `scripts/sweep.ts`. `getUsage(workspaceId)`. (check: `npm run typecheck`, `npm run check:jobs` and `npm run check:edits` pass with their fixtures moved to workspaces.)
- [x] 5. **Seed.** `workspaceId` on every row, plus a foreign team chat in `org_dev_other`. (check: running it twice for one account changes nothing the second time.)
- [x] 6. **`npm run check:teams`** (database, 0 AI), on made up `user_check_teams_a`, `_b`, `_c` and `org_check_teams_1`, cleaned up at the end:
  - A creates a chat in the team, and B (a member) lists it, opens it, queues a prompt in it, retries a failed job in it and polls it. The message's `userId` is B.
  - A's Personal chat is null for B in the team workspace and for A in the team workspace. The team chat is null for A in Personal and for C in their own Personal.
  - A row whose `workspaceId` differs from its chat's is refused by the database (23503).
  - B's repeat of the same key returns the same message, and two teammates' presses at once leave one queued message (the lock).
  - `Usage` for the team and for A's Personal are separate rows.
  (check: the script prints each case passing.)
- [x] 7. **Switcher UI.** `components/studio/team-switcher.tsx`: a themed `<OrganizationSwitcher />` with the four `/studio` urls, hydration placeholder like `AccountMenu`, in the sidebar above the user row and in the header left of the avatar below 1280 px (icon only below 768 px). Appearance in `components/auth/appearance.ts` (tokens only, `cl-` fixes in `app/clerk.css`), labels through `localization`. The empty studio and chat list say "No team chats yet" in a team. (check: screenshots at 1440, 1024 and 390 px, no overflow, the popover and Manage modal on our tokens.)
- [x] 8. **Sender on each prompt.** `lib/clerk/people.ts` (`senderProfiles`, timeout, zod, degrade), `sender` on `Message` in `lib/data/types.ts`, `MessageBubble` takes an optional sender and shows photo, name and "You", `img.clerk.com` in `next.config.ts`. (check: a team chat with two senders shows both names. With the Clerk key broken on purpose in a one off run, the chat loads with "Teammate".)
- [x] 9. **Design system.** The switcher placeholder, and team turns (you, teammate, unknown) on `/design-system`. (check: page renders in dev.)
- [x] 10. **End to end** in the browser with two `+clerk_test` users (code 424242): A creates "Check team", invites B, B accepts from the switcher, A makes a chat in the team, B sees it and sends one prompt (**2 real generations, ask first**), both see "You" and the other's name. B switches to Personal: the team chat URL is a 404 and the sidebar shows B's own chats. A's old chats are all in A's Personal. (check: screenshots and the job rows.)
- [x] 11. **Docs.** `docs/data-model.md` (Workspace, the keys, the new ownership rule, author links), then close-out with proposed AGENTS.md lines. (check: you approve the AGENTS.md edits.)

## Files

- Create: `prompts/09-teams.md`, `migrations/app/<stamp>_teams/`, `lib/clerk/people.ts`, `components/studio/team-switcher.tsx`, `scripts/check-teams.ts`.
- Change: `prisma/contract.prisma` (and the emitted `contract.json`, `contract.d.ts`), `lib/auth.ts`, `scripts/check-auth.mjs`, `lib/data/studio.ts`, `lib/data/chats.ts`, `lib/data/product-reads.ts`, `lib/data/types.ts`, `lib/jobs/queue.ts`, `lib/jobs/run.ts`, `lib/jobs/recover.ts`, `app/studio/actions.ts`, `app/studio/layout.tsx`, `app/studio/[chatId]/page.tsx`, `app/api/messages/[messageId]/route.ts`, `app/api/assets/[assetId]/download/route.ts`, `components/studio/studio-header.tsx`, `chat-sidebar.tsx`, `account-menu.tsx` (spacing only), `message-bubble.tsx`, `conversation.tsx`, `chat-list.tsx`, `empty-studio.tsx`, `components/auth/appearance.ts`, `app/clerk.css`, `app/design-system/page.tsx`, `next.config.ts`, `prisma/seed.ts`, `scripts/check-jobs.ts`, `scripts/check-edits.ts`, `scripts/sweep.ts`, `package.json` (`check:teams`), `docs/data-model.md`, `prompts/README.md`.

## Acceptance criteria

- WHEN a signed in user opens the switcher THE APP SHALL list Personal first, then their teams, then their pending invitations with Join, and offer Create team.
- WHEN a user creates a team THE APP SHALL make them its admin, open it, and show `/studio` with an empty chat list.
- WHEN an admin invites an email address THE APP SHALL send Clerk's invitation, and WHEN the invitee accepts THE APP SHALL add them as a member and let them open the team.
- WHEN a user switches workspace THE APP SHALL go to `/studio` and show only that workspace's chats and credits.
- WHEN a user presses Generate THE APP SHALL save the chat in the workspace open in their session.
- WHEN a member opens a team chat THE APP SHALL show it, let them prompt, edit and retry in it, and show each prompt's sender (photo and name, "You" for their own).
- WHEN anyone opens a chat outside their open workspace (their own Personal while a team is open, another team's, a teammate's Personal) THE APP SHALL answer 404, the same as a missing chat, and the poll and download routes SHALL answer 404.
- WHEN the migration runs THE APP SHALL keep every existing chat in its owner's Personal workspace, with no change in what they see.
- WHEN Clerk's profile lookup fails THE APP SHALL still show the chat, with "Teammate" on others' prompts.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`.
- `npx prisma migration status` clean. SQL read for the check, the composite keys and `NO ACTION`.
- `npm run check:auth`, `npm run check:jobs`, `npm run check:edits`, `npm run check:teams` (the principle: a cross workspace row is refused by the database, and a race between teammates leaves one message), `npm run check:brief` (unchanged, still passes).
- Browser: the end to end of step 10, with screenshots of the sidebar and header at 1440, 1024 and 390 px, the switcher open, the Manage modal, and a team chat with two senders.
- Prisma Studio: `Workspace` has one personal row per user and the test team's row. Jobs from step 10 have the team's `workspaceId` and B's `userId`.
- Clerk: the test team and its two memberships (dashboard or Clerk MCP).

## Risks and open questions

- **Membership mode.** Turning on Organizations on an instance may default to Membership required. Step 1 checks it before any code relies on it.
- **Stale membership for about a minute** after removal, from the session token's lifetime. Fine for this app. A stricter check would ask Clerk for the membership on every request, at a network call per request.
- **Invitation link for new people.** Where Clerk's email sends a new invitee depends on the instance's sign-up URL. Step 10 tests both an existing account (Join in the switcher) and, if the dev instance sends to a real inbox, a new one. `+clerk_test` addresses don't receive email, so the new person path may only be checked by its redirect setting.
- **Seat cap.** Clerk's default members per team on this plan is read in step 1 and stated in the result.
- **Switcher styling.** `OrganizationSwitcher` has its own element keys, and Clerk's organization profile modal is large. Both need the `clerk` layer rules from plan 03. Any string `localization` can't change is listed.
- **Header width at 390 px** with the switcher, the credits pill and the avatar. Icon only switcher below 768 px is the planned fix.
- **Future billing.** Team plans through Clerk Billing (organization subscriptions) will drive the team pool's limit. `lib/entitlements.ts` will read `has()` for the open workspace.

## Result

Shipped as planned. A user creates a team, invites people, accepts invitations and switches between Personal and teams from Clerk's switcher beside the account menu. The studio shows only the open workspace's chats and credits. Teammates continue each other's chats, and each prompt in a team chat shows who sent it. Every other workspace's chat, poll and download is a 404. All 15 existing chats stayed in their owners' Personal workspaces.

Evidence: `check:teams` 9/9 (a cross workspace row refused with 23503, two teammates racing queue one prompt), `check:jobs` 17/17, `check:edits` 10/10, `check:uploads` 14/14, `check:auth`, `check:brief`, lint, typecheck and build. In the browser, Dev created "Check team", invited Ben from Manage team, and Ben joined from the switcher's invitation. Ben's prompt made 2 real variations in 35 s, its jobs and images are in the team's workspace with Ben as `userId`, and Dev sees "Ben" on it. A Personal chat URL with the team open, and the team chat from Personal, both show "Chat not found".

How it differed from the plan, and why:

- **The migration needed three hand fixes.** The planner dropped `Usage.userId` before the backfill that copies it, it didn't see the author keys change from `CASCADE` to `NO ACTION` (`Chat`, `Generation`, `CreditEntry`), and the Workspace rows had to exist before their keys. `migration.ts` was reordered and filled with raw SQL data transforms (``raw.sql`…`.returnsRow({…}).build()`` for a check, `.affectedCount().build()` for a run), then the SQL was read before applying.
- **Every existing account already had a team.** Clerk auto-created one per user on 22 Dec, while the instance was on Membership required, and sessions opened in it. With your approval the three ("Example", "Daniel's Organization", "David's Organization") were deleted. None held AdMuse data.
- **The header needed room.** The switcher made the header wrap at 390 px and overflow at 768 and 1024 px. On phones and from 768 to 1023 px the gaps tighten, the switcher is a round mark below 1024 px, and the word "credits" shows from 1280 px. The page still overflows by 63 px at 768 px. That was already the case before this plan (the preview panel), and it's left as a follow-up.
- **Clerk's `elements` accept any key**, so a misspelled one would silently do nothing. Every key used was checked against the real `cl-` classes in the browser.
- **Small additions.** Unknown senders show the person icon, not a misleading initial (a `known` flag on `Sender`). A photo that already opened a chat in another workspace asks for a new upload instead of failing. Clerk shows an invite step right after creating a team, which reads "Invite people".
- **Two of Clerk's strings still say "organization"** ("Open organization switcher" as the trigger's accessible name, and the profile's own body copy such as "Leave organization" descriptions), because they're Clerk's defaults beyond the keys localized here.

The prompt that would have produced this in one pass: "Add teams with Clerk Organizations (Membership optional, default roles): Clerk's OrganizationSwitcher beside the account menu, the session's `orgId ?? userId` as a `workspaceId` on every chat table with composite keys, author links `NO ACTION`, usage per workspace, sender names from Clerk on team prompts, existing data moved to Personal, and delete any orgs Clerk auto-created."

## What we learned

Tenancy is safest as one key the server reads from the session and never from the request, carried on every row and enforced by composite foreign keys, so a cross workspace row can't even be written. Keeping "where it lives" (`workspaceId`) apart from "who did it" (`userId`), with author links that don't cascade, means people can come, go or be deleted without taking shared work with them.
