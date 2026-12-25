# 07 · Art direction: a product read on upload and a creative brief for every variation

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Make every ad a real, art directed ad even when the user types nothing or only names a platform. Right after a product photo is uploaded, use Cloudinary AI Vision to read it once and store what the product is, what kind of product it is, and its colors and material, checked against a schema before we keep it. Build each prompt on the server as a creative brief for GPT Image 2.5 that asks it to find the strongest truth about this product, turn it into one simple and unexpected idea, and execute it as a finished ad with a designed headline, while keeping the product exactly as photographed including its own label and logo. Whatever the user typed always leads, platform names like Instagram only set where the ad runs, and words in quotes become the headline exactly. Give each variation its own creative territory and copy voice, never invent prices, claims or brand names, keep the headline and product inside the area every size keeps, and save the exact prompt and the template version with each image. If the read fails or isn't ready, ads still generate without it."

## Goal

A user can press Generate with an empty prompt, with just "Instagram", or with a full description, and every variation comes back as a finished, art directed ad with a designed headline. As soon as a photo finishes uploading, the server asks Cloudinary AI Vision once what the product is, what kind of product it is, its colors and its materials, checks the answer with zod and saves it in a new `ProductRead` row. Each job then builds its prompt on the server from a versioned template (`brief-1`): the user's words first, quoted words as the exact headline, platform names as placement only, the product facts when the read is ready, and a creative territory with its own copy voice per slot. The exact prompt and the template version are saved on the job that made the image. If the read failed, is missing or is still running after a short wait, the ad generates without it.

## Out of scope

- **Showing the read in the UI.** It's invisible for now: no chip, no edit box. The brief uses it silently.
- **Editing the headline after generation.** The headline is drawn into the pixels. The future Headline button (a signed overlay from `Asset.headline`) would draw a second headline on top, so that plan has to decide what Headline means now (see Risks).
- **Sizes per platform.** "TikTok" or "Stories" still makes a 4:5 image. Placement changes tone and composition, not the canvas.
- **Resize.** This plan only records the rule Resize must follow (a centered square, see Decisions). Building it is a later plan.
- **Credits.** Jobs still cost 0. A read costs 0 app credits.
- **A language model that writes the brief.** The brief is a template filled on the server (see Trade-offs).

## Decisions

- **Storage: a new `ProductRead` table** (answered). There's one row per uploaded photo, keyed by its Cloudinary public id (`uploads/<userId>/<uploadId>`), with its own status. It exists before any chat or Asset does. Jobs find it through the chat photo's `Asset.publicId`.
- **Budget: 4 images and 3 reads** (answered). That's 1 probe read, then 2 chats end to end: one with an empty prompt and one with `Instagram "Built for rain"`. The 4 images use 20 of the 31 quota units left. If the probe needs its fallback (see step 1), that's a 4th read, and the agent asks first.
- **No brand from the label** (answered). The read never asks for brand names or label text. A brand appears only on the product itself, or in copy when the user typed it.
- **Square crops are centered** (answered). The area every size keeps is the centered square of the 4:5 image, which is the middle 80% of its height. 16:9 is generative fill, so it keeps the whole 4:5. The brief keeps the product and all text in that square and leaves the top and bottom tenths as background. AGENTS.md gets the rule, so Resize uses `c_crop,ar_1:1,g_center`, never `g_auto`.
- **The read starts right after upload** (default). The browser calls a new server action, `readProduct({ uploadId })`, as soon as the upload resolves, and doesn't wait for it. The action saves a `reading` row and runs the Vision call in `after()`, so it returns at once and never holds up the Generate action behind it. Next runs a client's server actions one at a time.
- **One read per photo** (default). `ProductRead.publicId` is unique and the insert is `ON CONFLICT DO NOTHING`, so a repeat call or a double upload event costs nothing. A failed read isn't retried, because ads generate without it.
- **The job waits at most 12 s for a read** (default). After the claim and before the start, a job whose photo has a `reading` row less than 2 minutes old checks the row every second for up to 12 s. An empty prompt usually means Generate gets pressed right after upload, which is exactly when the read matters most. A `reading` row older than 2 minutes counts as failed, and `npm run sweep` marks it so.
- **What the read stores** (default). `product` (what it is, 2 to 60 characters, plain words, e.g. "amber glass serum bottle"), `category` (one of 18 enum values, below), `colors` (1 to 4 plain names, dominant first) and `materials` (0 to 3). Every string is lower case and limited to letters, digits, spaces and `,'&/.-`, which also stops text in the photo from smuggling instructions into the brief.
- **Categories** (default): `beauty`, `fragrance`, `apparel`, `footwear`, `jewelry_accessories`, `bags`, `electronics`, `home`, `kitchen`, `food`, `beverage`, `health`, `sports_outdoors`, `toys_baby`, `pet`, `tools_auto`, `stationery_books`, `other`.
- **The empty prompt is stored as null** (default). zod trims the prompt and turns an empty one into `null`. The `message_prompt_by_kind` check changes to allow a null prompt on `generate`, and a new check refuses blank strings. The chat title falls back to the read's product name, capitalized ("Amber glass serum bottle"), when it's ready, and otherwise to "Untitled ad".
- **Quotes** (default). The first text in straight `"…"` or curly `“…”` double quotes (1 to 80 characters) is the headline, set letter for letter. A second quoted text is the one supporting line. Anything more stays in the user's words only. Single quotes aren't read, because they clash with apostrophes.
- **Platforms** (default). Whole words, any case: Instagram or insta, Facebook, TikTok, Pinterest, LinkedIn, Twitter, YouTube, Snapchat, Threads, Google Ads, Amazon, Etsy, Shopify. Each maps to a placement line with a tone hint (LinkedIn is calm and professional, TikTok bold and native, Pinterest editorial, and Amazon, Etsy and Shopify are a clean product focus). The user's text is still sent word for word, and the brief says platform names only say where the ad runs.
- **Territories by slot** (default). Slot 1 is Hero, slot 2 Twist, slot 3 Moment and slot 4 Graphic, each with a direction and a copy voice (in the template below). A retry keeps its slot's territory and gets a new seed. Pro's 4 variations get all four territories with no further change.
- **Template version** (default). `BRIEF_TEMPLATE = "brief-1"` in `lib/actions/brief.ts`. Any change to the template's wording is a new version, and `check:brief` holds a snapshot that fails until the version is bumped.
- **Where the prompt is saved** (default). On `Generation`: `providerPrompt` (the exact text sent, at most 4000 characters) and `promptTemplate`. Both are written in one compare and set while the job is `running`, before the start, so the saved text is exactly what Cloudinary received. Older jobs keep both null.
- **How Vision sees the photo** (default, settled by step 1). First choice is `source.uri` set to a URL the server signed for `uploads/<userId>/<uploadId>` with `c_limit,w_1024/f_jpg`. The path comes from the session, so no Admin API call is needed and fewer image tokens are spent. If Cloudinary can't fetch its own signed authenticated URL, the fallback is `findUpload` (1 Admin call) for the `asset_id`.

## Context

- Read: `AGENTS.md`, `docs/data-model.md`, `prisma/contract.prisma`, `prompts/06-generate.md`, `lib/actions/generate.ts`, `lib/cloudinary/{generation,uploads,http,urls,sign,config}.ts`, `lib/jobs/{run,queue}.ts`, `lib/data/{chats,images,studio}.ts`, `app/studio/actions.ts`, `components/studio/{upload-photo.ts,empty-studio.tsx,composer.tsx,conversation.tsx}`, `lib/plans.ts`, `lib/studio/rules.ts`, `scripts/check-jobs.ts`.
- Docs: Cloudinary AI Vision, https://cloudinary.com/documentation/cloudinary_ai_vision_addon, and the Analyze API guide, https://cloudinary.com/documentation/analyze_api_guide (Public Beta; the API reference page served only its header). Prisma 8 contract reference in `.claude/skills/prisma-8/references/contract.md` (`String[]` on postgres18 with a generated no-null-elements check, enums, `@@check`).
- Skills: `cloudinary-docs`, `prisma-8`. During the build: `cloudinary-transformations` (the signed `c_limit` URL for Vision).
- Builds on: plan 05 (uploads at `uploads/<userId>/<uuid>`, signed URLs) and plan 06 (jobs, claim, start once, recovery).

### AI Vision, as the docs state it

- `POST https://api.cloudinary.com/v2/analysis/<cloud>/analyze/ai_vision_general`, with Basic auth (key:secret) and a JSON body. Sync by default.
- Body: `{ "source": { "uri": "…" } }` or `{ "source": { "asset_id": "…" } }`, plus `"prompts": ["…"]` (at most 10).
- Structured output: put a JSON Schema in a markdown ```` ```json ```` fence at the end of the prompt. The answer comes back as a string in `data.analysis.responses[0].value`, which needs `JSON.parse`.
- Answer: `{ request_id, limits: { addons_quota: [{ type: "ai_vision", used_by_request, remaining, limit, reset_time }] }, data: { entity, analysis: { responses: [{ value }], model_version } } }`.
- Billing is in tokens (image plus text in, text out). The docs list no per-call price, latency, rate limit or error shape, and don't say whether a private image works by `asset_id` or by a signed `uri`. Step 1 records each of these.

### The read prompt (one prompt, `READ_SCHEMA_VERSION = 1`)

```
Look at the product in this photo and describe only what you can see. Never name a brand, and never repeat a logo or any printed text. Answer only with JSON that matches this schema.
```json
{ "type": "object", "additionalProperties": false,
  "required": ["product", "category", "colors", "materials"],
  "properties": {
    "product":   { "type": "string", "description": "What the product is in 2 to 6 plain words, no brand, e.g. amber glass serum bottle" },
    "category":  { "type": "string", "enum": ["beauty", "fragrance", "apparel", "footwear", "jewelry_accessories", "bags", "electronics", "home", "kitchen", "food", "beverage", "health", "sports_outdoors", "toys_baby", "pet", "tools_auto", "stationery_books", "other"] },
    "colors":    { "type": "array", "minItems": 1, "maxItems": 4, "items": { "type": "string" }, "description": "The product's main colors as plain names, dominant first" },
    "materials": { "type": "array", "minItems": 0, "maxItems": 3, "items": { "type": "string" }, "description": "What the product visibly is made of, e.g. glass, leather" } } }
```
```

The parser strips a ```` ```json ```` fence if the model adds one, then `JSON.parse`, then zod (strict object, the lengths and character rule from Decisions). Anything else fails the read as `invalid_read`.

### The brief (`brief-1`)

Sections in braces appear only when they apply. `{facts}` needs a ready read.

```
Art direct and design one finished, print-quality advertisement for the product in image [1].

PRODUCT, UNCHANGED
Use the exact product from image [1]. Keep its shape, proportions, colors, materials, label, logo and every printed word exactly as photographed, sharp and readable. Do not redraw, restyle, translate or add to the label or logo, and add no other products.
{facts: It is a <product> (<category label>), <colors>, made of <materials>.}

CLIENT DIRECTION, WHICH LEADS
{text: The client wrote: <the user's words, verbatim>
Follow it over every default below.}
{no text: The client gave no direction, so every creative decision is yours.}
{headline: The headline is exactly "<quoted>", letter for letter, with nothing added or changed.}
{support: The one supporting line is exactly "<second quoted>".}
{platform: It runs as <placement>, so <tone hint>. Platform names only say where it runs: never show a platform name, logo or interface.}

THE IDEA
First find the strongest truth about this product: something real and visible about what it is, what it is made of or how it is used, never a claim. Turn that truth into one simple, unexpected idea a viewer gets in a second. Execute it in this territory: <territory name>. <territory direction>

THE HEADLINE
{no headline: Write one headline of 2 to 6 words that lands the idea, in this voice: <territory voice>.}
Design the headline as part of the ad: deliberate typography, clear hierarchy, strong contrast with what is behind it, spelled correctly. Add no other text besides the headline{, the supporting line} and what is printed on the product.

NEVER
No prices, discounts or offers. No ratings, reviews, awards, certifications, or health, performance or environmental claims. No brand names, logos, trademarks, websites or handles, except what is printed on the product or written by the client. No watermarks, interface elements, borders or mockup frames.

LAYOUT
Portrait 4:5. The same image will be cropped to a centered square and widened to 16:9. Keep the product and all text inside the centered square, the middle 80% of the height, with clear space around them. Put only background in the top and bottom tenths.
```

| Slot | Territory | Direction | Voice |
|---|---|---|---|
| 1 | Hero | The product alone and monumental, in studio-grade light, on a bold, simple set built from its own colors and materials. | Confident, spare, declarative. |
| 2 | Twist | A surprising visual metaphor, scale shift or juxtaposition that dramatizes the truth. | Witty, with a light play on words, never a pun on a brand. |
| 3 | Moment | The product in the one moment it matters, in real light, with at most a hint of a person (hands only), cinematic. | Warm, sensory, speaking to "you". |
| 4 | Graphic | A poster: a flat, bold color field, a strong geometric composition, type as a major visual element. | Punchy and rhythmic, 2 to 4 words. |

With 500 characters from the user, the whole prompt stays under about 2,600 characters. The column allows 4000.

## Design

- **Principle:** keep the creative decision deterministic and on the record. The server fills a versioned template from validated inputs (the user's words, an optional schema-checked read, the slot) and saves the exact text before the paid call. Every image can then be explained and reproduced, and an optional input that's missing makes the ad less specific, never makes it fail.

- **Data** (migration `art_direction`):
  - New enums: `ProductReadStatus` (`reading`, `ready`, `failed`) and `ProductCategory` (the 18 values), both `pg/text@1` like the others.
  - New table `ProductRead`:
    - `id` uuid (v7).
    - `userId` → User, cascade.
    - `publicId` text, unique (`uploads/<userId>/<uploadId>`).
    - `status`.
    - `product` text, null.
    - `category`, null.
    - `colors String[]` and `materials String[]`, empty until ready.
    - `schemaVersion` int2.
    - `errorCode` text, null.
    - `createdAt`, and `finishedAt` (null).
    - Checks:
      - `ready` means `product` and `category` are set and `cardinality(colors)` is between 1 and 4.
      - `cardinality(materials) <= 3`.
      - `char_length(product)` is between 2 and 60.
      - `finishedAt` is set exactly when the read is `ready` or `failed`.
      - `errorCode` is set only on `failed`.
    - Index on (`status`, `createdAt`) where `status = 'reading'`, for the sweep.
  - `Generation` gains `providerPrompt` text (null) and `promptTemplate` text (null). Checks: both are null or both are set, `char_length("providerPrompt") <= 4000`, and `status <> 'queued' OR "providerPrompt" IS NULL`.
  - `Message`: `message_prompt_by_kind` becomes `(kind IN ('edit', 'remove') AND prompt IS NOT NULL) OR kind IN ('generate', 'background') OR (kind = 'fill169' AND prompt IS NULL)`. A new check, `message_prompt_not_blank`, is `prompt IS NULL OR char_length(btrim(prompt)) >= 1`. Every existing row satisfies both.
  - No existing data changes. Read the planned SQL to confirm the checks and the partial index, then apply it with `npx prisma db migrate`.
  - `docs/data-model.md` gets the table, the two columns and the check change.

- **Flow: the read**, `readProduct({ uploadId })`
  1. `requireUserId()`, then zod (`uploadId` is a UUID). The public id is rebuilt from the session, so another user's `uploadId` points at nothing of theirs.
  2. [transaction] Insert the thin User row (`ON CONFLICT DO NOTHING`), then `INSERT … ProductRead (status 'reading') ON CONFLICT ("publicId") DO NOTHING RETURNING id` through `db.raw.sql`. No row back means it's already read or reading, so return.
  3. `after(() => runRead(userId, readId))`, then return `{ ok: true }`. The browser ignores the answer.
  4. `runRead` [network]: `POST …/analyze/ai_vision_general` with the read prompt and the signed `uri` (30 s timeout, never retried).
  5. Validate the wrapper with zod, then parse `value` and validate the facts with zod.
  6. [compare and set] `reading → ready` with the facts and `finishedAt`, or `reading → failed` with `errorCode`: `vision_refused` (4xx), `vision_unavailable` (timeout, network or 5xx) or `invalid_read` (schema). Raw answers go to the log only.

- **Flow: Generate.** `createChat` and `sendPrompt` take `prompt: string | null` (trimmed, empty becomes null, at most 500 characters). `createChat` titles the chat from the prompt, else from a ready read of this photo (one indexed query by `userId` and `publicId`), else "Untitled ad". Queueing doesn't change otherwise.

- **Flow: one job**, the new part of `runJob` between the claim and the start
  1. [transaction] Claim, as in plan 06.
  2. Load the message and its source Asset by `userId`, as today.
  3. `awaitRead(userId, source.publicId)`. When the row is `reading` and less than 2 minutes old, read it again every 1 s for up to 12 s. Return the facts when it's `ready`, otherwise null.
  4. `buildBrief({ userPrompt, facts, slot })` returns `{ prompt, template }`. It's a pure function in `lib/actions/brief.ts`: it parses quotes and platforms, picks the territory from the slot and fills `brief-1`.
  5. [compare and set] `updateAndCount({ id, userId, status: 'running' } → { providerPrompt, promptTemplate })`. 0 rows means the job is no longer running (recovery failed it), so stop without starting.
  6. [network] Start with exactly that prompt, as in plan 06. Polling, rename, completion and recovery don't change.

- **Flow: sweep.** `npm run sweep` also marks `reading` rows older than 2 minutes as `failed` (`vision_unavailable`) with a compare and set.

- **Invariants:**
  1. Ownership: `ProductRead` carries `userId`, its public id comes from the session, and every lookup filters by `userId` and `publicId`.
  3. Idempotency: one read per photo (unique `publicId`, `ON CONFLICT DO NOTHING`). The prompt is written once per job, while it's running and before the start.
  4. Status moves forward only: the read goes `reading` to `ready` or `failed` by compare and set. The prompt write is a compare and set on `running`.
  5. No transaction across a network call: the read is insert, then Vision, then compare and set. The job is claim, then read lookups (plain queries), then the prompt write, then the start.
  9. Validation: zod on `readProduct`'s input, on Vision's wrapper and on the facts, and on the nullable prompt. The contract checks back them up.
  10. Timeouts: Vision has 30 s and is never retried. The job waits at most 12 s for a read.
  - Untouched: 2 (cost stays 0), 6, 7 and 8 (results still live at `generations/<id>`).

- **Failure modes:**
  - `readProduct` dies before the insert: no row, so ads generate without a read.
  - It dies after the insert but before `after()` runs: the row stays `reading`. Jobs wait only while it's less than 2 minutes old (at most 12 s each), and the sweep marks it `failed`.
  - Vision is down, refuses (for example the add-on isn't registered, which is a 403) or answers with junk: the row becomes `failed` and ads generate without it. A 403 is logged loudly.
  - Vision answers after the job has already built its brief: that job used no facts, and the saved prompt shows it. A Retry would use the ready read.
  - The server dies after the prompt write but before the start: the job is `running` with a prompt and no task id. Recovery fails it as `start_unknown`, and the prompt stays as the record of what would have been sent.
  - Two reads race on one photo: the unique `publicId` lets one insert win, and the other returns without a call.
  - The upload is abandoned (never generated): one read is spent and the row stays. Purging chats and accounts later cascades through `userId` (account) or needs a line in the chat purge (noted in the data model).

- **Trade-offs:**
  - **A server template over a model-written brief.** The strongest alternative is to have a language model (or AI Vision General itself) write a bespoke creative brief per job. It was rejected because it adds a paid call and latency before every start, makes the prompt nondeterministic and harder to check, and needs a new service. GPT Image 2.5 already reasons over a brief, so the template asks it to do the thinking (truth, then idea, then execution).
  - **Reading on upload over reading at Generate.** Reading on upload is what was asked, and it's usually ready by the time Generate is pressed. The cost is one read for each abandoned upload.
  - **Fixed territories by slot over category-aware territories.** Fixed territories are predictable and testable. Tuning by category can come as `brief-2`, and the stored template version keeps old images explainable.

## Cost

- Per user action: Generate still makes 2 images at 5 quota units each, and app cost stays 0 until billing. Each upload makes 1 AI Vision read (tokens, priced in the add-on's own quota). Step 1 measures `used_by_request`.
- Spent by this plan: 1 or 2 reads in step 1 (`check:vision` asks first, and a 2nd read only if the `uri` route fails, which brings the total to 4 and needs a yes). Step 7 spends 4 images (20 units) and 2 reads (one per new chat). Everything else is free: the brief is checked as pure text, jobs are checked with refused starts, and Vision refusals are checked with a bogus asset id.

## Steps

- [x] 1. `lib/cloudinary/vision.ts` (`readProductFacts`, with a zod wrapper and facts, the fence strip and the signed `uri`) and an `analysisApi` POST in `lib/cloudinary/http.ts` (30 s, never retried). The free probe:
  - Vision with a bogus `asset_id` must be refused with a 4xx, which proves the endpoint, auth and that the add-on is registered.
  - An `image_to_image` start with a bogus asset and a 4000 character prompt must answer 422 `MG_00706`, not a prompt length error.

  Then `scripts/check-vision.ts` (`npm run check:vision`) asks y/N, uploads the fixture photo as `authenticated`, reads it through the signed `uri` (and through `asset_id` only if that's refused, after asking), prints latency, tokens, the raw value and the parsed facts, and deletes the photo. (check: the probe refuses with 0 spent; 1 read is spent and parses; the findings go into this plan)
  - **Found in step 1 (25 Dec 2026):**
    - Vision with an unknown `asset_id` answers 404 `MA_00012` "asset not found" in 0.7 s. So a refusal is free and auth works.
    - An `image_to_image` start with a 4000 character prompt and an unknown asset answers 422 `MG_00706`, with no complaint about length.
    - **A signed authenticated URL works as `source.uri`,** with no version and no extension (`c_limit,w_1024/f_jpg/q_auto/<public id>`). Vision fetched it, so the `asset_id` fallback and its Admin API call aren't needed.
    - The read took 5.8 s and used 87 of 100,000 `ai_vision` tokens (`limits.addons_quota[0].used_by_request`).
    - The model answered with bare JSON, without a fence: `{"product": "green glass liquor bottle", "category": "beverage", "colors": ["green", "yellow", "black"], "materials": ["glass"]}`. It passed the facts schema.
- [x] 2. Contract and migration `art_direction`: `ProductRead`, the two enums, the `Generation` columns and the `Message` checks. Run `npm run db:emit`, then `npx prisma migration plan --name art_direction`, read the SQL, then `npx prisma db migrate`. (check: the SQL has every check and the partial index; `migration status` is clean; `typecheck` passes)
- [x] 3. `lib/actions/brief.ts` (`buildBrief`, `BRIEF_TEMPLATE`, the territories, the platforms and quote parsing) and `scripts/check-brief.ts` (`npm run check:brief`, no network). It checks:
  - An empty prompt gives "no direction".
  - Slots 1 to 4 give 4 distinct territories and voices.
  - `Instagram "Built for rain"` gives the exact headline line and a placement line.
  - Curly quotes work.
  - A second quote becomes the supporting line.
  - No facts means no facts line.
  - A 500 character prompt stays under 4000 characters.
  - The output is deterministic.
  - The snapshot of `brief-1` holds.
  - The read parser accepts a clean answer and a fenced one, and refuses extra keys, a bad category, 5 colors and an instruction-like product string.

  (check: all green, 0 spent)
- [x] 4. `lib/data/product-reads.ts` (`startRead`, `finishRead`, `failRead`, `awaitRead`) and `lib/jobs/read.ts` (`runRead`). `runJob` builds the brief, saves the prompt by compare and set, and starts with it. `generateRequest` takes the built prompt. The sweep marks stale reads failed. `check:jobs` gains, with refused starts only:
  - A refused job still has `providerPrompt` and `promptTemplate = brief-1`.
  - A job with a `reading` row waits, then runs without facts within 12 s.
  - A ready read's facts appear in the saved prompt.
  - A null prompt message queues and runs.
  - User B can't see user A's read.
  - Two `startRead` calls give one row.

  (check: `check:jobs` is all green with 0 spent)
- [x] 5. Actions: `readProduct` (new), nullable prompts in `createChat` and `sendPrompt`, and the title fallback. (check: `check:auth`, `lint` and `typecheck` pass)
- [x] 6. UI:
  - The empty studio calls `readProduct` when the upload resolves.
  - Generate works with an empty prompt in both modes. The placeholder becomes "Describe your ad, or leave it blank".
  - A message with no prompt shows "No prompt. Art directed from your photo." in muted type.
  - The design system page shows that bubble.

  (check: screenshots at 1440 px and 390 px, no overflow at 1024 px)
- [x] 7. End to end, real (4 images and 2 reads), with a `+clerk_test` user:
  - Chat A: upload, then Generate at once with an empty prompt.
  - Chat B: upload, wait about 5 s, then send `Instagram "Built for rain"`.
  - Inspect the rows, the saved prompts and the images.

  (check: the evidence in Verification)

## Files

- Create:
  - `lib/cloudinary/vision.ts`
  - `lib/actions/brief.ts`
  - `lib/data/product-reads.ts`
  - `lib/jobs/read.ts`
  - `scripts/check-brief.ts`, `scripts/check-vision.ts`
  - `migrations/app/<timestamp>_art_direction/` (planned by Prisma)
- Change:
  - `prisma/contract.prisma`
  - `lib/cloudinary/http.ts` (`analysisApi`)
  - `lib/actions/generate.ts` (the old `generatePrompt` goes, and the request takes the built prompt)
  - `lib/jobs/run.ts`, `lib/jobs/recover.ts`, `lib/jobs/queue.ts` (nullable prompt)
  - `lib/data/chats.ts` (title fallback)
  - `app/studio/actions.ts`
  - `components/studio/{empty-studio,composer,conversation}.tsx`
  - `app/design-system/page.tsx`
  - `scripts/check-jobs.ts`, `scripts/sweep.ts`
  - `package.json` (scripts only, no new dependency)
  - `docs/data-model.md`
  - `AGENTS.md` at close-out
- No new environment variables or hosts. The AI Vision add-on must be registered on the account.

## Acceptance criteria

- WHEN a product photo finishes uploading, THE APP SHALL start exactly one AI Vision read for it and store the product, category, colors and materials only if they pass the schema, otherwise mark the read failed.
- WHEN a user presses Generate with an empty prompt, THE APP SHALL make the usual variations, each from a full brief with no client direction, and title the chat from the read or "Untitled ad".
- WHEN the prompt contains quoted words, THE APP SHALL instruct the model to set the first quoted text as the headline exactly, and a second as the supporting line.
- WHEN the prompt names a platform, THE APP SHALL add a placement line, keep the user's words verbatim and forbid platform names, logos and interfaces in the image.
- WHEN a job starts, THE APP SHALL have saved on it the exact prompt sent and the template version, and each slot SHALL use its own territory and voice.
- WHEN the read is missing, failed or still running after 12 s, THE APP SHALL generate without facts and never fail the job because of the read.
- WHEN anyone sends another user's upload id, THE APP SHALL read nothing of theirs and reveal nothing.

## Verification

- `npm run lint`, `typecheck`, `build`, `check:auth`, and `npx prisma migration status` (clean, with `art_direction` applied).
- `npm run check:brief` (0 spent): every case in step 3, with the full `brief-1` output for an empty prompt and for `Instagram "Built for rain"` pasted into the Result.
- `npm run check:jobs` (0 spent): the principle under fire. A job's saved prompt matches what the refused start received, a still-running read delays the start by at most 12 s and never fails it, and a race on `startRead` gives one row.
- `npm run check:vision` (1 read), with the output pasted.
- End to end (4 images and 2 reads):
  - The `ProductRead` rows are `ready` with sensible facts.
  - Each `Generation` has `providerPrompt` and `promptTemplate = brief-1`. Chat A's prompts contain "no direction" and the facts, if they were ready in time. Chat B's contain the exact headline line and the Instagram placement.
  - The two slots name different territories.
  - The images: each has a designed headline, chat B's says "Built for rain" exactly, the label is intact, the headline and product sit inside the centered square, and there are no prices or platform logos. Screenshots go into the Result.
- Pages at 1440 px and 390 px (the empty prompt bubble and the composer), and no overflow at 1024 px.

## Risks and open questions

- **AI Vision is a Public Beta** with an empty API reference. Its price per read, latency and error shape are unknown until step 1. If the add-on isn't registered, every read fails (logged) and ads still generate.
- **Whether a private photo can be read** through a signed `uri` or only by `asset_id` isn't documented. The fallback costs 1 Admin API call per upload (500 an hour on Free).
- **GPT Image may still drift.** It may alter the label, misspell the headline or ignore the safe area. The brief asks, but only real images show how often. If labels drift, a later plan could composite the original product cutout over the result.
- **The product string could carry a brand** if the read ignores its instruction. The character rule blocks instructions but not a brand word. Mitigation: the brief forbids brand names in copy unless the user typed them.
- **Platform words can be false positives** ("amazon green", "threads of gold"). Because the user's words are sent verbatim and lead, a wrong placement line only nudges the tone.
- **The Headline feature** planned on `Asset.headline` would now stack a second headline on a designed one. That plan needs to choose between Headline becoming an Edit (paid) and an overlay only on ads made with a "no headline" option.
- **Abandoned uploads** each spend a read, and there's no cap on uploads per user yet.

## Result

**Shipped (25 Dec 2026):**
- A photo is read once by AI Vision as soon as it lands. The facts are checked by zod and stored in `ProductRead`.
- Every Generate job builds a `brief-1` brief on the server and saves it with its template version before the start.
- The brief carries:
  - the user's words verbatim and leading
  - quotes as the exact headline
  - platforms as placement only
  - the facts, when the read is ready
  - a territory and voice per slot
- An empty prompt works and is stored as null. A missing or slow read never fails a job.

**End to end (real):**
- **Chat A** (empty prompt, Generate 4.8 s after upload):
  - The read was `ready` at 6.4 s ("teal glass liquor bottle illustration", beverage, teal, yellow and black, glass). Generate came first, so the title is "Untitled ad".
  - Both jobs waited for the read and their briefs carry the facts line.
  - Both succeeded in 29.6 s and 28.8 s.
  - Headlines: slot 1 (Hero) "REAL GLASS." and slot 2 (Twist) "Good in glass.". Both were written by the model, with no prices, claims or brands, and the label kept.
- **Chat B** (`Instagram "Built for rain"`, sent 8.6 s after upload): both ads read "Built for rain" letter for letter. There's no Instagram logo or interface, the label is kept, and each slot is in its own territory (studio set, rain).
- All 4 results are `authenticated` 816×1024 png, and `upload/…` answers 404.
- **The safe area is only partly kept.** In the centered square crop, ads 2 and 4 keep their headline whole. Ad 1 loses most of "Good" and ad 3's "Built for rain" is clipped at the top. Every product sits well inside. The model treats "the middle 80% of the height" as a loose hint and sets the headline at, or just above, the top of the band. That acceptance criterion is open (see below).

**Different from the plan:**
- **The dev database client follows the contract.** The running `next dev` kept its pre-migration client on `globalThis`, which had no `ProductRead`, so `readProduct` and `createChat` crashed with "reading 'where' of undefined". `prisma/db.ts` now keeps the client together with the contract's storage hash and makes a new one when the hash changes, so a migration no longer needs a dev server restart. The two failed attempts spent nothing (no read or job started) and left 2 orphan photos in the test account's upload folder.
- **The step 1 fallback wasn't needed.** Vision fetched the signed authenticated URL, so a read makes no Admin API call.
- **`check:jobs` grew to 17 checks.** It adds a refused job's saved brief, one read per photo under a race, the 12 s wait, the facts in the brief, ownership of reads, the stale read sweep and the blank prompt check (23514).

**Spent:** 3 AI Vision reads (1 probe and 2 end to end, about 90 tokens each of 100,000) and 4 images, within the approved 4 images and 3 reads. Then 2 more images, approved, to prove `brief-2`: 6 images in all.

**`brief-2` (approved after the run):**
- The layout lines now say the square cuts the top and bottom 10%, keep the top and bottom 15% as plain background, and start the headline below the top 15% line.
- `check:brief` and `check:jobs` pass with it, and the longest brief is 2955 characters.
- The proof run (2 images, an empty prompt in chat A, so no new upload or read) was **refused by Cloudinary with `MG_00602` "Generation limit exceeded"**. Both jobs failed as `provider_refused` in under 3 s, and nothing was generated or billed.
- The quota was already used up, so the estimate of about 11 units left was wrong.
- **Proven after the top-up (2 images):** Retry on chat A's two failed tiles made 2 retry jobs (`retryOfId` set) with `brief-2` and the facts line. Both succeeded in 26.1 s and 22.9 s.
  - Slot 1 (Hero): "REAL SPIRIT". Slot 2 (Twist): "Liquid confidence."
  - **Both headlines survive the centered square crop whole**, and the products sit inside it. With `brief-1` only 2 of 4 did.
  - Each headline's top edge sits at about 13% of the height: inside the square, but a little above the 15% line the brief asks for. So the model now honors the crop band, if not the exact margin.
  - Both results are `authenticated`, and `upload/…` answers 404.
  - Two images is a small sample, so watch for clipping in real use.

**One prompt that would have produced this:** "On upload, read the photo once with AI Vision General (a signed authenticated URL as `source.uri`, a JSON Schema in the prompt, zod on the answer) into a ProductRead table (one per photo, reading/ready/failed). Build every Generate prompt on the server from a versioned template: user words verbatim and leading, first quote as the exact headline, platform names as placement only, the facts if ready within 12 s, a territory and voice per slot, no prices, claims or brands, keep the product and label exact. Save the prompt and template on the Generation before the start. Allow empty prompts (stored null). Prove it with check:brief (pure text) and check:jobs (refused starts)."

## What we learned

Making the creative step a deterministic, versioned template with every input validated (the user's words, an optional schema-checked read, the slot) turns "art direction" into something you can test for free and audit per image: each stored prompt shows exactly what the model was told, and a missing read only makes the ad less specific, never makes it fail. The image model followed content instructions closely (the exact headline, no platform logo, the label kept) but treated spatial instructions as loose hints. Layout guarantees probably need either very concrete wording or a step the code controls, and the only way to know is to look at real crops.
