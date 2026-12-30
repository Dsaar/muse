# 13 · Profile page, delete chat and delete account

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Build the profile page from the attached design with the user's details from Clerk, their plan, this month's usage and when it resets, plus links to Clerk's account and subscription screens. Add delete chat and delete account.

Deleting an account removes the user's Personal images, data and Clerk account in an order where a failed step can simply be tried again, with Clerk last.

Chats they wrote in a team stay with the team, and a team's only admin can't delete their account."

One design was attached (1448 × 1086, the profile page at desktop width). Its layout is written out under **The page** below, so the plan can be built without the image.

## Goal

A signed in person opens `/profile` from the account menu. They see their name, email, photo and join date from Clerk, the open workspace's plan and next billing date, how many generations it has used and has left this month, and when the pool resets. Buttons open Clerk's own screens for editing the profile, the password, connected accounts and the subscription. They can delete a chat from the chat list. Its images leave Cloudinary and its rows leave Postgres. They can delete their account. Their Personal chats, images and usage go first, then their Clerk account. If any step fails, pressing Delete again carries on from where it stopped. Prompts they sent in team chats stay with those teams, shown as "Former member". If they are the only admin of any team, deletion is refused before anything is removed.

## Out of scope

- Renaming a chat. The chat menu gets Delete only, and Rename still says it comes later.
- Deleting a team, and cleaning up after Clerk's `organization.deleted` (data model: "Delete a team, not built"). A person who is a team's only admin must hand the team over, or delete it in Clerk, before deleting their account. A team deleted in Clerk leaves its rows and images in our database until that plan is built.
- A `user.deleted` webhook. Deletion starts in our app, and Clerk goes last, so no webhook is needed. Deleting a user from the Clerk Dashboard would leave their Personal data behind (see Risks).
- Our own forms for name, photo, email, password or connected accounts. Clerk owns identity, so every Edit and Change button opens Clerk's `UserProfile`.
- A credit history page.
- The notification bell. It stays as it is today.

## Decisions

Answered in the question panel:

- **Plan and usage on the profile (your choice):** the open workspace's, the same as the header pill. In Personal that's the person's plan and Personal pool. In a team it's the team's plan and shared pool, labelled "This team's plan". Manage Plan opens that workspace's billing in Clerk. No extra Clerk call is needed, because the plan comes from `has()` (plan 12).
- **Who can delete a team chat (your choice):** the person who started it (`Chat.userId`), or a team admin (`orgRole === "org:admin"`). Anyone can delete their own Personal chats. Another teammate sees no Delete item, and the server refuses with "Only the person who started this chat or a team admin can delete it."
- **Only admin of a team with no other members (your choice):** blocked as well. Any team where the person is the only `org:admin` blocks deletion, whatever its member count.
- **The left card's photo (your choice):** cropped from the design at (76, 172) to (452, 620), about 376 × 448, into `public/profile/portrait.jpg`, marked `// placeholder: cropped from design`. It's local, so `next.config.ts` needs no new host.

Defaults picked (say if any should change):

- **Route `/profile`**, private (the proxy protects it already), with its own layout: the app header, then the page. The header's nav has no Profile item (the design shows only Studio and Pricing), so neither nav item is active. The way in is a **Profile** item added to Clerk's account menu (`UserButton.Link`, above Manage account) in the header and the sidebar.
- **Identity is read in the browser with Clerk's `useUser()`.** Name, email, photo, join date, whether a password is set, and connected accounts all come from it. When someone edits their name or photo in Clerk's modal, the page updates with no reload. Reading on the server with `currentUser()` would need a timeout, and the page would be stale after an edit. Nothing is copied into our database.
- **The next billing date comes from Clerk's `useSubscription()`** (`@clerk/nextjs/experimental`, `for: "organization"` in a team). The date shown is `nextPayment.date`. On Free, or in a team without a plan, it says "No payments". While it loads there's a skeleton, and if it fails it shows "—". It's read in the browser, so a cancel or upgrade in Clerk's drawer shows up at once.
- **"When it resets"** is a line in the Usage panel: "Resets on Jan 1, 2027", from `Usage.resetsOn` (the 1st of next month, UTC). The design's ∞ "Remaining generations" becomes the real number left with an `Hourglass` icon, because no plan is unlimited, so ∞ would be false. A team without a plan shows 0 and "No plan yet".
- **The plan panel's button:** on a paid plan it's **Manage Plan** (yellow, arrow), which opens Clerk's billing screen. On Free it's **Upgrade** (the existing `UpgradeButton`, Clerk's checkout). For a team admin without a plan it's **Subscribe**. A member without a plan sees "Ask a team admin" (disabled).
- **Clerk's screens:** Edit Profile and the photo's pencil open `openUserProfile()` on the account page. Password **Change** (or **Set** when there's no password) opens it at `/security`. **Plan & Billing** and Manage Plan open `openUserProfile({ __experimental_startPath: "/billing" })` in Personal, or `openOrganizationProfile({ __experimental_startPath: "/organization-billing" })` in a team. **Account Settings** opens `openUserProfile()`. **Sign Out** is `signOut({ redirectUrl: "/sign-in" })`. The start paths are experimental and Clerk's docs don't list them, so step 2 checks them in the browser. If one is wrong, that button opens the modal on its first page.
- **Connected accounts** shows one outline chip per `user.externalAccounts` entry: the provider's icon as Clerk serves it (`https://img.clerk.com/static/<provider>.svg`, a host already allowed) and Clerk's provider title. With none, it says "None". Lucide has no brand icons, and Clerk's own icon is not one we made up.
- **Clerk's own "Delete account" is turned off** in the Clerk instance (User & authentication → "Allow users to delete their accounts"). Otherwise `UserProfile` would let someone delete in Clerk first, and their Personal data would be left behind with nothing to clean it up. The change goes through the Clerk MCP (dry run first), which needs you to sign in to it again with `/mcp`. If you'd rather not, it's a one minute Dashboard task, and step 1 checks it either way.
- **Delete account lives in its own panel under Account** (the design has none): "Delete account". It says what goes and what stays, and has an outline **Delete account** button. The button opens a centred dialog: what will be removed, what stays with teams, a field where you type `DELETE`, then **Delete my account**. The brand has no red, and yellow is only for the main action, so the dialog uses the ink outline and the typed word does the warning.
- **Delete chat** is the chat list's ⋯ button, which is there today but disabled. It opens a small menu with **Delete chat** (Rename stays disabled, "Rename comes later"), then a confirm dialog: "Delete "<title>"? Its images are removed for everyone in this workspace. Generations already used don't come back." Deleting the open chat goes to `/studio`. The phone sheet reuses `ChatList`, so it gets the same menu.
- **A deleted chat's credits stay spent**, and its ledger entries stay with `generationId` set to null (data model, already decided). The audit stays clean.
- **A chat past the 30 day history (plan 12) can still be deleted.** The age limit applies to presses, not to removing things. The older chat note gets a **Delete chat** button too.
- **Running jobs:** deleting a chat hides it at once (404). Its images are purged only when no job is queued or running in it, either right away or by the next `npm run sweep`. If an account deletion finds Personal jobs still running, it stops with "Your last images are still being made. Try again in about 4 minutes.", starts recovery for them, and keeps the account marked so nothing new can start.

## Context

- Design: the attached image, measured below.
- Code read: `AGENTS.md`, `docs/data-model.md` (the "Delete a chat" and "Delete an account" rules, `User.deletedAt` and `Chat.deletedAt`, cascades, `NO ACTION` author links, the "Former member" sender), `prisma/contract.prisma`, `lib/auth.ts`, `lib/entitlements.ts`, `lib/plans.ts`, `lib/data/identity.ts` (`ensureActor`), `lib/data/studio.ts` (`listChats`, `getChat`, `getUsage`), `lib/data/plan-view.ts`, `lib/jobs/queue.ts` (the chat lock in `queueInChat`), `lib/jobs/run.ts` (`failJob`, `finishJob`), `lib/jobs/recover.ts`, `lib/cloudinary/http.ts`, `lib/cloudinary/uploads.ts` (`destroyImage`), `lib/clerk/people.ts`, `lib/clerk/billing-plans.ts`, `lib/clerk/checkout.ts`, `app/studio/actions.ts`, `app/studio/layout.tsx`, `app/pricing/page.tsx`, `proxy.ts`, `scripts/sweep.ts`, `scripts/check-auth.mjs`, and these components: `studio-header`, `account-menu`, `team-switcher`, `chat-list`, `chat-sidebar`, `conversation-top-bar`, `upgrade-button`, and in `components/ui/` `app-header`, `side-nav`, `panel`, `corner-frame`, `glow-streak`, `barcode`, `button`, `tag`, `dialog`. Also `app/globals.css` and `public/design-system/`.
- Installed: `@clerk/nextjs` 7.15.3, `@clerk/backend` 3.41.0 (`users.deleteUser`, `users.getOrganizationMembershipList`, `organizations.getOrganizationMembershipList`), `@clerk/shared` types (`UserProfileModalProps.__experimental_startPath`, `OrganizationProfileModalProps.__experimental_startPath`, `BillingSubscription.nextPayment`).
- Clerk docs read: `reference/backend/user/delete-user` (signature only), `guides/billing/overview`, `guides/organizations/roles-and-permissions`, `reference/components/user/user-profile`. None of them says what deleting a user does to an active subscription, to memberships or to a team's last admin, or what the `UserProfile` start paths are. Those are checked in steps 1 and 2.
- The Clerk MCP needs a new sign in (`/mcp`), so the instance's account deletion setting wasn't read yet.
- To read at build time: the `clerk-orgs` and `clerk-billing` skills on roles and `useSubscription`, and `node_modules/next/dist/docs/` on `after()` in server actions.
- Builds on plan 04 (cascades, soft delete columns), plan 05 (upload paths), plan 06 (result paths, the public leftover before the rename), plan 09 (workspaces, the `User` tombstone, "Former member"), and plan 12 (`getPlanView`, `UpgradeButton`, the history cutoff).

## Design

- **Principle:** delete outside in, from the thing that can be found again to the thing that can't. Mark first, so nothing new starts. Then remove the images while the rows that name them still exist. Then the rows. Clerk goes last. Every step can be repeated, and a crash at any point leaves state that the next press finishes.

- **Data:** no migration. `Chat.deletedAt` and `User.deletedAt` already exist (plan 04), every cascade is already in place, and `CreditEntry.generationId` is already `ON DELETE SET NULL`. `npx prisma migration status` stays clean. `docs/data-model.md` changes its two rules: account deletion now starts in the app with Clerk last, not from a webhook, and the chat purge now deletes the photo's `ProductRead`. Its "Still to build" line about `CLERK_WEBHOOK_SIGNING_SECRET` goes away.

### Delete a chat

1. `deleteChat({ chatId })`: `requireWorkspace()` first (`check:auth`), then zod (`chatId` UUID).
2. [transaction] `softDeleteChat(session, chatId)`: lock the chat `FOR NO KEY UPDATE` where `id`, `workspaceId` and `deletedAt IS NULL`. This is the same lock `queueInChat` takes, so a press either commits first or sees the chat gone. Missing or in another workspace gives `not_found` (a 404, invariant 1). In a team, when the person is neither the creator nor an admin, the answer is `not_allowed`. Otherwise set `deletedAt = now()`. A repeat finds nothing to lock and answers `not_found`, which the UI treats as done.
3. `refresh()`, then `after(() => purgeChat(workspaceId, chatId))`.
4. `purgeChat(workspaceId, chatId)`, also run for every deleted chat by `npm run sweep`:
   1. Read the chat (it must have `deletedAt` set), its assets, every Generation id, and how many jobs are queued or running. If any are in flight, return `waiting` and let the sweep come back.
   2. [network] Destroy, five at a time, with `destroyImage` (Upload API `destroy` with `invalidate`, 15 s timeout, never retried inside the call): every asset's `publicId` as `authenticated`, plus `generations/<id>` as `upload` for every Generation. That last one is the public copy Image Generation leaves if a rename never happened (plan 06). It also destroys `generations/<id>` as `authenticated` for any Generation without an Asset, such as a `bad_result` failure. `ok` and `not found` both count as done. Anything else, or a timeout, throws and the purge stops, so the next run tries again.
   3. [transaction] Lock the chat again. Check that `deletedAt` is still set and nothing is in flight. Delete the `ProductRead` with the upload's `publicId`, then `DELETE` the chat. That cascades to messages, jobs and assets in one statement (plan 04), and the ledger keeps its rows with `generationId` null.

### Delete an account

`deleteAccount({ confirm: "DELETE" })` in `app/profile/actions.ts`: `requireUserId()` first (it's about the person, not the open workspace), then zod. It runs these steps in order and returns where it stopped. Every step is safe to run again, so the button's only recovery is "press it again".

0. [network, Clerk] **Only admin check.** `soleAdminTeams(userId)` lists the person's memberships (`users.getOrganizationMembershipList`, 100 a page). For each one with `org:admin`, it counts that team's admins (`organizations.getOrganizationMembershipList({ role: ["org:admin"], limit: 1 })` → `totalCount`). Each call gets a 5 s timeout and zod. If any team has 1 admin, it returns `{ kind: "sole_admin", teams: [names] }` and nothing has been touched. If Clerk can't answer, it refuses ("Couldn't check your teams. Try again."), because it fails closed.
1. [transaction] **Mark.** Upsert `User` with `deletedAt = coalesce("deletedAt", now())`, then `UPDATE "Chat" SET "deletedAt" = now() WHERE "workspaceId" = userId AND "deletedAt" IS NULL`. From the moment this commits, nothing new can start (see the guard below), and the Personal chats are 404s.
2. **Wait for jobs.** Count the Personal Generations that are queued or running. If there are any, call `after(() => resumeStuckIn(userId))` (recovery scoped to the workspace) and return `{ kind: "finishing" }`.
3. [network, then transaction, per chat] **Purge every Personal chat** with `purgeChat` (above), one after another. The first failure returns `{ kind: "failed", step: "images" }`.
4. [network, Cloudinary] **Leftover uploads.** These are photos that never became a chat. List `uploads/<userId>/` (Admin API `GET /resources/image/authenticated?prefix=…&max_results=500`, following `next_cursor`, 10 s timeout, GETs retried once). Skip every `publicId` still held by an `Asset`: after step 3, only team chats hold any, and their product photos must stay. Destroy the rest. This uses one or two Admin API calls out of the 500 an hour on Free.
5. [transaction] **Rows.** Delete the person's `ProductRead` rows whose `publicId` no `Asset` holds, then `DELETE FROM "Workspace" WHERE id = userId AND kind = 'personal'`. That cascades to `Usage` and `CreditEntry` (and to any chat a crash left behind, though step 3 removed them). The `User` row stays as a tombstone, holding only the Clerk id and `deletedAt`, because team rows point at it with `NO ACTION`.
6. [network, Clerk] **Only admin check again**, because a role may have changed during the purge. If now blocked: "Your chats and images are deleted, but you're now the only admin of <team>. Make someone else an admin, then try again."
7. [network, Clerk] **Clerk last.** `users.deleteUser(userId)`, with a 10 s timeout. A 404 means it's already gone and counts as done. On failure: "Your chats and images are deleted, but we couldn't close your sign in. Try again."
8. Return `{ kind: "deleted" }`. The browser calls `signOut({ redirectUrl: "/sign-in" })`.

- **The guard.** `ensureActor` runs in every write transaction (`queueInChat`, `createChatWithUpload`, `queueRetry`). After its inserts it runs `SELECT "deletedAt" FROM "User" WHERE id = $1 FOR SHARE`. If `deletedAt` is set, it throws `AccountClosingError`, and the actions answer "This account is being deleted." Step 1's `UPDATE` waits for any open write transaction holding that share lock, so a press either commits before the mark (and step 2 sees its job) or is refused after it. `startUpload` and `readProduct` read the same flag and refuse, so no new photo lands in the folder once step 4 has listed it. Team presses are refused too. That's intended, because the person is leaving.

- **Team chats stay.** Nothing in steps 3 to 5 touches a team workspace. The person's team messages, jobs, assets and ledger rows keep their `userId`, which points at the tombstone. Team product photos they uploaded keep their files in `uploads/<userId>/` and their `ProductRead`, so teammates can keep generating from them. Once Clerk forgets the id, `lib/clerk/people.ts` already shows "Former member".

- **The page's reads.** The page renders on the server and reads the session inside `<Suspense>`: `requireWorkspace()`, then `getPlanView(workspaceId)` (the plan, `used`, `left`, `limit`, `resetsOn`, `canBuy`, `checkoutPlanId`, from plan 12) and `isTeam`/`isAdmin`. Everything Clerk owns is read in client components with `useUser()`, `useOrganization()` (the team's name) and `useSubscription()`.

- **Session change:** `lib/auth.ts`'s `Session` gains `isAdmin` (`orgRole === "org:admin"`, false in Personal). `listChats(workspaceId, cutoff, viewer)` returns `canDelete` on each `ChatSummary` (`!isTeam || isAdmin || chat.userId === userId`), so the menu matches the server's rule.

- **Invariants:**
  1. *Ownership*: both deletes take the workspace or the person from the session, never from input. Another workspace's chat is `not_found`. The team rule (creator or admin) is checked on the server inside the locked transaction.
  2. *Credits*: nothing moves. A deleted chat's charges stay, and the ledger keeps them with `generationId` null. The Personal ledger leaves with the Personal workspace, which `audit:credits` no longer lists.
  4. *Status forward only*: purges never touch a job's status. They wait until every job has finished.
  5. *No transaction across a network call*: each step is a transaction or a network call, never both (mark, destroy, then delete rows; Clerk outside every transaction).
  6. *Pixels immutable*: images are only ever destroyed whole, together with their rows.
  8. *Deterministic ids*: every Cloudinary path can be rebuilt from rows that still exist (`generations/<id>`, `Asset.publicId`), plus the `uploads/<userId>/` prefix. That's why rows go after images.
  9. *Validate*: zod on both actions' input (`chatId` UUID, `confirm` literal `DELETE`) and on Clerk's membership lists and Cloudinary's resource list.
  10. *Timeouts*: every Clerk and Cloudinary call has one. Only GETs are retried. A destroy can be repeated safely, but it's still never retried inside a call: the next press does it.

- **Failure modes:**
  - Crash after the chat's soft delete: it's hidden, and the next sweep purges it.
  - Crash midway through a chat's destroys: the rows still name every image, so the next purge destroys the rest (repeats answer `not found`).
  - Crash after the destroys, before the row delete: the next purge finds every image `not found` and deletes the rows.
  - Account: crash after the mark leaves the person unable to start anything, so pressing Delete again continues from step 2. Crash in steps 3 to 5 behaves like the chat cases. Clerk failing in step 7 leaves a signed in person with an empty Personal workspace and a marked account, and the message says to press again. Steps 1 to 5 then do almost nothing and step 7 runs again.
  - A job finishes after the mark: that's fine, because purging waits for it. A job stuck forever is resolved by recovery (step 2 starts it) within 3.5 minutes.
  - Someone is made an admin of a team mid deletion: step 6 catches it before Clerk.
  - Cloudinary is down: the press stops at images with nothing in Postgres deleted for that chat, and the user tries again.

- **Trade-offs:**
  - **Started in the app, Clerk last, over a `user.deleted` webhook (the data model's old plan).** The webhook starts at Clerk, so it's Clerk first. If our cleanup then fails, there's no signed in person left to retry it, and it needs a public signed route outside `check:auth` plus a webhook secret. Starting in the app with Clerk last lets the person retry until it's done. The cost is that a deletion made in the Clerk Dashboard skips our cleanup. That's why Clerk's self-delete is turned off, and a webhook can be added later as a backstop.
  - **Mark and wait over cancelling running jobs.** A started Image Generation task can't be stopped and is already billed. Waiting at most about 4 minutes is simpler and never leaves a result landing after its chat is gone.
  - **Keeping the `User` tombstone over deleting it when nothing references it.** If it were deleted, a press between step 5 and Clerk could recreate rows without the guard. It holds no personal data, only Clerk's id.

### The page

Measured on the 1448 px design. Every value maps to a token unless it's listed under proposed tokens.

- **Frame:** the existing app header (`StudioHeader` with no active item, so it keeps the plan pill, Upgrade, team switcher and account menu). Below it, two columns from `lg`: left 418 px (`minmax(0,418fr)`) and right 881 px (`minmax(0,881fr)`), with a 44 px gap (`gap-11`). Page padding matches `/pricing` (`p-4 md:px-5.5 md:pt-5`). The layout drawn at 1440 switches at `lg` because two columns fit from 1024.
- **Left column**, inside a `CornerFrame` (marks at the four corners, `md` arm):
  - Photo card: the cropped portrait, 376 × 448 (aspect 376/448), `rounded-xl`, inset 24 px from the frame. Bottom left, three lines in `font-mono text-label uppercase text-white` ("AdMuse / Creative / Profile"). Bottom right, the `Logo markOnly` in white. Decorative: `alt=""`.
  - Nav (`SideNav` with a new `size="lg"`): rows 50 px tall (`h-12.5`), `rounded-lg`, 1.5 px ink border, 12 px apart. Labels in Inter `text-plan font-medium` (19 px), icons 22 px with a 30 px gap. Rows: **Profile** (`UserRound`, active: `bg-yellow`, no border, a link to `/profile`), **Plan & Billing** (`CreditCard`), **Account Settings** (`SlidersHorizontal`). Then a 44 px gap and **Sign Out** (`LogOut`) on its own.
  - A horizontal `Barcode` (`h-7 w-41`) at the bottom left.
- **Right column**, with corner marks top right and bottom right only:
  - A vertical `Barcode` top right (`h-39 w-5`), a `GlowStreak` (`angle -50`, `w-60`) near (1190, 230), and a thin arc: a `rounded-full border border-line-faint` circle about 400 px wide, clipped to its top half, behind the identity row. All decorative and hidden below `lg`.
  - Title "My Profile": `font-display text-title font-bold` (66 px), not uppercase. Under it, "Manage your account and subscription" in `font-display text-lede` (21 px), 14 px below.
  - Identity row, 46 px below: the photo at 124 × 120, `rounded-2xl`, `object-cover`, from `user.imageUrl`. A pencil badge (40 px circle, `bg-paper border border-line`, `Pencil` 18 px) overlaps its bottom right and opens Clerk's account page. To the right (24 px), the name in `font-display text-name font-bold` (34 px, proposed), the email in `text-plan` (19 px), and "Member since Oct 2026" in `text-body` with `CalendarDays` 20 px. **Edit Profile** is an outline button with `Pencil`, `size="pill"` (proposed, 48 px tall), aligned to the right edge.
  - **Plan panel** (`Panel inset="lg"`, proposed: 26 × 34 px padding, `rounded-2xl`), 128 px tall, three cells split by vertical `Divider`s (`line-soft`):
    1. `Tag tone="mint" size="xl" icon={Zap}` with the plan name ("PRO", "FREE", "TEAM", or "NO PLAN"), then "Your current plan" (in a team, "This team's plan") in `text-plan`.
    2. `CalendarDays` 40 px, "Next billing date" in `text-body`, and the date in `font-display text-h2 font-bold` ("Oct 27, 2027", or "No payments").
    3. Manage Plan, Upgrade, Subscribe or "Ask a team admin": `variant="action" size="pill"` with `ArrowRight`.
  - **Usage panel**, 16 px below, same box, three cells: "Usage" (`font-display text-name font-bold`) with "Your monthly generation usage" (in a team, "This team's monthly usage") in `text-body`. Then `Layers` 40 px with `used` in `font-display text-name font-bold` and "Generations used". Then `Hourglass` 40 px with `left` and "Remaining generations", and under it "Resets on Jan 1, 2027" in `font-mono text-code text-ink-muted`.
  - **"Account"** heading (`font-display text-name font-bold`), 24 px below, outside any panel.
  - **Account panel**: three rows, 54 px each, with `line-faint` dividers inset 30 px. Icon 22 px, then the label in `text-plan font-medium` in column one (330 px), then the value in `text-plan` in column two:
    - `Mail` · Email · the primary email.
    - `LockKeyhole` · Password · `••••••••`, or "Not set". On the right, an outline **Change** (or **Set**) button, `size="sm-pill"` (proposed, 36 px).
    - `Link2` · Connected accounts · the provider chips (outline, `rounded-full`, 40 px, the 20 px icon, the title in `text-body`), or "None".
  - **Delete account panel** (not in the design), 16 px below, same box: "Delete account" in `text-plan font-medium`, a line of `text-body text-ink-muted` ("Removes your Personal chats, images and sign in. Team chats stay with their teams."), and an outline **Delete account** button (`size="sm-pill"`) on the right.
- **Delete account dialog:** `Dialog side="center"` (new: centred, `w-[min(32rem,92vw)]`, `rounded-2xl`, `backdrop:bg-ink/40`). The title is "Delete your account?". A list: Personal chats and images, usage and history, and your sign in. "Prompts you sent in teams stay with those teams." A `TextField` labelled "Type DELETE to confirm". Buttons: **Cancel** (secondary) and **Delete my account** (`primary`, disabled until the field says DELETE, with a spinner while it works). Answers from the action show under the field: sole admin (with the team names and "Make someone else an admin in the team's settings, or delete the team"), finishing, failed (with "Try again"), or the closing message.
- **Delete chat:** the ⋯ `IconButton` opens a small popover menu (`rounded-xl border border-line bg-paper shadow-raised`, the account menu's look) with **Delete chat** (`Trash2`) and a disabled **Rename** ("Rename comes later"). Delete chat opens `Dialog side="center"` with the confirm copy above, plus **Cancel** and **Delete chat** (`primary`). Without `canDelete`, the menu shows only the disabled Rename and the title "Only the person who started it or a team admin can delete it".
- **States:** while the session and plan load, the plan and usage panels show `Panel` skeletons (`bg-sand` bars, as in `skeletons.tsx`). While Clerk loads, the identity and account rows show the same. If the plan read fails, `app/profile/error.tsx` shows "Couldn't load your profile." with Try again, as `app/studio/error.tsx` does. There's no empty state, because a signed in person always has a profile.
- **Phones (derived, below 1024 px):** one column. The title and identity come first, with Edit Profile below the name at full width. Then the Plan and Usage panels, each with its three cells stacked and horizontal dividers. Then Account (rows stack the label above the value, with Change on the right) and Delete account. The nav comes last as the four rows at full width. The photo card, the arc, the streak and both barcodes are hidden. From `md` (768) to `lg`, the panels keep their three cells in a row and the nav is a two column grid.
- **Proposed tokens** (in `app/globals.css`):
  - `--text-name: 34px` (line height 1.1): the profile name and the panel titles ("Usage", "Account"), between `h2` (24) and `h1` (48).
  - Button sizes `pill` (`h-12 gap-3 px-6 font-display text-lede font-medium normal-case`) and `sm-pill` (`h-9 gap-2 px-5 font-display text-body font-medium normal-case`): the design's sentence case buttons.
  - `Panel inset="lg"`: `px-6.5 py-6.5 md:px-8.5`, with `rounded-2xl` from a new `rounded` prop (default `xl`), so no class fights the built-in one.
  - `SideNav size="lg"`: as above. `Dialog side="center"`: as above.
  - No new colors.

## Cost

- Per action: delete chat and delete account cost 0 generations and refund none. Each image costs one Upload API `destroy`, plus one or two Admin API calls per account.
- Checks: `npm run check:deletion` uploads small fixture images to the real account (Upload API, no AI) and creates Clerk test users and a test team through the Backend API. It spends 0 generations.
- End to end budget: **2 real generations**: one Generate with 2 variations in a fresh `+clerk_test` account, so a real result (renamed to `authenticated`) is deleted along with its chat and then the account. Pro is bought with Clerk's test card (no money moves) to see what deleting a subscribed user does. I'll ask before going over.

## Steps

**Step 1 findings (30 Dec 2026, Backend API on throwaway `+clerk_test` users, 0 spent):**

- (a) A user with an active Pro subscription (bought with the test card through our `/pricing` checkout) is deleted with `200`. Afterwards their subscription item is gone from `GET /v1/billing/subscription_items`, while the instance's three other active paid items are still listed, so the subscription ends with the user. No separate cancel is needed. (`billing.cancelSubscriptionItem` exists if that ever changes.)
- (b) Clerk **allows** deleting a team's last admin. The team is left with no admin, so our only admin check is the only guard.
- (c) The deleted user's memberships disappear, the team itself stays, and a second `deleteUser` answers `404`.
- The instance setting for users deleting their own account wasn't changed yet: the Clerk MCP needs a new sign in (`/mcp`).

- [x] 1. **Clerk settings and facts.** (Facts done. The setting waits on you: see Result.) After you sign in to the Clerk MCP again, read the instance config and turn off users deleting their own account (dry run, then apply). With a Backend API script against a throwaway `+clerk_test` user, find out: (a) what `deleteUser` does to an active test card Pro subscription (cancelled, refused or left), (b) whether it refuses a team's last admin, (c) that memberships disappear. Write the answers into this plan. If (a) leaves billing running or refuses, stop and ask. (check: Clerk's account page shows no Delete account; the facts are written here)
- [x] 2. **UI primitives.** Add `--text-name`, Button `pill` and `sm-pill`, `Panel inset="lg"` with `rounded`, `SideNav size="lg"` and `Dialog side="center"`, each shown on `/design-system`. Check the `UserProfile` start paths (`/security`, `/billing`, `/organization-billing`) in the browser. (check: lint, typecheck, and the design system shows them with the existing 32 button combinations unchanged)
- [x] 3. **Deletion data layer.** `lib/data/deletion.ts`: `softDeleteChat`, `purgeChat`, `markAccountClosing`, `purgePersonal` (steps 2 to 5), `resumeStuckIn`. `lib/cloudinary/uploads.ts`: `listUploads(userId)`. `ensureActor`'s guard and `AccountClosingError`. `Session.isAdmin` and `canDelete` in `listChats`. `npm run sweep` purges deleted chats. (check: typecheck; `npm run check:jobs` and `npm run check:credits` still pass)
- [x] 4. **`npm run check:deletion`** (0 AI) proves on the database and the real Cloudinary account:
   - Chats: another workspace's chat is `not_found`. A teammate who neither started the chat nor is an admin gets `not_allowed`, while the creator and an admin succeed. A repeat is harmless. A press racing the delete either queues first or gets `not_found`. Purging waits while a job runs. After the purge, every image is gone (a signed URL is 404) and its rows are gone. Ledger rows remain with `generationId` null, and `audit:credits` is clean.
   - Account: after the mark, `queuePrompt`, `createChatWithUpload` and `startUpload` are refused. With a job in flight the answer is `finishing`. It then **crashes after each step in turn** (marked, half the destroys done, destroys done but rows not deleted, rows deleted but Clerk not called) and runs again, and the end state is always the same. The team chat they wrote stays with the User tombstone, and its photo is still in Cloudinary (200) with its `ProductRead` kept. A leftover upload with no chat is destroyed. The Personal `Workspace`, `Usage` and `CreditEntry` rows are gone.
   - Clerk: a test user who is the only admin of a test team is refused before anything is touched. After a second admin is added, it passes and Clerk answers 404 for the user. Test orgs and users are cleaned up.
   (check: `npm run check:deletion` ✅)
- [x] 5. **Actions.** `deleteChat` in `app/studio/actions.ts` and `deleteAccount` in `app/profile/actions.ts`, both with the session check first. `AccountClosingError` answered in every studio action. (check: `npm run check:auth` ✅)
- [x] 6. **Delete chat UI.** The ⋯ menu, the confirm dialog, leaving a deleted open chat for `/studio`, and Delete on the older chat note. (check: in the browser, a Personal chat deleted from the sidebar and from the phone sheet; a teammate sees no Delete on another's chat)
- [x] 7. **The profile page.** `app/profile/{layout,page,error}.tsx`, `components/profile/*`, the cropped photo, the Profile item in the account menu. (check: screenshots at 1440 and 390 compared with the design, no overflow at 768 and 1024, in Personal on Free and Pro, and in a team with and without a plan)
- [x] 8. **Delete account UI.** The panel and the dialog with every answer state. (check: in the browser, the sole admin refusal names the team; the finishing message appears while a job runs)
- [x] 9. **End to end** (2 generations). A fresh `+clerk_test` user: upload, Generate 2, a team chat with a teammate, Pro with the test card. Delete one chat, then delete the account. Confirm the Clerk user is gone, every Personal image is 404 in Cloudinary, the team chat shows "Former member" to the teammate, and `audit:credits` is clean. (check: evidence listed under Verification)
- [x] 10. **Docs.** `docs/data-model.md`: the account deletion rule (in app, Clerk last, the guard, the tombstone), the chat purge deleting the `ProductRead`, and the webhook line removed. (check: read through)

## Files

- Create: `app/profile/layout.tsx`, `app/profile/page.tsx`, `app/profile/error.tsx`, `app/profile/actions.ts`; `components/profile/` (`profile-photo-card.tsx`, `profile-nav.tsx`, `identity-row.tsx`, `plan-panel.tsx`, `billing-date.tsx`, `usage-panel.tsx`, `account-panel.tsx`, `delete-account.tsx`, `skeletons.tsx`); `components/studio/chat-options.tsx`, `components/studio/delete-chat-dialog.tsx`; `lib/data/deletion.ts`; `lib/clerk/account.ts` (`soleAdminTeams`, `deleteClerkUser`); `public/profile/portrait.jpg`; `scripts/check-deletion.ts`; `app/design-system/_parts/profile-states.tsx`.
- Change: `lib/auth.ts` (`isAdmin`); `lib/data/identity.ts` (the guard); `lib/data/studio.ts` and `lib/data/types.ts` (`canDelete`); `lib/cloudinary/uploads.ts` (`listUploads`); `lib/jobs/recover.ts` (`resumeStuckIn`); `app/studio/actions.ts` (`deleteChat`, `AccountClosingError`, the upload guard); `components/studio/chat-list.tsx`, `old-chat-note.tsx`, `account-menu.tsx` (Profile item), `studio-header.tsx` (optional `active`); `components/ui/app-header.tsx`, `button.tsx`, `panel.tsx`, `side-nav.tsx`, `dialog.tsx`; `app/globals.css` (`--text-name`); `app/design-system/page.tsx`; `scripts/sweep.ts`; `package.json` (`check:deletion`); `docs/data-model.md`; `prompts/README.md`; `AGENTS.md` at close-out (with your OK).

## Acceptance criteria

- WHEN a signed in person opens `/profile` THE APP SHALL show their Clerk name, email, photo, join date, password state and connected accounts, the open workspace's plan, next billing date, generations used and left this month, and the reset date.
- WHEN they edit their name or photo in Clerk's modal THE APP SHALL show the change without a reload.
- WHEN they press Manage Plan or Plan & Billing THE APP SHALL open Clerk's billing screen for the open workspace, and on Free it SHALL open checkout instead.
- WHEN someone deletes a chat THE APP SHALL hide it at once for the whole workspace, remove its images from Cloudinary and its rows from Postgres once no job runs in it, keep its ledger entries, and return no generations.
- WHEN a teammate who neither started a team chat nor is an admin tries to delete it THE APP SHALL refuse.
- WHEN a person who is the only admin of any team asks to delete their account THE APP SHALL refuse before removing anything, and name the teams.
- WHEN an account deletion step fails THE APP SHALL say what is done and what is left, and pressing Delete again SHALL finish it.
- WHEN an account is deleted THE APP SHALL have removed every Personal image, chat, usage and ledger row, kept their team chats, product photos and reads with the teams, and deleted the Clerk user last.
- WHILE an account is being deleted THE APP SHALL refuse new presses, chats and uploads from that person.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`, `npm run check:auth`, `npm run check:deletion`, `npm run check:jobs`, `npm run check:credits`, `npm run check:teams`, `npm run audit:credits`, and `npx prisma migration status` (no change).
- **Proves the principle:** `check:deletion` crashes the account deletion after each step in turn and runs it again, and the end state is identical every time. A press racing the chat delete either queues first or gets `not_found`, never a job in a purged chat.
- Pages: `/profile` at 1440 and 390 side by side with the design, plus 768 and 1024 for overflow, in Personal on Free and Pro and in a team with and without a plan. The chat menu and both dialogs at 1440 and 390.
- Cloudinary: after the end to end run, signed URLs for the deleted chat's upload, its `generations/<id>`, and a leftover upload all answer 404, and the team chat's photo answers 200.
- Postgres (Studio): no `Workspace`, `Chat`, `Usage` or `CreditEntry` rows with the deleted person's Personal id, the `User` row with `deletedAt` set, and their team messages still there.
- Clerk: the user is 404 in the Backend API, the subscription is in whatever state step 1 found, and the teammate sees "Former member" on their prompts.

## Risks and open questions

- **Active subscription on deletion.** Clerk's docs don't say what `deleteUser` does to an active Pro subscription. Step 1 finds out with the test card before anything is built on it, and I'll stop and ask if it keeps billing or refuses.
- **Experimental start paths.** `__experimental_startPath` and the page paths may change in a Clerk update. Each button falls back to opening the modal on its first page.
- **Dashboard deletions skip our cleanup.** Deleting a user in the Clerk Dashboard, or through Clerk's API outside the app, leaves their Personal data behind. A `user.deleted` webhook that runs the same `purgePersonal` would close this, but it's out of scope.
- **Long requests.** An account with hundreds of images makes hundreds of destroy calls in one server action (five at a time, about 1 s each). That's fine in dev. In production on a function time limit, the action may time out partway through, which is safe because pressing again continues.
- **An upload signed before the mark** can land after step 4 lists the folder (signatures last an hour). It would stay in Cloudinary with no row. A later sweep of `uploads/<tombstoned userId>/` could catch it.
- **Deleted teams** keep their rows and images until team cleanup is built (out of scope, as you chose).

## Result

Shipped as planned, with no migration. Spent **2 real generations**, the budget: one Generate with 2 variations in the end to end run, both succeeded. Each photo uploaded in the browser also ran its usual AI Vision read (3 reads, about 90 tokens each). Pro was bought twice with Clerk's test card, so no money moved. `check:deletion` spent 0 generations.

- **Step 1 is half done.** The facts are in, but Clerk's own "Delete account" is still on in the instance's Security screen (checked in the browser). The Clerk MCP needs a new sign in (`/mcp`), or you can switch it off in the Dashboard. Until then, someone could delete their account in Clerk's modal and leave their Personal data behind.
- **How it differed from the plan:**
  - The two column layout starts at 1280 px (`xl`), not 1024. At 1024 the 418:881 split leaves the left column 309 px wide, "Account Settings" wraps, and the plan panel's date runs into its button. The panels' three cells sit in a row from 1024, stacked below.
  - The design draws the "AdMuse Creative Profile" caption and the mark into the photo, so the cropped placeholder carries them. There's no overlay of our own.
  - `Dialog` now reacts only to its own `close` event. React passes a nested dialog's `close` up the component tree, so the confirm dialog closed the phone sheet it was opened from (found in the browser).
  - After `deleteUser`, `clerk.signOut()` never settles, because the session ended with the user. The dialog gives it 3 s, then does a full load of `/sign-in`.
  - Clerk styles a custom `UserButton.Link` apart from its own items (muted), so the account menu's Profile item gets `userButtonPopoverCustomItemButton`. Menu items must be an element, not a wrapper component, because Clerk matches its children by type.
  - The confirm word lives in `lib/account/confirm.ts`: a `"use server"` file can only export functions, and the client can't import it from the deletion module without bundling the database.
- **Evidence:** the 14 `check:deletion` checks, including a crash after each step and then a rerun. In the browser, the chat menu and dialog at 1440 and 390, the phone sheet staying open, a plain teammate's disabled Delete, the older chat note's Delete, the profile at 1440, 1280, 1024, 768 and 390 (no overflow) on Free, Pro, a team member and a team admin, Clerk's Profile details, Security and Billing opened from our buttons, the only admin refusal naming the team, "finishing" with a job running, and the end to end run. That run deleted Eli in 7.1 s. Every Personal image answered not found, the team photo stayed, Fay saw "Former member", Clerk answered 404, Eli's Pro item was gone from Clerk's subscription items, and the credit audit was clean across the database.
- **One short prompt that would have produced this in one pass:** "Build /profile from the design: identity and account rows live from Clerk with useUser, the open workspace's plan and pool from getPlanView, the billing date from useSubscription, two columns from 1280. Every edit button opens Clerk's modal at /security, /billing or /organization-billing. Add delete chat (creator or team admin, soft delete then purge images then rows) and delete account (refuse a team's only admin, mark, wait for jobs, purge, unheld uploads, rows, Clerk last; keep a User tombstone and team photos). Prove it with a crash after each step. Turn off Clerk's own self-deletion. Watch for nested dialog close events and signOut after deleteUser."

## What we learned

Delete outside in. Mark first so nothing new can start, destroy the images while the rows that name them still exist, then delete the rows, and do the one thing that can't be found again (the Clerk user) last. When every step can be repeated and the order keeps the trail intact, "press it again" is the whole recovery story, and a check that crashes after each step proves it. The guard that makes the mark stick is a share lock on the User row inside every write. That only works without deadlocks if the mark takes its locks in the same order a press does.
