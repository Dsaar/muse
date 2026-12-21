# 02 · Studio (read only, sample data)

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Build the studio from the attached design using only our design system components. Include the chat sidebar with New chat, a conversation with variations, the preview, resize and download, and how an ad looks while waiting, generating, done or failed. The design shows one page, so build the empty state with product upload and prompt box from the same components and show me what you chose. Use sample data through a small data layer for now so we can swap in the real database later without touching the components, and make it work on phones."

The attached image is 1448 × 1086 px: the studio at desktop width, with the header, a chat list, a perfume conversation with three variations, and a large preview. A fresh session without the image builds from the Design section below. Every value there was measured on the image.

## Goal

A signed in user (a stub for now) opens `/studio` and sees their chats on the left, an empty state for a new ad in the middle (product photo upload, variation count, prompt), and an empty preview on the right. Opening a chat at `/studio/[chatId]` shows the conversation: each prompt, a status line from the app, and its variations as tiles that show **Waiting**, **Generating**, **Done** or **Failed**. Picking a done variation shows it in the preview, where the user can switch between 1:1, 4:5 and 16:9 and download it. Every number and image comes from a read only sample data layer in `lib/data/`, so the database plan swaps the layer and leaves the components alone. It works at 1440 px and at 390 px.

## Out of scope

- **Every write.** Upload, Generate, Edit, send, Retry, Make 16:9, Rename and Delete show in the UI but are disabled (user's choice: read only). There are no server actions, and nothing is saved. Selecting a variation and choosing a format are browser state only.
- **Real auth.** `lib/auth.ts` is a stub that returns one sample user. Clerk replaces it in the auth plan.
- **Cloudinary.** No uploads, signed URLs, crops or jobs. The download route redirects to the sample file, which is the original, not a crop.
- **Language model replies.** Assistant messages are status lines built from the job state (user's choice).
- **Headlines, Background and Remove pills, HD download, Free plan history limits.** Later plans.
- **zod** (user's choice: not yet). Route handlers check their input by hand. This knowingly bends invariant 9 until the database plan adds zod.

## Decisions

- **Read only sample data** (user's choice), so no fake writes and no fake image provider. The sample chats freeze each state in place, and the polling machinery runs against them anyway.
- **Assistant lines come from the app, not a model** (user's choice). One pure function turns a message's generation statuses into a line: "Waiting to start 3 variations." / "Making 3 variations…" / "Here are 3 variations." / "2 of 3 done. 1 failed, and its credit was refunded." The sample perfume chat uses these lines, not the design's chatty ones.
- **Photos are cropped from the design** (user's choice), into `public/studio-samples/`, marked as placeholders. They're local, so `next.config.ts` doesn't change.
- **No zod yet** (user's choice). The two route handlers validate by hand with a small `parseId` and a format allow list.
- **Routes.** `/studio` is the empty state (a new chat), `/studio/[chatId]` is a chat. The layout holds the header and the chat list, so they stay mounted between chats. New chat is a link to `/studio`.
- **A message owns its generations.** The data layer returns `Message { prompt, kind, generations[] }`. The UI draws two bubbles per message: the user's prompt, then the assistant's status line with the tiles. This matches "the studio polls a narrow route per message".
- **Images come as two refs, `full` and `thumb`.** With Cloudinary both will be signed URLs for one asset at two sizes. In the sample, the first perfume variation's `full` is the large preview crop, and the others reuse their tile crop.
- **Status names.** queued shows as Waiting, running as Generating, succeeded as Done, failed as Failed. These are the four job statuses from invariant 4, so the UI needs no mapping table when the real jobs land.
- **Polling now, against the sample.** In-flight messages poll `GET /api/messages/[messageId]` every 2 s while the tab is visible, and call `router.refresh()` when a status changes. In the sample nothing changes, so it just keeps asking. That's the real mechanism, already tested for shape and ownership.
- **Download is a route, not a stored URL.** `GET /api/assets/[assetId]/download?format=4:5` checks ownership and redirects. Later it signs a Cloudinary attachment URL at click time, so links never go stale. The component only knows the route.
- **Formats.** 1:1 and 4:5 are crops (free), drawn now with `object-cover` and later as signed crop URLs. 16:9 needs a generative fill (1 credit, once per asset). If the asset has no fill, the preview explains the cost and shows a disabled "Make 16:9 · 1 credit" button, and Download is disabled for that format.
- **Sample plan is Pro** (limit 200, up to 4 variations). Used credits are counted from the sample generations created this UTC month that didn't fail, so the header shows 191, not the design's 240, which is above the Pro limit. `lib/plans.ts` holds the numbers from AGENTS.md.
- **A "SAMPLE DATA" tag** sits next to "AI PRODUCT AD GENERATOR" while the layer is the sample, so nobody mistakes it for real data. It reads `dataSource` from the data layer, so it disappears on its own with the swap.
- **Times are formatted in the browser** ("10:24" today, "Oct 26" otherwise) by a tiny `LocalTime` client component, so the server's time zone never leaks in and hydration doesn't mismatch.
- **Sample dates follow the design's order and stay relative to now** (today 10:24, then 1, 2, 3 and 5 days ago). The in-flight jobs are frozen in time, which the real sweeper would never allow. That's fine for a read only sample.
- **Ownership is proven, not assumed.** The sample has one chat owned by another user. Its id returns 404 from the page and both routes.
- **Composer rules.** With a done variation selected, the placeholder is "Describe your next edit…" and Send means Edit (1 credit). With none, it's "Describe your ad…" and Send means Generate. A mono cost line under the field ("GENERATE · 3 CREDITS · EDIT · 1 · 191 LEFT") shows the cost before anyone spends. Everything that writes is disabled, with a `title` that says it arrives with the database.
- **Upload works locally.** The dropzone accepts JPG, PNG or WebP up to 10 MB, shows the photo from an object URL and shows the type or size error otherwise. Nothing leaves the browser.
- **Phone and tablet layouts are derived** (see Design). The chat list moves into a left sheet below 1280 px, and the preview stacks under the conversation below 768 px.
- **Branch.** Build on a new branch `studio` cut from `design-system`, since plan 01 isn't merged yet.

## Context

- Read: `AGENTS.md`, `prompts/01-design-system.md`, `prompts/TEMPLATE.md`, `package.json` (Next 16.5.3, React 19.3.1, Tailwind 4.3.3, lucide-react 1.94.0), `next.config.ts` (cacheComponents and partialPrefetching on), `app/globals.css`, `app/layout.tsx`, every file in `components/ui/`, `app/design-system/page.tsx`.
- Next docs in `node_modules/next/dist/docs/app/`: `guides/authentication-with-cache-components.md` (session reads behind `<Suspense>`, don't `prefetch={true}` a sidebar of `/chat/[id]` links), `guides/instant-navigation.md` (dev validation of Suspense placement), `guides/preserving-ui-state.md` (hidden routes stay mounted under `<Activity>`, so effects must clean up), `api-reference/functions/refresh.md`, `api-reference/functions/connection.md`, `api-reference/functions/catchError.md`, `getting-started/route-handlers.md`.
- Lucide 1.94 names checked in its types: `Ellipsis`, `Send`, `Crop`, `Clock`, `TriangleExclamationPoint` (the old `TriangleAlert`), `RotateCcw`, `User`, `PanelLeftOpen`, `ImagePlus`, `X`, `LoaderCircle`, `ImageOff`, plus the plan 01 set.
- Builds on plan 01's tokens and components.

## Design

- **Principle:** components render props, and only the data layer knows where data comes from. Pages call `lib/data/studio.ts` with the caller's `userId` and pass plain objects down, so the database swap changes one folder.
- **Data:** no tables and no migration. The view types in `lib/data/types.ts` are what the database plan must return:

```ts
type ImageRef = { src: string; width: number; height: number; alt: string };
type Format = "1:1" | "4:5" | "16:9";
type Asset = { id: string; full: ImageRef; thumb: ImageRef; parentId: string | null; fill169: ImageRef | null };
type GenerationStatus = "queued" | "running" | "succeeded" | "failed";
type Generation = { id: string; status: GenerationStatus; asset: Asset | null; refunded: boolean; finishedAt: Date | null };
type Message = { id: string; kind: "generate" | "edit"; prompt: string; sourceAssetId: string | null; createdAt: Date; generations: Generation[] };
type ChatSummary = { id: string; title: string; thumb: ImageRef; updatedAt: Date };
type Chat = ChatSummary & { product: ImageRef; selectedAssetId: string | null; messages: Message[] };
type Usage = { plan: "free" | "pro"; used: number; limit: number; maxVariations: number };
type MessageStatus = { id: string; generations: Array<{ id: string; status: GenerationStatus }> };
```

  The functions in `lib/data/studio.ts`, each taking `userId` first: `listChats`, `getChat` (null when missing or not yours), `getMessageStatus`, `getDownloadUrl(userId, assetId, format)` (null when missing, not yours, or 16:9 without a fill), `getUsage`, and `dataSource` (`"sample"`). They read `lib/data/sample/fixtures.ts` today.

- **Flow:**
  1. `GET /studio` or `/studio/[chatId]`. The layout renders the page frame at once. Inside `<Suspense>`: `requireUserId()` (the stub awaits `cookies()`, like Clerk will), then `getViewer()` and `getUsage()` for the header, and `listChats()` for the sidebar. The page awaits `params`, calls `getChat()`, and calls `notFound()` on null. No transactions, no network calls.
  2. Selecting a tile or thumbnail sets browser state in `ChatWorkspace`, shared by the conversation and the preview. Below 768 px it also scrolls the preview into view.
  3. Resize sets the format in browser state. The preview redraws at that aspect.
  4. Download is a plain link to `GET /api/assets/[assetId]/download?format=…`: `requireUserId()`, check the id and format, `getDownloadUrl()`, then 404 or a 307 redirect.
  5. For each message with a queued or running generation, `useMessageStatus` fetches `GET /api/messages/[messageId]` every 2 s (with a 5 s timeout, and paused while the tab is hidden or the route is hidden by `<Activity>`). The route does `requireUserId()`, checks the id, calls `getMessageStatus()`, and returns JSON with `Cache-Control: no-store`, or 404. A changed status calls `router.refresh()`.
- **Invariants:**
  1. Ownership: every data function filters by `userId`, and the other user's chat proves a 404 on the page and both routes. Holds.
  2. to 3. Credits and idempotency: nothing is charged, since nothing writes. Usage is derived from the generations, which is the shape the ledger will have.
  4. Status moves forward only: the UI reads statuses and never sets one.
  5. No transaction across a network call: no transactions.
  6. Asset pixels are immutable: `Asset.parentId` is in the type, and selection isn't saved.
  7. Derive cheap, store expensive: 1:1 and 4:5 are derived, and 16:9 is a stored fill (`fill169`), shown as a paid action.
  8. Deterministic public ids: not touched.
  9. Validate at every boundary: bent on purpose. Hand-written checks until zod arrives (user's choice).
  10. Timeouts: the poller aborts after 5 s and tries again on the next tick.
- **Failure modes:** a data layer throw reaches `app/studio/error.tsx` (try again with `retry()`). An unknown or foreign chat reaches `app/studio/[chatId]/not-found.tsx`. A failed poll is ignored until the next tick. A bad file in the dropzone shows its error and keeps the old photo.
- **Trade-offs:** plain view types and functions over a repository class or an interface with two implementations. The database plan rewrites the bodies of five functions against the same signatures, and nothing else in the app imports `lib/data/sample/`. The rejected option was a `DataSource` interface with sample and Prisma classes: more ceremony for a swap that happens once.

### What the board shows (measured at 1448 × 1086)

Page: `bg-cream`, header at x 24 to 1424, y 20 to 104 (the existing `AppHeader`, Studio active). Columns from y 139 to 1059 with a 35 px gap under the header and 27 px at the bottom, so on desktop the studio fills the viewport and each column scrolls inside itself.

Columns: left 309, middle 575, right 489 px, gaps 15 px, so `grid-cols-[minmax(0,309fr)_minmax(0,575fr)_minmax(0,489fr)] gap-4`, page `px-6`.

Each column is an untitled panel (1 px `line` border, `paper`, about 20 px radius, which is `radius-xl` 16 here; see Risks) with `CornerFrame` marks 14 px inside its border (arm 26 to 28, stroke 2).

**Left (chat list).**

| Element | Measured | Built with |
|---|---|---|
| New chat | 258 × 48, mint fill, thin dark border, Plus, display label | `ButtonLink variant="ghost" size="lg"` full width, to `/studio` |
| RECENT | mono 18, `ink-muted`, 40 px under the button | `<h2>` in `font-mono text-nav` |
| Rule | 1 px `line-faint`, 34 px under RECENT | `Divider` |
| Row | 64 px rounded thumbnail, title Inter 16 medium, time mono 14 `ink-muted`, Ellipsis at the right. Rows 91 px apart, split by `Divider` | `ChatListItem` (link) with `ImageTile`, `LocalTime`, `IconButton` (disabled) |
| Active row | `mint` fill, `radius-lg`, 78 px tall, 9 px wider than the rule on each side | `aria-current="page"` and `bg-mint` |
| Barcode | 128 × 16 at the bottom left | `Barcode` |

**Middle (conversation).**

| Element | Measured | Built with |
|---|---|---|
| Top bar | "⚡ AI PRODUCT AD GENERATOR", mint wash pill, h 32, teal filled bolt, mono 18. It sits where the top left corner mark would be | `Tag tone="wash" icon={Zap}` and `CornerFrame` without its top left mark. Plus `Tag size="sm"` "SAMPLE DATA" (ours, not on the board) |
| Avatar | 40 px circle at the left of each bubble. User: `mint` with a `User` icon. Assistant: `paper` with the logo mark and a raised shadow | `Avatar icon={User}` and `Avatar` with `LogoMark` |
| Bubble | 1 px `line-faint` border, radius about 16, px 20, py 14, text Inter 16 to 18 at 1.4, time mono 14 at the bottom right. Bubbles 34 px apart | `MessageBubble` |
| Tiles | 3 across under the assistant bubble, about 136 × 150, 16 px apart. Selected: a 3 px `teal` ring 2 px outside a `radius-lg` image | `VariationTile` (a button wrapping `ImageTile`) |
| Composer | 547 × 50, full pill, 1 px `line` border, Plus at the left, placeholder Inter 16 `ink-subtle`, Send at the right | new `PromptField` |
| Actions | h 40, 20 px under the composer: GENERATE (yellow, sparkles), EDIT (Pencil), RESIZE (Crop), NEW CHAT (Plus) | `Button variant="action"` and `Button` secondary, `ButtonLink` for New chat |

**Right (preview).**

| Element | Measured | Built with |
|---|---|---|
| Image | 429 × 579, radius about 20 | `ImageTile` at the chosen format, 4:5 by default |
| Barcode | vertical, 14 × 200 at the top right, outside the image | `Barcode vertical` |
| Thumbnails | 3 across, about 120 × 112, the selected one ringed like the tiles | `VariationTile size="sm"` |
| Actions | EDIT, RESIZE, DOWNLOAD (yellow), h 42 | `Button`, and an `<a>` styled with `buttonClasses("action")` for Download |

### States of a variation (`VariationTile`)

All four keep the tile's size, so the grid never jumps.

| Status | Looks like | Text |
|---|---|---|
| Waiting (queued) | `sand` fill, 1 px dashed `line-faint` border, `Clock` icon | mono `WAITING` |
| Generating (running) | `mint-soft` fill with `motion-safe:animate-pulse`, teal `LoaderCircle` spinning | mono `GENERATING` |
| Done (succeeded) | the image, a button. Hover darkens the border, selected adds the teal ring, focus shows the focus ring | alt text from the asset |
| Failed | `paper` fill, 1 px `line-soft` border, `TriangleExclamationPoint` | mono `FAILED`, `text-xs` "Credit refunded", and a small disabled `Retry` button (`RotateCcw`, `Button size="sm"`) |

The large preview uses the same four looks at full size when nothing is selected yet (it shows the newest message's first variation).

### Empty state (`/studio`), what I chose

Built only from the same pieces, so it reads as the same page before the first prompt.

```
┌ chat list ┐ ┌──────────── conversation ─────────────┐ ┌──────── preview ────────┐
│ + NEW CHAT│ │ ⚡ AI PRODUCT AD GENERATOR  SAMPLE DATA │ │ ┌─────────────────────┐ │
│ RECENT    │ │                                        │ │ │                     │ │
│ ───────── │ │ (●) Upload a product photo, then       │ │ │    ImagePlus icon   │ │
│ ▢ Perfume │ │     describe the ad you want.          │ │ │  YOUR AD APPEARS    │ │
│ ▢ Sneaker │ │                                        │ │ │       HERE          │ │
│ ▢ …       │ │ ┌ - - - - - - - - - - - - - - - - - ┐  │ │ │   (4:5, sand,       │ │
│           │ │ ╎ [mint ▣]  Drop a product photo    ╎  │ │ │   dashed border)    │ │
│           │ │ ╎           JPG, PNG or WebP, 10 MB ╎  │ │ │                     │ │
│           │ │ ╎           [ CHOOSE PHOTO ]        ╎  │ │ └─────────────────────┘ │
│           │ │ └ - - - - - - - - - - - - - - - - - ┘  │ │  ( 1:1 ) (•4:5) (16:9)  │
│           │ │ VARIATIONS  ( 2 ) (•3 ) ( 4 )          │ │   disabled until a      │
│           │ │                                        │ │   variation exists      │
│           │ │ ( +  Describe your ad…            ➤ )  │ │                         │
│           │ │ GENERATE · 3 CREDITS · 191 LEFT        │ │ [EDIT][RESIZE][DOWNLOAD]│
│ |||||||   │ │ [✦ GENERATE]                [+ NEW CHAT]│ │  all disabled           │
└───────────┘ └────────────────────────────────────────┘ └─────────────────────────┘
```

- The welcome bubble is an assistant `MessageBubble` with fixed copy, no time.
- The dropzone is a new `Dropzone`: a dashed `line-soft` box, `radius-xl`, with the `ActionCard` style mint icon tile (`ImagePlus`), the two lines, and a `Button` "Choose photo". Dragging over turns the border ink and the fill `mint-soft`. With a photo it becomes an `ImageTile` (96 px) with the file name and an `IconButton` (`X`) to remove it. A wrong type or a file over 10 MB shows the message in `text-xs` and keeps the dropzone.
- VARIATIONS is a mono label with `ChoiceChips` 2, 3 and 4, default 3. On Free, chips above the plan's limit are disabled and a `Tag tone="mint" size="sm"` PRO sits after them.
- The `PromptField`'s Plus opens the same file picker.
- GENERATE is disabled until there's a photo and a prompt, and stays disabled in this read only plan.
- On phones, the empty preview is hidden, since there's nothing to show.

### Phone and tablet layouts, derived

- **Below 1280 px:** the chat list leaves the grid. A `PanelLeftOpen` icon button ("Recent chats") at the left of the conversation's top bar opens it in a new `Dialog side="left"` (native `<dialog>`, so focus is trapped and Esc closes it). Choosing a chat closes it.
- **768 to 1279 px:** two columns, conversation and preview (`minmax(0,575fr) minmax(0,489fr)`), still viewport tall.
- **Below 768 px:** one column, and the page scrolls normally (no inner scroll areas). Order: header, conversation panel, preview panel. Tiles stay 3 across (about 100 px). Tapping a done tile selects it and scrolls the preview into view. The action row drops NEW CHAT (the top bar has a `Plus` icon button for it), so GENERATE, EDIT and RESIZE fit in 342 px. Panels get 16 px padding and corner marks at `arm="sm"`. The preview's barcode is hidden.
- The header keeps plan 01's phone layout.

### Design system changes (added to `components/ui/` and shown on `/design-system`)

Changes go through props, never className overrides.

| Component | Change |
|---|---|
| `Panel` | `title` becomes optional. Untitled panels take `label` (aria-label) and `inset="frame"` (14 px padding, no title gap) for the corner frame |
| `CornerFrame` | `corners` prop, default all four. The conversation passes `["tr", "bl", "br"]` |
| `Button`, `ButtonLink` | `size`: `sm` (h 8, for Retry), `md` (today's h 9.5), `lg` (h 12, for New chat) |
| `Tag` | `tone="wash"`: `mint-wash` fill, mono `text-nav`, a teal filled icon, the look of the credits pill |
| `Avatar` | `icon` prop as the fallback (User) and `tone`: `mint` or `paper` with `shadow-raised` |
| `ImageTile` | `aspect` prop: `square`, `9/10`, `4/5`, `16/9` |
| New `PromptField` (client) | the pill composer: leading `IconButton`-style Plus, a textarea that grows to 4 lines (`field-sizing: content`), trailing Send, a counter from 450 of 500, disabled state. Radius `2xl` (24 px on a 50 px field, which reads as a pill) |
| New `Dropzone` (client) | the upload box above, with idle, dragging, invalid, filled and disabled states |
| New `Dialog` (client) | native `<dialog>`, `side="left"` sheet. Backdrop `ink/40`. Closes on Esc, backdrop click and route change |

Proposed tokens: none. Everything above maps to existing tokens. The board's panel radius (about 20 px) and composer radius (25 px) sit between `radius-xl` and `radius-2xl`, and the plan uses the existing ones.

### Feature components (`components/studio/`)

Composed only from `components/ui/` and tokens. None of them import from `lib/data/` except types.

`chat-list.tsx`, `chat-list-item.tsx` (client, reads `useParams()` for the active row), `recent-chats-sheet.tsx` (client), `chat-workspace.tsx` (client, holds selection and format), `conversation.tsx`, `message-bubble.tsx`, `variation-tile.tsx`, `variation-grid.tsx`, `composer.tsx`, `preview-panel.tsx`, `empty-studio.tsx`, `local-time.tsx`, `use-message-status.ts`, `skeletons.tsx`. The status line function is `lib/studio/assistant-line.ts`.

### Sample data (`lib/data/sample/fixtures.ts`)

Sample user `user_sample`, Pro. Five chats in the design's order, plus one owned by `user_other`.

| Chat | When | Prompt | Variations |
|---|---|---|---|
| Perfume Campaign | today 10:24 | "Create a luxury perfume campaign for our new fragrance. Luxurious, modern, minimal. Use soft light, flower elements, and an elegant headline." | 3 done. The first is selected |
| Sneaker Launch | 1 day ago | "Bold launch ad for our new running shoe, clean studio light." | 2 generating, 1 waiting |
| Headphone Ad | 2 days ago | "Premium headphones on a calm, minimal set." | 1 generating, 1 failed (refunded) |
| Skincare Product | 3 days ago | "Fresh, soft skincare ad with natural textures." | 2 waiting |
| Coffee Brand | 5 days ago | "Warm, cosy coffee ad for a morning feel." | 2 failed (refunded) |
| Other user's chat | today | anything | proves the 404 |

Used credits: 3 + 3 + 1 + 2 = 9 of 200, so the header shows 191.

### Photos (placeholders cropped from the design)

JPG under `public/studio-samples/`, each carrying a `// placeholder: cropped from design board` comment where it's referenced. Crops are inset a few pixels so rounded corners and rings don't show.

| File | Crop on the board (x, y, w, h) |
|---|---|
| `perfume-1-full.jpg` | 968, 193, 417, 567 (the large preview, headline baked in) |
| `perfume-1.jpg` | 422, 716, 134, 138 |
| `perfume-2.jpg` | 580, 713, 128, 142 |
| `perfume-3.jpg` | 732, 713, 128, 142 |
| `product-perfume.jpg` | 45, 344, 58, 58 |
| `product-sneaker.jpg` | 45, 434, 58, 58 |
| `product-headphone.jpg` | 45, 524, 58, 58 |
| `product-skincare.jpg` | 45, 615, 58, 58 |
| `product-coffee.jpg` | 45, 709, 58, 58 |

## Cost

Zero generations. No Cloudinary calls.

## Steps

- [x] 1. Branch `studio` from `design-system`. Crop the nine photos. (check: open each one)
- [x] 2. Design system changes: the `Panel`, `CornerFrame`, `Button`, `Tag`, `Avatar` and `ImageTile` props, and the new `PromptField`, `Dropzone` and `Dialog`, each shown on `/design-system`. (check: lint, typecheck, the page renders and plan 01's screenshots are unchanged where nothing changed)
- [x] 3. Data layer: `lib/plans.ts`, `lib/auth.ts` (stub), `lib/data/types.ts`, `lib/data/sample/fixtures.ts`, `lib/data/studio.ts`, `lib/studio/assistant-line.ts`. (check: typecheck, and a `tsx` one-liner prints the usage 9 / 200 and null for the other user's chat)
- [x] 4. Routes: `/api/messages/[messageId]` and `/api/assets/[assetId]/download`. (check: curl 200, 400, 404 and 307 cases, listed under Verification)
- [x] 5. Layout and chat list: `app/studio/layout.tsx`, header with real props from the stubs, sidebar, skeletons, `error.tsx`, the Recent sheet. (check: `/studio` renders, the sheet opens below 1280 px)
- [x] 6. Chat page: conversation, bubbles, the four tile states, polling, preview, resize, download, `not-found.tsx`. (check: each sample chat shows its states, and polling requests appear every 2 s for in-flight chats only)
- [x] 7. Empty state: welcome bubble, dropzone, variation chips, composer, empty preview. (check: a valid photo previews, a PDF and a 12 MB file show their errors)
- [x] 8. Compare loop at 1448 (the board's width), 1440 and 390 px, plus 1024 px for the two column layout. Fix, repeat. (check: screenshots in the scratchpad and the differences list in Result)
- [x] 9. Full checks and the swap proof. (check: Verification below)

## Files

- Create: `app/studio/{layout.tsx, page.tsx, error.tsx}`, `app/studio/[chatId]/{page.tsx, not-found.tsx}`, `app/api/messages/[messageId]/route.ts`, `app/api/assets/[assetId]/download/route.ts`, `components/ui/{prompt-field.tsx, dropzone.tsx, dialog.tsx}`, `components/studio/*` (listed above), `lib/{auth.ts, plans.ts}`, `lib/data/{types.ts, studio.ts}`, `lib/data/sample/fixtures.ts`, `lib/studio/assistant-line.ts`, `public/studio-samples/*.jpg`
- Change: `components/ui/{panel.tsx, corner-frame.tsx, button.tsx, tag.tsx, avatar.tsx, image-tile.tsx}`, `app/design-system/page.tsx`, `prompts/README.md`, `AGENTS.md` (at close-out, with approval)

## Acceptance criteria

- WHEN `/studio/<perfume id>` is opened at 1440 px, THE APP SHALL match the board's layout, with the first variation selected in the preview.
- WHEN a done tile or thumbnail is chosen, THE APP SHALL ring it in both places and show it in the preview.
- WHEN a format chip is chosen, THE APP SHALL redraw the preview at that aspect, and for 16:9 without a fill SHALL show the 1 credit cost and disable Download.
- WHEN Download is pressed, THE APP SHALL download through `/api/assets/[assetId]/download`.
- WHEN a chat holds queued, running or failed generations, THE APP SHALL show the Waiting, Generating and Failed looks and the matching status line.
- WHEN a message has a queued or running generation, THE APP SHALL poll its status route every 2 s while visible, and stop when the route is hidden or every status is final.
- WHEN a chat id is unknown or another user's, THE APP SHALL return the same 404 from the page and both routes.
- WHEN `/studio` is opened, THE APP SHALL show the empty state above, and the dropzone SHALL reject anything but JPG, PNG or WebP up to 10 MB.
- WHEN the width is below 1280 px, THE APP SHALL move the chat list into a sheet, and below 768 px SHALL stack the preview under the conversation with no horizontal scroll.
- WHEN grepping `components/` and `app/` for `lib/data/sample`, THE APP SHALL find nothing. Only `lib/data/studio.ts` imports it.

## Verification

- `npm run lint`, `npm run typecheck` and `npm run build` pass, and the build shows no blocking route errors from Cache Components.
- Screenshots of `/studio/<perfume id>` at 1448 × 1086, 1440 × 1086, 1024 × 900 and 390 × full page, and `/studio` at 1440 and 390, beside the board, with a written list of the differences left.
- Every state on screen once: Sneaker, Headphone, Skincare and Coffee each screenshotted.
- Routes with curl: `/api/messages/<sneaker message>` 200 JSON, `/api/messages/<other user's message>` 404, `/api/messages/..%2Fx` 400, `/api/assets/<perfume 1>/download?format=4:5` 307, `?format=2:1` 400, `?format=16:9` 404, and the other user's asset 404. `/studio/<other user's chat>` 404.
- Polling: in the browser's network log, the Sneaker chat calls its message route every 2 s, the Perfume chat calls nothing, and switching tabs pauses it.
- Keyboard: Tab reaches every control with the focus ring, tiles select with Enter and Space, the sheet traps focus and closes on Esc.
- Error state: a sample chat id that throws on read shows `error.tsx`, and Try again re-renders.
- **Principle check (the swap):** `grep -rn "lib/data/sample" app components` prints nothing. Then change one fixture title, and the sidebar changes with no component edit. Revert.

## Risks and open questions

- The board's panels are rounder (about 20 px) than `radius-xl` (16). If it reads wrong in the compare loop, I'll propose a `--radius-panel` token rather than an arbitrary value.
- `field-sizing: content` is newer CSS. Where it's missing, the composer stays one line tall and scrolls, which is still usable.
- The large perfume preview has the design's headline baked into its pixels. Swap it for a clean crop when the headline feature lands. Variations 2 and 3 are about 130 px crops shown at 430 px in the preview, so they look soft.
- Frozen in-flight sample jobs poll forever in dev. It's quiet (one tiny request per message every 2 s) and stops when you leave the chat.
- Cache Components' instant navigation validation may flag the layout's session reads in dev. The plan puts every read behind `<Suspense>`, which is the documented fix.
- Without zod, the hand-written checks are the weakest boundary in the app until the database plan.

## Result

Shipped as planned: `/studio` (empty state) and `/studio/[chatId]` on a read only sample data layer, with the four tile states, polling, preview, resize, download, and layouts at 1440, 1024 and 390 px. Built on branch `studio` in nine commits, each after its check passed.

**How it differed from the plan, and why**

- **`io()` before every clock read in the sample.** The plan relied on `requireUserId()` reading cookies first. With partial prefetching, cookies can resolve during runtime prerendering, so a later `new Date()` still failed the prerender. `await io()` (from `next/cache`) keeps the read at request time. The Next docs now prefer it over `connection()`.
- **`requireUserId()` isn't literally on a page's first line.** Under Cache Components a session read must sit behind `<Suspense>`, so it's the first line of the async component inside the boundary. The layout starts the chats promise on its first line and doesn't await it.
- **A page's not-found is a 200 with `noindex`, not a 404.** `notFound()` runs after the shell has streamed, so the status can't change. Unknown, foreign and malformed ids all get the same not-found UI and `noindex`. The two route handlers return real 404s.
- **More design system props than listed:** `IconButton tone="bare"` (the chat row's "…"), `Button align="start"` and `size="snug"` (h 40, tighter sides, for rows of several actions), `LogoMark size`, and `buttonClasses()` taking an options object. Button labels never wrap now (`whitespace-nowrap`, `shrink-0`). Each was added so a className never fights a built-in utility.
- **`AppHeader` overflowed between 768 and 1279 px**, which plan 01 never checked. Below 1024 px it now shows the mark only, the credits number only, and no chevron, and the full board spacing starts at 1280 px. At 1440 the design system page is pixel-identical to before.
- **Extra small files:** `lib/studio/rules.ts` (prompt length, photo rule), `lib/studio/params.ts` (the hand-written checks), and `components/studio/{chats-context, conversation-top-bar, studio-header}.tsx`.
- **The empty state's action row is GENERATE only.** The sketch also had NEW CHAT, but on the new chat page it would link to itself.
- **On phones the composer also drops RESIZE**, since the preview right below it has one. The top bar's New chat is a small "New" button rather than an icon button.
- **No `server-only` import.** Next aliases it in the bundler, but `tsc` can't resolve it without the package.

**Differences left on purpose (at 1448 px, beside the board)**

- The header is plan 01's (74 px, mono nav). The board draws it at about 84 px.
- One prompt with the app's status line, not the board's four chatty bubbles (user's choice).
- Bubble text is 16 px (`text-body`). The board's is about 18. No new token was added.
- The preview is a 4:5 crop, centred in its column, so it's shorter than the board's roughly 3:4 image.
- Panels use `radius-xl` (16 px). The board's are about 20.
- The New chat label is 15 px. The board's looks larger.
- Generate, Edit, Retry, Make 16:9 and the "…" menu are disabled (read only), so they look faded.
- Added: the SAMPLE DATA tag and the mono cost line under the composer.
- Variations 2 and 3 are about 130 px crops shown at 430 px, so they're soft.

**Follow-ups**

- Disabled buttons carry a `title`, but `disabled:pointer-events-none` hides it from mouse users. The SAMPLE DATA tag carries the message for now.
- The large perfume crop has the design's headline baked in. Swap it when headlines land.
- The database plan: replace the bodies in `lib/data/studio.ts`, save `selectedAssetId`, add zod in place of `lib/studio/params.ts` and the poller's hand check, and turn on the disabled writes.

**One prompt that would have done this in one pass:** "Build the attached studio as a read only sample: lib/data functions take userId and return view types, status lines instead of a model, photos cropped from the board, four tile states, a polling route and a download route, an empty state with a dropzone, the chat list in a sheet below 1280 px and the preview stacked below 768 px. Put session reads inside Suspense, call io() before clock reads, and compare at 1448, 1024 and 390 px."

## What we learned

A data boundary is only real once something proves it. One grep (nothing outside `lib/data/` imports the sample) and one fixture edit that changed the screen with no component touched show the database swap will stay inside one folder. Under Cache Components, reading the session changes two habits: "first line of the page" becomes "first line of the component behind the Suspense boundary", and a missing record on a page is a 200 with `noindex`, so real 404s belong to route handlers.
