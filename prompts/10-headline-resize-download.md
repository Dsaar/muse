# 10 · Headline, resize and download

Status: done

**Request:** "Add a headline, resize and download to the preview using the cloudinary skills. Draw the headline on the image with a text overlay instead of saving a new file, make 4 by 5 a smart crop, and make 16 by 9 a generative fill that runs once and is reused after that. Give downloads a readable file name."

## Goal

In a chat, a user picks a done ad and, from the preview, types a headline. It's drawn on the ad by a signed Cloudinary text overlay in one house style, in every format and in the download, and is never saved as a new image. Resize switches between 1:1 (a centered crop), 4:5 (a smart crop) and 16:9. The first time anyone in the workspace asks for 16:9 on an image, a generative fill job runs once, its result is saved as its own private image, and every later 16:9 view or download of that image reuses it. Download gives a JPG of the chosen format with the headline, named like `admuse-built-for-rain-variation-1-v2-4x5.jpg`.

## Out of scope

- **Billing.** Make 16:9 costs 0 until billing, like every job since plan 06. With billing, it costs 1, charged in `queueFill`'s transaction and refunded in `failJob`.
- **HD download** (the Pro `hd_download` feature, an upscale). Download is the stored size.
- **Headline styles.** One house style, as the data model says. There are no fonts, colors or positions to pick.
- **Changing the drawn headline.** GPT's headline stays in the pixels (decision below). Edit can still change it.
- **A 16:9 fill of an edited version that inherits its parent's fill.** Each version is its own image, so each needs its own fill.

## Decisions

- **The overlay sits in the bottom band, and the drawn headline stays** (answered). Every ad has a headline GPT drew into the pixels (plan 07). The brief keeps the top and bottom 15% as plain background, so the overlay goes there, at the bottom, centered, and the two never collide. Generate doesn't change.
- **4:5 is a smart crop, 1:1 stays centered** (answered). Real ads are 816 × 1024 (0.797, not exactly 0.8, checked on all 23 stored results). 4:5 is `c_fill,g_auto` at the exact 4:5 size (816 × 1020). 1:1 stays `c_crop,g_center`, the plan 07 rule, because a smart square can cut the drawn headline.
- **White with a soft shadow, in Chakra Petch** (answered). The text is white, bold (700) and centered, in Chakra Petch through Cloudinary's Google Fonts syntax (`Chakra%20Petch@google_<size>_700_center`), with a soft dark shadow so it reads on light and dark images.
- **Download is a JPG at quality 90** (answered), at the stored size, with the headline.
- **One headline per image** (the data model). `Asset.headline` is the only mutable column. A teammate's change is everyone's, and the last write wins, which is fine for presentation data.
- **16:9 uses the source image's headline** (the data model): the fill's pixels with the picked image's headline. The fill is made from the clean pixels, so changing the headline never runs the fill again.
- **The fill is an effect job** (default). It's the plan 08 effect engine: GET the signed derived URL (`b_gen_fill:seed_<n>,c_pad,w_<W>,h_<H>`) every 2 s until 200, then save it by uploading from that URL to `generations/<generationId>`, authenticated. There's a seed per job, so a Retry after a bad fill gets a new one. Template `fill-1`.
- **Once per image** (default). The unique partial index `message_fill169_once` exists since plan 04. `queueFill` returns the existing fill message for that image, whoever pressed it and with whatever key, so a second press or a teammate's press starts nothing. A failed fill is retried inside the same message (the existing Retry).
- **Fills aren't versions** (default). A fill result is an `Asset` with `parentId` = its source, but it's never selectable, editable or fillable again. `queueEdit` and `queueFill` refuse a source whose message is `fill169`. The conversation and the version strip already skip fill messages.
- **Headline text** (default): 1 to 80 characters after trimming, on one line, with spaces collapsed. Emoji are refused, because Cloudinary can't draw them ("Failed rendering text"). Letters are limited to Latin script, because Chakra Petch has no Cyrillic, Greek or CJK glyphs. The message is "Use letters, numbers and punctuation." Empty clears it (null).
- **Text size follows length** (default), so a headline fits the band in two lines at most. The unit is the output's short side. Up to 24 characters use 7.5% of it, up to 48 use 6%, and longer ones use 4.8%. It wraps at 84% of the short side, sits `g_south` at 4.5% of the height, and has the same pixel size in every format. The step 7 screenshots tune these numbers.
- **The file name** (default): `admuse-<chat title slug>-variation-<n>-v<m>-<1x1|4x5|16x9>`. The slug is lower case `a-z0-9` with hyphens, accents folded, at most 40 characters, and "ad" when nothing is left. `fl_attachment` allows letters, digits, `_`, `-`, `!` and spaces, so the name is valid by construction, and Cloudinary adds `.jpg`.
- **Preview URLs show the headline** (default). Each asset gets a signed URL per format with the crop and the headline, capped at 1200 px wide, in WebP. Thumbnails stay clean. These are standard transformations, signed locally, so three per asset cost nothing to make.
- **Headline in the UI** (default, no design attached). A Headline button (`Type` icon) joins Edit, Resize and Download. It opens an inline row under the image, the way Resize opens the chips: a `TextField` (max 80), Save, and Remove when one is set. Enter saves. The four buttons sit in a 2 × 2 grid at every width (changed in step 6: in one row they overflowed the preview column by 52 px at 1440 and 95 px at 1024).
- **Make 16:9 in the UI** (default). The existing `FillNeeded` box gets four states: ready ("Make 16:9 · 1 credit", the existing copy), busy (disabled, "Wait for … to finish"), making ("Making the 16:9 version", polled like any job), and failed ("Couldn't make 16:9" with Retry). While a fill runs, the composer's blocker says "Wait for the 16:9 version to finish", because one job at a time per chat covers every pill.

## Context

- **Read:** AGENTS.md, `docs/data-model.md` (`Asset.headline`, `message_fill169_once`, "16:9 uses the fill's pixels with the headline of the image the user picked"), plans 02, 07 and 08, `components/studio/{preview-panel,chat-workspace,use-message-status}.tsx`, `lib/data/{studio,images,types}.ts`, `lib/cloudinary/{urls,effects,sign}.ts`, `lib/actions/{plan,effects}.ts`, `lib/jobs/{queue,run,recover}.ts`, `app/studio/actions.ts`, `app/api/assets/[assetId]/download/route.ts`, `scripts/check-effects.ts`.
- **Skills:** `cloudinary-transformations` (with its `ai-transformations` and `transformation-costs` references: `b_gen_fill` is 50 transformations, and a repeated identical URL isn't charged again).
- **Docs** (read on 28 Dec 2026):
  - https://cloudinary.com/documentation/image_text_layers: double-encode `,` `/` `%` and symbols (`%252C`), and no emoji.
  - https://cloudinary.com/documentation/image_text_layer_fonts: Google Fonts as `<Name>@google_<size>_<numeric weight>`, with case-sensitive names.
  - https://cloudinary.com/documentation/image_text_layer_advanced_options: wrapping needs `c_fit` with a pixel `w_` on the text layer.
  - https://cloudinary.com/documentation/transformation_reference_fl_flag_attachment: `fl_attachment:<name>`, without an extension, and the permitted characters.
  - https://cloudinary.com/documentation/generative_fill: `b_gen_fill:seed_N` with `c_pad`, the same seed reproduces, 423 while generating, non-transparent images only, and blurred results mean the NSFW check fired.
- **Builds on:** plan 02 (format chips, `FillNeeded`, the download route), plan 07 (the bottom band and the centered square), plan 08 (the effect engine, the save by upload, signing).

## Design

- **Principle:** derive cheap, store expensive (invariant 7). The headline, the crops and the download are signed URLs made per request from cheap stored data. The generative fill is a job whose result is stored once, and a unique index makes "once" a database fact.
- **Data:** no migration. Everything this needs exists: `Asset.headline` (1 to 80, mutable), the `fill169` message kind (no prompt, 1 variation), and the unique partial index `message_fill169_once`. The fill job saves its transformation in `providerPrompt` with `promptTemplate = fill-1`.
- **Flow: headline.**
  1. The user saves a headline, and `setHeadline({ assetId, headline })` runs. It calls `requireWorkspace()`, then zod, then one `updateAndCount` on `Asset` where `id`, `workspaceId` and `kind = generated` match and the asset isn't a fill result. 0 rows means "not found". [transaction: one statement]
  2. `refresh()`. The chat page re-reads and signs new preview URLs with the headline. No network call.
- **Flow: resize.** Choosing a chip is browser state. The preview shows that format's signed URL. 1:1 and 4:5 always exist. 16:9 exists once the fill has succeeded.
- **Flow: Make 16:9.**
  1. `makeFill({ chatId, sourceAssetId, idempotencyKey })`: `requireWorkspace()`, zod, then `queueFill` → `queueInChat`. That locks the chat, catches a repeat key, checks busy, then `insertFillMessage`. The source must be a generated asset in this chat that isn't a fill result. If the source already has a fill message, it returns `repeat` with that message. Otherwise it inserts the Message (`fill169`, prompt null, 1 variation) and 1 queued Generation (cost 0). [transaction]
  2. `after()`: `runJob`. Claim [CAS], then save the transformation [CAS], then GET the signed `b_gen_fill` URL every 2 s until 200 [network, safe to repeat], then save it as `generations/<id>` [network, `overwrite=false`, found first], then complete [transaction: CAS to succeeded, plus an Asset with `parentId` = source].
  3. The preview polls `/api/messages/<fill message id>` with `useMessageStatus`, and that route resumes a stuck job. It refreshes on change.
- **Flow: download.** `GET /api/assets/<id>/download?format=4:5`: `requireWorkspace()`, then the id and format checks, then `getDownload`. That reads the asset, its chat's title and the chat's lineage, then signs `<crop>/<headline layer>/f_jpg/q_90/fl_attachment:<name>`. For 16:9 it signs the fill asset with the source's headline. The route answers 307 to that URL, or 404. Cloudinary's `Content-Disposition` names the file.
- **Transformations** (pure functions in `lib/actions/presentation.ts`, pinned by `check:brief`):
  - 4:5: `c_fill,g_auto,w_816,h_1020` (computed from the stored size).
  - 1:1: `c_crop,g_center,w_816,h_816`.
  - 16:9: no crop (the fill is already 16:9).
  - Headline: `co_white,c_fit,w_<wrap>,l_text:Chakra%20Petch@google_<size>_700_center:<double-encoded text>/bo_<room>px_solid_rgb:00000000/e_shadow:60,co_black,x_0,y_<n>/fl_layer_apply,g_south,y_<offset − room>`. The transparent border was added in step 2: Cloudinary trims a text layer to its letters and clipped the shadow to that box. Every presentation URL is signed over its decoded path (`signedEncodedUrl`, renamed from `signedEffectUrl`), because step 2 found that a Google font name (`Chakra%20Petch`) signed as sent answers 401.
  - Fill: `b_gen_fill:seed_<1..999999>,c_pad,w_<round(H·16/9)>,h_<H>`.
- **Invariants:**
  1. Ownership: the action, the queue and the route filter by the session's workspace, and other workspaces get 404 or "not found".
  3. Idempotency: a repeat key returns the existing fill message, and so does another key on the same image, with the unique index as the backstop (23505 is caught and looked up by source).
  4. Status moves forward only, through the existing runner's compare and set.
  5. No transaction across a network call: queue, then GET and save, then complete.
  6. Asset pixels are immutable: the headline is the one mutable column, and the fill is a new Asset with `parentId`.
  7. Derive cheap, store expensive: headlines, crops and downloads are derived, and the fill is stored once.
  8. Deterministic public ids: `generations/<generationId>`.
  9. Validate at every boundary: zod on `setHeadline`, `makeFill` and the route.
  10. Every external call has a timeout: GETs are retried, the effect deadline is 90 s, and the upload isn't repeated without looking first.
  Invariant 2 (credits) is unchanged, because the cost is still 0.
- **Failure modes:**
  - The server dies after queueing: the poll route, or `npm run sweep`, runs the queued job after 30 s.
  - The GET is refused (4xx with `X-Cld-Error`): the job fails as `provider_refused`, and Retry makes a new job with a new seed.
  - The fill isn't ready in 90 s: the job fails as `timeout`.
  - The save's answer is lost: the next tick finds `generations/<id>` before it uploads again.
  - It completes twice: the second sees 0 rows, or the Asset already there (23505).
  - Two presses race: the chat lock serializes them, and the index backs it up.
  - A headline can't be drawn (a glyph the font lacks, or Google Fonts unavailable at Cloudinary): the preview image fails to load. Validation keeps the text to what Chakra Petch can draw, and `check:effects` proves the font on the real account.
  - The fill comes back blurred (Cloudinary's NSFW check): it's stored like any result. The user can Retry only after a failure, so this is noted as a risk.
- **Trade-offs:** The chosen option is an overlay in the bottom band on top of the drawn headline. The strongest rejected option was a `brief-3` with no drawn text, which would make the overlay the only headline. It's cleaner, but it changes every new ad, loses GPT's designed typography and needs real generations to re-check. It stays an easy later plan, because the overlay code doesn't change. For the fill, the chosen engine is the effect engine. The rejected option was an eager transformation at upload time, which would pay for every image whether or not anyone wants 16:9.

## Cost

- **App credits:** 0 for every action until billing. With billing, Make 16:9 costs 1 once per image, and headline, crop and download cost 0 (AGENTS.md).
- **Cloudinary per action:**
  - Make 16:9: 50 transformations for `b_gen_fill`, plus 1 for the derived image and 1 for the upload. Later 16:9 views transform the saved asset, with no AI.
  - Headline, crop, preview and download: 1 standard transformation per distinct URL, made once and then cached. A new headline makes new derived images.
- **This plan's tests:**
  - `check:brief`: pure text, 0 spent.
  - `check:effects` additions: about 8 standard derived images on the fixture, 0 AI.
  - `check:edits` additions: database only, with refused starts (dev-sample sources), 0 AI.
  - End to end (step 7): a budget of **at most 2 real fills** (1, plus 1 spare for a retry), which is 50 to 100 transformations, and no Image Generation quota. I ask before going over.

## Steps

- [x] 1. Presentation builders in `lib/actions/presentation.ts`: `formatCrop`, `headlineLayer` (sizes, wrap, double encoding), `cleanHeadline` (the zod rule), `downloadName`, and `fillEffect` (`fill-1`) in `lib/actions/fill.ts`. `check:brief` pins each output for sample inputs (short, long, and `, / % ' é` text; an emoji and Cyrillic refused; a unicode title and an empty title). (check: `npm run check:brief` ✅, 0 spent)
- [x] 2. Prove the mechanics on the real account, with no AI, in `check:effects`, on the fixture:
  - a signed headline overlay in `Chakra Petch@google` with `, / %` and an accent answers 200, and the shadow is visible (the image is saved for a look)
  - a wrong signature on it is 401
  - the 4:5 smart crop answers 200 at exactly 4:5 (`fl_getinfo`)
  - the download URL answers 200 with `image/jpeg` and `Content-Disposition` naming `<name>.jpg`

  (check: `npm run check:effects` ✅)
- [x] 3. Fill as a job:
  - `engineFor("fill169")` is `effect`, and `planJob` builds `fillEffect` from the source's size
  - `insertFillMessage` and `queueFill` work as described, the 23505 lookup by source is in place, and `insertEditMessage` refuses fill results
  - the `makeFill` action

  `check:edits` gets a fill section: one queue, a repeat key, another key on the same image returning the same message, the upload refused, a fill result refused, another workspace not found, busy both ways, Retry of a failed fill in the same message, and recovery reading the effect engine. (check: `npm run check:edits` ✅, 0 AI. `npm run check:auth` ✅)
- [x] 4. Headline: the `setHeadline` action (set, change, clear) on `Asset`. `check:edits` gets a headline section: 1 to 80, emoji refused, the upload and a fill result refused, another workspace changing 0 rows. (check: `npm run check:edits` ✅)
- [x] 5. Data layer:
  - the `Asset` view gets `headline`, `views` (a signed URL per format, with the headline) and `fill` (`messageId`, `generationId`, `status`, `refunded`), and `fill169` is removed
  - the lineage walk moves to `lib/studio/versions.ts`, so `getDownload` can name the file
  - `getDownloadUrl` signs the attachment URL, and the route is unchanged

  (check: typecheck. curl on the route for the cases in Verification)
- [x] 6. UI:
  - the Headline button and inline editor, the four `FillNeeded` states, polling an in-flight fill with `useMessageStatus`, and the composer blocker
  - the 2 × 2 action grid
  - the `/design-system` preview states: a headline set, the editor open, and fill ready, making and failed

  (check: screenshots at 1440, 1024 and 390 px, with no overflow)
- [x] 7. End to end in the browser, in a chat with real ads:
  - set a headline with a comma and an accent, and look at 1:1, 4:5 and 16:9
  - Make 16:9 (1 real fill), then press again, and in a second tab as a teammate, and see that nothing new starts
  - change the headline, and see 16:9 update with no new fill
  - download all three formats and check the names and the pixels
  - tune the size and offset numbers if the band is crowded

  (check: screenshots in the Result, and the `Generation` rows for the fill: exactly 1 succeeded)
- [x] 8. Docs: the data model notes the fill engine (`fill-1`) and the overlay style. Close out with the Result, the lessons and AGENTS.md proposals.

## Files

- **Create:** `lib/actions/presentation.ts`, `lib/actions/fill.ts`, `prompts/10-headline-resize-download.md`.
- **Change:**
  - `lib/actions/plan.ts`: the fill engine and plan.
  - `lib/jobs/queue.ts`: `insertFillMessage`, `queueFill`, the fill-result guard in edits, and the 23505 lookup.
  - `lib/jobs/run.ts`: the source size for `planJob`.
  - `app/studio/actions.ts`: `makeFill` and `setHeadline`.
  - `lib/data/types.ts`: the `Asset` view.
  - `lib/data/images.ts`: per format and download URLs.
  - `lib/data/studio.ts`: views, fill state, `getDownloadUrl`.
  - `lib/studio/versions.ts`: the lineage helper.
  - `components/studio/preview-panel.tsx`, and `components/studio/chat-workspace.tsx` (its `useChatActions` hook gets `fill` and `headline`).
  - `app/design-system/…`: the preview states.
  - `scripts/check-brief.ts`, `scripts/check-effects.ts`, `scripts/check-edits.ts`.
  - `docs/data-model.md`, `prompts/README.md`.

## Acceptance criteria

- WHEN a user saves a headline on a done ad, THE APP SHALL store it on that `Asset` only and SHALL draw it, white with a soft shadow in Chakra Petch, centered in the bottom band, in every format's preview and download, without creating a Cloudinary asset.
- WHEN the headline is cleared, THE APP SHALL show and download the ad without an overlay.
- WHEN a headline has emoji, non-Latin letters or more than 80 characters, THE APP SHALL refuse it with a message and keep the old one.
- WHEN 4:5 is chosen, THE APP SHALL show and download a smart crop (`g_auto`) at exactly 4:5. WHEN 1:1 is chosen, a centered square.
- WHEN Make 16:9 is pressed for an image with no fill, THE APP SHALL queue one fill job, show it as making, and show the stored 16:9 result when it succeeds.
- WHEN Make 16:9 is pressed again, by anyone in the workspace, with any key, THE APP SHALL start nothing and reuse the existing fill.
- WHEN a fill fails, THE APP SHALL show Retry, and Retry SHALL make a new job with a new seed in the same message.
- WHEN 16:9 is viewed or downloaded after the fill exists, THE APP SHALL use the stored fill with the source's current headline and run no AI.
- WHEN Download is pressed, THE APP SHALL deliver a JPG named `admuse-<title>-variation-<n>-v<m>-<format>.jpg`.
- WHEN any of these is asked for an asset in another workspace, THE APP SHALL answer 404 or "not found" and change nothing.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`, `npm run check:auth`, `npm run check:brief`, `npm run check:effects`, `npm run check:edits`, `npm run check:jobs`, `npm run check:teams`, and `npx prisma migration status` (clean, with no new migration).
- curl on the route, signed in:
  - `?format=4:5` answers 307 to a URL with `fl_attachment:admuse-…-4x5`, and following it gives `Content-Disposition: attachment; filename="admuse-….jpg"`
  - `?format=16:9` before a fill answers 404
  - another workspace's asset answers 404
  - `?format=2:1` answers 400
- **The principle, proved:** press Make 16:9 twice quickly and once from a teammate's session. There's exactly 1 `fill169` Message and 1 succeeded Generation for that image. Changing the headline afterwards shows a new 16:9 overlay while the `Generation` count stays at 1.
- In Cloudinary: one `generations/<id>` image for the fill, authenticated, and no new assets for headlines or crops.
- Screenshots of the preview at 1440, 1024 and 390 px: the headline editor, all three formats, and the fill states.

## Risks and open questions

- **`e_shadow` on a text layer** isn't shown in the docs. Step 2 proved it works, once a transparent border gives it room.
- **`g_auto` cost.** The skill lists no surcharge for image `g_auto`. Check the account's transformation count after step 2.
- **The bottom band is only "mostly plain."** Plan 07 found GPT treats layout as a loose hint, so on some ads the overlay may touch the product or the drawn headline. Step 7 looks at real ads, and the size and offset numbers are one constant each.
- **NSFW blur** on a fill is stored as a success, and there's no "redo" for a succeeded fill. A later plan could allow one paid redo.
- **Transparency.** `b_gen_fill` needs non-transparent images. GPT's PNGs are opaque, and an effect result keeps its source's alpha. Step 7 proves it on a real ad.

## Result

Shipped as planned, with 0 migrations, in steps 1 to 8 (commits `682b76a` to this close-out). In a chat, Headline draws the user's words on the ad by a signed overlay, Resize shows 1:1 (centered), 4:5 (`g_auto`, exactly 816 × 1020) and 16:9, Make 16:9 runs one `b_gen_fill` per image and stores it, and Download gives a JPG named like `admuse-instagram-built-for-rain-variation-1-v1-4x5.jpg`.

**End to end (step 7)**, as the test user "Dev" in the "Instagram "Built for rain"" chat, at 1440 px:

- A headline with a comma and an accent ("Café, rain or shine") was drawn on 4:5 and 1:1.
- Make 16:9 was pressed in two tabs at once. That gave **exactly 1 `fill169` message and 1 job**. The job succeeded in 10.8 s (`b_gen_fill:seed_447760,c_pad,w_1820,h_1024`), and `generations/<id>` was saved at 1820 × 1024, authenticated, with the source as its parent.
- Changing the headline to "Built for rain, again" redrew 16:9 from the stored fill, and no new job ran.
- The downloads:
  - 4:5 is 816 × 1020 (127 KB), 1:1 is 816 × 816 (105 KB), and 16:9 is 1820 × 1024 (190 KB). All are `image/jpeg` attachments with readable names.
  - `format=2:1` answers 400, and a missing asset answers 404.
- Screenshots: the 1440, 1024 and 390 px studio, with the headline editor and chips open, show no overflow. The `/design-system` panel shows the editor, the error, and Make 16:9 ready, busy, making and failed.

**Differed from the plan:**

- **Signing.** Plan 08's note said `l_text` is "signed as sent". That holds for a built-in font. A Google font name (`Chakra%20Petch@google`) signed as sent answers 401, and signing over the decoded path works for every layer tried. `signedEffectUrl` became `signedEncodedUrl` and signs every presentation URL. `check:effects` keeps proving both forms.
- **The shadow.** Cloudinary trims a text layer to its letters and clipped `e_shadow` to that box, which left hard edges. A transparent border (`bo_<room>px_solid_rgb:00000000`) before the shadow fixes it, and the border comes off the bottom offset.
- **The action row** is a 2 × 2 grid at every width. Four labeled buttons in one row overflowed the preview by 52 px at 1440 and 95 px at 1024.

**Seen, not changed:**

- On the e2e ad, GPT put the yellow pedestal in the "plain" bottom band, so the white headline sits on yellow. It stays readable with the shadow, but contrast is lower.
- That ad's 1:1 clips its drawn headline at the top. It was made before brief-2, and plan 07 recorded the same clip.

**Spent:** 1 real generative fill (50 Cloudinary transformations, plus 1 derived image and 1 upload) out of a budget of 2. There was no Image Generation. The `check:effects` runs used about 13 standard derived images each, and the shadow and signing probes about 12 more. The test user's ad keeps the headline "Built for rain, again".

**One prompt that would have done this in one pass:** "Add Headline, Resize and Download to the preview. Store the headline only on Asset.headline and draw it per request with a signed l_text in Chakra Petch@google (white, a shadow with a transparent border for room, wrapped with c_fit, double-encoded text, bottom band, sized from the ad's width), signed over the decoded path. Make 4:5 `c_fill,g_auto` at an exact 4:5 and keep 1:1 centered. Make 16:9 a b_gen_fill effect job, once per image through the existing fill169 index, with a repeat returning the existing fill before the busy check, and fills refused as a source. Download a JPG q_90 through fl_attachment with a name from the chat title and version. Prove it with check:brief, check:effects and check:edits at 0 AI, then 1 real fill."

## What we learned

Derive cheap, store expensive works only when the line between the two is a fact the system enforces. Here a unique partial index makes "one fill per image" true however many people press, and the overlay is rebuilt from one mutable column, so changing it never reruns the 50-credit fill. The surprises were all at Cloudinary's edges (which form it signs, how it trims a text layer), and each was cheap to find because a free check against the real account ran before any money was spent.
