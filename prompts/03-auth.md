# 03 · Sign in, sign up and the account menu (Clerk)

Status: approved

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Add sign in and sign up with Clerk using the clerk skills. Build both pages from the attached designs with Clerk's own components styled with our tokens, with email and password and Continue with Google. Send signed out visitors to sign in on every page except pricing, check the user again inside every server action, and add an account menu at the bottom of the sidebar."

Two images were attached, each 1448 × 1086 px: **sign in** (form on the left, perfume photo on the right) and **sign up** (headphones photo on the left, form on the right). A fresh session without the images builds from the Design section below. Every value there was measured on the images.

## Goal

A visitor who isn't signed in is sent to `/sign-in` from every page except `/pricing` (and `/sign-up`), then returns to the page they asked for. They sign in or sign up with email and password, or with Google, through Clerk's own `<SignIn />` and `<SignUp />` laid out and themed like the designs. Every page, route handler and future server action gets the caller's real Clerk user id from `requireUserId()`. In the studio, an account menu at the bottom of the sidebar (and on the header avatar at every width) opens Manage account and Sign out.

## Out of scope

- **The pricing page.** `/pricing` stays open to everyone, but it doesn't exist yet, so it shows the 404 page until the billing plan builds it.
- **Terms consent.** No checkbox until real Terms and Privacy pages exist (user's choice). Clerk's `legal_consent` stays off.
- **Database `User` rows.** There's no database yet, so the thin `User` row "inserted with the first write" waits for the database plan.
- **Plans and entitlements** (`has()`), webhooks, organizations, passkeys and MFA.
- **Production.** No production instance, no Google OAuth client of our own (dev uses Clerk's shared Google credentials), and no deploy.

## Decisions

- **Clerk's own components, laid out by us.** Our page draws the header, corner frames, the tag, the title, the subtitle and the photo panel. Clerk's `<SignIn />` and `<SignUp />` draw only the form, with their card chrome removed. This is what the request asked for, and it keeps Clerk's flows (verification codes, password reset, errors) working without our own code.
- **Design fields Clerk doesn't have are dropped, and listed as differences.** These are Remember me (Clerk sessions persist anyway), Confirm password (Clerk checks strength and breached passwords instead) and the Terms checkbox (see above). Clerk asks for the email first and the password on the next screen (its password field on the first screen only appears for password manager autofill), so the sign in page is two short steps, not one. Each later step (password, email code, forgot password) gets the same styling.
- **Name: first and last name, optional, on one row** where the design shows Full name (user's choice). Turned on with `options.showOptionalFields: true`, because Clerk hides optional fields by default. Google fills them in on its own.
- **Photos are cropped from the attached designs** (user's choice) into `public/auth/perfume.jpg` and `public/auth/headphones.jpg`, marked `// placeholder: cropped from design` in code. They're local, so `next.config.ts` needs no remote host.
- **Account menu: Clerk's `<UserButton />`, in two places** (user's choice). At the sidebar bottom it's a full-width row (avatar, name, chevron). In the header it replaces the inert `AvatarButton` at every width, so phones and tablets, where the sidebar is hidden, can still sign out. The menu has Clerk's Manage account (the profile modal, themed by the provider variables) and Sign out. The sidebar row shows the name only, because Clerk's trigger can't show the email. The email is at the top of the open menu.
- **The proxy's allow list is a plain path check inside `clerkMiddleware`**, because `createRouteMatcher` is deprecated in `@clerk/nextjs` 7 (`node_modules/@clerk/nextjs/dist/types/server/routeMatcher.d.ts`). The public paths are `/sign-in` and `/sign-up` with everything under them, `/pricing`, and `/design-system` in development only (plan 01 left this open).
- **Signed out on a page redirects to sign in (307 with `redirect_url`), and signed out on `/api/*` returns 401 JSON**, because a poll or download can't follow a redirect to an HTML page. Inside a handler, `requireUserId()` uses `auth.protect()`, which gives 404 for route handlers, 401 for server actions and a sign-in redirect for pages (read in `node_modules/@clerk/nextjs/dist/esm/server/protect.js`).
- **`/` redirects to `/studio`** with a `redirects()` entry in `next.config.ts`. Next applies config redirects before the proxy, so a signed out visitor goes `/` → `/studio` → `/sign-in?redirect_url=…/studio`. The placeholder home page is deleted.
- **After sign in or sign up the fallback is `/studio`, and after sign out it's `/sign-in`.** These are set as props on `ClerkProvider` (`signInFallbackRedirectUrl`, `signUpFallbackRedirectUrl`, `afterSignOutUrl`), so the code holds them, not an env file nobody reads. A `redirect_url` still wins over the fallback.
- **Every signed in user sees the sample chats as their own** until the database plan. The sample's `user_sample` owner becomes "whoever is asking", and `user_other`'s chats stay someone else's, so the not-found check still has something to hit. The studio's existing "sample" label stays.
- **`requireUserId()` is enforced by a check script**, `npm run check:auth` (plain Node, no dependency). It fails if any `route.ts` handler or any export of a `"use server"` file doesn't start with `await requireUserId()`. There are no server actions yet, so this check is how "every server action" stays true.
- **Keys move from `.env.local` to `.env`** with `mv`, without reading them (AGENTS.md: the Clerk CLI writes `.env.local`). `.env.example` names the six variables.
- **Pin `@clerk/nextjs` to exactly `7.15.3`.** It's already installed as `^7.15.3`, and every other runtime dependency here is pinned.
- **Clerk's development mode badge is hidden** with `options.unsafe_disableDevelopmentModeWarnings: true`, so screenshots compare with the design. This only affects dev. "Secured by Clerk" stays, because removing it needs a paid Clerk plan, so it's listed as a difference.
- **The signed out header** is the existing `AppHeader` with no credits and no account, as in the designs. It keeps the bell, which is still inert, as it is in the studio.
- **Below 1024 px the photo panel is hidden** and the form column is centred (max 520 px), because the form is the task and the photo is decoration.
- **Copy:** our page holds the tag, title and subtitle exactly as designed. Clerk's own copy changes only through its `localization` prop: placeholders "Email address", "Password", "First name", "Last name", the divider "OR", and sign in's footer "New to AdMuse?" / "Sign up". Sign up's footer ("Already have an account?" / "Sign in") is already Clerk's default. The primary button keeps Clerk's "Continue" where no localization key exists for that step (checked in step 4).

## Context

- Code read: `proxy.ts`, `app/layout.tsx`, `app/sign-in/[[...sign-in]]/page.tsx` and `app/sign-up/[[...sign-up]]/page.tsx` (all uncommitted, from the Clerk CLI), `lib/auth.ts` (the stub), `lib/data/studio.ts`, `lib/data/sample/fixtures.ts`, `app/studio/layout.tsx`, `app/studio/page.tsx`, `app/studio/[chatId]/page.tsx`, both route handlers, `components/studio/{chat-sidebar,studio-header}.tsx`, `components/ui/{app-header,avatar,side-nav,text-field,password-field,checkbox,corner-frame,tag,button,logo}.tsx`, `app/globals.css`, `next.config.ts`.
- Clerk instance (dev, app "Muse", read with `clerk config pull`, because the Clerk MCP needs re-authentication): email sign up and sign in (strategies `email_code` and password), password required with a **15-character minimum** and breached-password checks, Google **on** with shared dev credentials, first and last name on and optional, `legal_consent` off, `show_clerk_branding` true, `sign_up_mode` public.
- Installed: `@clerk/nextjs` 7.15.3 (`@clerk/react` 6.22.4, `@clerk/shared` 4.55.0), `next` 16.5.3 with `cacheComponents` and `partialPrefetching`.
- SDK source checked: `routeMatcher.d.ts` (deprecated), `server/protect.js` (signed out behaviour), `UserButtonProps` (`showName`, `appearance`, `UserButton.MenuItems`), appearance `options` (`socialButtonsPlacement`, `socialButtonsVariant`, `showOptionalFields`, `unsafe_disableDevelopmentModeWarnings`), `variables` (`colorPrimary`, `colorForeground`, `colorBackground`, `colorInput`, `colorBorder`, `colorRing`, `colorMuted`, `colorMutedForeground`, `colorDanger`, `fontFamily`, `borderRadius`), localization keys (`formFieldInputPlaceholder__*`, `dividerText`, `signIn.start.actionText/actionLink`), and `ClerkLoading` / `ClerkLoaded`.
- Skills loaded: `clerk-setup`, `clerk-nextjs-patterns`, `clerk-custom-ui`.
- Builds on plan 01 (tokens, `AppHeader`, `CornerFrame`, `TealRule`, the hero's faint circle) and plan 02 (studio layout, sidebar, sample data layer).

## Design

- **Principle:** defence in depth for identity. The proxy is an optimistic gate that keeps signed out visitors off private pages, and `requireUserId()` is the real check at the first line of every entry point. A check script proves no entry point skips it.
- **Data:** no tables and no migration. Clerk owns users, and we never copy name, email or plan.
- **Flow:**
  1. A request arrives. `proxy.ts` runs `clerkMiddleware` (it reads the session cookie, with no network call in the common case). If the path is public, it passes. If signed in, it passes. If signed out, `/api/*` gets 401 JSON and everything else gets `redirectToSignIn({ returnBackUrl })`.
  2. Page: the async component inside `<Suspense>` calls `requireUserId()` → `await auth.protect()` → `userId`. Then the data layer, scoped by `userId`, as before.
  3. Route handler: the first line is `requireUserId()`, then input checks, then the data layer scoped by `userId` (unchanged).
  4. Sign in: `/sign-in` renders `<SignIn />`. Clerk talks to its Frontend API from the browser [network call, Clerk's]. On success it sets the session cookie and goes to `redirect_url` or `/studio`.
  5. Sign out: UserButton → Sign out → Clerk clears the session → `/sign-in`.
  No transactions anywhere in this plan.
- **Invariants:** **1 (Ownership)** gets stronger: `userId` is now the real Clerk id, and the data layer still filters by it. The sample's mapping keeps `user_other`'s chats as not found (404). **9 (Validate at every boundary)** is unchanged: route params are still checked after `requireUserId()`. Invariants 2 to 8 and 10 aren't touched, because nothing is paid or written.
- **Failure modes:**
  - Clerk's API is down: the proxy can't refresh an expired session, so the visitor is treated as signed out and goes to `/sign-in`, where Clerk's component shows its own error. Nothing on our side is half done.
  - The session expires while a chat is open: the 2 s status poll gets 401 from the proxy. Today the hook (`components/studio/use-message-status.ts`) treats any non-OK answer as "try again in 2 s", so it would poll 401s forever with no feedback. It changes to reload the page on a 401, and the proxy then redirects to `/sign-in?redirect_url=` that chat.
  - Someone calls a route handler or action without going through the proxy (or a future matcher misses a path): `auth.protect()` inside `requireUserId()` still refuses it, with 404 for handlers and 401 for actions.
  - Clerk's JS hasn't loaded yet: `UserButton` renders nothing, so `<ClerkLoading>` shows a same-size avatar placeholder to avoid layout shift.
- **Trade-offs:** Clerk's prebuilt components were chosen over custom forms with `useSignIn` / `useSignUp`. Custom forms would match the design pixel for pixel (one name field, Remember me, password on the first screen), but we'd own every verification, reset and error path. The request asked for Clerk's own components, and the differences are small and listed. The `UserButton` was chosen over our own menu from `SideNav`, because Clerk handles focus, keyboard and the profile screens, at the cost of the board's exact menu look.

### Layout (desktop, measured on the 1448 × 1086 images)

Page: `bg-cream`. The header is the same frame as the studio (`p-4 md:px-5.5 md:pt-5`), and its `AppHeader` sits at y 20 to 98 with no active link, no credits and no account, so only the logo, STUDIO, PRICING and the bell show. Below it is a two-column grid from y 170 to 1035 (72 px under the header, about 50 px above the page bottom), from x 60 to 1390, with a 19 px gap and equal columns: `grid-cols-[minmax(0,1fr)_minmax(0,1fr)]`.

Corner marks: the **first** column has all four marks (`CornerFrame arm="md"`), and the **second** column has only `tr` and `br`. On sign in the first column is the form (x 60 to 692) and the second is the photo (x 711 to 1390). On sign up it's the reverse: the photo is first (x 60 to 736) and the form is second (x 755 to 1390).

**Photo panel:** inset in its column (sign in: x 711 to 1378, y 195 to 1008, so 0 left, 12 right, 25 top, 27 bottom; sign up: x 73 to 721, y 194 to 1012, so 13 left, 15 right). Use `inset-x-3 inset-y-6`, `rounded-2xl` (the design is about 28 px, and 24 is the closest token), and the photo `object-cover`. The **glass card** sits near the top right of the photo (sign in: x 1111 to 1340, y 254 to 420, so about 38 px from the photo's right and 59 from its top; sign up: x 471 to 692, y 248 to 390). It's `rounded-xl`, `bg-white/55`, `backdrop-blur-md`, `border border-white/70`, with padding 30 left and 22 top. Its text is mono (`--text-lede`, proposed below), ink, left aligned, on 3 to 4 lines. Under the text is a `TealRule` 78 × 4 px, 20 px below. The copy is "Turn your products into stunning ads with AI" (sign in) and "Turn products into stunning ads" (sign up), exactly as designed.

**Form column** (sign in, from the column's left edge at 60): content starts at x 115 to 122, so about 56 px in, and is 522 px wide (x 115 to 643). From top to bottom:

| Element | Sign in | Sign up | Build |
|---|---|---|---|
| Faint circle and hairline (decorative) | circle centre (320, 520), r ≈ 285; hairline (440, 290) → (540, 200) | centre (1010, 530), r ≈ 265; hairline (1190, 265) → (1290, 180) | `AuthOrbit`: an absolutely positioned 1 px `border-line-faint` circle plus one rotated 1 px line, `aria-hidden`, behind the content. Same idea as the plan 01 hero |
| Tag | "SIGN IN", x 115 to 238, y 220 to 265 (45 tall) | "SIGN UP", y 205 to 245 (40 tall) | `Tag tone="mint"` with a new `size="lg"`: h-11, px-5, mono `text-nav`. Proposed, since the current Tag uses Chakra Petch at 32 px tall |
| Title | "Continue / with AdMuse", two lines, top y 290, line pitch ≈ 70 | "Create your / AdMuse account", top y 265 | `<h1>`, display 700, ink, proposed `--text-title` 60 / 1.15. 32 px below the tag |
| Subtitle | "Sign in to create, edit, and generate / product ads with AI.", y 443 to 495 | "Start creating polished product ads in minutes.", y 405 to 428 | `<p>`, mono, `text-ink-muted`, proposed `--text-lede` 21 / 1.35. 22 px below the title. Sign up's is one line |
| Fields | 58 tall, 22 gap, first at y 537 | 48 tall, 17 gap, first at y 458 | Clerk inputs: `max-h-none`, `rounded-xl`, `border-line`, `bg-transparent`, `pl-14` for the icon, Inter `text-body`, `placeholder:text-ink-subtle`. Labels visually hidden (`sr-only`), placeholders from localization. Icons (Mail, Lock, User from lucide) are drawn by `app/clerk.css` as a `mask-image` of the lucide SVG on `.cl-formFieldInput__emailAddress`, `__password`, `__firstName` and `__lastName`, coloured `var(--color-ink)`, 20 px, 26 px from the left. Clerk's own eye toggle stays on password fields. Sign up's first and last name share one row (Clerk's default) |
| Forgot password | right aligned under the password field (sign in, y 715) | none | Clerk's `formFieldAction` on the password step, styled as an underlined Inter `text-body` link |
| Primary button | x 115 to 643, y 763 to 822 (60 tall) | y 779 to 836 (57 tall) | `formButtonPrimary`: `h-15` (`h-14` on sign up), `rounded-full`, `bg-ink text-cream`, Inter `text-tagline`-size 20 (no uppercase), hover `bg-ink-muted` |
| Divider | "OR" centred at y 855, lines 1 px `line-faint` | y 867 | `dividerLine bg-line-faint`, `dividerText` uppercase Inter `text-body text-ink-muted` |
| Google | outline pill, x 115 to 643, y 887 to 941 (54 tall), the coloured G, "Continue with Google" | y 898 to 953 | `socialButtonsBlockButton`: `h-13.5 rounded-full border border-ink bg-transparent`, Inter `text-body` font-medium. `options.socialButtonsPlacement: "bottom"`, `socialButtonsVariant: "blockButton"` |
| Footer | "New to AdMuse?" at x 252, then a mint pill "Sign up" x 417 to 527, y 966 to 1008 (42 tall), centred | "Already have an account?" + "Sign in" pill | `footerActionText text-ink-muted text-body`. `footerActionLink`: `h-10.5 px-5 rounded-full bg-mint text-ink no-underline`. Clerk's footer background is transparent |

Clerk card chrome removed: `rootBox w-full`, `cardBox shadow-none border-0 bg-transparent rounded-none w-full`, `card p-0 shadow-none bg-transparent gap-6`, `footer bg-transparent`. Clerk's own header is hidden on the **start** step only, with `.cl-signIn-start .cl-header` and `.cl-signUp-start .cl-header` set to `display:none` in `app/clerk.css`, so later steps ("Enter your password", "Verify your email") keep their instructions.

**Provider variables** (`ClerkProvider appearance.variables`, so the UserProfile modal matches too): `colorPrimary: var(--color-ink)`, `colorForeground: var(--color-ink)`, `colorMutedForeground: var(--color-ink-muted)`, `colorBackground: var(--color-paper)`, `colorInput: transparent`, `colorInputForeground: var(--color-ink)`, `colorBorder: var(--color-line-soft)`, `colorRing: var(--color-teal)`, `colorMuted: var(--color-sand)`, `colorDanger: var(--color-ink)` (the design system has no red, and errors show ink text with a message, as in `TextField`), `fontFamily: var(--font-sans)`, `borderRadius: var(--radius-md)`. Element classes go **on each component**, never on the provider (AGENTS.md gotcha).

### Account menu

- **Sidebar** (`components/studio/chat-sidebar.tsx`): under the chat list, a `Divider` then the account row, then the barcode stays at the bottom. The row is `<UserButton showName />`: `userButtonBox` is a full-width row, flex-row-reverse so the avatar is on the left, h-14, px-2, `rounded-full`, hover `bg-mint-soft`. The avatar is 40 px. The name is Inter `text-sm` font-medium ink, truncated, with a `ChevronsUpDown` look from Clerk's trigger. It opens upwards.
- **Header** (`AppHeader` `account` slot): `<UserButton />` with the avatar at `size-11 md:size-13.5`, matching the current `AvatarButton`.
- **Popover** (both): `userButtonPopoverCard bg-paper border border-line rounded-xl shadow-raised`, `userButtonPopoverActionButton` Inter `text-sm` ink with hover `bg-mint-soft`, and the footer transparent.
- **Loading:** `<ClerkLoading>` shows an `Avatar` disc of the same size (and a name-width `bg-sand` bar in the sidebar).

### Phone and tablet (derived, since the designs are desktop)

- **Below 1024 px:** one column, photo hidden, and one `CornerFrame arm="sm"` around the form, centred, max-w 520, px 20. The title uses `text-h1` (48) and wraps freely, the subtitle `text-body` mono, fields 52 tall on both pages, and the primary button 56.
- **1024 to 1279 px:** the two-column desktop layout with the content inset scaled down (px 32), with no overflow at 1024.
- **Studio below 1280 px:** the sidebar is hidden (as before), and the header's UserButton is the account menu.

### Proposed tokens

| Token | Value | Used by |
|---|---|---|
| `--text-title` | 60px, line-height 1.15 | the auth page titles (between `h1` 48 and `hero` 82) |
| `--text-lede` | 21px, line-height 1.35 | the auth subtitles and the glass card text (mono) |

`Tag` gains `size="lg"` (h-11, px-5, mono `text-nav`), shown on `/design-system`. `AppHeader` makes `credits` optional and swaps the `user` prop for an `account?: ReactNode` slot. Without them, it renders neither, which is the signed out header.

## Cost

0 generations and 0 Cloudinary credits. Nothing in this plan calls Cloudinary.

## Steps

- [ ] 1. **Setup.** `mv .env.local .env` (not read), write `.env.example` with the six names, add `!.env.example` to `.gitignore` (its `.env*` line ignores the example today), pin `@clerk/nextjs` to `7.15.3`. (check: `git status` shows `.env.example` and no other `.env*`, `npm ls @clerk/nextjs` shows 7.15.3, `npm run dev` starts)
- [ ] 2. **Gate and real check.** `proxy.ts` with the allow list and 401 for `/api/*`; `lib/auth.ts` with `requireUserId()` → `auth.protect()`, deleting `getViewer` and `SAMPLE_USER_ID`; the sample owner mapping in `lib/data/studio.ts`; `/` → `/studio` in `next.config.ts`, deleting `app/page.tsx`; `ClerkProvider` redirect props; the poll hook reloads on 401. (check: the curl matrix in Verification, then lint and typecheck)
- [ ] 3. **`npm run check:auth`.** `scripts/check-auth.mjs` and the package script. (check: it passes on the tree, and fails on a scratch copy of a route handler with the first line removed)
- [ ] 4. **Clerk appearance.** `components/auth/appearance.ts` (provider variables, localization, and the shared `authElements(size)` for SignIn and SignUp), plus `app/clerk.css` (field icons, start-step header) imported from `globals.css`. (check: `/sign-in` renders the themed form, and every later step is readable)
- [ ] 5. **Auth pages.** Crop the two photos into `public/auth/`; `components/auth/{auth-shell,auth-photo,auth-orbit}.tsx`; the new tokens; `Tag size="lg"`; `AppHeader` optional credits and `account` slot (the design system page and studio header updated). (check: both pages match the designs at 1440 px on a first look)
- [ ] 6. **Account menu.** `components/studio/account-menu.tsx` (client: `UserButton` in `sidebar` and `header` variants with the `ClerkLoading` placeholder); sidebar bottom row; studio header. (check: signed in, the menu opens from both, Manage account opens the themed profile, and Sign out lands on `/sign-in`)
- [ ] 7. **Test user and compare loop.** Create one dev test user with the Clerk CLI (`admuse-dev+clerk_test@example.com`, a random 20-character password, code 424242). Screenshot sign in, sign up and the signed in studio at 1440, 1024 and 390, compare with the designs, list differences, fix, repeat. (check: the written difference list, and no horizontal overflow at 1024 or 390)
- [ ] 8. **Verify and close out.** Every check below, `## Result`, `## What we learned`, status `done`, index, and proposed AGENTS.md lines. (check: all ✅ with output)

## Files

- Create: `components/auth/appearance.ts`, `components/auth/auth-shell.tsx`, `components/auth/auth-photo.tsx`, `components/auth/auth-orbit.tsx`, `components/studio/account-menu.tsx`, `app/clerk.css`, `scripts/check-auth.mjs`, `public/auth/perfume.jpg`, `public/auth/headphones.jpg`, `.env.example`
- Change: `proxy.ts`, `app/layout.tsx`, `app/sign-in/[[...sign-in]]/page.tsx`, `app/sign-up/[[...sign-up]]/page.tsx`, `lib/auth.ts`, `lib/data/studio.ts`, `lib/data/sample/fixtures.ts` (export the sample owner id), `next.config.ts`, `app/globals.css` (two tokens and the `clerk.css` import), `components/ui/app-header.tsx`, `components/ui/tag.tsx`, `components/studio/studio-header.tsx`, `components/studio/chat-sidebar.tsx`, `components/studio/use-message-status.ts` (reload on 401), `app/design-system/page.tsx`, `.gitignore` (`!.env.example`), `package.json` (pin and `check:auth`), `prompts/README.md`, `AGENTS.md` (at close-out, with approval)
- Delete: `app/page.tsx`
- Move: `.env.local` → `.env` (not committed)

## Acceptance criteria

- WHEN a signed out visitor opens any page other than `/sign-in`, `/sign-up` or `/pricing` (and `/design-system` in development), THE APP SHALL redirect to `/sign-in` with a `redirect_url` back to that page.
- WHEN a signed out request reaches `/api/*`, THE APP SHALL return 401 JSON.
- WHEN a visitor signs in with email and password or with Google, THE APP SHALL return them to `redirect_url`, or `/studio` when there is none.
- WHEN a signed in user opens `/sign-in` or `/sign-up`, THE APP SHALL send them to `/studio`.
- WHEN any route handler or `"use server"` export lacks `await requireUserId()` as its first statement, `npm run check:auth` SHALL fail.
- WHEN a signed in user opens the sidebar's account row or the header avatar, THE APP SHALL show Manage account and Sign out, and Sign out SHALL land on `/sign-in`.
- WHEN a signed in user opens `/studio/chat_other` (a `user_other` chat), THE APP SHALL show the not-found state, as for a missing chat.
- THE sign in and sign up pages SHALL match their designs at 1440 px, except for the differences listed in Decisions, and SHALL not overflow at 1024 or 390 px.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`, `npm run check:auth` (and its deliberate failure on a scratch copy).
- **Curl matrix, signed out**, against `npm run dev`: `/` 307 → `/studio`; `/studio` and `/studio/chat_headphone` 307 to `/sign-in?redirect_url=…`; `/api/messages/msg_x` and `/api/assets/a_x/download?format=1:1` 401; `/pricing` 404 and **not** redirected (proves the allow list); `/sign-in` and `/sign-up` 200; `/design-system` 200 in dev.
- **Principle check (defence in depth):** with the proxy's gate temporarily bypassed for `/api/messages` (a local edit, reverted and never committed), a signed out `curl` to `/api/messages/msg_x` still gets 404 from `requireUserId()`, not data.
- **Browser (Playwright):** sign in as the test user, starting from `/studio/chat_headphone` signed out, and land back on that chat. Header avatar menu → Manage account opens the themed profile modal. Sidebar row menu → Sign out → `/sign-in`. A signed in visit to `/sign-in` goes to `/studio`. `/studio/chat_other` shows not found.
- **Screenshots** of `/sign-in`, `/sign-up` and `/studio` at 1440 × 1086, 1024 and 390, beside the designs, with the written difference list.
- **Clerk:** the test user is listed with `npx -y clerk@latest users list`.
- **Google:** manual, by the user (OAuth consent can't be automated). See Test it yourself at close-out.

## Risks and open questions

- **Clerk class hooks.** Hiding the start-step header and drawing field icons rely on Clerk's `cl-` classes (`cl-signIn-start`, `cl-formFieldInput__emailAddress`). They're stable public hooks, but a Clerk upgrade could rename them. The compare loop catches it.
- **Password minimum is 15 characters** on this instance (stricter than Clerk's usual 8). It's kept as is. Say if you want it lower.
- **Email codes are also offered for sign in** ("Use another method"). They're kept, because they come free with the instance.
- **The Clerk app is named "Muse"**, so verification emails say "Muse". Renaming it to AdMuse is a dashboard change for you (or I do it if the CLI supports it, with your OK).
- **Bot protection** can block automated sign up, so the browser checks sign in with a CLI-created test user. Sign up is checked by screenshot and by you.
- **The Clerk MCP needs re-authentication** (`/mcp`). Not blocking, because the CLI is signed in.

## Result

## What we learned
