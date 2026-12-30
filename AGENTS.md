<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->


# AdMuse

AI product ad studio. A signed in user uploads a product photo, describes the ad, gets 2 to 4 variations from Cloudinary, refines one by chatting, adds a headline, resizes it to square, 4 by 5 or 16 by 9, and downloads it. Every chat is saved. Free and Pro plans have monthly generation limits.

This file is the project's memory and holds every decision that is still true. Each lasting choice is one line here with its reason, and the full trade off stays in the plan that made it. Plans in `prompts/` are history, and `prompts/README.md` indexes them.

## Brand

- Look. Cream backgrounds, ink type, and yellow only for the main action. The tokens in `app/globals.css` are the source of truth, and Tailwind's default colors, radii, shadows and text sizes are cleared so only ours exist. Fonts are Chakra Petch (display), Inter (body) and Share Tech Mono (tracked labels). See every component at `/design-system` (dev only: it calls `notFound()` outside development, has no session check, and `proxy.ts` allows it in development only; plan 01).
- Voice. Short, plain and confident. Never invent testimonials, logos or usage numbers.

## Commands

```bash
nvm use                                # Node 24 (.nvmrc), because Prisma 8 wants Node 22.18, 24.11 or 26
npm run dev                            # starts the app on localhost port 3000
npm run lint
npm run typecheck                      # tsc --noEmit
npm run build
npm run db:emit                        # prisma contract emit, after any change to the contract (npm run build runs it first)
npx prisma migration plan --name <what>   # plan a migration from the contract, then commit it
npx prisma db migrate                  # apply the committed migrations
npx prisma migration status            # check what is applied
npx prisma@prev studio --url "$DATABASE_URL"   # browse the data, from a folder outside the project (Prisma 8 has no Studio)
npx tsx prisma/seed.ts --user <clerkUserId>   # dev sample chats for one account (run once per account), plus one foreign chat; idempotent, never in production
npm run check:auth                     # prove every route handler and server action starts with requireUserId()
npm run check:uploads                  # prove on the real account that unsigned, tampered and other users' uploads and URLs are refused, and clean up (needs Strict transformations on)
npm run setup:cloudinary               # create or fix the results upload preset (idempotent)
npm run check:provider                 # one real generation through the provider, and it asks first
npm run check:jobs                     # prove claims, retries, recovery and repeat presses on the database, with refused starts (0 generations)
npm run check:brief                    # prove the brief, the edit template, the effect transformations and the read parser as plain text, and pin their wording (0 spent)
npm run check:vision                   # one real AI Vision read of the fixture photo, and it asks first
npm run check:effects                  # prove effect and headline URL signing, the format crops, the named download, saving a derived image by upload and the repeat on the real account (0 AI)
npm run check:edits                    # prove Edit, Background, Remove and Make 16:9 queue once, stay with their owner, link versions and fail cleanly, and headlines scope by workspace, on the database (0 AI)
npm run check:teams                    # prove workspaces on the database: teammates continue team chats, other workspaces are 404, cross workspace rows are refused (1 refused start, 0 AI)
npm run check:credits                  # prove double clicks, retries, 5 at once and 5 failures never overcharge or double refund, on the database (0 AI)
npm run check:billing                  # prove Clerk's plans match lib/plans.ts (tab, price, features, seats) and nothing else is for sale (0 spent)
npm run check:deletion                 # prove chat and account deletion on the database, Cloudinary and Clerk test users: rules, races, a crash after each step, Clerk last (0 AI)
npm run sweep                          # resolve stuck jobs for every user, then purge deleted chats whose jobs are done
npm run audit:credits                  # check the credit invariant: every Usage counter equals its ledger, every paid job has one charge, every failed one one refund
```

## Docs first

Never assume a version. Read `package.json` and `npm ls`, then the docs for those versions.

- **Next.js.** Use the bundled docs in `node_modules/next/dist/docs/`. Next.js 16 uses `proxy.ts`, not `middleware.ts`.
- **Clerk.** Use the Clerk skills (`clerk`, `clerk-setup`, `clerk-nextjs-patterns`, `clerk-billing`) and the Clerk MCP.
- **Cloudinary.** Use the Cloudinary plugin's MCP servers and skills (`cloudinary-docs`, `cloudinary-transformations`, `cloudinary-upload`, `cloudinary-next`). For Image Generation read the API reference at https://cloudinary.com/documentation/image_generation_api_reference
- **Prisma and Postgres.** Prisma ORM 8, which is a release candidate. Pin one exact version, because Prisma promises no compatibility between release candidates. Never write version 7 code from memory (`PrismaClient`, `schema.prisma`, `prisma migrate`). Use the Prisma 8 docs, the `prisma-orm-setup` skill, the Prisma MCP, and the PostgreSQL docs for constraints, transactions and locking.
- **Browser.** Use the Playwright MCP for screenshots. Without it, `npx -y playwright@1.65.1` matches the locally cached browsers.
- When a skill and the installed package disagree, trust the package source.

## Who owns what

Each kind of data has one source of truth. Ask before moving a responsibility.

- **Identity.** Clerk owns it, with the themed `<SignIn />` and `<SignUp />`. `proxy.ts` is the optimistic gate with an allow list (`/sign-in`, `/sign-up`, `/pricing`, and `/design-system` in dev), a plain path check because `createRouteMatcher` is deprecated in `@clerk/nextjs` 7. `/pricing` reads the session with `auth()`, not `requireWorkspace()`, and builds every number from the catalog (plan 11). Signed out, pages redirect to sign in and `/api/*` gets 401 JSON (plan 03). `requireWorkspace()` in `lib/auth.ts` is the real check, and returns `userId`, `workspaceId` (`orgId ?? userId` from the session, never from input) and `isAdmin` (`org:admin` in a team). It goes on the first line of every route handler and server action, and of the async component inside `<Suspense>` in pages and layouts, because Cache Components needs session reads there. `requireUserId()` is only for where the person alone matters, like signing an upload. Thin `User` and `Workspace` rows are inserted with the first write (`ensureActor`), for foreign keys. Never copy email, name, plan or team details. `/profile` reads the person live with `useUser()` (an edit shows without a reload), shows the open workspace's plan and pool like the header, and every edit opens Clerk's modal (`__experimental_startPath` `/security`, `/billing`, or the team's `/organization-billing`). It's reached from a Profile item in the account menu (plan 13).
- **Teams.** Clerk Organizations own teams, members, roles and invitations (Membership optional, default roles, 5 seats a team). Clerk's `OrganizationSwitcher` sits beside the account menu (`components/studio/team-switcher.tsx`), and every way out of a workspace lands on `/studio`. Each prompt in a team chat shows its sender's Clerk name and photo, read per chat load with a 3 s timeout (`lib/clerk/people.ts`), never stored (plan 09).
- **Plans.** Clerk Billing owns subscriptions. The plans are `free` and `pro` for a person and `team` for a team (an organization plan, `org:team`, 5 seats), and the paid features are `four_variations`, `hd_download` and `full_history`. `lib/plans.ts` is the one catalog (price, payer, limits, seats, features, card copy), read by the credit counter and `/pricing`, and the Clerk plans are made from it (`npm run check:billing` fails on any difference, or any plan Clerk has that the catalog doesn't). `lib/entitlements.ts` is the only code that knows Clerk's plan keys: it reads `has()` from the session on every request (no network call, nothing stored), for the open workspace only, `orgId` first, and turns it into catalog numbers. A team without `org:team` has no plan: 0 generations, but it can invite people and finish its ads. Upgrade is Clerk's `<CheckoutButton>` with the plan id read from the Backend API (`lib/clerk/checkout.ts`, cached for hours), and after checkout it reloads the session so the header changes at once. No webhooks: Clerk owns plans (plans 11, 12).
- **Data.** Postgres through Prisma 8, and not MongoDB, because the data is relational and credits need transactions, foreign keys and check constraints. The contract is `prisma/contract.prisma` and migrations are in `migrations/` (committed, and never edited once applied). There is one client, in `prisma/db.ts`. Queries live in `lib/data/`, and every function takes the workspace (product reads take the uploader's `userId`). `workspaceId` scopes every chat table, `userId` records who acted, and author links are `NO ACTION` (plan 09). `lib/data/studio.ts` reads Postgres, and image URLs come only from `lib/data/images.ts` (signed Cloudinary URLs; seeded `dev-samples/` ids still point at local files) (plan 04). The agreed model is `docs/data-model.md`. Change it only with the user, and with a migration.
- **Deletion.** Outside in: mark, destroy images while the rows that name them exist, delete rows, Clerk last; every step can run again, so the recovery is pressing again (plan 13). Delete chat (`lib/data/deletion.ts`) is the creator's or a team admin's: a soft delete under the press's chat lock, then `purgeChat` (images, then the photo's read and the chat) in `after()`, or at the next sweep once its jobs finish. Delete account (`lib/account/delete-account.ts`) refuses any team's only admin (asked of Clerk), marks `User.deletedAt` (then `ensureActor`, uploads and reads refuse that person), waits for Personal jobs, purges Personal chats and unheld uploads, deletes the Personal workspace, then the Clerk user. The `User` row stays as a tombstone, and team chats and their photos stay with the team. Clerk's own self-deletion must be off, or a deletion skips our cleanup.
- **Images.** Cloudinary makes and stores every pixel. All calls are in `lib/cloudinary/`, and jobs only call its start, check and find. There is no fake image provider. A product photo goes from the browser straight to `uploads/<userId>/<uuid>`, `authenticated`, with every field signed by `startUpload` (`overwrite=false`, `allowed_formats`). Generate (`createChat`) rebuilds that path from the session and checks it with the Admin API before writing any row, and is idempotent on `Asset.publicId` (plan 05). Generate uses `gpt-image-2.5-flare-edit` (`image_to_image`, 4:5 at 1K, one image per request, 5 of the add-on's 50 quota units each), and the job renames each result to `authenticated` at `generations/<generationId>` before linking it (plan 06). When an upload lands, `readProduct` reads the photo once with AI Vision into `ProductRead` (one per photo, never brand or label text). Jobs wait for it at most 12 s, then go without it (plan 07). Edit is the same `image_to_image` call with the selected version as image `[1]`. Background and Remove are `e_gen_background_replace` (a seed per job, so a Retry gets a new background) and `e_gen_remove` (with `remove-shadow_true`) on the version's signed effect URL, requested every 2 s until 200, then saved by uploading from that URL to `generations/<generationId>` with `overwrite=false`. The derived image is cached, so the save and a Retry run no AI (plan 08). Make 16:9 is the same effect engine with `b_gen_fill:seed_<n>,c_pad` to 16:9 of the version's height (`fill-1`), once per image. Headlines, crops and downloads are never stored: each is a URL signed per request from `Asset.headline` and the stored size (`lib/actions/presentation.ts`, `headline-1`: white Chakra Petch from Google Fonts with a shadow, bottom band), and a download is a JPG at q_90 named by `fl_attachment` (plan 10).
- **Jobs.** `lib/jobs/` claims, starts, completes, fails and sweeps, and charges (`lib/jobs/credits.ts`). The `Generation` table is the queue, and `CreditEntry` is the credit ledger, written in the same transaction as each charge and refund (so grants and support refunds have a home). Jobs run in `after()` once the transaction commits and check Cloudinary every 2 s, and the studio polls a narrow route per message every 2 s. That route resumes its message's stuck jobs in `after()` (queued over 30 s, running over 3.5 min), and `npm run sweep` does it for everyone. Every job stores its cost and is charged in the transaction that queues it, before any row, with one conditional statement and a charge entry per job; `failJob` refunds in the transaction that fails it, to the month that paid. A refused press writes nothing, a repeat returns before the charge, and Retry costs 1 (plan 12). Jobs, recovery and the poll scope by the job's `workspaceId`, and `Usage` and `CreditEntry` are per workspace, so a team has its own pool (plan 09). One job at a time per chat covers every pill. Effects fail after 90 s and Image Generation after 3 min, and recovery reads the engine from the message kind (plan 08).
- **Actions.** `lib/actions/` maps each pill to its provider call and credit cost. Generate's prompt is the brief in `lib/actions/brief.ts`, a versioned template filled on the server: the user's words verbatim and leading, the first quote as the exact headline, platform names as placement only, a territory and voice per slot. The job saves the prompt and template on its Generation before the start. A wording change bumps the version, and `check:brief` enforces it (plan 07). Edit's prompt is `edit-1` (`lib/actions/edit.ts`), which shares the brief's NEVER and LAYOUT sections. Background and Remove words keep only letters, digits, spaces, apostrophes and hyphens and are percent-encoded (`background-1`, `remove-1`), the message keeps what was typed, and the job saves the exact transformation. Every pill acts on a `generated` asset in the chat, never on the upload or a 16:9 fill, and its result's `parentId` is that asset (plan 08). Make 16:9 returns the image's existing fill message to any press, before the busy check, with `message_fill169_once` as the backstop (plan 10).
- **UI.** Primitives are in `components/ui/` and tokens are in `app/globals.css` (`@theme`). No raw colors, fonts or radii anywhere else.
- **Component variants.** Change padding or a variant through a prop (like `Panel inset`), never with a className that fights a built-in utility, because there's no `tailwind-merge` and stylesheet order decides the winner.

## Design invariants

Correctness rests on these. Never break one without asking. Every plan says which ones it touches.

1. **Ownership.** Every read and write of user data filters by the session's workspace (the open team's id, or the user's id for Personal), and composite keys keep children in their chat's workspace. Not yours and not found look the same, a 404.
2. **Credits move only in a transaction**, together with the job rows they pay for. Use a conditional increment (`used + cost <= limit`), never read first and write later.
3. **Idempotency.** Every paid job has a unique `idempotencyKey`. A repeat returns the existing job (catch the unique violation, SQL state 23505) and charges nothing.
4. **Status moves forward only.** The order is queued, then running, then succeeded or failed. Each transition is a compare and set (`updateMany` with the expected status), and 0 rows means someone else did it. Failing refunds in the same transaction.
5. **No transaction across a network call.** Run a transaction, then the external call, then another transaction.
6. **Asset pixels are immutable.** Edits create a new `Asset` with `parentId`. Only cheap presentation data changes in place, which means `Chat.selectedAssetId` and an asset's headline.
7. **Derive cheap, store expensive.** Crops, headlines and formats are signed URLs. Generative fill and upscale run once as jobs and are stored, with at most one live job per source image and action.
8. **Deterministic public IDs.** Results live at `generations/<generationId>`, so a retry or the sweeper finds what already exists.
9. **Validate at every boundary** with zod. That covers actions, route handlers, provider responses and model output. Ids in URLs are UUIDs, checked in `lib/studio/params.ts`, so a malformed one is a 404 or 400 and never reaches Postgres.
10. **Every external call has a timeout.** Retry only idempotent calls, and never send the start of a paid task again. An unknown start looks for its result until the deadline, then completes or refunds.

## Cost safety

- A **generation** is one image made by AI. Generate costs 1 per variation. Edit, Background and Remove cost 1 each. The 16 by 9 fill costs 1, once per asset. Headline, crop and download cost 0. Generate makes 2 to 4 variations, as the plan allows (Free 2). Without `hd_download` a download is 640 px on the long edge, and without `full_history` chats older than 30 days are hidden (kept, with an upgrade note) (plan 12). The limits are counted per workspace and UTC calendar month, and they are 10 generations and 2 variations on Free, 200 and 4 on Pro, and 600 and 4 on Team, shared by the team.
- Square crops of a 4:5 ad are centered (`c_crop,g_center`), never `g_auto`. 4:5 is `c_fill,g_auto` to an exact 4:5 (ads come back 816 × 1024). 16:9 is generative fill, so the brief keeps the headline and product out of the top and bottom 15% (plan 07).
- Save every AI result as its own Cloudinary asset before doing anything else to it. Chained AI effects in one URL run again and bill again for every step.
- Every image is `authenticated`, so the browser only gets URLs the server signed. Strict transformations and restricted fetch are on (strict was off until 24 Dec 2026). A setting is only a claim until `npm run check:uploads` proves it.
- There is no fake image provider. Test credits, ownership and status changes straight against the database, and test failures with requests Cloudinary refuses, because those start nothing. Each plan states a small real budget, usually 2 to 4 generations, for one end to end check, and the agent asks before going over.

## Rules

- Secrets live in `.env` (ignored by git) and are named in `.env.example`. Only `NEXT_PUBLIC_` values reach the browser.
- Every server action and route handler starts with `requireWorkspace()` (or `requireUserId()`), then validates input, then scopes by the workspace. Server actions are public endpoints. `npm run check:auth` enforces the first line.
- Prompts are optional and can be up to 500 characters. An empty one is stored as null and art directed from the photo. Uploads can be JPG, PNG or WebP up to 10 MB.
- Raw SQL goes only through the `db.raw.sql` builder, and never from strings you join yourself.
- Ask before adding a dependency or service, changing a schema that holds data, deleting data, resetting the database or deploying.
- Whenever you need input, use the question panel with two to four options, the recommended one first, and batch the questions.
- Keep code plain and readable.

## Building from designs

Designs arrive as images attached to the prompt. Pages match them in layout, spacing, colors, type, radii, icons and copy.

- A UI plan describes the design well enough to build without the image. Map every value to a token and list the missing ones as proposed tokens.
- Icons come from the chosen library.
- For photos the design shows but the repo lacks (product shots, ad examples, avatars), ask in the question panel before building whether the user will provide them or you should use free stock images (Unsplash, Picsum) for now. Mark stock images as placeholders, list them in the plan, and allow their host in `next.config.ts`. A photo cropped from a design carries whatever the design drew on it; to blend one into the cream with `mix-blend-multiply`, map its background to white first (plans 11, 13).
- Anything without a data source yet is a decision in the plan, and is never faked. Designs are desktop, so derive the phone layouts and list the choices.
- After building, screenshot at 1440 px and 390 px, compare, list the differences, fix them, and repeat.

## Known gotchas

- **Prisma 8.** The contract file must start with `// use prisma-8`, or `contract emit` skips it silently. Run `npx prisma contract emit` after every change. There is no `PrismaClient` and no driver adapter, and queries go through `db.orm`. The config file is `prisma.config.ts`, and it starts with `import "dotenv/config"`. In dev keep one client on `globalThis`, keyed by the contract's storage hash, or hot reload opens connections and a migration leaves the dev server without the new tables.
- **Migrations.** `migrate dev`, `migrate deploy`, `migrate reset` and `db push` do not exist in Prisma 8. Plan with `migration plan`, apply with `db migrate`, and trust `npx prisma migration status` for what is applied. `db update` changes the database straight from the contract without a migration file, so never use it. The planner can drop a column before the backfill that reads it, and misses an `onDelete` change from `Cascade` to the default: read the ops and SQL and fix `migration.ts`. A data transform takes ``raw.sql`…`.returnsRow({…}).build()`` as its check and `.affectedCount().build()` as its run (plan 09).
- **Check constraints and partial indexes.** Write them in the contract (`@@check`, and `where` on `@@index`), then read the planned migration SQL to confirm they are there. A composite `onDelete: SetNull` is refused (it would null the key's other columns too), so links inside a chat are `NO ACTION`, which lets a chat's cascade delete the whole tree in one statement.
- **No increment, no P2002.** Prisma 8 has no `{ increment: n }`, so the conditional charge (`used + cost <= limit`) is one raw SQL statement through `db.raw.sql`, inside the transaction. Errors carry `sqlState`: 23505 unique, 23503 foreign key, 23514 check (plan 04).
- **Seed, Studio and URLs.** Prisma 8 has no seed command and no Studio. Seed with a plain script that imports `db`, and browse data with Prisma 7's Studio from outside the project. The package isn't ESM, so `tsx` scripts use an async `main()`, not top-level await, and end with `db.close()`. Use `postgres://…` URLs (`prisma+postgres://accelerate…` is retired on 1 Dec 2026), and claim a database from `npx create-db` or it's deleted after 24 hours.
- **Cache Components and the clock.** Call `await io()` (from `next/cache`) before `new Date()`, `Math.random()` or `randomUUID()` in server code, inside a Suspense boundary. Reading cookies first isn't enough, because with partial prefetching they resolve during runtime prerendering. Prisma's runtime calls `randomUUID()` on every query, so every data function awaits `io()` before its first query.
- **Data reads in layouts.** An error thrown in a layout skips that segment's `error.tsx` and shows Next's bare error page. A layout's read catches and degrades (the chat list shows "Couldn't load chats", the header drops its credits), so the page's error state can show. After an action, call `refresh()` (from `next/cache`) before `redirect()`, or the header's usage pill keeps its old number.
- **Not found under streaming.** A page's `notFound()` inside Suspense keeps status 200 and adds `noindex`, so missing and not yours still look the same. Route handlers return the real 404.
- **Route types.** If `tsc` rejects a new route in `PageProps` or `LayoutProps`, run `npx next typegen`, because the dev server may not have regenerated them.
- **Image Generation.** It uses `image_to_image`, `"async": true`, one image per request, takes 20 to 40 s, and refers to the photo by its `asset_id`. An unknown model id is accepted (202) and its task fails later, so a typo shows up only as failed jobs. Statuses are `pending`, `processing`, `completed` and `failed`, and the result is `data.result.assets[0]`. It ignores the preset's `type`, so results land as public `upload` and the job renames them to `authenticated`. A repeat start to the same public id bills again. A key without upload permission returns a temporary image, which counts as a failure. A 403 "no active subscription" means the add on was never activated, and `MG_00602` "Generation limit exceeded" means its quota is used up. Neither starts anything. The model follows content instructions closely and layout instructions loosely, so check real crops.
- **AI Vision.** The Analyze API is a Public Beta with an empty reference page. `POST /v2/analysis/<cloud>/analyze/ai_vision_general` is sync, about 6 s and 90 tokens a read. A signed authenticated URL with no version or extension works as `source.uri`, and an unknown `asset_id` is a free 404 `MA_00012`. For structured output, put a JSON Schema in a fenced block in the prompt. The answer is a string in `responses[0].value`.
- **Encoded signatures.** Sign any URL with percent-encoded text over the decoded path (`signedEncodedUrl`): an effect prompt (`prompt_the shadow`) or a Google font name (`Chakra%20Petch@google`) signed as sent answers 401 "Unauthenticated access". `l_text` in a built-in font verifies either way (plan 10). On a missing image a wrong signature is 401 and a right one 404, which proves signing for free, but the CDN caches that 404 by path, so test the wrong one first. A text layer is trimmed tight to its letters and clips `e_shadow` to that box: put a transparent border (`bo_<n>px_solid_rgb:00000000`) before the shadow and take it off the offset (plan 10).
- **Background replace and drawn text.** `e_gen_background_replace` keeps only the product as foreground and paints over a headline Image Generation drew into the pixels (plan 08). `e_gen_remove` results are often subtle, so name the object precisely ("the shadow on the wall").
- **Double billing and silent failures.** An eager AI edit must match the delivered URL exactly, and saving results as new assets avoids this. `f_auto` and widths run the AI again on AI URLs. A failed AI transformation that runs on request only shows in `X-Cld-Error`: give up after 90 s and refund.
- **Uploads.** Server Actions reject bodies over 1 MB, so photos go straight to Cloudinary, and never with params the browser chose. Strict transformations block `CldImage`'s unsigned URLs. The account uses dynamic folders, so send `asset_folder` next to a slashed `public_id`.
- **No Cloudinary SDK** (its `timeout` never aborts). `lib/cloudinary/` signs with `node:crypto` (SHA-256) and calls `fetch` with `AbortSignal.timeout`, and it retries only GETs. The Admin API allows 500 calls an hour on Free, and Generate uses one.
- **Signed `f_auto` breaks in browsers.** A signed `f_auto` URL of an `authenticated` image is a 401 when `Accept` lists `image/jxl` (Chrome and Safari do), and Node's fetch doesn't show it. Deliver `f_webp`. `next/image` gets `unoptimized` for these URLs.
- **Clerk Billing.** Dev uses Clerk's test gateway (card 4242 4242 4242 4242, or the drawer's "Pay with test card"). Production needs your own Stripe, and only USD works. The Backend API can't create plans (405): make them in the Dashboard or the Clerk MCP. The Dashboard's Plans page can open on Organization Plans, and a plan can't change tab, so check before creating (`check:billing` caught Pro made twice as an org plan). Inside a team, `has({ plan: "pro" })` asks about the team, so a person's Pro is unknowable there (plan 12).
- **Client and server boundaries.** A Lucide icon passed from a server component to a client component crashes the page ("Only plain objects…"), so the billing buttons take `bolt` and `arrow` booleans (plan 12). A `"use server"` file exports only async functions, and a client importing a constant from a server module bundles it, so shared constants live in their own file (`lib/account/confirm.ts`, plan 13).
- **A `"use cache"` failure is cached too.** Return a value instead of throwing, and call `cacheLife("seconds")` on the failure path (plan 12).
- **Clerk theming.** Clerk's CSS sits in the `clerk` layer (`cssLayerName`, ordered before Tailwind's utilities in `globals.css`), or its styles beat our classes. Variables on `ClerkProvider` point at tokens (`var(--color-ink)`). Put `elements` classes on each component (`components/auth/appearance.ts`), because on the provider they leak into the profile modal. What `appearance` can't do (field icons, label rows) lives in `app/clerk.css` on `cl-` classes. Clerk caps inputs at 36 px, so add `max-h-none`. `UserButton.MenuItems` must be a direct child element, not inside a wrapper component, and our items style through `userButtonPopoverCustomItemButton` (plan 13). The Clerk CLI writes keys to `.env.local`, so move them to `.env`.
- **Clerk `auth.protect()`.** It redirects route handlers to sign in too, because it reads Next's page store, so the proxy's 401 is what API callers actually see.
- **Clerk test users.** `+clerk_test` emails take code 424242, and a new browser gets a client-trust email code step (one transparent `input[autocomplete=one-time-code]`). Playwright signs them in with a sign-in token (`POST /v1/sign_in_tokens`, then `/sign-in?__clerk_ticket=…`), and `Clerk.setActive({ organization })` picks the workspace.
- **Clerk Organizations.** Membership required (the old default) auto-creates a "<Name>'s Organization" per user and opens sessions in it. `appearance.elements` accepts any key, so check the `cl-` classes in the browser. The header is full: check 390, 768 and 1024 px after adding anything to it (plan 09).
- **Deleting a Clerk user.** Clerk deletes a team's last admin without complaint (so our only admin check is the guard), and ends the user's subscription and memberships with them. Afterwards `clerk.signOut()` in that browser never settles: race it with 3 s, then a full load of `/sign-in` (plan 13).
- **Nested dialogs.** React passes a `<dialog>`'s `close` event up the component tree, so a confirm opened inside the phone sheet closed the sheet too. `Dialog` acts only on its own (`target === currentTarget`) (plan 13).
- **Stale dev CSS.** Turbopack's dev cache can serve an old `globals.css`. Delete `.next/dev` and restart `npm run dev`.
- **Grid columns.** A plain `fr` column, or the implicit column of a grid with no template, grows to fit its content (even truncated text), so use `minmax(0,Nfr)` and `grid-cols-1` on phones. A layout drawn at 1440 px switches at `wide:` (`--breakpoint-wide`, 1440), not `xl:` (1280), where it no longer fits (plan 11). The profile's two columns start at `xl:`, because at 1024 its left column wraps its labels (plan 13).
- **The header below 1280 px.** With the team switcher in it, only the plan pill's number fits (a team without a plan shows 0), and Upgrade waits for 1280. Check 768 and 1024 in a team with a 3 digit count (plan 12).

## How we build features

**Design session** ("plan with me", "walk me through", "interview me"). No code. Start from zero and go step by step, first what the app remembers, then the tables, then one at a time. Ask one or two simple questions per turn, each with a recommended answer and its trade off. Save the hard questions for last, and push back when an answer breaks an invariant. Finish with a summary to approve, then write the document and add a line here pointing at it.

**Small change** (a one sentence diff), or "just do it". Do it, run the checks and report.

**Anything bigger.**

1. **Understand.** Load every skill the request names and any that fits. Study attached designs, the code involved and the docs for every API.
2. **Ask.** If scope, behavior, data shape or cost is unclear, ask in the question panel. Pick sensible defaults for the rest and list them.
3. **Plan.** Copy `prompts/TEMPLATE.md` to `prompts/NN-feature-name.md` and fill it in, including the Design section. Set its status to `review` and index it. The plan must be self contained, so a fresh session can build from this file plus the plan.
4. **Stop for approval.** Write no app code until the user approves. Summarize in five lines and ask with three options, "Approve and build now", "Approve, I'll build in a fresh session" and "Change something".
5. **Build** step by step ("build plan NN" starts here). Tick and commit each step as its check passes. If a step needs something the plan didn't approve, stop and ask.
6. **Verify** with evidence. Run every check in the plan's Verification section and show the output.
7. **Close out.** Write `## Result` and `## What we learned`, set the status to `done`, and update the index. Propose edits to this file, with one line and its reason for each lasting choice the plan made. Rewrite or delete stale lines, and keep it under 170 lines. Ask before saving.

## Reporting

End every code change with these headings, and leave out the empty ones.

- **Done.** The outcome, then each file changed and how.
- **Verified.** Each check with ✅ or ❌ and its evidence. Never ✅ without running it.
- **Design.** The principle applied and the invariants touched.
- **Spent.** Real generations and Cloudinary credits used.
- **You need to.** Actions only the user can take.
- **Test it yourself.** Numbered steps, ending with a line that starts with `Expected`.
- **Notes.** Defaults, trade offs and follow ups.

## Checks

- `npm run lint`, `npm run typecheck` and `npm run build` pass.
- Schema changes come with a committed migration, and `npx prisma migration status` is clean.
- Data pages handle loading, empty and error states, and the UI matches its design at 1440 px and 390 px, with no overflow at 1024 px (where `lg` starts).
- Every new entry point checks session, input and ownership, and every paid path refunds on failure.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->
