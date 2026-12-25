# AdMuse data model

Status: built (design session and plan 04, 23 Dec 2026; `ProductRead` and the saved prompt added by plan 07's migration `20261225T0551_art_direction`; plan 08's edits and versions needed no change). The contract is `prisma/contract.prisma` and the first migration is `migrations/app/20261223T0622_init`. Two rules changed when the model met Postgres and Prisma 8, with the user's approval. They're marked **Changed in plan 04** below.

Change this model only with the user, and with a migration (AGENTS.md).

## What the app remembers

| Remembered | Table |
|---|---|
| Who the user is (the Clerk id only) | `User` |
| Chats: title, the picked image, last activity | `Chat` |
| Each prompt or pill press | `Message` |
| Each AI job (the queue) | `Generation` |
| Every image: the product photo and every AI result | `Asset` |
| Generations used and credits granted, per user per period (the fast counter) | `Usage` |
| Every credit movement: charge, refund, grant, adjustment (the ledger, append only) | `CreditEntry` |
| What AI Vision saw in each uploaded photo (plan 07) | `ProductRead` |

**Never stored, always derived:** email, name and plan (Clerk owns them), crops, formats, signed URLs and download links, alt text, the assistant's status lines, version numbers, and the link to an image's 16:9 fill.

## Diagram

```mermaid
erDiagram
  User ||--o{ Chat : owns
  User ||--o{ Usage : "counts per period"
  User ||--o{ CreditEntry : ledger
  Chat ||--o{ Message : has
  Chat ||--|{ Asset : "holds one upload and its results"
  Chat |o--o| Asset : "selectedAssetId"
  Message ||--o{ Generation : "pays for, slots and retries"
  Message }o--|| Asset : "sourceAssetId"
  Generation |o--o| Asset : "result, Asset.generationId"
  Generation |o--o| Generation : "retryOfId"
  Generation |o--o{ CreditEntry : "charge and refund, set null on purge"
  Asset |o--o{ Asset : "parentId, the edit tree"

  User {
    text id PK "Clerk user id"
    timestamptz createdAt
    timestamptz deletedAt "set by user.deleted webhook"
  }
  Chat {
    uuid id PK
    text userId FK
    text title "1 to 60"
    uuid selectedAssetId FK "nullable, same chat"
    timestamptz createdAt
    timestamptz lastActivityAt
    timestamptz deletedAt
  }
  Message {
    uuid id PK
    text userId FK
    uuid chatId FK
    enum kind "generate edit background remove fill169"
    text prompt "nullable, max 500, checked per kind"
    uuid sourceAssetId FK "same chat"
    smallint variationCount "1 to 4, 1 unless generate"
    text idempotencyKey "unique per user"
    timestamptz createdAt
  }
  Generation {
    uuid id PK "also the Cloudinary id generations/id"
    text userId FK
    uuid messageId FK "cascade from Message"
    smallint slot
    uuid retryOfId FK "unique"
    enum status "queued running succeeded failed"
    smallint cost "0 or more"
    text idempotencyKey "unique"
    text providerTaskId
    text errorCode
    text errorMessage "max 500"
    timestamptz createdAt
    timestamptz startedAt
    timestamptz finishedAt
  }
  Asset {
    uuid id PK
    text userId FK
    uuid chatId FK
    enum kind "upload generated"
    uuid generationId FK "unique, set iff generated"
    uuid parentId FK "null iff upload"
    text publicId "unique"
    text cloudinaryAssetId "unique"
    int version
    int width
    int height
    enum format "jpg png webp"
    int bytes
    text headline "1 to 80, the only mutable column"
    text originalFilename "uploads only"
    timestamptz createdAt
  }
  Usage {
    text userId PK
    date periodStart PK "1st of the UTC month for now"
    int used "0 or more"
    int granted "0 or more"
  }
  CreditEntry {
    uuid id PK
    text userId FK
    date periodStart
    enum reason "charge refund grant adjustment"
    int delta "signed"
    uuid generationId FK "nullable"
    text note "max 200, grants and adjustments"
    timestamptz createdAt
  }
```

## Tables

### User

- `id` text, primary key: the Clerk user id. `createdAt`. `deletedAt`, nullable, set by the `user.deleted` webhook.
- Inserted with the user's first write (insert, do nothing on conflict). Nothing else is copied from Clerk, so nothing can go stale.

### Chat

- `id` uuid. `userId` → User (cascade). `title` text, 1 to 60 characters: it starts as the first prompt cut to 60, and the user can rename it. `selectedAssetId`, nullable. `createdAt`. `lastActivityAt`, bumped when a message is sent or a job finishes. `deletedAt`, nullable.
- Unique (`id`, `userId`): the target of the children's composite foreign keys.
- `selectedAssetId` uses a composite foreign key (`id`, `selectedAssetId`) → Asset (`chatId`, `id`), so the picked image must belong to this chat. **Changed in plan 04:** the key is `NO ACTION`, not `SET NULL`. Postgres would null `Chat.id` too, and Prisma 8 has no `SET NULL (column)` form. Deleting a chat or an account still works. Deleting a picked asset on its own is refused (23503), so a future flow that deletes one asset clears the pick in the same transaction.
- Index (`userId`, `lastActivityAt` desc) where `deletedAt` is null, for the sidebar.
- The product photo is the chat's single `upload` Asset, not a column here, which avoids a Chat ↔ Asset cycle on insert. A new photo means a new chat.

### Message

One row per prompt or pill press. Every paid action is a message (Generate, Edit, Background, Remove, Make 16:9), so there is one way to start a job and one way to count it.

- `id` uuid. `userId`, `chatId`, with a composite foreign key (`chatId`, `userId`) → Chat.
- `kind` enum: `generate`, `edit`, `background`, `remove`, `fill169`.
- `prompt` text, at most 500 characters. A check per kind: `edit` and `remove` need a prompt, `generate` and `background` may have one, and `fill169` has none. **Changed in plan 07:** a `generate` prompt may be null (the user typed nothing, and the ad is art directed from the photo), and no prompt may be blank (`message_prompt_not_blank`).
- `sourceAssetId` → Asset in the same chat, required. Generate acts on the upload, and every other kind acts on a result. `queueEdit` checks that the source is a `generated` Asset of the user in that chat, since the foreign key alone would also allow the upload (plan 08).
- `variationCount` smallint, 1 to 4, and exactly 1 unless the kind is `generate`.
- `idempotencyKey` text, unique (`userId`, `idempotencyKey`): one key per press, made by the composer. `createdAt`.
- Unique partial (`sourceAssetId`) where `kind = 'fill169'`: Make 16:9 runs once per image. A failed fill is retried inside the same message, so the index never blocks a retry.
- No status column: a message's state, and the assistant's line, come from its jobs. Index (`chatId`, `createdAt`) for the conversation.

### Generation (the queue)

- `id` uuid, which is also the Cloudinary public id `generations/<id>`. `userId` → User (cascade).
- `messageId`, required, with a composite foreign key (`messageId`, `userId`) → Message that cascades, so a purged chat takes its jobs with it.
- `slot` smallint: which variation tile, 1 to the message's variation count.
- `retryOfId` → Generation, unique. A failed job is retried at most once, and the retry takes its slot. The transaction that creates the retry checks that the original failed, because a check constraint can't read another row.
- `status` enum: `queued`, `running`, `succeeded`, `failed`. It moves only by compare and set.
- `cost` smallint, 0 or more: what this job was actually charged, so refunds never depend on today's price list.
- `idempotencyKey` text, unique: `<message key>:<slot>`, or the client's own key for a retry.
- `providerTaskId` text, nullable: Cloudinary's async task.
- `errorCode` text, from a fixed list (`timeout`, `provider_refused`, `no_result`, `temporary_image`, …), and `errorMessage` text, at most 500 characters. The raw provider response goes to logs, not the table.
- `providerPrompt` text (at most 4000 characters) and `promptTemplate` text, both null or both set (plan 07). The exact prompt sent to the provider and the template version that built it (`brief-1`). They're written by compare and set while the job is `running`, before the start, so they're never set on a queued job. Jobs from before plan 07 have neither.
- For Background and Remove (plan 08), `providerPrompt` holds the exact effect transformation (like `e_gen_remove:prompt_the%20shadow;remove-shadow_true`), `promptTemplate` is `background-1` or `remove-1`, and `providerTaskId` stays null, because an effect has no task. For Edit the template is `edit-1`.
- `createdAt`, `startedAt`, `finishedAt`. There is no refund column, because a refund is a `CreditEntry`.
- Checks: `startedAt` is null while queued. `finishedAt` is set exactly when the job has succeeded or failed. The error fields are set only when failed.
- Indexes: (`messageId`, `userId`) for polling, which Prisma creates for the composite foreign key (so there's no separate `messageId` index), and partial (`status`, `startedAt`) where queued or running, for the sweeper.

### Asset

Every image: the uploaded product photo and every AI result.

- `id` uuid. `userId`, `chatId`, with a composite foreign key to Chat (cascade). Unique (`chatId`, `id`).
- `kind` enum: `upload`, `generated`. A unique partial index on (`chatId`) where `kind = 'upload'` allows one fixed product photo per chat.
- `generationId` → Generation, unique, set exactly when `kind = 'generated'` (a check).
- `parentId` → Asset in the same chat. It is null exactly for the upload. For a result, it is the image its message acted on, so every chat is a tree rooted at its product photo, and the tree may branch.
- Cloudinary fields: `publicId` (unique), `cloudinaryAssetId` (unique, because Image Generation refers to the photo by it), `version` (for signed URLs), `width` and `height` (more than 0), `format` (`jpg`, `png` or `webp`), `bytes` (at most 10 MB for uploads). `createdAt`.
- `headline` text, 1 to 80 characters, nullable, drawn in one house style by a signed overlay. It is presentation data and the only column that changes in place.
- `originalFilename` text, at most 255 characters, set only on uploads.

### Usage (the fast counter)

- Primary key (`userId`, `periodStart`). `periodStart` is the 1st of the UTC month for now. One function in `lib/entitlements.ts` computes it, so it can follow Clerk's billing period later with no schema change.
- `used` int, 0 or more: generations charged minus refunded in this period.
- `granted` int, 0 or more: extra credits from grants and adjustments in this period. It is 0 today, because nothing grants yet.
- The plan limit is not stored. It comes from Clerk `has()` through `lib/entitlements.ts` on each request. Credits left = limit + `granted` − `used`.

### CreditEntry (the ledger, append only)

- `id` uuid. `userId` → User (cascade). `periodStart`. `reason` enum: `charge`, `refund`, `grant`, `adjustment`. `delta` int, signed. `generationId` → Generation, nullable, set to null when the job is deleted, so a purged chat keeps its money history. `note` text, at most 200 characters, required for `grant` and `adjustment`. `createdAt`.
- Never updated or deleted, except when the account is deleted (cascade).
- Checks: a `charge` has `delta` more than 0. A `refund` has `delta` less than 0. A `grant` has `delta` more than 0. An `adjustment` has a non-zero `delta`. **Changed in plan 04:** charges and refunds no longer require a `generationId` in the database, because purging a chat sets it to null and the purge failed with 23514. The code that writes them always sets it.
- Unique partial (`generationId`, `reason`) where `generationId` is not null: at most one charge and one refund per job, so a second refund fails with 23505.
- Index (`userId`, `periodStart`), for the audit and a future credit history page.

### ProductRead (plan 07)

What AI Vision saw in one uploaded photo, read once right after upload, before any chat exists.

- `id` uuid. `userId` → User (cascade). `publicId` text, unique: the photo's Cloudinary public id (`uploads/<userId>/<uploadId>`), so there's one read per photo. Jobs find it through the chat photo's `Asset.publicId`. There's no foreign key to Asset, because the read is made before the Asset.
- `status`: `reading`, then `ready` or `failed`, each by compare and set. A read still `reading` after 2 minutes counts as failed, and `npm run sweep` marks it so (partial index on `status`, `createdAt` where `reading`).
- `product` text (2 to 60), `category` (enum `ProductCategory`, 18 values), `colors` text[] (1 to 4 when ready), `materials` text[] (0 to 3). They're checked by zod before they're stored and again when they're read back, and lower case, plain characters only. A check requires them when the read is `ready`.
- `schemaVersion` int2 (the read prompt's version), `errorCode` (`vision_refused`, `vision_unavailable`, `invalid_read`, only when failed), `createdAt`, and `finishedAt` (set exactly when ready or failed).
- No brand or label text is ever stored (decided in plan 07).
- An upload that never becomes a chat keeps its read. A future chat purge should delete the read with the photo. Account deletion cascades through `userId`.

## Rules that span tables

- **Until billing (plan 06).** Generations are stored with `cost = 0`, and nothing writes `Usage` or `CreditEntry`. The charge below goes into the same transactions that queue the jobs (`lib/jobs/queue.ts`), and the refund into `failJob` (`lib/jobs/run.ts`).
- **Charge.** In the transaction that inserts the Message and its Generations, run one `db.raw.sql` statement: `insert … on conflict (userId, periodStart) do update set used = used + cost where used + cost <= limit + granted returning used`. If no row comes back, roll back, and tell the user how many credits are left. In the same transaction, insert one `charge` CreditEntry per paid job. It is all or nothing, and the variation picker is capped at what is left.
- **Repeat press.** A 23505 on the message insert returns the existing message and charges nothing.
- **Refund.** In the same transaction as the compare and set to `failed`, subtract `cost` from `used` in the period of the job's **charge** entry (not the current period), and insert a `refund` entry of `-cost` for that period.
- **Grant or adjustment.** There's no UI yet, so this will be an admin script. One transaction changes `Usage.granted` and inserts the entry with a note.
- **Plan change.** The count stays and only the limit changes. A downgrade over the new limit blocks until the next period starts.
- **Free history.** Free users see chats active in the last 30 days, a `lastActivityAt` filter with the window from `lib/entitlements.ts`. Older chats open as a 404, nothing is deleted, and upgrading brings them back.
- **Versions.** History may branch, because any image can be edited. A version number is the steps back through `parentId` to the original variation, computed when the chat loads, so two branches can both have a v3.
- **Delete a chat.** Setting `deletedAt` makes the chat a 404 at once. Once it has no queued or running job, the sweeper first deletes its Cloudinary images [network]. Then it deletes the chat [transaction], which cascades to its messages, jobs and assets. The chat's `CreditEntry` rows stay, with `generationId` set to null, so the ledger and the audit are unaffected. No credits come back.
- **Delete an account.** `POST /api/webhooks/clerk` checks the signature with `verifyWebhook` from `@clerk/nextjs` (no new dependency) and handles `user.deleted` by setting `User.deletedAt`. The sweeper deletes the user's Cloudinary images, then deletes the `User` row, which cascades through every table. The route is signed by Clerk, not by a session, so `check:auth` needs one listed exception for it.
- **Audit** (`npm run audit:credits`). For each (`userId`, `periodStart`), `used` must equal the sum of `delta` over `charge` and `refund` entries, and `granted` must equal the sum over `grant` and `adjustment` entries. Among jobs that still exist, each job with cost more than 0 has exactly one charge, and each failed one has exactly one refund.

## View fields and where they come from

The studio's view types are in `lib/data/types.ts`.

- `ImageRef`: signed from `publicId` and `version`, with sizes from `width` and `height`. `alt` is built from the message prompt, or is "Product photo" for the upload.
- `Asset`: `parentId` is the column. `fill169` is the result of that image's `fill169` message. A 16:9 download uses the fill's pixels with the headline of the image the user picked.
- `Generation`: `id`, `status` and `finishedAt` are columns. `asset` comes through `Asset.generationId`. `refunded` is true when a `refund` CreditEntry exists for the job.
- `Message`: its columns, and `generations` is the newest job in each slot.
- `MessageStatus` (the poll): the message id with the `id` and `status` of the newest job in each slot.
- `ChatSummary` and `Chat`: `thumb` and `product` are the upload asset, and `updatedAt` is `lastActivityAt`.
- `Usage`: `used` comes from the current period's Usage row, or 0 when there is none. Plan, limit and `maxVariations` come from entitlements, and the limit shown is the plan limit plus `granted`.

**Type changes for the database plan:** `Message.kind` widens to five values, `Message.prompt` becomes `string | null`, and `Message.sourceAssetId` becomes required.

## How the model keeps the design invariants

1. **Ownership.** `userId` is on every table, children reach their chat through composite foreign keys, and every query filters by `userId`.
2. **Credits move only in a transaction.** The conditional upsert on `Usage` and the `CreditEntry` inserts run in the same transaction as the Message and Generation inserts.
3. **Idempotency.** `Message.idempotencyKey` is unique per user and `Generation.idempotencyKey` is unique, caught as 23505. Unique (`generationId`, `reason`) on `CreditEntry` backs it up for money, so a job can never be charged or refunded twice.
4. **Status moves forward only.** An enum, compare and set on status, checks on the timestamps, and the refund in the same transaction as the failure.
5. **No transaction across a network call.** Reserve, then start, then complete. A purge runs the Cloudinary delete first, then the database transaction.
6. **Asset pixels are immutable.** Edits make new Asset rows with `parentId`. Only `Asset.headline` and `Chat.selectedAssetId` change in place.
7. **Derive cheap, store expensive.** Crops, formats and headlines are derived. The 16:9 fill runs once per image, enforced by a unique partial index.
8. **Deterministic public ids.** `Generation.id` is the Cloudinary public id.
9. **Validate at every boundary.** zod at the boundaries, with check constraints as the database's backstop.
10. **Every external call has a timeout.** `startedAt` and the sweeper index let stuck jobs be found and resolved.

## Decisions and their reasons

- One `Asset` table for uploads and results, so a job's source always points at one table.
- Every paid action is a `Message`, so there is one way to start and count a job.
- `userId` on every table, so the "not yours" 404 is one WHERE clause everywhere.
- One fixed product photo per chat, so every result traces back to the same photo.
- A retry is a new job in the same message and slot, retried at most once per failure.
- The cost is stored on each job, so refunds and the audit never depend on today's prices.
- Errors keep a short code and message, and raw provider responses go to logs.
- The headline is just the words, in one house style. Style columns can come later.
- The original file name is kept on uploads, to help people tell their products apart.
- Version numbers are derived from the tree, so there is no column to keep in sync.
- A request with too few credits left is refused whole, so the charge stays one conditional statement.
- **A separate ledger** (revised after review). Using jobs as the ledger, counted per calendar month, was the weakest first decision: grants, support refunds, top-ups and billing period resets had nowhere to go, and chat deletion needed a nullable `messageId` just to keep the money history. `CreditEntry` and `periodStart` fix both.
- Deleting a chat removes its content and keeps the ledger. Account deletion runs on Clerk's `user.deleted` webhook.
- Free users' history older than 30 days is hidden, not deleted, so upgrading restores it.

## Weakest remaining decision

Free history is hidden, not deleted, so Free users' old images stay in Cloudinary indefinitely. That is easy to reverse later: a sweep can start purging old Free chats with no schema change.

## Still to build

- Configuration to approve with account deletion: `CLERK_WEBHOOK_SIGNING_SECRET` and the webhook endpoint in Clerk. With billing: the 30 day Free history window in `lib/plans.ts`.
- Plan 04 confirmed the SQL: every check, partial index and composite foreign key is there, `CreditEntry.generationId` is `ON DELETE SET NULL`, every link to a user cascades, and links inside a chat are `NO ACTION`, so a chat's cascade deletes its whole tree in one statement.
- Aligning periods with Clerk's subscription period, instead of the calendar month, is a later change to the one `periodStart` function, not a schema change.
