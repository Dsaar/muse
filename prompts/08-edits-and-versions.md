# 08 · Edits and versions: Edit, Background and Remove on the selected ad

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Make the Edit, Background and Remove pills work on the selected ad using the cloudinary skills. Every edit saves a new version linked to the one it came from, so the user can go back to any version and keep editing from there."

## Goal

In a chat, a user picks a done ad, presses Edit, and the composer switches to editing that version. Three chips set what Send does. **Edit** takes a written change ("make the headline gold"). **Background** takes a new background, or nothing to let Cloudinary choose. **Remove** takes what should go ("the shadow"). Each press makes one new image. It runs as a job with the same Waiting, Generating, Done and Failed tile as a variation. It is saved as its own private Cloudinary image at `generations/<generationId>`, and it is stored as a new `Asset` whose `parentId` is the version it came from. Under the big preview, a version strip (V1, V2, V3…) shows the selected ad's history. Clicking any version selects it, and the next edit starts from there, which starts a new branch. Older branches stay in the conversation, where every edit turn says which version it came from. Nothing is charged yet: credits arrive with billing, and they go into the same transaction this plan writes.

## Out of scope

- **Credits.** Jobs cost 0 and nothing writes `Usage` or `CreditEntry`, as in plans 06 and 07. Billing adds the conditional charge to `queueEdit`'s transaction and the refund to `failJob`.
- **Make 16:9, headline overlay, HD download.** Each is its own plan. An edited version has no 16:9 fill of its own until Make 16:9 exists, the same as every variation today.
- **Saving the pick.** The selected version stays browser state, as today. Saving it to `Chat.selectedAssetId` with a small action is a follow up, so a reload would open on the version you were on.
- **Editing the product photo itself.** The pills act on results (Generate variations and earlier edits), never on the upload. The data model already says so ("every other kind acts on a result").
- **A full tree view.** You chose the strip. Branches outside the strip stay reachable from the conversation.
- **More than one result per edit.** Each press makes one image (`variationCount = 1`, enforced by `message_variation_count`).

## Decisions

- **Engines are mixed** (answered). Edit runs through Image Generation, the same `image_to_image` call as Generate (`gpt-image-2.5-flare-edit`, 4:5 at 1K), with the selected version as reference image `[1]`. Background uses the `e_gen_background_replace` transformation and Remove uses `e_gen_remove`. These two leave the product's pixels outside the edited area untouched, and they don't use the 50 unit Image Generation quota. They cost 230 and 50 transformations. A free text edit has no transformation, so Edit needs the model.
- **Version strip in the preview** (answered). The line shown is the path from the original variation (V1) to the selected version, then forward along the newest child at each step. Clicking a version selects it. If you edit from V2 while V3 and V4 exist, the new image becomes the new V3 and the strip follows it. The old V3 and V4 stay in the conversation. Version numbers are derived, as `docs/data-model.md` already says: the steps back through `parentId` to the original variation, plus 1, so two branches can both have a V3.
- **Pills live in the composer** (answered). Pressing Edit (in the composer row or the preview) puts the composer into edit mode for the selected version. It shows a target line ("Editing Variation 1 · V2", a 32 px thumbnail, and an X back to Generate), then chips (Edit, Background, Remove), then the prompt. The chip sets the placeholder, whether the prompt is required, its length limit, and the yellow button's label.
- **Edit mode stays on after Send** (default). After an accepted edit, the selection goes back to following the newest result (as Generate does), so the preview shows the pending tile, then the new version. The composer stays in edit mode, so the user can edit again straight away. The X leaves it.
- **One job at a time per chat, for edits too** (default). The busy check in `queuePrompt` covers every kind. The blocker says "Wait for this edit to finish" when the in-flight message is an edit kind.
- **Prompt rules per pill** (default).
  - Edit: required, up to 500 characters, sent verbatim inside the `edit-1` template.
  - Background: optional, up to 200 characters. Empty means Cloudinary picks a background from the image.
  - Remove: required, up to 100 characters.
  - The stored `Message.prompt` is what the user typed (trimmed). Background and Remove put the text inside a URL transformation, and Cloudinary doesn't document how to escape `,` `;` `:` `/` `(` `)` inside a prompt. So the transformation gets a cleaned copy: letters, digits, spaces, apostrophes and hyphens are kept, anything else becomes a space, spaces collapse, and the result is percent encoded. If a typed Background or Remove prompt has no letter or digit left after cleaning, it is refused ("Describe it in words"). The exact transformation is saved on the job, so what was sent is never a guess.
- **Remove also removes the object's shadow** (default). It sends `remove-shadow_true`, because a leftover shadow looks wrong in an ad. `multiple` stays at its default (one instance), so "the cups" removes what the model reads as the cups.
- **Background gets a seed per job** (default): `seed_<n>`, from the generation id. The same job always builds the same URL, and a Retry is a new job with a new id, so it gets a new URL and a new background instead of the cached failure.
- **Edit template `edit-1`** (default), in `lib/actions/edit.ts`. It is versioned like the brief, and `check:brief` pins its wording. Text:

  ```
  Edit the advertisement in image [1]. Make only this change: <the user's words, verbatim>
  [only if the words contain a quote] The headline becomes exactly "<first quote>", letter for letter.

  KEEP EVERYTHING ELSE
  Keep the product exactly as it is in image [1]: its shape, proportions, colors, materials, label, logo and every printed word, sharp and readable. Keep the headline's words, typography and position, the layout, the lighting and the colors, except where the change needs them to differ. Add no other products.

  NEVER
  (the brief's NEVER section, word for word)

  LAYOUT
  (the brief-2 LAYOUT section, word for word, so the edit keeps the square crop safe)
  ```

  The quote rule and the NEVER and LAYOUT sections reuse `brief.ts`'s `parseDirection` and the same section text (exported, not copied), so a change there is a version bump in both.
- **Effect templates `background-1` and `remove-1`** (default). They are the transformation builders' versions, saved in `Generation.promptTemplate`. `Generation.providerPrompt` holds the exact transformation, like `e_gen_remove:prompt_the%20shadow;remove-shadow_true`. `check:brief` pins the builders' output for fixed inputs.
- **How an effect runs and is saved** (default, see Design). The job requests the signed derived URL (source plus effect) until Cloudinary answers 200, then uploads from that URL into `generations/<generationId>` as `authenticated` with `overwrite=false`. The derived image is cached, so the upload doesn't run the AI again. Then it reads the asset's facts and completes like any job. No eager or explicit call is used, because `explicit` "is processed upon request (and counted) even if an identical derived asset already exists", which makes it a paid POST that must never repeat. A delivery GET of the same URL never counts twice.
- **Effects get a 90 s deadline** (AGENTS.md: "Give up after 90 s and refund"). Image Generation edits keep the 3 minute deadline. Recovery's "running too long" threshold stays at 3.5 min for every kind.
- **Version labels** (default). In the strip, V1, V2… In the target line and the edit turns, "Variation 1 · V2". The variation number is the root's Generate slot, so every version names the ad it grew from.
- **Phone layout** (derived). The strip scrolls sideways inside the panel (72 px tiles), so any number of versions fits in 390 px with no page overflow. The chips wrap. The target line truncates its label. Pressing Edit on a phone scrolls the composer into view, and choosing a version scrolls to the preview, as tiles do today.

## Context

- Read: `AGENTS.md`, `docs/data-model.md`, `prisma/contract.prisma`, `prompts/02-studio.md`, `prompts/06-generate.md`, `prompts/07-art-direction.md`, `app/studio/actions.ts`, `lib/jobs/{queue,run,recover}.ts`, `lib/actions/{generate,brief}.ts`, `lib/cloudinary/{generation,http,urls,config}.ts`, `lib/data/{studio,types,images}.ts`, `lib/studio/{assistant-line,rules}.ts`, `lib/plans.ts`, `components/studio/{chat-workspace,composer,conversation,preview-panel,variation-tile,message-bubble,use-message-status}.tsx`, `app/api/messages/[messageId]/route.ts`, `components/ui/{choice-chips,image-tile,button,tag,icon-button}.tsx`, `scripts/{check-jobs,check-brief}.ts`, `package.json`.
- Skills loaded: `cloudinary-transformations` (with its `ai-transformations.md` and `transformation-costs.md` references) and `cloudinary-docs`.
- Docs read:
  - https://cloudinary.com/documentation/transformation_reference_e_effect_gen_remove.md and https://cloudinary.com/documentation/generative_remove.md: `e_gen_remove:prompt_<text>[;multiple_true][;remove-shadow_true]`. It needs non-transparent images, and the docs say not to use it on faces or hands. It runs at up to 6140 px, results "may not be 100% accurate", it costs 50 transformations, and `prompt_text` removes all text.
  - https://cloudinary.com/documentation/transformation_reference_e_effect_gen_background_replace.md and https://cloudinary.com/documentation/generative_background_replace.md (Beta): `e_gen_background_replace[:prompt_<text>][;seed_<n>]`. Without transparency, it "first determines the foreground elements and leaves those areas intact". It costs 230 transformations, and the same prompt and seed give the same background.
  - https://cloudinary.com/documentation/transformation_counts.md: the special counts are in addition to the standard 1, "identical delivery URLs do not re-count", and eager transformations count at the call.
  - Both effect pages: "you may get a 423 response returned until the version is ready", and 420 `pending` for incoming transformations.
  - https://cloudinary.com/documentation/image_upload_api_reference_upload.md: `file` takes "the remote HTTP or HTTPS URL address of an existing file", plus `type` (`authenticated`), `overwrite`, `public_id` and `asset_folder`. Whether a Cloudinary delivery URL works as `file` isn't stated, so step 1 proves it.
  - https://cloudinary.com/documentation/image_upload_api_reference_explicit.md: why `explicit` isn't used (above).
  - https://cloudinary.com/documentation/image_generation_addon.md: `image_to_image` takes up to 4 reference images, each `managed_asset` by `asset_id` ("read permission is checked"). Nothing restricts the reference to uploads. The API reference page still serves only its title.
- Builds on plan 06 (jobs, runner, recovery, rename to authenticated) and plan 07 (the brief, its bands and the template versioning).

## Design

- **Principle:** an edit is just another job whose source is a result. The `Message → Generation → Asset(parentId)` path that Generate uses carries every pill unchanged, and only the engine behind "start, check, save" differs. History is a tree that falls out of `parentId`, and version numbers are derived from it, never stored.

- **Data:** no schema change and no migration. Everything needed exists:
  - `Message.kind` `edit`, `background` and `remove`. `message_prompt_by_kind` already requires a prompt for `edit` and `remove` and allows none for `background`. `variationCount = 1`.
  - `Message.sourceAssetId` is the selected version, a `generated` Asset in the same chat. The composite foreign key keeps it in the chat, and `queueEdit` checks the user and the kind.
  - Each job is `Generation` slot 1, `cost = 0`, `idempotencyKey = <message key>:1`. `providerPrompt` is the `edit-1` prompt or the effect transformation, and `promptTemplate` is `edit-1`, `background-1` or `remove-1`. `providerTaskId` is set for edits and stays null for effects.
  - The result is an `Asset` with `kind = generated`, `generationId` set and `parentId = Message.sourceAssetId` (`finishJob` already writes it so), at `publicId = generations/<generationId>`.
  - `docs/data-model.md` gets two lines at close-out. For effects, `providerPrompt` holds the transformation and `providerTaskId` stays null. A version is the depth below the root variation.

- **View types** (`lib/data/types.ts`):
  - `Asset` gains `version: number` (1 for a Generate variation, the parent's + 1 for an edit) and `variation: number` (the root's Generate slot).
  - `Message` gains `source: { thumb: ImageRef; label: string } | null`, set for edit kinds ("Variation 1 · V2").
  - `getChat` computes both from the chat's assets with one memoized walk up `parentId`. A chat has dozens of assets at most.
  - `lib/studio/versions.ts` gets the pure function `versionLine(done: Asset[], selectedId)`. It returns the ancestors from root to the selected version, then the newest child at each step after it. "Newest" means the latest in message order, which is how `done` is already ordered.

- **Flow** (an edit press):
  1. Browser: the composer is in edit mode with a selected version. Send calls `sendEdit({ chatId, kind, sourceAssetId, prompt, idempotencyKey })` with a new UUID per press.
  2. `sendEdit` (server action): `requireUserId()`. Then zod: `chatId`, `sourceAssetId` and `idempotencyKey` are UUIDs, `kind` is one of the 3, and the per kind prompt rules above, including the "in words" check for Background and Remove.
  3. [transaction] `queueEdit`. Lock the chat `FOR NO KEY UPDATE`, where `userId` matches and it isn't deleted, else `not_found`. A message with the same key returns `repeat`. Any queued or running job in the chat returns `busy`. The source must be `Asset { id, chatId, userId, kind: generated }`, else `not_found`. Then insert the `Message` and 1 queued `Generation`, and touch the chat. `queuePrompt` and `queueEdit` share one core, so the lock, repeat and busy rules exist once. A 23505 on the key returns the earlier message.
  4. `after()`: `runJob(userId, generationId)`, then `refresh()` and return `{ ok: true }`. The page re-renders with the new turn, and the turn's poll takes over.
  5. `runJob`: claim (`queued → running`, compare and set). Load the job, message and source, and keep the dev-samples guard. Then plan by kind (`lib/actions/plan.ts`):
     - `generate`: `awaitRead`, then `buildBrief` (unchanged). Engine `generation`.
     - `edit`: `buildEdit({ userPrompt })`, giving the `edit-1` prompt. Engine `generation`, reference `source.cloudinaryAssetId`.
     - `background` and `remove`: `backgroundEffect({ prompt, generationId })` or `removeEffect({ prompt })` give the transformation and template. Engine `effect`.
  6. Save `providerPrompt` and `promptTemplate` (compare and set while `running`). 0 rows means recovery resolved the job, so stop.
  7. **Engine `generation`** (unchanged from plan 06): [network] start once, then save the task id. Every 2 s, [network] check the task. When done, [network] `makePrivate` (rename to authenticated), then finish.
  8. **Engine `effect`:** every 2 s, [network] `checkEffect(source, transformation)`. That is a GET of the signed derived URL `…/image/authenticated/s--sig--/<transformation>/v<version>/<publicId>.<format>`, with no `f_` or `q_` (each would be a new derived image and a new AI run), a 30 s timeout and the body cancelled. The first GET is what starts the work, and later GETs of the identical URL don't count again.
     - 200: done.
     - 423 or 420: pending.
     - Any other 4xx: failed, with `X-Cld-Error` (up to 500 characters) as the message and code `provider_refused`.
     - Network error, timeout or 5xx: pending, so the next tick asks again.

     When done, [network] `saveEffect`: a signed Upload API `POST /image/upload` with `file` = that same signed URL, `public_id = generations/<id>`, `type = authenticated`, `overwrite = false`, `asset_folder = generations`, and a 60 s timeout. Then [network] the Admin GET of `authenticated/generations/<id>` for its facts (zod).
  9. [transaction] `finishJob`: `running → succeeded` (compare and set) and the `Asset` row with `parentId = sourceAssetId`. A 23505 means another runner won. `finishJob` takes the engine's save step as an argument: `makePrivate` for generation, `saveEffect` for effect.
  10. Deadline: 3 min for generation and 90 s for effect. Then `resolveOverdue` makes one last check by engine (task or `findResult`, or `checkEffect` then save) and otherwise fails with `timeout`. Recovery (`resumeStuck`, `npm run sweep`) is unchanged: it calls `runJob` and `resolveOverdue`, which now read the engine from the message kind.
  11. Browser: the turn polls `GET /api/messages/[id]` every 2 s and refreshes on change. Selection follows the newest result, so the new version appears big, and the strip shows its line.
  12. Choosing an older version in the strip or the conversation sets the selection. The next edit's `sourceAssetId` is that version, so the server makes a sibling branch.

- **Invariants:**
  1. **Ownership.** `sendEdit` scopes everything by the session's `userId`. The source must be the user's `generated` asset in that chat: a foreign or missing id is `not_found` ("That version isn't available anymore"), and `check:edits` proves both. Signed URLs are only made inside reads scoped by user.
  2. **Credits.** Not touched (cost 0). The charge goes into `queueEdit`'s transaction with billing.
  3. **Idempotency.** One key per press. The unique `(userId, idempotencyKey)` returns the earlier message on a repeat, and the job key is `<key>:1`.
  4. **Status moves forward only.** The same compare and set steps, and `finishJob` and `failJob` are unchanged apart from the save step.
  5. **No transaction across a network call.** Queue [tx], then start or GET [net], then save the prompt [tx], then save the result [net], then finish [tx].
  6. **Pixels are immutable.** Every edit is a new Asset with `parentId`, and nothing is overwritten (`overwrite=false` on the deterministic id).
  7. **Store expensive.** Every AI effect is saved as its own asset before anything else touches it. The derived URL is only ever fetched by the job and by Cloudinary's own upload, never shown to a browser, so no `f_webp` or width variant re-runs the AI.
  8. **Deterministic ids.** Every result is at `generations/<generationId>` for all 4 kinds.
  9. **Validate at every boundary.** zod on `sendEdit`, on the upload answer and on the Admin facts. The effect GET is read by status code and `X-Cld-Error`.
  10. **Timeouts.** 30 s per effect GET, 60 s for the save upload, and the 90 s and 3 min deadlines. The paid Image Generation start is still sent at most once. The effect's "start" is a GET of a deterministic URL that Cloudinary doesn't count twice, so repeating it is safe. The save upload is the one POST that may be sent again: only after `findResult` reports nothing at `generations/<id>`, with `overwrite=false`, from a cached derived image (1 transformation, no AI). Step 1 proves the repeat is harmless.

- **Failure modes:**
  - The action dies before commit: nothing was written, and the press can be sent again.
  - It dies after commit and before `after()`: the job is queued, and the poll's `resumeStuck` runs it after 30 s.
  - The runner dies after the claim and before the prompt is saved: the job is `running` with no prompt. Recovery's `resolveOverdue` (after 3.5 min) finds no result, and the job fails. Nothing was sent.
  - Edit start answer lost: as in plan 06, it looks for `generations/<id>` until the deadline and never re-sends.
  - Effect GET errors (`X-Cld-Error`, for example a 400 for nothing to remove, an NSFW block or an unsupported image): the job fails with that message, and the tile shows Retry.
  - Effect never ready within 90 s: the job fails `timeout`. If Cloudinary finishes later, the derived image sits unused in its cache. Retry makes a new job (and, for Background, a new seed).
  - Save upload lost: the next tick runs `findResult` first, then saves again (`overwrite=false`). The job completes when the asset appears.
  - The server dies after the save upload and before finish: recovery runs `resolveOverdue`, which finds the authenticated asset and finishes.
  - Source deleted mid-job: chats are only soft deleted, and the purge sweeper waits for no in-flight jobs (data model). No new case.
  - Image Generation quota used up (`MG_00602`) or the add-on off (403): the start is refused, the job fails with that message, and nothing is billed.

- **Trade-offs:**
  - **Upload from the derived URL** over `explicit` with an eager effect. `explicit` re-runs and re-counts on every call, so a lost answer could never be safely repeated, and it needs a second save step anyway. A delivery GET is cached, safe to repeat, and already signed by our code.
  - **Mixed engines** over Image Generation for all three (answered). The product stays pixel exact under Background and Remove, and quota stays for Generate and Edit. The cost is two engines in the runner. The strongest risk is that background replace might treat the headline that GPT drew as background (see Risks).
  - **Derived versions** over a stored `version` column: nothing to keep in sync, and a branch needs no renumbering. The cost is one walk over a chat's assets per page load.

## Cost

- **App credits:** 0 for every press until billing. With billing, Edit, Background and Remove cost 1 each (AGENTS.md).
- **Cloudinary per press:**
  - Edit: 1 Image Generation image, 5 of the add-on's quota units at 4:5 1K.
  - Background: 230 transformations, plus 1 for the derived image and 1 for the upload.
  - Remove: 50 transformations, plus the same 2.
  - Each result also costs its storage.
- **This plan's tests:**
  - `check:effects` (step 1): about 6 standard transformations and 4 Admin calls, 0 AI.
  - `check:edits` (step 3): only refused starts and missing resources, 0 AI.
  - The end to end check (step 6) has a budget of **at most 5 real AI results**: 2 Edits (one of them from an older version, to prove a branch), 1 Background and 1 Remove, plus 1 spare for a retry. That's at most 15 quota units, 230 + 50 transformations, and 1 spare. I ask before going over.

## Steps

- [x] 1. **Effects client and a free probe.** In `lib/cloudinary/effects.ts`:
  - `effectUrl(source, transformation)` signs the derived URL.
  - `checkEffect` does the GET, maps the status as described, and reads `X-Cld-Error`.
  - `saveEffect` does the signed upload from the URL with `overwrite=false`, then `findAs("authenticated")`.

  `http.ts` gets a timeout argument on `uploadApiPost` and a `deliveryGet` with its own timeout. `generation.ts` exports `findAs` and the `FindResult` type for reuse. `scripts/check-effects.ts` (`npm run check:effects`) proves on the real account, with 0 AI:
  - (a) A signed derived URL of the fixture with a plain transformation (`c_limit,w_64`) answers 200, and the same URL unsigned answers 401.
  - (b) Uploading from that signed URL to `authenticated` at a test id works, and a second identical upload with `overwrite=false` leaves the version unchanged.
  - (c) A signed URL whose transformation holds percent encoded text (`l_text:Arial_20:a%20b%27c`, and a non-ASCII `caf%C3%A9`) answers 200, so the signature covers encoded text.
  - (d) An effect URL on a missing public id answers 4xx with `X-Cld-Error`, which `checkEffect` maps to failed.
  - (e) Everything it made is deleted.

  (check: `npm run check:effects` all green, and the spend printed)
- [x] 2. **The pills' requests.**
  - `lib/actions/edit.ts`: `EDIT_TEMPLATE = "edit-1"`, `buildEdit` and `editRequest` (model, size and seed shared with Generate through exported helpers in `generate.ts`).
  - `lib/actions/effects.ts`: `cleanEffectText`, `backgroundEffect` (`background-1`), `removeEffect` (`remove-1`) and the per pill limits.
  - `lib/actions/plan.ts`: kind → engine, and the prompt or transformation with its template.
  - `brief.ts` exports its NEVER and LAYOUT sections, keeping its wording, so `brief-2`'s snapshot doesn't move.
  - `check:brief` pins `edit-1` (snapshot) and the effect builders' output, and proves the cleaning: `the cup, left; (big)` becomes `the%20cup%20left%20big`, a prompt with no words is refused, and an apostrophe and an accented letter are encoded.

  (check: `npm run check:brief` all green, 0 spent)
- [x] 3. **Jobs and the action.**
  - `queue.ts`: a shared `queueMessage` core, with `queuePrompt` and `queueEdit` on top.
  - `run.ts`: engines in `runJob`, `resolveOverdue` and `finishJob(save)`, and the per engine deadline.
  - `app/studio/actions.ts`: `sendEdit`.
  - `lib/studio/rules.ts`: the per pill limits shared by the browser and the server.
  - `scripts/check-edits.ts` (`npm run check:edits`) proves on the database, with 0 AI:
    - an edit on another user's asset, on the upload, and on an asset of another chat is `not_found`
    - a second press with the same key is `repeat` and makes one message
    - an edit while a job runs is `busy`
    - an edit job with a fake reference asset id is refused (422) and fails
    - a remove job on a source whose public id doesn't exist fails with `X-Cld-Error` saved
    - an overdue effect job fails `timeout`
    - a failed edit's Retry is a new job in slot 1
    - every row it made is deleted
  - `check:jobs` and `check:auth` still pass.

  (check: `check:edits`, `check:jobs` and `check:auth` all green)
- [x] 4. **Versions in the data layer.** `getChat` adds `version`, `variation` and `Message.source`. `lib/studio/versions.ts` holds `versionLine`. `check:edits` gains pure cases:
  - a straight line of 4
  - a branch from V2, where V2 selected shows the newest branch and the old V3 selected shows its own line
  - two variations, each with its own line

  (check: `check:edits` green, `npm run typecheck`)
- [x] 5. **UI.**
  - `composer.tsx`: edit mode (target line, `ChoiceChips` for Edit, Background and Remove, per pill placeholder, limit and required rule, the yellow button reading "Apply edit", "New background" or "Remove" with the `Pencil`, `Wallpaper` or `Eraser` icon, the line under the prompt reading "EDIT · 1 IMAGE FROM V2", and the X back to Generate).
  - `chat-workspace.tsx`: edit mode state, `sendEdit`, following the newest result after a send, and the blocker text.
  - `preview-panel.tsx`: the version strip when the line has more than 1 version, else the variation siblings as today, and Edit enabled when a version is selected.
  - `conversation.tsx`: edit turns show the pill tag, the prompt (or "No prompt. Cloudinary picks the background." for an empty Background), and a "from" chip with the source thumb and "Variation 1 · V2". The tile label is "V3".
  - `/design-system` gets the composer's edit mode (each pill) and the strip (short, long, selected).

  (check: screenshots at 1440 and 390 px, no overflow at 1024, lint, typecheck and build)
- [x] 6. **End to end, real** (budget at most 5 AI results). In a chat with a done variation:
  - Edit it ("make the headline gold").
  - Remove something from the result.
  - Replace the background of that result.
  - Go back to V1 and Edit again to make a branch.

  Confirm:
  - each Asset's `parentId` and the versions the strip shows
  - each `providerPrompt` and `promptTemplate`
  - each image is `authenticated` at `generations/<id>`
  - the 1:1 crops of each new version still hold the headline
  - downloads work

  (check: rows in Prisma Studio, assets in Cloudinary, screenshots)
- [x] 7. **Close out.** Result, what we learned, the data model lines, the AGENTS.md proposals, and the index.

## Files

- **Create:**
  - `lib/cloudinary/effects.ts`
  - `lib/actions/edit.ts`
  - `lib/actions/effects.ts`
  - `lib/actions/plan.ts`
  - `lib/studio/versions.ts`
  - `components/studio/version-strip.tsx`
  - `scripts/check-effects.ts`
  - `scripts/check-edits.ts`
- **Change:**
  - `lib/cloudinary/http.ts` (upload timeout, delivery GET)
  - `lib/cloudinary/generation.ts` (export `findAs`)
  - `lib/actions/generate.ts` (export the shared model, size and seed)
  - `lib/actions/brief.ts` (export sections, no wording change)
  - `lib/jobs/queue.ts`
  - `lib/jobs/run.ts`
  - `app/studio/actions.ts`
  - `lib/data/studio.ts`
  - `lib/data/types.ts`
  - `lib/studio/rules.ts`
  - `components/studio/composer.tsx`
  - `components/studio/chat-workspace.tsx`
  - `components/studio/preview-panel.tsx`
  - `components/studio/conversation.tsx`
  - `app/design-system/page.tsx` (and a `_parts` demo)
  - `scripts/check-brief.ts`
  - `package.json` (`check:effects`, `check:edits`)
  - `docs/data-model.md`
  - `prompts/README.md`

## Acceptance criteria

- WHEN a done version is selected and the user presses Edit, THE APP SHALL put the composer in edit mode for that version, showing "Editing Variation N · Vk" and the Edit, Background and Remove chips.
- WHEN the user sends an Edit, Background or Remove, THE APP SHALL save one message and one queued job in one transaction, and run it after the response.
- WHEN an edit job succeeds, THE APP SHALL save the image as `authenticated` at `generations/<generationId>` and store an Asset whose `parentId` is the version it came from.
- WHEN the same press arrives twice, THE APP SHALL make one message and one job.
- WHEN the source isn't the user's generated asset in that chat, THE APP SHALL refuse with "That version isn't available anymore" and write nothing.
- WHEN a chat has a queued or running job, THE APP SHALL refuse a new edit with "Wait for … to finish".
- WHEN Remove or Edit has an empty prompt, or a Background or Remove prompt has no words, THE APP SHALL refuse it before saving anything.
- WHEN Background or Remove runs, THE APP SHALL request the effect only through a signed URL, save the exact transformation on the job, and save the result as its own asset before showing it.
- WHEN Cloudinary answers an effect with an `X-Cld-Error`, or nothing is ready within 90 s, THE APP SHALL fail the job with that reason and offer Retry.
- WHEN a version is selected, THE APP SHALL show the strip from V1 to it and forward along its newest branch, and editing an older version SHALL make a new branch without changing any existing image.
- WHEN the page is 390 px wide, THE APP SHALL fit the strip, the chips and the target line with no page overflow.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`.
- `npm run check:auth`: `sendEdit` starts with `requireUserId()`.
- `npm run check:effects` (0 AI), `npm run check:brief` (0 spent), `npm run check:edits` (0 AI), `npm run check:jobs` (still green), `npx prisma migration status` (clean, no new migration).
- **The principle check (a branch and a repeat):** `check:edits` sends the same edit key twice at once with `Promise.all`, and one message and one job exist. In the real run, editing V1 after V2 and V3 exist leaves V2 and V3 byte for byte unchanged (same `version` and `bytes` in Cloudinary), and the new asset's `parentId` is V1.
- **Prisma Studio:** for each of the 4 real edits, a `Message` (kind, prompt, sourceAssetId), a `Generation` (`succeeded`, `providerPrompt`, `promptTemplate`), and an `Asset` (`parentId`, `publicId = generations/<generationId>`).
- **Cloudinary:** each result is `authenticated` under `generations/`, and none is left as public `upload`.
- **Pages:** `/studio/<chat>` at 1440 px and 390 px in edit mode (each pill) and with the strip showing a branch, and 1024 px with no overflow. `/design-system` shows the new states.

## Risks and open questions

- **Background replace and the drawn headline.** The headline is pixels from GPT, and the docs only say the effect "determines the foreground elements". It may keep only the product and paint over the headline. The end to end check shows it. If it does, the follow up is a one line choice: run Background through Image Generation with a `background-1` brief ("replace only the background, keep the product and headline"), or remove and redraw the headline when the headline overlay plan lands.
- **Uploading from our own signed delivery URL** isn't documented. Step 1 proves it before any job depends on it. If Cloudinary refuses it, the fallback is to fetch the derived bytes on the server (we already have them in the GET) and upload them as the file. That also needs no AI re-run.
- **Remove's Retry hits the same URL,** because `e_gen_remove` has no seed. If Cloudinary caches a failed derived image, a Retry fails the same way. The tile still works, and the message is honest. A real fix (a per job no-op qualifier) waits until we see it happen.
- **423 timing for AI effects** isn't documented. 90 s may be short for background replace on a 1K image. The real run records how long each took, and the deadline is one constant.
- **Image Generation quota.** Every Generate and Edit uses 5 of the 50 units. Check what's left before step 6, because `MG_00602` would fail the Edit jobs. The tile will say so, and nothing is billed.
- **Prompt cleaning drops punctuation,** so "remove the 50% sticker" sends "the 50 sticker". The typed text is kept on the message, and the sent text on the job, so it's visible. Widen the allowed characters once encoding is proven.

## Result

**What shipped.** In a chat, Edit on a done ad puts the composer in edit mode for the selected version, with Edit, Background and Remove chips. Each press is a message and one job, saved privately at `generations/<generationId>` as a new `Asset` whose parent is the version it came from. A version strip under the preview shows V1 up to the selected version and forward along its newest branch, and picking an older version and editing again makes a branch. Every check is green: `check:effects`, `check:brief`, `check:edits`, `check:jobs`, `check:auth`, lint, typecheck and build. There is no migration.

**End to end** (the `+clerk_test` user, the plan 07 chat "Untitled ad", Variation 1):

| Step | Press | Result | Time |
|---|---|---|---|
| 1 | Edit "make the headline gold" on V1 | V2: gold headline, everything else kept | 30.4 s |
| 2 | Remove "the shadow" on V2 | Failed: 401 "Unauthenticated access" (see below). The Retry gave V3 | 3.3 s, then 5.0 s |
| 3 | Background "a calm blue studio backdrop" on V3 | V4: a good blue set, **but the drawn headline was destroyed** ("SPIR" fragments) | 20.3 s |
| 4 | Back to V1 in the strip, Edit "make the bottle cap gold" | V2′: gold cap, headline intact. The strip shows V1 → V2′ | 27.8 s |

Confirmed:
- Each Asset's `parentId` is right (V1 → V2 → V3 → V4, and V1 → V2′).
- Each job saved its `providerPrompt` and `promptTemplate`.
- All 5 images are `authenticated`, with no public copy, and match their rows (version and bytes), so V1 is untouched.
- The centered square crops of V2 and V2′ keep the whole headline.
- All 4 downloads answer 200.
- The layout has no overflow at 1440, 1024 or 390 px.

**Differences from the plan:**
- **Effect URLs are signed over the decoded prompt.** The first real Remove was refused with 401 "Unauthenticated access". Cloudinary checks a generative effect's signature over `prompt_the shadow` while the URL carries `prompt_the%20shadow`. Step 1's text overlay (`l_text`) had accepted the encoded signature, so the two are signed differently. `signedEffectUrl` (in `lib/cloudinary/urls.ts`) signs the decoded path. `check:effects` now proves both forms for free, because on a missing image a wrong signature answers 401 and a right one answers 404. It sends the refused one first, because the CDN caches a missing image's 404 by path, whatever the signature.
- **Refusals keep their code.** An effect's `X-Cld-Error` fails the job as `provider_refused`, not `no_result` (`CheckResult.failed` gained `refused`).
- **The queue has one core.** `queuePrompt` and `queueEdit` share `queueInChat` (lock, repeat, busy), and `QueuePromptResult` became `QueueResult`.
- **`ChoiceChips` gained `fit`,** because "Background" doesn't fit the ratio chips' fixed 74 px.
- **The Remove retry cost no AI.** It reused the cached derived image, as the design intended, in 5 s.

**Open, and needs your call:**
- **Background destroys a drawn headline,** the risk the plan named. Image Generation draws the headline into the pixels, and `e_gen_background_replace` keeps only the product as foreground. The options are those in Risks: run Background through Image Generation with a `background-2` brief ("replace only the background, keep the product and headline exactly"), which costs 5 quota units per press, or keep the effect for ads without a headline and redraw the headline when the headline overlay plan lands.
- **Remove "the shadow" changed little:** the wall shadow stayed. Cloudinary says results "may not be 100% accurate". Wording like "the shadow on the wall" may do better.

**Spent:**
- 2 Image Generation images (the two Edits, 10 quota units).
- 1 Remove (50 transformations): it ran on the probe that found the signing rule, and the job's retry reused it.
- 1 Background (230 transformations).
- About 6 uploads from a URL and about 25 standard transformations in `check:effects` runs.
- The refused Remove started nothing.
- 4 AI results in all, within the budget of 5. 0 app credits.

**Not from this plan:** the design system page overflows by 76 px at 1024 px, because of plan 01's typography specimen. The studio pages don't.

**One prompt that would have produced this:** "Make Edit, Background and Remove work on the selected ad. Edit is an Image Generation task (same model and size as Generate) from the selected version with a versioned edit template; Background and Remove are `e_gen_background_replace` (seed per job) and `e_gen_remove` (with the shadow), requested through a signed URL signed over the decoded prompt, polled until 200 and saved by uploading from that URL into `generations/<id>` with `overwrite=false`. Each press is a message and one job whose result is a new Asset with `parentId` = the source. Add a composer edit mode with the three chips and a version strip (V1 to the selection, then the newest branch). Prove it with free checks, then 4 real presses including a branch."

## What we learned

An edit is just a job whose source is a result. The message, job and asset path from Generate carried three new actions without a schema change, and version history fell out of one `parentId` column. Caching made the effects safe to repeat: identical delivery URLs never count twice, so a GET could be the "start", and a cached derived image made both the save and the retry free. The two surprises, effect signatures over the decoded path and a background replace that treats drawn text as background, only showed up on real calls. That's why every plan keeps a small real budget after the free checks.
