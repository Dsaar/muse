# 04 · The database: first migration, dev data, studio reads from Postgres

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Create the database we planned using the prisma skills, exactly as written in our data model document, in one first migration. Then move the sample chats into it as development data for my account and read them from the database instead of the sample file, so each user only ever sees their own. If anything we planned doesn't fit Prisma, ask me before changing it."

## Goal

The seven tables in `docs/data-model.md` exist in Postgres, created by one committed migration, with every check, partial index and composite foreign key the model lists. A seed script puts the sample chats into that database as dev data for the user's Clerk account, plus one chat owned by a second dev user. The studio (sidebar, chat page, poll route, download route and usage pill) reads only from the database, scoped by the caller's `userId`, so each user sees only their own chats. A chat id that isn't yours returns the same 404 as one that doesn't exist. The sample file is deleted.

## Out of scope

- **Writes from the app.** Generating, editing, uploading and renaming come in later plans. The composer stays disabled. That's also why the thin `User` row "inserted with the first write" waits: the app makes no writes yet, and the seed inserts the dev users itself.
- **Cloudinary.** There is no `lib/cloudinary/` and no keys yet. Seeded assets point at the local files in `public/studio-samples/` through one mapping function (decision below).
- **Entitlements and billing.** The plan stays hardcoded to `pro` in `getUsage`, as it is today. The Free 30 day history filter needs `has()`, so it waits for the billing plan.
- **The `user.deleted` webhook, the sweeper, `npm run sweep`, `npm run audit:credits` and `npm run check:credits`.** The data model's "For the database plan" note asked to approve `CLERK_WEBHOOK_SIGNING_SECRET`, the endpoint and the 30 day window here. They belong with account deletion, the failure handling plan and billing, so they're deferred and listed in AGENTS.md's commands as "added with …" already.
- **Production.** No deploy and no production database.

## Decisions

Answered by the user (question panel, 23 Dec 2026):

- **The ledger rule is relaxed** (it didn't fit our own model). The model required a `charge` or `refund` to have a `generationId`, but it also sets `generationId` to null when a chat is purged. Tested on Postgres (PGlite with the planned SQL), the purge failed with 23514. Now `charge` needs `delta > 0` and `refund` needs `delta < 0`. The code that writes them always sets `generationId`, the FK keeps `ON DELETE SET NULL`, and the unique `(generationId, reason)` index still blocks a second charge or refund. Tested: the purge works, and all 4 ledger rows stay with `generationId` null.
- **`Chat.selectedAssetId` uses the composite FK with `NO ACTION`** (it didn't fit Prisma). Prisma 8 refuses composite `onDelete: SetNull` (`CONTRACT.VALIDATION_FAILED: onDelete setNull on foreign key column "id" which is NOT NULL`), because Postgres would null `Chat.id` too, and Prisma has no `SET NULL (column)` form. With `NO ACTION`, the picked image must still be in the same chat (tested: picking another chat's asset fails with 23503). Deleting a chat or an account works (tested). Deleting a picked asset on its own is refused (23503), and no flow does that, because assets only go with their chat or account. A future flow that deletes one asset clears the pick in the same transaction. I also tried keeping the composite FK and adding a single-column `SET NULL` FK. Prisma accepts it, but Postgres runs the composite check first and still refuses the delete, so it was dropped.
- **Sample images stay local for now.** Seeded assets get `publicId` `dev-samples/<file>`, `cloudinaryAssetId` `dev-sample-<file>` (placeholders, unique), `version` 1, and the real `width`, `height`, `format` and `bytes` of the file. `imageRef()` in `lib/data/images.ts` is the only code that builds image URLs. For `dev-samples/` ids it returns `/studio-samples/<file>`, and the uploads plan swaps in signed Cloudinary URLs there. It costs nothing.

Defaults picked (say if any is wrong):

- **Files go where AGENTS.md says, not where the skill's scaffold puts them.** The contract is `prisma/contract.prisma`, the emitted `prisma/contract.json` and `prisma/contract.d.ts` sit beside it, the client is `prisma/db.ts`, and migrations are under `migrations/app/` (Prisma 8 puts the app's space folder `app/` inside `migrations/`).
- **Enums are Prisma 8 enums**: a `text` column with a generated `CHECK (… IN (…))`, not a native Postgres `CREATE TYPE`. The values and the enforcement match the model, and it's Prisma 8's own enum.
- **Ids are native `uuid` columns made by the client as UUID v7** (`@onCreate(uuid(7))`), so they sort by time and the job knows its Cloudinary id before the insert. `User.id` is the Clerk id (`text`).
- **Times are `timestamptz(3)` with `DEFAULT now()`**, so the clock is the database's, and Cache Components never sees a `new Date()` for an insert. `periodStart` is a `date`, read as `"2026-12-01"`.
- **No separate `(messageId)` index.** The model asks for one for polling. Prisma already adds `(messageId, userId)` for the composite FK, and that serves the poll, which filters by both, so a second index would only slow writes. Prisma also adds an index for each FK, so these extra indexes appear in the SQL: `Chat(userId)`, `Chat(id, selectedAssetId)`, `Asset(chatId, userId)`, `Asset(chatId, parentId)`, `Message(chatId, userId)`, `Message(chatId, sourceAssetId)`, `Generation(userId)`, `CreditEntry(userId)`, `CreditEntry(generationId)`, `Usage(userId)`.
- **Links inside a chat are `NO ACTION`**: `Message.sourceAssetId`, `Asset.parentId`, `Asset.generationId`, `Generation.retryOfId` and `Chat.selectedAssetId`. The model names no `onDelete` for them. `NO ACTION` is checked at the end of the statement, so the chat's cascade deletes the whole tree in one statement (tested). `RESTRICT` would check mid-cascade.
- **The prompt check is literal**, "at most 500" (`prompt IS NULL OR char_length(prompt) <= 500`). A required prompt can't be empty at the boundary, because zod checks 1 to 500.
- **The Generation status checks are literal.** Queued means `startedAt` is null. `finishedAt` is set exactly when the job succeeded or failed. The error fields are null unless it failed. A job may fail straight from queued (a start refused before it ran), so running doesn't require `startedAt` in the database.
- **Dependencies, all pinned exactly** (AGENTS.md: ask before adding): `@prisma/orm-postgres`, `@prisma/orm-framework`, `@prisma/orm-family-sql`, `@prisma/orm-target-postgres` and `@prisma/orm-toolchain` at `8.0.1` (the skill says the app lists the platform packages itself so there is one copy of each), `pg` `8.23.1`, `temporal-polyfill` `1.0.9` and `dotenv` `17.4.2` (required peers, and the config's `import "dotenv/config"`), and `zod` `4.6.7`, plus `@types/pg` `8.23.1` and `tsx` `4.23.16` (for the seed) in devDependencies. Most are already in `node_modules` as the `prisma` CLI's dependencies. Listing them makes them ours. `prisma` itself moves from devDependencies to an exact pin, which it already is.
- **zod replaces the hand-written `parseId`** (plan 02 said the database plan would). Ids are UUIDs now, and a malformed one must be a 404 or 400, never a Postgres `22P02` error turned into a 500. `lib/studio/params.ts` keeps its two function names, built on zod.
- **The seed is `npx tsx prisma/seed.ts --user <clerkUserId>`.** It refuses to run when `NODE_ENV` is `production`. It's idempotent: fixed UUIDs, and a chat that already exists is skipped whole. Times are relative to when it runs, as the sample's were. The user's dev account is `user_3NoiqFbIhGs9wHbvT3fGuwzt2r4` (matched locally by email through Clerk's Backend API, because the Clerk MCP needs signing in again). The second owner is `user_dev_other`, a made-up id no one can sign in as, for the 404 check.
- **The seed follows every rule that spans tables**, so the future audit passes on it. Each sample generation costs 1 and has one `charge` entry. Each failed one also has a `refund` entry and an `errorCode` (`timeout`). `Usage.used` is charges minus refunds in the period of each charge's `createdAt`. Running jobs have `startedAt`. Queued and running jobs stay frozen, as in the sample, until the sweeper plan fails and refunds stuck jobs.
- **Each chat in the seed gets one `upload` asset** (its product photo). Each result is a `generated` asset whose `parentId` is the upload, and each sample message is a `generate` message whose `sourceAssetId` is the upload. The perfume chat keeps `asset_perfume_1` picked.
- **Alt text follows the model**: "Product photo" for the upload, and for a result, "Variation N: <prompt cut to 80>". The sample's hand-written alt texts go.
- **The sample error chat goes.** `BROKEN_CHAT_ID` existed only to show the error state. The real error state is now checked by pointing the dev server at an unreachable database.
- **The "sample data" label goes.** `dataSource` and the `sample` prop are removed. The disabled composer and retry button say "Not connected yet", because "this studio shows sample data" stops being true.
- **The view types change as the model says**: `Message.kind` widens to the five kinds, `prompt` becomes `string | null`, and `sourceAssetId` becomes `string`. The conversation shows a tag for every kind but generate (Edit, Background, Remove, 16:9), and `assistantLine` treats every kind but generate as one result.
- **`periodStart(date)` lives in `lib/entitlements.ts`**, as the model says. It's the only thing in that file until billing adds `has()`.
- **Emitted artefacts are committed**, and `prebuild` runs `prisma contract emit` (the skill's workaround, since Next has no Prisma plugin), so `typecheck` and `build` never see a stale contract. A `db:emit` script runs it by hand.
- **One client on `globalThis` in dev** (AGENTS.md gotcha), and a module singleton in production. It's never closed in the server. The seed closes it.
- **The `sslmode=require` warning.** `pg` warns that `require` will change meaning in v9. The fix is `sslmode=verify-full` in `DATABASE_URL`, which only the user can edit (`.env` is never read by the agent).

## Context

- Read: `docs/data-model.md` (the agreed model), `AGENTS.md`, `lib/data/studio.ts`, `lib/data/types.ts`, `lib/data/sample/fixtures.ts`, `lib/studio/params.ts`, `lib/studio/assistant-line.ts`, `components/studio/conversation.tsx`, both route handlers, `app/studio/page.tsx`, `app/studio/[chatId]/page.tsx`, `next.config.ts`, `tsconfig.json`, `package.json`, `prisma.config.ts`, `scripts/check-auth.mjs`, plan 03.
- Skill `prisma-8` (version 8.0.1, matching the installed packages): `SKILL.md`, `references/quickstart.md`, `contract.md`, `runtime.md`, `migrations.md` (key concepts, plan and apply), `migration-model.md`, `database-connection.md`, `build.md`, and the ORM read sections of `queries-postgres.md`. To read before building: `queries-postgres.md` § ORM writes, Transactions and the SQL builder's raw SQL (for the seed's `Usage` upsert).
- Installed: `prisma` 8.0.1 (with `@prisma/orm-postgres` 8.0.1 underneath it), `next` 16.5.3, Node 26.14 locally (`.nvmrc` 24).
- Database: `DATABASE_URL` is a Prisma Postgres database (`db.prisma.io`), reachable, and empty (`prisma db schema`, read only). There is no `CLAIM_URL`, so it was made in the Prisma console, not `create-db`.
- **Proven before planning** (scratch copy, nothing in the project or the database changed): the contract in the appendix emits, `migration plan --name init` writes 48 operations from the empty database, and the SQL holds all 19 hand-written checks, 5 generated enum checks, 5 partial indexes and 6 composite FKs. The planned SQL run on PGlite (Postgres in process, bundled in `@prisma/dev`) gave: chat purge OK (cascades assets, messages and jobs, keeps 4 ledger rows with `generationId` null), account delete OK (everything goes), picked asset deleted alone refused, and another chat's asset picked refused.
- Builds on plans 02 (studio, view types) and 03 (`requireUserId()`, the proxy).

## Design

- **Principle:** one source of truth per fact, with the database as the backstop. Every rule the model states that a row can check on its own is a constraint, so a bug in later code fails loudly with a SQL state (23505, 23503, 23514) instead of writing bad money or ownership data. Ownership is one `WHERE "userId" = $1` on every query.
- **Data:** the seven tables of `docs/data-model.md` in the migration `migrations/app/<timestamp>_init` (48 operations, from the empty database). The full contract is in the appendix. Its changes from the model are the two answered decisions and the dropped duplicate index, written back into `docs/data-model.md` in step 7.
- **Flow (reads, the only path this plan builds):**
  1. A page's async component or a route handler calls `requireUserId()` (unchanged), then validates the id with zod. A malformed id is `notFound()` on pages and 400 on routes.
  2. `lib/data/studio.ts` runs reads through `db.orm.public.*`, each with `.where({ userId })` [network call to Postgres, no transaction: reads only]. `getChat` loads the chat, its assets, its messages, their generations and the job ids that have a `refund` entry. That's 4 to 5 queries, each scoped by `userId`, run in parallel after the chat is found.
  3. The data layer builds the view objects (`lib/data/types.ts`). `imageRef()` turns an asset into `{ src, width, height, alt }`. `generations` is the newest job in each slot. `fill169` is the result of the image's `fill169` message. `refunded` comes from the refund entry. `updatedAt` is `lastActivityAt`.
  4. Not found and not yours both return `null`, which is `notFound()` (streamed, 200 plus `noindex`) on pages and a real 404 on routes.
- **Flow (seed, dev only):** for each sample chat, one transaction [transaction] inserts the users (on conflict do nothing), then Chat, the upload Asset, Message, Generations, result Assets, the Chat's pick, and the CreditEntries. It ends with the `Usage` upsert (`insert … on conflict ("userId", "periodStart") do update set used = "Usage".used + excluded.used`) through `db.raw.sql`. It makes no network call except to Postgres.
- **Invariants:** 1 (ownership): every query filters by `userId`, children reach their chat through composite FKs, and the check is one script plus a manual 404 test. 2 (credits move only in a transaction): the seed writes charges, refunds and `Usage` in the same transaction as the jobs. 3 (idempotency): the unique keys exist (`Message (userId, idempotencyKey)`, `Generation.idempotencyKey`, `CreditEntry (generationId, reason)`), and the seed's fixed ids make re-running safe. 4 (status forward only): enum and timestamp checks are in place, and nothing moves status yet. 6 (immutable pixels): `parentId` is in place, and only the pick and the headline are mutable by design. 7: the partial unique index `fill169` once per image is in place. 8: `Generation.id` is the uuid used for `generations/<id>`. 9 (validate at boundaries): zod on ids now, and the checks as the backstop. Invariants 5 and 10 aren't touched, because no external call is added.
- **Failure modes:** the database is down or slow → the read throws, the studio's existing `error.tsx` shows, and the poll route answers 500 so the client keeps polling. Migration fails midway → Prisma runs it in one transaction, so nothing is committed, and the fix goes in the contract with a new plan of the migration (it was never applied). Seed dies midway → that chat's transaction rolls back, and re-running skips finished chats and redoes the rest. Stale `contract.json` → `prebuild` re-emits, and `migration status` or `db verify` shows drift.
- **Trade-offs:** constraints in the database, with zod at the edge, over zod only. That's two places to change a rule, but money and ownership survive a code bug. The strongest rejected option was `db update` for a faster dev loop: AGENTS.md forbids it, and the user asked for one committed first migration.

## Cost

Zero generations and zero Cloudinary credits. The only external service is the existing Prisma Postgres database: one migration, about 30 seed rows per chat, and reads.

## Steps

- [x] 1. **Dependencies and config.** Add the pinned packages above, then `prisma.config.ts` as the envelope (`import "dotenv/config"`, `ormConfig({ contract: "./prisma/contract.prisma", db: { connection: process.env["DATABASE_URL"] } })`, keeping `skills`). Scripts: `db:emit`, and `prebuild` → `prisma contract emit`. (check: `npm ls` shows one copy of each `@prisma/orm-*` at 8.0.1, and `npx prisma --version` runs)
- [x] 2. **Contract.** `prisma/contract.prisma` exactly as in the appendix, then `npx prisma contract emit`. (check: emit succeeds, and `contract.json` and `contract.d.ts` sit beside the contract)
- [x] 3. **First migration.** `npx prisma migration plan --name init`. Read the SQL (`npx prisma migration show <dir>`) and tick off every check, partial index, composite FK and `ON DELETE` against the appendix. Then `npx prisma db migrate`, which also writes the `db` ref. (check: `npx prisma migration status` is clean, `npx prisma db verify` exits 0, and `db schema` lists the 7 tables)
- [x] 4. **Client.** `prisma/db.ts` (contract from JSON, `postgres({ contract, url })`, kept on `globalThis` outside production). (check: a 3 line `tsx` script reads `db.orm.public.User.first()` and closes)
- [x] 5. **Seed.** `prisma/seed.ts --user <id>`: the five sample chats for the user and one for `user_dev_other`, with fixed UUIDs, consistent ledger and `Usage`, one transaction per chat, and skip if the chat exists. Then run it for `user_3NoiqFbIhGs9wHbvT3fGuwzt2r4` twice. (check: row counts are 6 chats, 6 uploads, 4 results, 6 messages, 14 jobs, 14 charges, 3 refunds, and the second run adds nothing. A SQL check shows `Usage.used` = sum of charge and refund deltas per user and period)
- [x] 6. **Data layer.** Rewrite `lib/data/studio.ts` against the database with the same five functions and signatures. Add `lib/data/images.ts` (`imageRef`) and `lib/entitlements.ts` (`periodStart`), update `lib/data/types.ts`, and rebuild `lib/studio/params.ts` on zod (UUID ids). Update `conversation.tsx` and `assistant-line.ts` for the widened kinds. Remove `dataSource`, the `sample` prop and label, and the "sample data" copy. Delete `lib/data/sample/`. (check: lint, typecheck, build. `/studio` lists 5 chats for the dev account, and the perfume chat shows 3 variations with the first picked)
- [x] 7. **Model doc and verify.** Update `docs/data-model.md` with the two decisions and the index note, run every check in Verification, screenshot at 1440 and 390, then close out (`## Result`, `## What we learned`, index, proposed AGENTS.md lines). (check: the Verification list, all ✅)

## Files

- Create: `prisma/contract.prisma`, `prisma/contract.json`, `prisma/contract.d.ts` (emitted), `prisma/db.ts`, `prisma/seed.ts`, `migrations/app/<timestamp>_init/{migration.json,ops.json,migration.ts}`, `migrations/app/refs/db.json`, `migrations/snapshots/<hash>/…`, `lib/data/images.ts`, `lib/entitlements.ts`.
- Change: `package.json`, `package-lock.json`, `prisma.config.ts`, `lib/data/studio.ts`, `lib/data/types.ts`, `lib/studio/params.ts`, `lib/studio/assistant-line.ts`, `components/studio/{conversation,conversation-top-bar,empty-studio,chat-workspace,composer,variation-tile}.tsx`, `app/studio/page.tsx`, `app/studio/[chatId]/page.tsx`, `docs/data-model.md`, `prompts/README.md`, `AGENTS.md` (proposed at close-out, saved only after asking).
- Delete: `lib/data/sample/fixtures.ts`.

## Acceptance criteria

- WHEN the migration has been applied THE DATABASE SHALL have the 7 tables with every check, partial index and composite FK in the appendix, and `npx prisma migration status` SHALL report nothing pending.
- WHEN the dev account opens `/studio` THE APP SHALL list its 5 seeded chats, newest first, read from Postgres.
- WHEN any signed in user opens a chat id that belongs to someone else THE APP SHALL show the same not found page as for an id that doesn't exist, and `/api/messages/<their message id>` SHALL return 404.
- WHEN a different signed in user (another dev account) opens `/studio` THE APP SHALL show the empty studio with none of the dev account's chats.
- WHEN an id in a URL is not a UUID THE APP SHALL answer not found (page) or 400 (route), never 500.
- WHEN the seed runs a second time THE DATABASE SHALL be unchanged.
- WHEN a chat is deleted THE DATABASE SHALL delete its messages, jobs and assets, and keep its ledger rows with `generationId` null.
- WHEN the database can't be reached THE STUDIO SHALL show its error state.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`, `npm run check:auth`.
- `npx prisma migration status` and `npx prisma db verify`, with their output shown.
- The migration SQL with each constraint ticked against the appendix.
- Seed: the row counts and the ledger consistency query, before and after the second run.
- **Ownership (the principle):** signed in as the dev account, `curl` with its session on `/api/messages/<user_dev_other's message id>` gives 404, `/studio/<user_dev_other's chat id>` gives the not found page, and the same for a random UUID. A second dev account (the existing `+clerk_test` user, code 424242) sees an empty studio.
- **Constraints as the backstop** (in one transaction that is always rolled back on the real database, so no data changes): a duplicate `Message (userId, idempotencyKey)` gives 23505, a second `refund` for a job gives 23505, a `Generation` with `status = 'queued'` and `startedAt` set gives 23514, and an `Asset` picked from another chat gives 23503. Then delete one seeded chat inside the same rolled-back transaction and count that its ledger rows remain with `generationId` null.
- Bad id: `/studio/not-a-uuid` gives not found, and `/api/messages/not-a-uuid` gives 400.
- Error state: `DATABASE_URL=postgres://localhost:1/x npm run dev` (pointing at a port nothing listens on), and the chat page shows the error state.
- Screenshots of `/studio` and the perfume chat at 1440 px and 390 px compared with plan 02's screenshots, with no overflow at 1024 px.

## Risks and open questions

- **Next.js and Prisma 8 together are untested here.** The risks are Turbopack with `import … with { type: "json" }`, and whether `@prisma/orm-*` must be listed in `serverExternalPackages` (`pg` is external by default). If the build fails, adding them to `serverExternalPackages` is a config change I'd make and report, not a new dependency.
- **Cache Components.** Database reads inside the existing `<Suspense>` boundaries are dynamic already, because `requireUserId()` reads the session first. To confirm in the build output.
- **Frozen in-flight jobs** in the dev data poll every 2 s forever, as they did with the sample, until the sweeper plan.
- **Prisma 8 is a release candidate line.** Everything is pinned to 8.0.1, and the skill matches it.

## Result

**Shipped as planned, with three changes found while building.**

- **The migration** `migrations/app/20261223T0622_init` has 48 operations, not 49. The 49 was counted before the duplicate `(messageId)` index was dropped. It was applied to the Prisma Postgres database: `migration status` reports up to date, and `db verify` exits 0.
- **The seed** wrote 2 users, 6 chats, 6 uploads, 4 results, 6 messages, 14 jobs, 14 charges and 3 refunds. `Usage.used` equals the ledger (9 for the dev account, 2 for `user_dev_other`), and a second run skipped every chat.
- **The studio reads only from Postgres.** The dev account sees its 5 chats, and the perfume chat shows 3 variations with the first picked. The header shows 191 credits (200 − 9). The `+clerk_test` account sees an empty studio with 200 credits. For a foreign chat, a random UUID and `not-a-uuid`, pages show not found. The poll route gives 404 for foreign and random ids and 400 for `not-a-uuid`. There's no horizontal overflow at 390 or 1024 px.
- **The backstop on the real database** (one transaction, rolled back): a duplicate message key and a second refund gave 23505, a queued job with `startedAt` gave 23514, and picking another chat's image gave 23503. All four arrive as `error.sqlState`. Purging the perfume chat kept all 15 ledger rows, with 3 now having `generationId` null.

**Changes from the plan:**

1. **`await io()` before every query.** The Prisma runtime calls `crypto.randomUUID()` for each query's activity id. Under Cache Components with partial prefetching, Next refused that during prerendering, even after `requireUserId()` had read the session. Every function in `lib/data/studio.ts` now awaits `io()` first.
2. **The studio frame survives a database outage.** The layout's chat list and the header's usage read the database too, and an error thrown in a layout skips that segment's `error.tsx`, which gave Next's bare "This page couldn't load". Now a failed chat list shows "Couldn't load chats", the header drops its credits pill, and the page's `error.tsx` shows (checked with `next start` against a closed port). The session check's redirect isn't caught.
3. **ESLint ignores** the synced skill folders (`.agents`, `.claude`, `.cursor`, `.devin`) and the emitted `prisma/contract.d.ts` and `migrations/`. Linting them gave 308 problems in vendored and generated code.

**Left open:**

- **A hydration warning** from Clerk's `UserButton` inside `ClerkLoaded` in the header account menu (plan 03). It shows on reload once clerk-js is cached. It isn't from this plan.
- **The `sslmode=require` warning** from `pg`. The user can change `DATABASE_URL` to `sslmode=verify-full`.
- **The `.cursor/` and `.devin/` folders, and the Composer and Platform skills,** came from `prisma skills sync` and are left uncommitted for the user to decide.

**One prompt that would have produced this in one pass:** "Build docs/data-model.md as one Prisma 8 migration (composite SET NULL becomes NO ACTION, and charge and refund don't require generationId so purges keep the ledger), seed the sample chats for user_… plus one foreign chat, read the studio from Postgres with zod UUID ids and `await io()` before each query, and keep the studio frame up when the database is down."

## What we learned

Constraints in a design document are only claims until they run against a real database. Two of ours contradicted each other (a ledger rule against the purge's `SET NULL`) or couldn't be expressed (a composite `SET NULL`), and a ten minute PGlite test found both before any migration existed. A layout that reads data is a single point of failure, because its errors skip the error boundary of the page inside it, so layout reads should degrade on their own.

## Appendix: the contract

Verified as written: emits, plans to 48 operations, and passes the cascade tests above.

```prisma
// use prisma-8

capabilities {
  +postgres18
  +postgresDriver
}

enum MessageKind {
  @@type("pg/text@1")
  generate   = "generate"
  edit       = "edit"
  background = "background"
  remove     = "remove"
  fill169    = "fill169"
}

enum GenerationStatus {
  @@type("pg/text@1")
  queued    = "queued"
  running   = "running"
  succeeded = "succeeded"
  failed    = "failed"
}

enum AssetKind {
  @@type("pg/text@1")
  upload    = "upload"
  generated = "generated"
}

enum AssetFormat {
  @@type("pg/text@1")
  jpg  = "jpg"
  png  = "png"
  webp = "webp"
}

enum CreditReason {
  @@type("pg/text@1")
  charge     = "charge"
  refund     = "refund"
  grant      = "grant"
  adjustment = "adjustment"
}

model User {
  id        String    @id
  createdAt DateTime  @default(now())
  deletedAt DateTime?

  chats         Chat[]
  usage         Usage[]
  creditEntries CreditEntry[]
  generations   Generation[]
}

model Chat {
  id              Uuid      @id @onCreate(uuid(7))
  userId          String
  title           String
  selectedAssetId Uuid?
  createdAt       DateTime  @default(now())
  lastActivityAt  DateTime  @default(now())
  deletedAt       DateTime?

  user          User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  selectedAsset Asset?    @relation("ChatSelectedAsset", fields: [id, selectedAssetId], references: [chatId, id], onDelete: NoAction)
  messages      Message[]
  assets        Asset[]   @relation("ChatAssets")

  @@unique([id, userId])
  @@index([userId, sort(lastActivityAt, Desc)], where: sql`"deletedAt" IS NULL`)
  @@check(expression: sql`char_length(title) BETWEEN 1 AND 60`, name: "chat_title_length")
}

model Message {
  id             Uuid        @id @onCreate(uuid(7))
  userId         String
  chatId         Uuid
  kind           MessageKind
  prompt         String?
  sourceAssetId  Uuid
  variationCount Int(storage: int2)
  idempotencyKey String
  createdAt      DateTime    @default(now())

  chat        Chat         @relation(fields: [chatId, userId], references: [id, userId], onDelete: Cascade)
  sourceAsset Asset        @relation("MessageSource", fields: [chatId, sourceAssetId], references: [chatId, id], onDelete: NoAction)
  generations Generation[]

  @@unique([id, userId])
  @@unique([userId, idempotencyKey])
  @@index([sourceAssetId], unique: true, where: sql`kind = 'fill169'`, name: "message_fill169_once")
  @@index([chatId, createdAt])
  @@check(expression: sql`prompt IS NULL OR char_length(prompt) <= 500`, name: "message_prompt_length")
  @@check(expression: sql`(kind IN ('generate', 'edit', 'remove') AND prompt IS NOT NULL) OR kind = 'background' OR (kind = 'fill169' AND prompt IS NULL)`, name: "message_prompt_by_kind")
  @@check(expression: sql`"variationCount" BETWEEN 1 AND 4 AND (kind = 'generate' OR "variationCount" = 1)`, name: "message_variation_count")
}

model Generation {
  id             Uuid             @id @onCreate(uuid(7))
  userId         String
  messageId      Uuid
  slot           Int(storage: int2)
  retryOfId      Uuid?            @unique
  status         GenerationStatus
  cost           Int(storage: int2)
  idempotencyKey String           @unique
  providerTaskId String?
  errorCode      String?
  errorMessage   String?
  createdAt      DateTime         @default(now())
  startedAt      DateTime?
  finishedAt     DateTime?

  user          User          @relation(fields: [userId], references: [id], onDelete: Cascade)
  message       Message       @relation(fields: [messageId, userId], references: [id, userId], onDelete: Cascade)
  retryOf       Generation?   @relation("GenerationRetry", fields: [retryOfId], references: [id], onDelete: NoAction)
  retry         Generation?   @relation("GenerationRetry")
  asset         Asset?        @relation("AssetGeneration")
  creditEntries CreditEntry[]

  @@index([status, startedAt], where: sql`status IN ('queued', 'running')`, name: "generation_sweep")
  @@check(expression: sql`slot BETWEEN 1 AND 4`, name: "generation_slot_range")
  @@check(expression: sql`cost >= 0`, name: "generation_cost_nonnegative")
  @@check(expression: sql`status <> 'queued' OR "startedAt" IS NULL`, name: "generation_queued_not_started")
  @@check(expression: sql`("finishedAt" IS NOT NULL) = (status IN ('succeeded', 'failed'))`, name: "generation_finished_when_final")
  @@check(expression: sql`status = 'failed' OR ("errorCode" IS NULL AND "errorMessage" IS NULL)`, name: "generation_error_only_failed")
  @@check(expression: sql`"errorMessage" IS NULL OR char_length("errorMessage") <= 500`, name: "generation_error_message_length")
}

model Asset {
  id                Uuid        @id @onCreate(uuid(7))
  userId            String
  chatId            Uuid
  kind              AssetKind
  generationId      Uuid?       @unique
  parentId          Uuid?
  publicId          String      @unique
  cloudinaryAssetId String      @unique
  version           Int
  width             Int
  height            Int
  format            AssetFormat
  bytes             Int
  headline          String?
  originalFilename  String?
  createdAt         DateTime    @default(now())

  chat       Chat        @relation("ChatAssets", fields: [chatId, userId], references: [id, userId], onDelete: Cascade)
  generation Generation? @relation("AssetGeneration", fields: [generationId], references: [id], onDelete: NoAction)
  parent     Asset?      @relation("AssetTree", fields: [chatId, parentId], references: [chatId, id], onDelete: NoAction)
  children   Asset[]     @relation("AssetTree")
  selectedBy Chat[]      @relation("ChatSelectedAsset")
  sourceOf   Message[]   @relation("MessageSource")

  @@unique([chatId, id])
  @@index([chatId], unique: true, where: sql`kind = 'upload'`, name: "asset_one_upload_per_chat")
  @@check(expression: sql`(kind = 'generated') = ("generationId" IS NOT NULL)`, name: "asset_generation_iff_generated")
  @@check(expression: sql`(kind = 'upload') = ("parentId" IS NULL)`, name: "asset_parent_iff_result")
  @@check(expression: sql`width > 0 AND height > 0`, name: "asset_dimensions_positive")
  @@check(expression: sql`kind <> 'upload' OR bytes <= 10485760`, name: "asset_upload_max_bytes")
  @@check(expression: sql`headline IS NULL OR char_length(headline) BETWEEN 1 AND 80`, name: "asset_headline_length")
  @@check(expression: sql`"originalFilename" IS NULL OR (kind = 'upload' AND char_length("originalFilename") <= 255)`, name: "asset_original_filename")
}

model Usage {
  userId      String
  periodStart Date
  used        Int    @default(0)
  granted     Int    @default(0)

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@id([userId, periodStart])
  @@check(expression: sql`used >= 0 AND granted >= 0`, name: "usage_nonnegative")
}

model CreditEntry {
  id           Uuid         @id @onCreate(uuid(7))
  userId       String
  periodStart  Date
  reason       CreditReason
  delta        Int
  generationId Uuid?
  note         String?
  createdAt    DateTime     @default(now())

  user       User        @relation(fields: [userId], references: [id], onDelete: Cascade)
  generation Generation? @relation(fields: [generationId], references: [id], onDelete: SetNull)

  @@index([generationId, reason], unique: true, where: sql`"generationId" IS NOT NULL`, name: "credit_entry_once_per_job")
  @@index([userId, periodStart])
  @@check(expression: sql`note IS NULL OR char_length(note) <= 200`, name: "credit_entry_note_length")
  @@check(expression: sql`(reason = 'charge' AND delta > 0) OR (reason = 'refund' AND delta < 0) OR (reason = 'grant' AND delta > 0 AND note IS NOT NULL) OR (reason = 'adjustment' AND delta <> 0 AND note IS NOT NULL)`, name: "credit_entry_reason_rules")
}
```
