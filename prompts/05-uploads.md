# 05 · Product photo uploads (Cloudinary): signed direct upload, server check on Generate, signed URLs

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Connect Cloudinary using the cloudinary skills and make the product photo upload work. Upload straight from the browser to a private place in the user's folder that our server picks and signs, and when they press Generate, check with Cloudinary that the file really is this user's image before saving the chat with it. Show photos only through signed URLs, and add a script that proves unsigned and other users' requests are refused."

## Goal

On a new chat, a signed in user drops or picks a JPG, PNG or WebP photo of up to 10 MB. The browser uploads it straight to Cloudinary as an `authenticated` image at `uploads/<their Clerk id>/<upload id>`, a place our server chose and signed, and shows upload progress. When they type a prompt and press Generate, the server rebuilds that path from the session (never from the browser), asks Cloudinary's Admin API whether the file is there and is a valid image, and only then saves the chat with its product photo in one transaction. It then opens the chat, where the photo is shown through a URL the server signed. Pressing Generate twice gives one chat. Another user's upload id always looks like "not found". `npm run check:uploads` proves on the real Cloudinary account that unsigned uploads, tampered signatures, unsigned and altered delivery URLs, unsigned transformations, fetched URLs and other users' claims are all refused.

## Out of scope

- **Generating images.** Generate verifies the photo and saves the chat. It makes no Message and no Generation rows, and charges nothing (answered decision). The generation plan makes Generate do its real work.
- **Deleting abandoned uploads.** A photo that is uploaded but never used for a chat stays in `uploads/<userId>/` with no row. The sweeper plan deletes such files after 24 hours (listed in Risks). No delete action is added here.
- **Downloads.** `getDownloadUrl` keeps returning the image's preview URL, which is now signed. A signed attachment URL with the crop comes with the download plan.
- **The `setup:cloudinary` upload preset** (AGENTS.md: added with the first real ads). Uploads here sign every parameter, so they need no preset.
- **Moving the seeded dev samples to Cloudinary.** `dev-samples/` ids keep pointing at local files.

## Decisions

Answered by the user (question panel, 24 Dec 2026):

- **Generate saves the chat and its photo only.** The title is the prompt cut to 60 characters, and the prompt isn't kept anywhere else. The chat opens showing the photo and "Photo saved. Generating isn't connected yet." No messages without jobs are stored, so the generation plan has nothing to clean up.
- **No new dependency.** `lib/cloudinary/` signs with `node:crypto` and calls Cloudinary with `fetch` and `AbortSignal.timeout`, so every call really times out (the SDK's `timeout` never aborts, per the AGENTS.md gotcha). Our signing code is proven against the real account by `check:uploads`.

Defaults picked (say if any is wrong):

- **The path.** `public_id` is `uploads/<userId>/<uploadId>`, where `uploadId` is a server-made `randomUUID()`. The account uses **dynamic folders** (checked through `GET /config?settings=true`), so a slash in the public id doesn't place the file. The upload also sets `asset_folder` to `uploads/<userId>`, so in the Console each user's photos sit in their own folder.
- **Signed upload parameters** (all signed, so the browser can't change any of them): `allowed_formats=jpg,png,webp`, `asset_folder`, `overwrite=false` (a replayed signature can't replace the photo), `public_id`, `timestamp` and `type=authenticated`. The browser adds only `file`, `api_key` and `signature`. A signature lasts one hour, and the upload starts as soon as the file is accepted.
- **The browser never names a path.** At Generate it sends only `uploadId`, a UUID. The server builds `uploads/<session userId>/<uploadId>`, so another user's id can only point inside the caller's own folder, where it doesn't exist. Not yours and not found look the same, as invariant 1 requires.
- **What the server checks with Cloudinary** (`GET /resources/image/authenticated/<publicId>`, validated with zod): the image exists and `type` is `authenticated`, `format` is jpg, png or webp, `bytes` is at most 10 MB, and `width` and `height` are more than 0. The row stores `asset_id`, `version`, `width`, `height`, `format` and `bytes` from this answer, never from the browser. `originalFilename` comes from Cloudinary's `original_filename` if the Admin API returns it (step 1 checks). If it doesn't, it comes from the browser, trimmed and cut to 255 characters, because it is only a label.
- **SHA-256 for both kinds of signature.** Cloudinary accepts SHA-1 and SHA-256 by default. If step 1 shows Cloudinary refusing SHA-256 for 8-character delivery signatures, we switch to SHA-1 (the SDK default) and note it.
- **Delivery URLs.** Full: `c_limit,w_1600/f_webp/q_auto`. Thumb: `c_fill,g_auto,h_400,w_400/f_webp/q_auto`. (**Changed while building:** the plan said `f_auto`, but signed `f_auto` URLs of authenticated images answer 401 when the browser's `Accept` lists `image/jxl`, which Chrome 159 and Safari do. Measured in step 5: `f_webp` gives 200 for every `Accept`.) Both include `v<version>` and are signed (`s--XXXXXXXX--`). Without a signature an `authenticated` image and every derivative is a 401. These are plain stored uploads, so no AI runs again.
- **`next/image` gets `unoptimized` for remote (Cloudinary) sources** in `ImageTile`. The Next docs advise this for images that need authentication, and Cloudinary already does the sizing and format. That keeps signed images out of our server's image cache. Local sources stay optimized.
- **Idempotent chat creation without a new key.** `Asset.publicId` is already unique. A second Generate with the same upload hits 23505, rolls back, and returns the chat that owns that `publicId` (scoped by `userId`). Double clicks, retries and a crash after commit all end in one chat.
- **Where the code goes.** Cloudinary calls go in `lib/cloudinary/` (AGENTS.md). The server actions `startUpload` and `createChat` go in `app/studio/actions.ts` (`lib/actions/` is reserved for the pill to cost map). The chat insert goes in `lib/data/chats.ts`, which takes `userId` like every data function.
- **No `server-only` import in `lib/cloudinary/`.** The check script imports it under `tsx`, where `server-only` throws. The secret is safe anyway, because only `NEXT_PUBLIC_` variables reach the browser. The action returns the cloud name and API key (not secret) per upload, so no new `NEXT_PUBLIC_` variable is needed.
- **Upload progress uses `XMLHttpRequest`** (fetch can't report upload progress), with a 120 s timeout so a stalled upload on a phone fails cleanly (invariant 10).
- **The cost line stays as it is** ("Generate · 3 credits · N left"), because it is Generate's price from the next plan on. This plan charges nothing, so `Usage` doesn't change, and the chat page says nothing was generated.
- **`.env.example` gains `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` and the missing `DATABASE_URL`.** All four are already set in `.env`, and `CLOUDINARY_URL` there matches the three separate values (checked without printing them). The code reads the three separate variables.
- **`check:uploads` uses two made-up users** (`user_check_a`, `user_check_b`), as plan 04 used `user_dev_other`. It deletes only what it created: its Cloudinary files (signed `destroy` with `invalidate=true`) and its two `User` rows, whose cascade removes their chats.

## Context

- Read: `AGENTS.md`, `docs/data-model.md`, plans 02 to 04, `lib/data/{studio,images,types}.ts`, `lib/auth.ts`, `lib/entitlements.ts`, `lib/plans.ts`, `lib/studio/{params,rules}.ts`, `proxy.ts`, `next.config.ts`, `prisma/db.ts`, `prisma/seed.ts` (imports), `scripts/check-auth.mjs`, `components/ui/{dropzone,image-tile,prompt-field}.tsx`, `components/studio/{empty-studio,composer,conversation,chat-workspace}.tsx`, `app/studio/page.tsx`, the download route.
- Skills: `cloudinary-docs`, `cloudinary-transformations`. The `cloudinary-upload` and `cloudinary-next` skills that AGENTS.md names aren't installed, and the Cloudinary MCP servers need signing in (`/mcp`), so the docs were read directly.
- Docs read: [Client-side uploading](https://cloudinary.com/documentation/client_side_uploading.md), [Authentication signatures](https://cloudinary.com/documentation/authentication_signatures.md), [Upload method](https://cloudinary.com/documentation/image_upload_api_reference_upload.md), [Media access methods](https://cloudinary.com/documentation/control_access_to_media.md) (strict transformations, authenticated type, signed URLs), [Delivery URL signatures](https://cloudinary.com/documentation/delivery_url_signatures.md), [Folder modes](https://cloudinary.com/documentation/folder_modes.md), [Admin API resource by public id](https://cloudinary.com/documentation/admin_api_resources_get_details_of_a_single_resource_by_public_id.md), [Admin API config](https://cloudinary.com/documentation/admin_api_config.md) and [overview](https://cloudinary.com/documentation/admin_api_overview.md) (500 requests an hour on Free), [destroy](https://cloudinary.com/documentation/image_upload_api_reference_destroy_by_public_id.md). Next 16: `node_modules/next/dist/docs/app/api-reference/components/image.md` (`unoptimized` for authenticated sources).
- **Measured on the account before planning** (read only, plus two delivery requests): ping OK. Folder mode is `dynamic`. The plan is Free, with an image cap of 10,485,760 bytes (the same as ours) and 25 megapixels, and Admin API calls at 500 an hour. There are no `authenticated` or `private` assets yet, and the only preset is `ml_default` (signed). **An unsigned transformation (`w_37`) on a public sample returned 200, so Strict transformations is off**, which contradicts AGENTS.md. An unsigned `fetch` URL returned 401 ("Images of type fetch are restricted"), so restricted fetch is on.
- Builds on plan 03 (`requireUserId()`, the proxy) and plan 04 (`Asset` columns and constraints, `assetImages()` as the only URL builder, `parseId`).

## Design

- **Principle:** the server is the only one that names things. The browser carries bytes to a place the server signed, and gets pixels only through URLs the server signed. At every boundary, the server rebuilds identity from the session and checks facts with the source of truth (Cloudinary) instead of believing the browser.
- **Data:** no schema change and no migration. The chat uses the existing `User`, `Chat` and `Asset` (kind `upload`) rows. These existing constraints carry the rules: `Asset.publicId` unique (idempotent create), `asset_one_upload_per_chat`, `asset_upload_max_bytes`, `asset_parent_iff_result` and the `AssetFormat` enum.
- **Flow:**
  1. The user drops a file. The browser checks type and size (`productPhotoRule`).
  2. The browser calls the server action `startUpload()`. It runs `requireUserId()`, makes `uploadId`, and signs `{allowed_formats, asset_folder, overwrite, public_id, timestamp, type}`. It returns `{ uploadUrl, fields, uploadId }`. No database work and no network call.
  3. [network call, from the browser] The browser POSTs `FormData` (fields + `file`) to `https://api.cloudinary.com/v1_1/<cloud>/image/upload` through XHR, with progress and a 120 s timeout. On 200 the dropzone shows "Photo ready" with the local preview (the user's own file, never a Cloudinary URL) and keeps `uploadId`. Any other answer shows "Upload failed. Try again." and nothing is stored.
  4. The user presses Generate (enabled once the photo is ready and the prompt has 1 to 500 characters). The browser calls the server action `createChat({ uploadId, prompt, filename })`. It runs `requireUserId()`, then zod: `uploadId` is a UUID, `prompt` is trimmed to 1 to 500 characters, and `filename` has at most 255 characters.
  5. [network call] `findUpload(userId, uploadId)` builds `uploads/<userId>/<uploadId>` and calls `GET /resources/image/authenticated/<publicId>` with Basic auth and a 10 s timeout. It retries once on a network error or 5xx, because the call is a GET and safe to repeat. It validates the answer with zod. A 404 returns `null`. An invalid image (format, size) returns a refusal reason.
  6. [transaction] Insert `User` (on conflict do nothing), then `Chat` (title = prompt cut to 60), then `Asset` (kind `upload`, the Cloudinary fields, `originalFilename`). On 23505 the transaction rolls back, and the action reads the `Asset` by `(publicId, userId)` and uses its `chatId`.
  7. `refresh()`, then `redirect("/studio/<chatId>")` (AGENTS.md gotcha: refresh first, so the sidebar shows the new chat).
  8. The chat page reads the chat as today. `assetImages()` signs the full and thumb URLs for any non-dev-sample asset. A chat with no messages shows the product photo as the user's first bubble and the assistant line "Photo saved. Generating isn't connected yet."
- **Invariants:**
  1. **Ownership.** The path comes from the session. The row is written with the session's `userId`. The Admin API answer is trusted only for the path we built. Reads stay scoped as in plan 04, and signed URLs are only made inside those scoped reads.
  5. **No transaction across a network call.** The Admin check comes first, then the transaction, and nothing is held open across Cloudinary.
  6. **Immutable pixels.** The upload is a new `Asset` and is never changed.
  8. **Deterministic ids.** The server picks the public id before the upload, so a retry of Generate finds the same file and the same row.
  9. **Validate at every boundary.** zod checks the action input and the Admin API answer, and the database checks are the backstop.
  10. **Timeouts.** 10 s on the Admin call, 15 s on the script's Upload API calls, and 120 s on the browser upload. Only the GET is retried, and a signed upload is never sent again by the server.
  
  Invariants 2, 3, 4 and 7 aren't touched, because no credits move and no job runs. Chat creation is idempotent through `publicId` all the same.
- **Failure modes:**
  - `startUpload` fails or the session has expired: the dropzone shows the error, nothing is stored, and choosing the file again retries.
  - The upload fails, stalls or the tab closes: nothing is stored on our side. A partial upload leaves nothing in Cloudinary, and a finished one becomes an orphan file (below).
  - The upload finishes but Generate is never pressed: an orphan file in `uploads/<userId>/` with no row. Cleanup is the sweeper's later job (Risks).
  - The Admin API times out, gives a 5xx, or rate limits (420): the server retries once, then shows "Couldn't check your photo. Try again." No row is written, and pressing again is safe.
  - The Admin API gives a 404 (someone else's id, a forged id, or the upload never finished): "Couldn't find that photo. Upload it again." The dropzone clears.
  - The transaction fails: nothing is committed, and pressing again is safe (same path).
  - The server dies after commit, before the redirect: the next press hits 23505 and opens the existing chat.
  - Double click or two tabs: one insert wins, the other gets 23505 and opens the same chat.
  - A disguised or oversized file: Cloudinary refuses it (`allowed_formats`, and the 10 MB account cap). If one ever got through, the server check refuses it and the `asset_upload_max_bytes` constraint is the last line.
- **Trade-offs:** signed direct upload plus an Admin API check, over uploading through our server. Server Actions cap bodies at 1 MB, and proxying 10 MB photos would double the traffic and tie up the server. The strongest rejected option is trusting the browser's upload response, which carries a Cloudinary `signature`. Checking that signature would save an Admin call (500 an hour on Free). But it trusts whatever the browser chose to send back, and the Admin call checks the live fact, including that the file still exists. The second trade-off is that **signed delivery URLs don't expire**: a leaked URL keeps working until the file is deleted. Expiring URLs need Cloudinary's token auth, a paid add-on, or `private_download_url`, which bypasses the CDN. That fits downloads, not the studio's thumbnails, so it waits for the download plan.

## Cost

- **Generations:** 0. Nothing in this plan calls AI, and the Generate button charges nothing yet.
- **Cloudinary:** each check run uploads 3 tiny images (a few hundred bytes each: an authenticated one, a public one for the strict transformation test, and a rejected GIF), requests about 6 delivery URLs, and uses about 5 Admin API calls, then deletes what it made. Step 1's probe does the same once. My manual test uploads 2 real photos. In total, well under 0.01 of the 25 monthly credits (usage today is 0.17).

## Steps

- [x] 1. **Probe, in the scratchpad only** (nothing in the repo). Make a SHA-256 signed REST upload of a tiny PNG with the exact parameters above, then `GET` it through the Admin API (list the fields, look for `original_filename`). Request it through a signed SHA-256 delivery URL (expect 200) and unsigned (expect 401). Then destroy it. (check: the output shows 200, `type: authenticated`, `asset_folder: uploads/user_probe`, the signed URL 200, the unsigned 401, and the destroy `ok`)
- [x] 2. **`lib/cloudinary/`.** `config.ts` (the three variables, read with zod on first use), `http.ts` (`cloudinaryFetch` with a timeout, Basic auth and one retry for GETs), `sign.ts` (`signParams`, `signDeliveryPath`), `uploads.ts` (`uploadPublicId`, `signUpload`, `findUpload`, `destroyUpload` for the script), `urls.ts` (`signedImageUrl`). (check: lint and typecheck. A tsx one-liner re-checks step 1's flow through these functions)
- [x] 3. **Signed URLs in the studio.** `assetImages()` signs the full and thumb URLs for non-dev-sample ids, with the thumb sized 400 × 400 and the full size clamped to 1600 px wide. `ImageTile` passes `unoptimized` for `https:` sources. (check: build. The seeded studio looks unchanged, since its ids are local)
- [x] 4. **Upload in the browser.** The `startUpload` action. `Dropzone` gains a `status` prop (`uploading` with a percent, `ready`, `error` with a message and Try again), still with no network code of its own. `EmptyStudio` runs sign, then XHR upload, and keeps `uploadId`. The design system page shows the new dropzone states. (check: `check:auth` lists `startUpload`. Dropping a real photo at `/studio` puts it at `uploads/<my id>/<uuid>`, `authenticated`, in asset folder `uploads/<my id>`, as seen through the Admin API)
- [x] 5. **Generate saves the chat.** The `createChat` action, `createChatWithUpload` in `lib/data/chats.ts`, the composer's Generate and Send enabled in `new` mode (prompt state through `onValueChange`), and the empty chat view (product photo bubble and assistant line). (check: Generate opens `/studio/<id>` with the photo from `res.cloudinary.com/.../authenticated/s--…--/…`, and the sidebar lists the chat. Two concurrent `createChat` calls give one chat)
- [x] 6. **`npm run check:uploads`** (`scripts/check-uploads.ts`, run with `tsx`, `import "dotenv/config"`, `main()` and `db.close()`). Every check in the Verification list, each ✅ or ❌, exiting 1 on any ❌, and always cleaning up. **You need to switch on Strict transformations first** (below), or check 11 fails as it should. (check: all ✅, and a second run is also all ✅, with nothing left behind in Cloudinary or the database)
- [x] 7. **Verify and close out.** lint, typecheck, build, `check:auth`, `check:uploads`, screenshots at 1440 and 390, no overflow at 1024, then `## Result`, `## What we learned`, the index and proposed AGENTS.md lines. (check: the Verification list, all ✅)

## Files

- Create: `lib/cloudinary/{config,http,sign,uploads,urls}.ts`, `app/studio/actions.ts`, `lib/data/chats.ts`, `scripts/check-uploads.ts`.
- Change: `lib/data/images.ts`, `components/ui/{dropzone,image-tile}.tsx`, `components/studio/{empty-studio,composer,conversation,chat-workspace}.tsx`, `app/design-system/page.tsx` (dropzone states), `package.json` (`check:uploads`), `.env.example`, `prompts/README.md`, `AGENTS.md` (proposed at close-out, saved only after asking). `next.config.ts` only if `unoptimized` remote images still need `images.remotePatterns` (then the pattern is exactly `https://res.cloudinary.com/<cloud>/image/authenticated/**`).

## Acceptance criteria

- WHEN a signed in user drops a valid photo THE BROWSER SHALL upload it straight to Cloudinary as `authenticated` at `uploads/<their id>/<uuid>`, with progress, and no image bytes SHALL pass through our server.
- WHEN the user presses Generate THE SERVER SHALL confirm the file with the Admin API at the path built from the session before writing any row, and SHALL write the chat and its upload asset in one transaction.
- WHEN Generate is pressed twice, or retried after a failure, THE APP SHALL end with exactly one chat for that photo.
- WHEN a user sends an `uploadId` that belongs to another user, or doesn't exist, THE APP SHALL answer "Couldn't find that photo" and write nothing.
- WHEN the studio shows an uploaded photo THE URL SHALL be a signed `res.cloudinary.com/<cloud>/image/authenticated/s--…--/…` URL, and the same URL without its signature, or with a changed transformation, SHALL be refused by Cloudinary.
- WHEN `npm run check:uploads` runs THE SCRIPT SHALL show every refusal below as ✅ and exit 0, and SHALL leave no files or rows behind.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`, `npm run check:auth` (it lists `startUpload` and `createChat`).
- `npm run check:uploads`, output shown. It proves these against the real account:
  1. A signed upload made by our code succeeds as `authenticated` at `uploads/user_check_a/<id>` in asset folder `uploads/user_check_a` (positive control).
  2. An upload with no signature and no preset is refused.
  3. An unsigned upload naming the signed preset `ml_default` is refused.
  4. User A's signed fields with `public_id` changed to `uploads/user_check_b/…` are refused (invalid signature).
  5. User A's signed fields with `type` changed to `upload` are refused.
  6. Replaying A's exact signed fields with a different file doesn't replace the photo (`existing: true`, same version, same bytes).
  7. A GIF with a valid signature is refused by `allowed_formats`.
  8. Our signed full and thumb URLs return 200 (positive control).
  9. The same asset without a signature returns 401, for the original and a transformation.
  10. A signed URL with its transformation changed returns 401.
  11. **Strict transformations:** an unsigned `w_37` on the script's own public test image returns 401 "not allowed".
  12. **Restricted fetch:** an unsigned `fetch` URL returns 401.
  13. **Other users (app level):** `findUpload("user_check_b", A's uploadId)` is `null`, `findUpload("user_check_a", random uuid)` is `null`, and `findUpload("user_check_a", A's uploadId)` returns the image.
  14. **The race (the principle):** two concurrent `createChatWithUpload` calls for A's upload give the same chat id, with one `Chat` row and one `Asset` row. `createChatWithUpload` for B with A's verified upload can't happen, because `findUpload` for B is already `null` (check 13).
- **Manual, in the browser at 1440 and 390 px:** drop a photo and watch the progress. Generate opens the chat with the photo, and the sidebar shows it with its thumbnail. Reload, and it's still there. Copy the photo's URL, remove `s--…--/`, and the browser shows a 401. Drop a 12 MB file or a GIF, and the dropzone refuses it before uploading.
- No horizontal overflow at 1024 px, and the screenshots are compared with plan 02's empty state and chat.

## Risks and open questions

- **Strict transformations is off on the account today** (measured above). Uploaded photos are safe without it, because `authenticated` needs a signature for everything. But public assets (the samples now, and AI results before the job renames them, per the AGENTS.md gotcha) can be transformed by anyone, which costs our credits. **You need to** turn it on in Console → Settings → Security → Strict transformations before step 6. AGENTS.md currently claims it is on, and that line gets corrected at close-out.
- **SHA-256 for 8-character delivery signatures** is documented as supported but untested here. Step 1 proves it or switches to SHA-1.
- **CORS on the Upload API from `localhost:3000`.** The docs say signed uploads from any origin are supported. Step 1 tests the request shape from Node, and step 4 from the browser.
- **iPhone HEIC photos.** Safari usually turns them into JPEG when the input accepts only JPG, PNG and WebP. If it doesn't, the dropzone refuses with "Use a JPG, PNG or WebP file", which is correct but may surprise people.
- **Orphan uploads** add up in Cloudinary storage until the sweeper exists: one file per photo that is dropped and never used. To bound it now we could refuse more than N uploads an hour per user, but that's deferred.
- **The Admin API budget** (500 an hour on Free) is one call per Generate press. That's fine for now, and the billing plan should revisit it.
- **`next/image` with `unoptimized` remote sources** may still need `images.remotePatterns`. If so, it's the one config line under Files.

## Result

**Shipped as planned, with three changes found while building.**

- **Upload.** Dropping a photo calls `startUpload`, and the browser posts the file straight to Cloudinary with XHR progress. It lands as `authenticated` at `uploads/<userId>/<uuid>`, in asset folder `uploads/<userId>` (seen through the Admin API for the test user). The dropzone refuses a 12 MB file and a GIF before uploading.
- **Generate.** `createChat` rebuilds the path from the session, checks the file with the Admin API, then writes `User`, `Chat` and `Asset` in one transaction, then calls `refresh()` and redirects. The chat opens with the photo and "Photo saved. Generating isn't connected yet.", and the sidebar lists it with its thumbnail. Tested at 1440 and 390 px, with no overflow at 390, 1024 or 1440.
- **Signed URLs only.** Every Cloudinary image in the studio is `res.cloudinary.com/<cloud>/image/authenticated/s--…--/…`. The same URL without the signature is a 401. The seeded dev chats still show their local files.
- **`npm run check:uploads`: all 15 ✅** (14 checks plus nothing left behind), after the user turned on Strict transformations on 24 Dec 2026. Before that, check 11 failed as it should. An unsigned `w_37` now answers 401 "Transformation w_37/f_auto is not allowed". The `/f_auto` shows the account's optimize-by-default setting adds `f_auto`, and Cloudinary checks the URL as written, before adding it. Every run starts from nothing and leaves nothing behind.

**Changes from the plan:**

1. **`f_webp` instead of `f_auto`.** In the browser, every photo was broken (`ERR_BLOCKED_BY_ORB`). The raw response was a 401 "Unauthenticated access" with JSON. Cloudinary refuses a signed `f_auto` URL of an `authenticated` image when the request's `Accept` lists `image/jxl`, and Chrome 159 and Safari both send it. Without `image/jxl` the same URL is a 200, which is why the Node checks had passed. `f_webp` (or a `.webp` extension) is a 200 for every `Accept`. Check 8 now requests every URL with the Chrome and Safari headers.
2. **The Admin API has no `original_filename`** (step 1), so the label comes from the browser, trimmed and cut to 255 characters, as the plan's fallback said.
3. **`grid-cols-1` on the studio's phone grid.** With a photo chosen, the empty state was 401 px wide at 390. The phone grid had no column template, so its implicit `auto` column grew to the truncated file name's full width. That's the "Grid columns" gotcha, on a grid that had no columns at all.

**Left open:**

- **Strict transformations** is now on (turned on by the user, proven by check 11).
- **Test leftovers deleted** (approved): the `+clerk_test` account's 3 test chats (its `User` row, which cascades) and all 9 files in its upload folder. The account is empty again, as plan 04 left it.
- **Signed URLs don't expire** (the plan's trade-off). Downloads and token auth are revisited in the download plan.
- The known Clerk `UserButton` hydration warning and the `pg` `sslmode` warning are unchanged.

**One prompt that would have produced this in one pass:** "Upload product photos straight from the browser to Cloudinary as authenticated at uploads/<userId>/<uuid> (dynamic folders, so also asset_folder), signing every parameter with overwrite=false and allowed_formats. On Generate, rebuild that path from the session, check it with the Admin API, then save the chat and photo in one transaction that's idempotent on publicId. Deliver with signed f_webp URLs, because signed f_auto 401s for browsers that accept JPEG XL. Add check:uploads with real Chrome and Safari Accept headers."

## What we learned

Check the real request, not a similar one. Every check from Node passed while every browser failed, because the browser sent an `Accept` header that changed Cloudinary's answer. Now the proof script sends the browsers' own headers. Also, "the server names things" kept the ownership logic tiny: the browser only ever sends a UUID, and the path, the folder and the facts about the file all come from the session and from Cloudinary.
