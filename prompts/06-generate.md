# 06 · Real ads: Image Generation with GPT Image 2.5, 2 variations per prompt, live status and retry

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Generate real ads with Cloudinary's image generation using the cloudinary skills and the GPT Image 2.5 model. Whenever the user sends a prompt, in a new chat or in one they already have, make 2 variations from that chat's product photo, save each one as its own private image in Cloudinary, and show each one in the chat as it goes from waiting to generating to done or failed, with a way to retry the failed ones."

## Goal

A signed in user sends a prompt, either as the first prompt of a new chat (with the photo they just uploaded) or in a chat they already have. The app makes 2 variations of an ad from that chat's product photo with Cloudinary Image Generation (`gpt-image-2.5-flare-edit`). Each variation is its own job and its own tile: **Waiting** (queued), then **Generating** (running), then **Done** (succeeded, the image shows) or **Failed** (with a Retry button). Each result is saved as its own `authenticated` Cloudinary image at `generations/<generationId>` and is only ever shown through a URL the server signed. A double click, a retried request or a refreshed page never starts a variation twice. A job whose server died finishes or fails by itself, so no tile spins forever. Nothing is charged yet: credits arrive with billing.

## Out of scope

- **Credits.** Jobs are stored with `cost = 0`. Nothing writes `Usage` or `CreditEntry`, and nothing refuses a prompt for lack of credits (answered decision). The billing plan adds the conditional charge and the refund to the same transactions this plan creates.
- **Edit, Background, Remove, Make 16:9, headline, download.** Those buttons stay disabled. In a chat, Send always means Generate, even with a variation selected.
- **3 or 4 variations.** Always 2. The picker stays visible with 3 and 4 disabled (answered decision).
- **Webhooks** (`notification_url`). Localhost can't receive them. Jobs poll the task instead (see Risks).
- **Cleaning up orphans.** An image that turns up in Cloudinary after its job has already failed at the deadline stays there. It's listed as a follow-up.

## Decisions

- **Model: `gpt-image-2.5-flare-edit`** (answered). Cloudinary has no model named just "GPT Image 2.5". `image_to_image` accepts only edit models, and the 2.5 pair is `gpt-image-2.5-flare-edit` (standard tier) and `gpt-image-2.5-sunburst-edit` (premium tier). Flare is cheaper per image. The id is one constant in `lib/actions/generate.ts`.
- **No credits yet** (answered). `Generation.cost = 0`. The tiles and the assistant say nothing about refunds while `refunded` is false. The composer's cost line stops counting credits.
- **Always 2 variations, picker locked** (answered). This is `GENERATE_VARIATIONS = 2` in `lib/actions/generate.ts`. The picker shows 2 selected, with 3 and 4 disabled and the title "More variations come with Pro".
- **Budget: up to 4 real generations** (answered). The plan spends 3: 1 for `check:provider` and 2 for one new chat end to end. A follow-up prompt in a chat makes 2 more, which would be 5, so the agent asks before running it. (The option in the question panel wrongly priced the follow-up at 1.)
- **One request per variation** (default). The API makes one image per request, so a prompt is 2 jobs, 2 rows and 2 requests, run in parallel. Each job's `seed` is derived from its generation id. The model may ignore seeds, and its sampling varies the 2 results anyway.
- **The provider prompt** (default). The template is in `lib/actions/generate.ts`: "Create a polished product advertisement photo featuring the exact product from image [1]. Keep the product identical: same shape, colors, materials, label and any text on it. Scene and style: <user prompt>". The user's prompt is at most 500 characters, so the whole prompt stays under about 750.
- **Size: 4:5 at 1K** (default). 4:5 is the preview's default format, and 1:1 is a crop of it. 1K keeps the cost per image low, since higher resolutions cost more Cloudinary credits.
- **Result format** (default). Request `png` if the probe shows the API honors `format`. Any result whose format isn't jpg, png or webp (the `AssetFormat` enum) fails the job as `bad_result`.
- **Privacy: managed asset, then rename** (default, from AGENTS.md's Image Generation gotchas). Image Generation ignores a preset's `type`, so results land as public `upload` images at the `public_id` we choose. The job then renames each one to `authenticated` under the same public id before it writes the Asset row. The trade-off is below.
- **Results upload preset** (default). `npm run setup:cloudinary` creates or fixes the `admuse_results` preset: signed, `asset_folder: generations` (the account uses dynamic folders), `overwrite: false`. It is idempotent.
- **Jobs run in `after()`** (default, from AGENTS.md's Jobs line). The action commits the rows, then schedules the jobs, and they check Cloudinary every 2 s. `after()` is best effort (Next docs: "stops if … the server stops"), so recovery is built in (see Failure modes).
- **Recovery is lazy plus a sweep** (default). The message status route, polled every 2 s, schedules `resumeStuck` for its own message in `after()` when a job is stuck. `npm run sweep` does the same for every user. Both use the same compare and set steps, so they can't double start or step back.
- **Deadline: 3 minutes from `startedAt`** (default). Generation takes 20 to 40 s. After the deadline the job looks once for its result. It completes if it finds the image, and otherwise fails as `timeout`.
- **One prompt at a time per chat** (default). A new prompt in a chat that has a queued or running job is refused with "Wait for these variations to finish." It is checked under `SELECT … FOR UPDATE` on the chat row. With no credits, this and the 500 character prompt are the only spend guards (see Risks).
- **Retry** (default). Retry makes a new Generation in the same message and slot with `retryOfId` pointing at the failed one. The client sends its own idempotency key. A failed job can be retried once (`retryOfId` is unique), and a failed retry can be retried again, which forms a chain. Retry costs nothing for now.
- **In a chat, Send means Generate** (default). The composer's label stays "Describe your ad" and "Send to generate" even when a variation is selected, until Edit is built. The Generate button works in chats too.
- **After sending** (default). The prompt clears, and the page refreshes so the new turn appears with 2 Waiting tiles. Its poll then moves the tiles along. The preview keeps the user's current selection.

## Context

- Read: `AGENTS.md`, `docs/data-model.md`, `prisma/contract.prisma`, `app/studio/actions.ts`, `lib/data/{chats,studio,images,types}.ts`, `lib/cloudinary/*`, `lib/plans.ts`, `lib/entitlements.ts`, `app/api/messages/[messageId]/route.ts`, `components/studio/{chat-workspace,conversation,composer,variation-tile,empty-studio,preview-panel,use-message-status}.tsx`, `lib/studio/assistant-line.ts`, `scripts/check-auth.mjs`, `prompts/05-uploads.md`.
- Docs: Cloudinary Image Generation guide, https://cloudinary.com/documentation/image_generation_addon (the API reference page at `image_generation_api_reference` served only its header). Next.js `after()`: `node_modules/next/dist/docs/app/api-reference/functions/after.md`.
- Skills: `cloudinary-docs`. During the build: `prisma-8` (raw SQL `FOR UPDATE`, `updateMany` compare and set), `cloudinary-upload` (rename with `to_type`).
- Builds on: plan 04 (the queue and ledger tables), plan 05 (signed direct upload, `findUpload`, signed URLs, no SDK, `f_webp`).

### The API, as the guide states it

- Start: `POST https://api.cloudinary.com/v2/generate/<cloud>/image_to_image`, with HTTP Basic auth (key:secret) and a JSON body.
  ```json
  {
    "prompt": "… image [1] … <user prompt>",
    "reference_images": [{ "source_type": "managed_asset", "asset_id": "<Asset.cloudinaryAssetId>" }],
    "model": { "id": "gpt-image-2.5-flare-edit" },
    "image_size": { "aspect_ratio": "4:5", "resolution": "1K" },
    "target": { "target_type": "managed_asset", "public_id": "generations/<generationId>", "upload_preset": "admuse_results" },
    "seed": 123456,
    "async": true
  }
  ```
- An async start answers 202 with `{ "data": { "status": "pending", "task_id": "…", "result": null }, "request_id": "…" }`.
- Check: `GET …/v2/generate/<cloud>/tasks/<task_id>`. It returns the status and `data.result` with `storage` (`asset_id`, `public_id`, `type`, `version`, `storage_type`, `secure_url`), plus `width`, `height`, `format` and `bytes`. Status values other than `pending` aren't documented, so step 2 records them.
- A result with `storage.storage_type = "temporary"` (a key without upload permission) is a failure (`temporary_image`). A 403 "no active subscription" means the add-on was never activated (`provider_refused`, logged loudly).

## Design

- **Principle:** a paid external task is a row first. Commit the job, call the provider outside any transaction, and record the outcome with a compare and set, so double clicks, retries, crashes and late answers all collapse onto one job with one result at one deterministic place.

- **Data:** no schema change and no migration. Every column this plan needs exists. Messages are `kind = generate`, `variationCount = 2` and `sourceAssetId` = the upload. Generations are `slot` 1 and 2, `cost = 0`, `idempotencyKey = <message key>:<slot>` (a retry uses the client's key), `retryOfId` for retries, and `providerTaskId`. The `errorCode` values are `provider_refused`, `start_unknown`, `timeout`, `no_result`, `temporary_image` and `bad_result`. Results are `Asset kind = generated`, with `generationId` set, `parentId` = the upload and `publicId = generations/<generationId>`. `docs/data-model.md` gets one line at close-out: until billing, generations cost 0 and nothing writes the ledger.

- **Flow: first prompt (new chat)**, `createChat({ uploadId, prompt, filename, idempotencyKey })`
  1. `requireUserId()`, then zod. `idempotencyKey` is a UUID the browser makes per press.
  2. [network] `findUpload` checks the photo at the session's path (as in plan 05).
  3. [transaction] Insert the thin User row, then Chat, then the upload Asset, then the Message, then 2 Generations (`queued`). On 23505 (the photo is already in a chat), roll back and return that chat, so no new jobs are made.
  4. `after(() => runJobs(userId, generationIds))`, then `refresh()`, then `redirect`.

- **Flow: prompt in a chat**, `sendPrompt({ chatId, prompt, idempotencyKey })`
  1. `requireUserId()`, then zod, with `chatId` as a UUID.
  2. [transaction] `SELECT id FROM "Chat" WHERE id = $1 AND "userId" = $2 AND "deletedAt" IS NULL FOR UPDATE` through `db.raw.sql`. No row means a 404 answer. If any Generation in the chat is queued or running, answer "Wait for these variations to finish." Otherwise insert the Message (`sourceAssetId` = the chat's upload) and 2 Generations, and bump `Chat.lastActivityAt`. A 23505 on (`userId`, `idempotencyKey`) rolls back and returns the existing message.
  3. If new jobs were made, `after(() => runJobs(…))`. Then `refresh()` and return `{ ok: true }`.

- **Flow: retry**, `retryGeneration({ generationId, idempotencyKey })`
  1. `requireUserId()`, then zod.
  2. [transaction] Load the generation by `id` and `userId` (not found is a 404). It must be `failed`. Insert a Generation with the same `messageId` and `slot`, `retryOfId` set, `queued`, `cost = 0`, and the client's key. A 23505 on the key or on `retryOfId` returns the existing retry. Bump `Chat.lastActivityAt`.
  3. `after(() => runJob(…))`, then `refresh()`.

- **Flow: one job**, `runJob(userId, generationId)` in `lib/jobs/run.ts`
  1. [transaction] Claim: `updateMany({ id, userId, status: 'queued' } → { status: 'running', startedAt: now })`. 0 rows means someone else has it, so stop.
  2. Read the message prompt and the source asset's `cloudinaryAssetId`, scoped by `userId`.
  3. [network] Start (`lib/cloudinary/generation.ts`, 20 s timeout, never retried).
     - A 4xx means refused: [transaction] fail it (`running → failed`, `provider_refused`, `finishedAt`), and stop.
     - A timeout, network error or 5xx means an unknown start. Go to step 5 without a task id, and never send the start again.
     - A 202 means started.
  4. Save `providerTaskId` with `updateMany({ id, status: 'running' })`. A crash before this save is handled like an unknown start.
  5. Every 2 s until `startedAt + 3 min`:
     - [network] With a task id, GET the task (10 s timeout, one retry). Without one, ask the Admin API for `generations/<id>` as `upload`, then as `authenticated`.
     - Pending: wait and check again.
     - Failed: [transaction] fail it (`no_result`).
     - Temporary: fail it (`temporary_image`).
     - Done: finish (step 6).
  6. Finish:
     - [network] Rename `generations/<id>` from `upload` to `authenticated` (`invalidate: true`, `overwrite: false`). "Not found" means it was already renamed, so carry on.
     - [network] Admin GET of the authenticated image for its facts (asset id, version, size, format and bytes), checked with zod.
     - [transaction] `updateMany({ id, status: 'running' } → { status: 'succeeded', finishedAt })`, then insert the Asset and bump `Chat.lastActivityAt`. A 0 row compare and set or an Asset 23505 means another runner already finished it, so roll back. The image is the same either way.
  7. Deadline: look for the image once more (as in step 5). If it's there, finish. Otherwise fail it (`timeout`, or `start_unknown` if there was never a task id).

- **Flow: poll and recover.** `GET /api/messages/[id]` answers as today. If any of the message's jobs is stuck, it adds `after(() => resumeStuck(userId, messageId))`. A job is stuck when it is `queued` for more than 30 s (its `after()` never ran) or `running` for more than 3 min 30 s (its runner died). `resumeStuck` runs `runJob` for queued jobs (the claim keeps it to one runner) and step 7 for overdue running ones. `npm run sweep` does the same across all users.

- **Invariants:**
  1. Ownership: every action, query and job filters by `userId`. Not yours answers the same as missing. Generation ids come only from rows the user owns.
  2. Credits: not touched. Cost is 0 and the ledger is untouched, by the user's decision. The jobs are written so billing adds the charge inside the same insert transaction.
  3. Idempotency: the message key is unique per user, the generation key is unique, and `retryOfId` is unique. Each is caught as 23505 and returns the existing row. A Cloudinary start is sent at most once per job, guarded by the claim.
  4. Status moves forward only: every transition is an `updateMany` on the expected status. The table's checks enforce `startedAt`, `finishedAt` and the error fields.
  5. No transaction across a network call: claim, then start, then save the task id, then poll, then rename, then complete, each as its own step.
  6. Asset pixels are immutable: results are new Assets with `parentId` set.
  8. Deterministic public ids: `generations/<generationId>`, so recovery finds results without a task id.
  9. Validation: zod on all three actions, on the Cloudinary start, task and resource responses, and on ids.
  10. Timeouts on every call: GETs retry once, the start never retries, and an unknown start searches until the deadline.

- **Failure modes:**
  - The action dies before commit: nothing is saved, and the user presses again.
  - The action dies after commit but before `after()` runs: the jobs stay `queued`, and the first poll after 30 s resumes them.
  - The runner dies after the claim but before the start: the job is `running` with no task. Recovery after 3 min 30 s finds no image, so it fails, and the user can Retry. The start was never sent, so nothing was spent.
  - The runner dies after the start but before the task id is saved: recovery looks for `generations/<id>`. Found means finish, missing means fail. No second start is sent.
  - The runner dies after the image exists but before the rename: the image stays public at an unguessable path until recovery renames it (at most about 3.5 min).
  - The runner dies after the rename but before the commit: recovery finds it as `authenticated` and commits.
  - Cloudinary is down or refuses: the job fails with a short code, and the raw answer goes to the server log.
  - A late success after a `timeout` failure: an orphan image is left in Cloudinary and the row stays failed (see follow-ups).
  - Two runners race on the same job: one claim wins. On completion, one compare and set wins and the other rolls back.

- **Trade-offs:**
  - **Rename after a public landing**, chosen over `target_type: temporary` followed by our own signed upload of the temporary `secure_url` as `authenticated`. The temporary route is never public, but it adds a second upload of every image, depends on an expiry window the docs don't state, and AGENTS.md already records the rename flow. Public ids are UUIDv7, which is not guessable in seconds. If you'd rather never have a public moment, swapping the finish step is local to `lib/cloudinary/generation.ts`.
  - **Polling the task every 2 s in `after()`**, chosen over webhooks, which need a public URL and so wouldn't work in dev. The cost is about 15 task GETs per job (see Risks).
  - **Lazy recovery from the poll route**, chosen over a cron. There's no scheduler in the stack yet, and the only person waiting on a stuck job is the one polling it. `npm run sweep` covers chats nobody is looking at.

## Cost

- Each prompt makes 2 real generations at Flare's price, which the docs don't list. A Retry makes 1. App credits charged: 0.
- Spent by this plan: 1 in step 2 (`check:provider`, which asks first) and 2 in step 6 (one new chat end to end). The total is 3, within your 4. Everything else (refusals, races, recovery, retry) is tested with requests Cloudinary refuses, which start nothing. A real follow-up prompt in a chat (2 more, 5 in all) runs only if you say yes then.

## Steps

- [x] 1. `lib/cloudinary/generation.ts`: start, check task, find result, rename to authenticated, all with zod and timeouts. The free probe sends one start with a fake `asset_id`, which must be refused, to confirm the endpoint, Basic auth, that the model id is accepted, and the shape of the error body. `scripts/setup-cloudinary.ts` (`npm run setup:cloudinary`) creates or fixes the `admuse_results` preset. (check: the probe answers 4xx with no task; `setup:cloudinary` run twice reports "created", then "already correct")
- [x] 2. `scripts/check-provider.ts` (`npm run check:provider`): it asks y/N, uploads a small fixture photo as `authenticated`, then runs start, task checks, rename and fact read on one real generation. It prints the timings, the task status values, `storage`, format, and any rate limit headers, then deletes both images. Fix the parsers to match. (check: 1 generation spent; the result is `authenticated` at `generations/check-…`; the output is pasted into the plan)
  - **Found in steps 1 and 2 (24 Dec 2026):**
    - An unknown reference asset is refused at once (422 `MG_00706`).
    - An unknown **model** is accepted with 202, and its task ends `failed` with no image. So a wrong model id only shows up as failed jobs.
    - The task statuses are `pending`, `processing`, `completed` and `failed`.
    - A finished task has `data.result.assets[0].storage` (`type: "upload"`, `storage_type: "managed_asset"`).
    - The result came back as png at 816×1024 (4:5 at 1K) in 29.9 s.
    - Renaming to `authenticated` under the same public id works, takes 2.1 s, and leaves `upload/…` answering 404.
    - Task GETs carry no rate limit headers.
    - **One image used 5 units of the Image Generation quota.** The account's add-on quota is 50, and 41 were left after this run, so about 8 more images fit in this quota.
    - The generation id must be a UUID (`resultPublicId` checks it), so the check uses a random UUID, not `check-…`.
- [x] 3. `lib/actions/generate.ts` (model id, `GENERATE_VARIATIONS`, prompt template, seed) and `lib/jobs/` (`queue.ts`: insert a message with its jobs, insert a retry; `run.ts`: claim, start, poll, finish, fail; `recover.ts`: `resumeStuck`, sweep). Also `scripts/sweep.ts` (`npm run sweep`) and `scripts/check-jobs.ts` (`npm run check:jobs`), which proves against the database, with refused starts only: two concurrent `runJob` calls give one start, the same message key twice gives one message, two concurrent retries give one retry, a `failed` job can't be claimed, a stuck queued job is resumed, an overdue running job with no image fails, and every row it makes is deleted. (check: `check:jobs` is all green with 0 generations spent)
- [x] 4. Actions and route: `createChat` makes the first message and its jobs; add `sendPrompt` and `retryGeneration`; the poll route schedules `resumeStuck`. (check: `npm run check:auth`, `typecheck` and `lint` pass)
- [x] 5. UI:
  - The composer's Generate and Send work in chats, are blocked while jobs are in flight, and clear the prompt after sending.
  - The cost line reads "Generate · 2 variations".
  - The picker is locked to 2.
  - Failed tiles show a working Retry (pending state while it runs) and drop the "Credit refunded" line when `refunded` is false.
  - `assistantLine` takes `refunded` into account ("1 failed. Retry it below.").
  - The opening line for chats without messages becomes "Photo saved. Describe your ad below to make 2 variations."
  - The design system page shows the Retry tile.
  (check: screenshots at 1440 px and 390 px of the design system tiles and a seeded chat with a failed tile; no overflow at 1024 px)
- [x] 6. End to end, real (2 generations): a new chat, then watch both tiles go Waiting → Generating → Done, then open the images and inspect the rows. (check: the evidence in Verification)

## Files

- Create:
  - `lib/cloudinary/generation.ts`
  - `lib/actions/generate.ts`
  - `lib/jobs/queue.ts`, `lib/jobs/run.ts`, `lib/jobs/recover.ts`
  - `scripts/setup-cloudinary.ts`, `scripts/check-provider.ts`, `scripts/check-jobs.ts`, `scripts/sweep.ts`
  - `scripts/fixtures/product.jpg` (a tiny generated test photo, no third party image)
- Change:
  - `lib/cloudinary/http.ts`: a JSON POST with Basic auth and an Admin POST/PUT for the preset script
  - `app/studio/actions.ts`
  - `lib/data/chats.ts`: the chat transaction also queues the first message
  - `app/api/messages/[messageId]/route.ts`
  - `lib/studio/assistant-line.ts`
  - `components/studio/{composer,conversation,chat-workspace,empty-studio,variation-tile}.tsx`
  - `app/design-system/page.tsx`
  - `package.json` (scripts only, no new dependency)
  - `.env.example` (no new secrets; a comment that the Image Generation add-on must be active)

## Acceptance criteria

- WHEN a user presses Generate on a new chat with a checked photo and a prompt, THE APP SHALL open the chat with one message and 2 tiles in Waiting, then Generating, then Done or Failed, without a manual reload.
- WHEN a user sends a prompt in a chat they own with no jobs in flight, THE APP SHALL add a turn with 2 new variations made from that chat's product photo.
- WHEN a prompt is sent while the chat has a queued or running job, THE APP SHALL refuse it with "Wait for these variations to finish." and start nothing.
- WHEN the same press reaches the server twice (the same idempotency key), THE APP SHALL keep one message and one pair of jobs, and start each job at most once.
- WHEN a variation succeeds, THE APP SHALL store it as an `authenticated` Cloudinary image at `generations/<generationId>` with an Asset row whose `parentId` is the product photo, and show it only through a signed URL.
- WHEN a variation fails, THE APP SHALL show Failed with a Retry button, and Retry SHALL make one new job in the same slot that goes through the same states.
- WHEN a job's runner dies at any step, THE APP SHALL bring it to Done or Failed within about 3.5 minutes of a poll or a `npm run sweep`, and never send its start twice.
- WHEN anyone sends another user's chat id or generation id, THE APP SHALL answer as if it didn't exist.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`, `npm run check:auth`, and `npx prisma migration status` (clean, no new migration).
- `npm run check:jobs`: the principle under fire. Concurrent claims give exactly one start, a replayed key gives one message, concurrent retries give one retry, a failed job stays failed, a stuck queued job resumes, and an overdue running job resolves. All of it uses refused starts and costs 0.
- `npm run setup:cloudinary` twice. `npm run check:provider` once (1 generation), with the output pasted.
- End to end (2 generations), with the dev server and a `+clerk_test` user:
  - Screenshots of the tiles in Waiting, Generating and Done.
  - The rows: one Message, 2 Generations `succeeded` with `providerTaskId`, `startedAt` and `finishedAt` set, and 2 Assets `generated`.
  - The Admin API reports both `generations/<id>` as `authenticated`, and `upload/generations/<id>` answers 404.
  - The tile's URL is signed and answers 200, and the same URL unsigned answers 401.
- Retry in the UI with a refused start: temporarily point one seeded failed job's source at a bogus asset id, press Retry, and watch Waiting, then Generating, then Failed again. The DB shows the `retryOfId` chain. Costs 0.
- Pages at 1440 px and 390 px (the chat with Done and Failed tiles, and the new chat with the locked picker), and no overflow at 1024 px.

## Risks and open questions

- **No spend cap until billing.** With credits off, any signed in user can make as many generations as they keep sending prompts, one pair at a time per chat. That's your call, and billing closes it. Until then, keep the app on dev keys and test users.
- **Task GETs may count toward the Admin API limit** (500 an hour on Free). That's about 15 per job, so about 30 per prompt. `check:provider` prints any rate limit headers. If they count, poll every 2 s for the first 20 s and every 5 s after that, or add webhooks once there's a public URL.
- **Undocumented parts of the API:** the task status values beyond `pending`, whether `format` is honored, whether a rename can keep the same public id across types, and the cost per image for Flare. Steps 1 and 2 pin these down before any app code depends on them.
- **The model may ignore `seed`**, so 2 variations could look alike. If the end to end shows near duplicates, vary a short style hint per slot (a one line change in `lib/actions/generate.ts`).
- **Orphans:** a result that appears after its job failed at the deadline. It would live at `generations/<id>` with a failed row. A later sweep can list `generations/` and delete images whose job failed.
- **`after()` in production** is limited by the platform's `maxDuration`. A 3 minute job needs `maxDuration` of at least 200 s on the studio routes when deployed, and recovery covers the rest.

## Result

**Shipped (24 Dec 2026).**
- A prompt in a new chat or an existing one saves a message and 2 queued jobs in one transaction. Each job then runs after the response: claim, one start with `gpt-image-2.5-flare-edit`, a task check every 2 s, a rename to `authenticated` at `generations/<id>`, and a compare and set to `succeeded` with its Asset row.
- Tiles move from Waiting to Generating to Done or Failed on their own, and Failed tiles have a working Retry.
- Stuck jobs recover from the poll route or `npm run sweep`.
- Nothing is charged (cost 0). The picker is locked to 2, and a chat takes one prompt at a time.

**End to end (real):**
- A new chat as a `+clerk_test` user: Waiting at 7.6 s, Generating at 10.6 s, both Done at 42.9 s. Each job took about 32 s from start to finish.
- Both results are `authenticated` 816×1024 png with `parentId` set to the upload. `upload/…` answers 404, the signed URL 200 and the unsigned one 401.
- A follow-up prompt and Retry were proven in the UI with refused starts (0 cost). Both tiles failed with `provider_refused`, and Retry made one job in slot 1 with `retryOfId` set, which failed the same way.

**Different from the plan:**
- **The preview follows new results** until the user picks one. The plan kept the old selection, which left a new result showing large with Download disabled. Selection now starts empty and falls back to the saved choice, else the newest prompt's first done variation.
- **The conversation scrolls to a new turn.** On desktop the new tiles landed below the fold.
- **Dev sample jobs fail without calling Cloudinary.** Recovery now reaches the seed's queued and running jobs, and their fake asset ids would only be refused anyway.
- **On phones a failed tile drops its icon,** because a 105 px tile can't fit the icon, label and Retry. Retry uses the button's own `loading` state.
- **The variation count lives in `lib/plans.ts`,** because `lib/actions/generate.ts` imports `node:crypto`, which can't ship to the browser.
- **The chat page no longer reads usage,** because the composer stopped counting credits.

**Spent:** 3 real generations, 1 in `check:provider` and 2 end to end, within the budget of 4. The follow-up prompt wasn't run for real. Each image used 5 of the add-on's 50 quota units, so about 31 are left.

**Found, not ours:**
- A hydration mismatch in the account menu (`components/studio/account-menu.tsx:51`, Clerk's `UserButton` under `ClerkLoaded`) shows as "1 Issue" when Clerk loads before hydration.
- `prisma/seed.ts` can seed only one account, because its `cloudinaryAssetId` values are fixed and unique.
- `/design-system` overflows by 76 px at 1024 px, in the type specimen.

**One prompt that would have produced this:** "Generate 2 variations per prompt with Cloudinary Image Generation (`gpt-image-2.5-flare-edit`, 4:5, 1K) from the chat's product photo, in new and existing chats. Rows first (message plus 2 queued jobs, cost 0, no credits until billing), then run each job in after(): claim, start once, poll the task, rename the result to authenticated at generations/<id>, then compare and set. Retry failed tiles as new jobs in the same slot. Recover stuck jobs from the status poll and a sweep script. Lock the picker to 2. Prove it with check:provider (1 real) and check:jobs (refused starts only)."

## What we learned

A paid external task is safest as a row before it is a request. Once the job exists in Postgres and every move is a compare and set on its status, double clicks, retried presses, racing runners, crashed servers and late answers all collapse onto the same row and the same deterministic Cloudinary id, so "start at most once" holds without locks around network calls. The provider's quirks only showed up by trying them: an unknown model is accepted and fails later, results land public, and each image costs 5 quota units. A free refused probe and a single real call pinned them down before any app code depended on them.
