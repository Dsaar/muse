# 11 · Pricing page

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Build the pricing page from the attached design using our design system components. Show the Free plan with 10 generations a month and 2 variations, Pro at $19 a month with 200 generations, 4 variations, HD downloads and full chat history, and Team at $49 a month for up to 5 people sharing 600 generations with everything in Pro. Keep the plan details in one place so billing can use them later, make it work on phones, and don't connect payments yet."

One image was attached, 1448 × 1086 px: the header with Pricing active, an intro column on the left (tag, title, subtitle, a cut-out perfume photo in a corner frame), two plan cards (Free and Pro) on the right, and a footer strip. A fresh session without the image builds from the Design section below. Every value there was measured on the image.

## Goal

Anyone, signed in or not, can open `/pricing` and compare Free, Pro and Team: price, monthly generations, variations per prompt, and what each plan adds. Signed in, the header shows their credits, the team switcher and the account menu, as it does in the studio. Free's button takes a visitor to sign up, or to the studio if they're signed in. Pro's and Team's buttons are visibly not available yet. Every number on the page comes from one catalog in `lib/plans.ts`, the same one the credit counter reads, so the billing plan can create Clerk plans from it and the page can never disagree with what the app enforces.

## Out of scope

- Payments, Clerk Billing, `<PricingTable />`, checkout, `has()`, webhooks. They come with the billing plan.
- Marking the visitor's current plan. Today every workspace runs on the placeholder plan (`getUsage` hard codes `pro`), so a "Current plan" badge would be false.
- Turning on 4 variations, HD downloads, full history or the Team pool. The page describes the plans, and enforcing them is billing's job.
- A home page or marketing site. `/` still redirects to `/studio`.

## Decisions

- **Your numbers beat the mockup.** Pro is 200 generations a month, not the mockup's 1,000, because AGENTS.md (Cost safety) and `lib/plans.ts` already say 200.
- **No lines the app can't back up** (AGENTS.md, Voice). The mockup's "Priority generation" (no queue priority exists), "Basic AI editing" vs "Advanced AI editing & transforms" (every plan gets the same Edit, Background and Remove) and "Chat history (limited)" (no limit is defined yet) are dropped. Each card shows only lines built from the catalog (see Design → Copy).
- **Team is a third plan in the catalog**, key `team`: $49 a month, 600 generations a month shared by the team's workspace, 4 variations, up to 5 people, and every Pro feature. It belongs to an organization, not a person, so the billing plan makes it a Clerk organization plan (`org:team`). Five people matches the 5 seats a team that plan 09 already set in Clerk.
- **One catalog, `lib/plans.ts`.** It holds each plan's key, name, monthly price in USD, who pays (`user` or `organization`), generations, variations, seats, Pro features (`four_variations`, `hd_download`, `full_history`, the names AGENTS.md already uses) and the one sentence blurb. `planLimits` goes away. `getUsage` reads `plans[plan]`, so the counter and the page share one source. `lib/entitlements.ts` stays the only code that will map Clerk's `has()` onto these keys.
- **Photo cropped from the design** (your choice). It's saved as `public/pricing/perfume.png` and marked `// placeholder: cropped from design` in code. It's local, so `next.config.ts` needs no remote host.
- **Layout: intro on the left, three cards** (your choice). From 1280 px it's the design's columns with three narrower cards. From 1024 to 1279 px the intro sits above the cards, which stay three across. Below 1024 px it's one column (see Design → Phones and tablets).
- **Buttons before payments** (your choice). Free's "Get started" links to `/sign-up` when signed out and to `/studio` when signed in. "Upgrade to Pro" (yellow, the page's one main action) and "Start a team" are disabled buttons (`aria-disabled`, not links). Under each is the line "Payments open soon." in mono `ink-subtle`. Nothing looks like it charges.
- **The header follows the session.** Signed out, it's `AppHeader active="pricing"` with no credits or account (as on sign in). Signed in, it's the studio header with `active="pricing"`: credits, the team switcher and the account menu. Switching team still lands on `/studio`, as AGENTS.md says.
- **No new dependency.** The crop uses `sharp`, which Next already installs, from a throwaway script in the scratchpad. The script isn't committed.

## Context

- Files read: `AGENTS.md`, `lib/plans.ts`, `lib/entitlements.ts`, `lib/data/studio.ts` (`getUsage`), `lib/auth.ts`, `proxy.ts` (`/pricing` is already public), `next.config.ts`, `components/ui/{app-header,button,tag,panel,corner-frame,glow-streak,barcode,divider,teal-rule}.tsx`, `components/studio/studio-header.tsx`, `components/auth/{auth-shell,auth-photo}.tsx`, `app/studio/layout.tsx`, `app/globals.css`, `scripts/check-auth.mjs` (it checks route handlers and actions, and this plan adds neither), `prompts/01`, `03`, `09`.
- Docs: `node_modules/next/dist/docs/app/api-reference/config/next-config-js/cacheComponents.md` (session reads stay inside `<Suspense>`).
- Skills loaded: `clerk-billing` (organization plans use the `org:` prefix, `has({ plan: 'org:team' })`, plans live in Clerk and are made in the User or Organization tab, so `payer` belongs in the catalog).
- Builds on plan 01 (primitives and tokens), plan 03 (the public `/pricing` path, the signed out header) and plan 09 (5 seats a team, a workspace's own credit pool, the team switcher).

## Design

- **Principle:** one source of truth for plan facts. The page, the credit counter and later billing read the same catalog, so a price or limit changes in one line.
- **Data:** no tables, columns or migration. Code only:

  ```ts
  // lib/plans.ts
  export type PlanFeature = "four_variations" | "hd_download" | "full_history";
  export type Plan = {
    key: "free" | "pro" | "team";
    name: string;               // "Free", "Pro", "Team"
    priceUsd: number;           // per month: 0, 19, 49
    payer: "user" | "organization";
    monthlyGenerations: number; // 10, 200, 600 (per workspace, UTC month)
    maxVariations: number;      // 2, 4, 4
    seats: number;              // 1, 1, 5
    features: readonly PlanFeature[]; // [], all three, all three
    blurb: string;
  };
  export const plans = { free: {…}, pro: {…}, team: {…} } as const satisfies Record<…, Plan>;
  export const planOrder = ["free", "pro", "team"] as const;
  export type PlanName = keyof typeof plans;
  ```

  `GENERATE_VARIATIONS` and `actionCost` stay as they are.
- **Flow:** `GET /pricing` → the page shell (intro, cards, footer) prerenders statically. Two small server components inside `<Suspense>` read `auth()` (not `auth.protect()`, because the page is public): `PricingHeader` (signed in → `<StudioHeader active="pricing" />`, else the plain header) and `FreePlanAction` (the Free button's href). Their fallbacks are `HeaderSkeleton` and a "Get started" link to `/sign-up`. No [transaction], no [network call] beyond Clerk's session read and `getUsage` (already in the studio header, which degrades to no credits pill on error).
- **Invariants:** none of the 10 is touched, because nothing writes. Invariant 9 doesn't apply, because there's no input. Ownership: the signed in header reads usage by the session's workspace exactly as the studio does.
- **Failure modes:** Clerk down → the Suspense boundaries show their fallbacks (signed out header, sign up link), and the plans still show. Usage read fails → the header drops the credits pill (existing behavior).
- **Trade-offs:** a hand-built page over Clerk's `<PricingTable />`. `<PricingTable />` needs Billing on and plans in Clerk (both out of scope), and can't match the design. The billing plan can still open Clerk's checkout from these buttons with `<CheckoutButton planId>`. The rejected option was putting the plan copy in the page: then the billing plan would need a second list to create the Clerk plans from.

### Desktop (1440 × 1086, the design)

Positions are design pixels. Mapping: 4 px = 1 Tailwind step.

| Element | Measured | Build |
|---|---|---|
| Page | cream `#fef9f4` | body `cream`. Frame `flex min-h-dvh flex-col gap-4 p-4 md:px-5.5 md:pb-5 md:pt-5` (the studio's paddings) |
| Header | y 16–100, Pricing pill active | existing `AppHeader` / `StudioHeader` with `active="pricing"` |
| Main frame | corner marks at x 58 and 1388, y 175 and 958, arm ~30 px | `CornerFrame` (arm `md`) around `main`, `lg:mx-9.5 lg:mt-14` (as the auth pages) |
| Grid | intro x 58–498, cards 498–900 and 926–1387, gap 26 | `xl:grid-cols-[minmax(0,400fr)_repeat(3,minmax(0,300fr))] gap-5 xl:gap-5`. Three cards in the space of the design's two, so each is about 285 px at 1440 (see Risks) |
| PRICING tag | x 79–231, y 207–247 (h 40), mint-wash `#e7eee5`, mono 18, arrow after | `Tag tone="wash" iconEnd={ArrowRight}` (new prop, below). The end icon is an outline, never filled |
| Title | "CHOOSE / YOUR PLAN", caps ~62 px, x 80, y 290–435 | `h1 font-display font-bold uppercase text-h1 xl:text-hero`, two `block` spans |
| Subtitle | Inter ~20 px, 3 lines, x 93, y 465–540 | `font-sans text-body xl:text-lede text-ink-muted max-w-72`, text: "Generate, edit, and create high-impact product ads with AI." |
| Photo | bottle 30–485 × 585–1000, cut out on cream, inner corner frame 76–455 × 650–958 (arm `sm`), teal streak 300–440 × 500–650 | `CornerFrame arm="sm"` with `next/image` of `public/pricing/perfume.png`, `mix-blend-multiply` so the crop's cream edge disappears into the page. `GlowStreak` top right of it. Shown from 1280 px only |
| Card | 402 × 669 in design, radius ~24, border `#a09ea1`, fill `#fff9f4` | `PlanCard` (new, `components/pricing/plan-card.tsx`): `rounded-2xl border border-line-soft bg-paper shadow-panel flex flex-col p-6 xl:px-6 xl:pt-11 xl:pb-10` |
| Pro glow | soft teal wash in the card's top right corner | absolutely placed `GlowStreak` with `className="-right-6 top-8 h-16 w-48 opacity-70"`, card `overflow-hidden isolate`. Pro only |
| Plan tag | FREE `#e5ede4`, PRO `#c5f0e6`, h 44, Chakra Petch bold ~22 px | `Tag size="xl"` (new size: `h-11 px-5 font-display font-bold text-h2`). Free and Team `tone="wash"`, Pro `tone="mint"` |
| Price | "$0" Chakra Petch bold, caps ~60 px; "/ month" Inter ~21 px | `font-display font-bold text-h1 xl:text-hero` + `font-sans text-body xl:text-plan` (new token, below) `ml-2` |
| Blurb | Inter ~21 px, 2 lines | `text-body xl:text-plan`, mt 7 |
| Divider | y 526, `#eceae6`, inset 30 px from the card edge | `Divider tone="soft"` (new prop, below), `mt-6 mb-6` |
| Features | check 24 px, Inter ~21 px, rows ~44 px apart; the number is bold | `ul` with `Check` (lucide, stroke 2.25, size 6), `gap-4`, `text-body xl:text-plan`, number in `font-semibold` |
| Button | x 528–872, h 58, pill, Inter semibold 22 px, sentence case; Free outlined, Pro yellow with → at the end | `Button`/`ButtonLink` new size `xl`: `h-14.5 px-8 font-sans text-plan font-semibold normal-case`, full width, `mt-auto`. Free `variant="secondary"` with `border-ink`, Pro `variant="action" iconEnd={ArrowRight}`, Team `variant="secondary"` |
| Soon line | (not in the design) | `font-mono text-code text-ink-subtle text-center mt-3`: "Payments open soon." |
| Footer | barcode x 58–226 at y 1010–1030; "ADMUSE / PRICING" mono, `ink-subtle`, three 10 px squares `line-soft`, right aligned at y 1022; a border that wraps the page bottom | `footer` with `Barcode` (horizontal, `h-5 w-42`), the breadcrumb and three `size-2.5 rounded-xs bg-line-soft` squares. The outer page border is left out (see Differences) |

### Copy (built from the catalog)

| | Free | Pro | Team |
|---|---|---|---|
| Tag | FREE | PRO | TEAM |
| Price | $0 / month | $19 / month | $49 / month |
| Blurb | Try AdMuse and create stunning ads. | Unlock the full power of AdMuse for creators and businesses. | One shared pool for up to 5 people who make ads together. |
| Lines | **10** generations / month · **2** variations per prompt · Edit, background and remove · Exports in 1:1, 4:5 and 16:9 | **200** generations / month · **4** variations per prompt · HD downloads · Full chat history | Everything in Pro · **600** generations / month, shared · Up to **5** people |
| Button | Get started | Upgrade to Pro → (disabled) | Start a team (disabled) |

Lines come from a small function in `components/pricing/plan-lines.ts` that reads `monthlyGenerations`, `maxVariations`, `seats` and `features`. The Team card says "Everything in Pro" because its features equal Pro's, a fact the function checks, not a hard-coded string per key. "Exports in 1:1, 4:5 and 16:9" is on every plan (plan 10) and is listed once on Free, because the paid plans say what they add.

### Phones and tablets (derived, the design is desktop only)

- **Below 1024 px:** one column, `max-w-130 mx-auto`. Order: tag, title (`text-h1`), subtitle, then the cards stacked Free, Pro, Team, then the footer. The photo is hidden, as on the auth pages, so the prices come first. Cards use `p-6`, body text 16 px, the price `text-h1`. Buttons stay full width at `h-14.5`. The main frame's corner marks stay.
- **1024 to 1279 px:** the intro goes across the top (tag, title and subtitle in a row, photo hidden), and the three cards sit in a row below with `minmax(0,1fr)` columns.
- **390 px:** the header is the existing phone header. Nothing may overflow at 390, 768, 1024 or 1280.

### Primitive changes (variants through props, AGENTS.md: Component variants)

- `Button` / `ButtonLink`: the type classes (`font-display font-medium uppercase`) move out of the shared base into each size, so the new `xl` size can be `font-sans normal-case` with no className fighting another. A new `iconEnd` prop puts an icon after the label. Every existing size keeps exactly the classes it has today.
- `Tag`: a new size `xl` (plan tags) and an `iconEnd` prop.
- `Divider`: a `tone?: "faint" | "soft"` prop (`soft` = `bg-sand`), because passing `bg-sand` as a className would fight the built-in `bg-line-faint`.
- `StudioHeader`: an `active` prop, default `"studio"`.
- Proposed token: `--text-plan: 19px; --text-plan--line-height: 1.4;` for card copy and the big button. The design's 21 px doesn't fit three cards at 1440 (each is ~285 px, not 402).

### Differences from the design, on purpose

- Three cards, not two, so cards are narrower and card copy is 19 px, not 21 px.
- Pro shows 200 generations (your number), and the made-up feature lines are gone (Decisions).
- The "Payments open soon." line, and disabled paid buttons.
- The outer page border that wraps the bottom of the design is left out, because no other page has it and it reads as the mockup's frame. Say if you want it.

## Cost

0 generations. Viewing the page reads usage (already done by the studio header) and costs nothing. Tests spend 0.

## Steps

- [x] 1. **Catalog.** Rewrite `lib/plans.ts` with `plans`, `planOrder` and the types above, and remove `planLimits`. `getUsage` reads `plans[plan]`. Update the comments in `lib/entitlements.ts` to name the three keys and `org:team`. (check: `npm run typecheck`, and the studio header still shows 200 credits left for a fresh workspace)
- [x] 2. **Primitives.** Button `xl` and `iconEnd` (type classes moved per size), Tag `xl` and `iconEnd`, Divider `tone`, `--text-plan` token, StudioHeader `active`. Add a "Pricing pieces (plan 11)" panel to `/design-system` showing the new sizes and the three plan cards. (check: `/design-system` at 1440, with every existing button identical to before by screenshot comparison)
- [x] 3. **Photo.** Crop the bottle (x 28–488, y 580–1004) from the design with a scratchpad `sharp` script. Paint the four corner marks and the teal streak out with the sampled page color, and save `public/pricing/perfume.png`. (check: open the file, no marks or streak in it)
- [x] 4. **Page.** `app/pricing/page.tsx` (metadata "Pricing · AdMuse"), `components/pricing/{pricing-header,plan-card,plan-lines,free-plan-action,pricing-footer}.tsx`. (check: `npm run build` lists `/pricing` as partially prerendered, and signed out `curl -sI localhost:3000/pricing` is 200 with no redirect)
- [x] 5. **Screenshots.** Playwright at 1440, 1280, 1024, 768 and 390, signed out and signed in (sign in token, plan 09). Compare with the design, list the differences, fix, repeat. (check: no horizontal overflow at any width, `document.documentElement.scrollWidth === innerWidth`)
- [x] 6. **Checks.** lint, typecheck, build, `check:auth`.

## Files

- Create: `app/pricing/page.tsx`, `components/pricing/pricing-header.tsx`, `components/pricing/plan-card.tsx`, `components/pricing/plan-lines.ts`, `components/pricing/free-plan-action.tsx`, `components/pricing/pricing-footer.tsx`, `public/pricing/perfume.png`
- Change: `lib/plans.ts`, `lib/entitlements.ts` (comments), `lib/data/studio.ts` (`getUsage`), `components/ui/button.tsx`, `components/ui/tag.tsx`, `components/ui/divider.tsx`, `components/studio/studio-header.tsx`, `app/globals.css` (`--text-plan`), `app/design-system/page.tsx`, `prompts/README.md`

## Acceptance criteria

- WHEN a signed out visitor opens `/pricing` THE APP SHALL show the page with status 200, the header without credits or account, and "Get started" linking to `/sign-up`.
- WHEN a signed in user opens `/pricing` THE APP SHALL show their open workspace's credits, the team switcher, the account menu, Pricing active, and "Get started" linking to `/studio`.
- WHEN a number changes in `lib/plans.ts` THE APP SHALL show it on the page and use it in the credit counter, with no other edit.
- WHEN someone presses "Upgrade to Pro" or "Start a team" THE APP SHALL do nothing, and both read as unavailable to sight and to screen readers.
- WHEN the page is 390 px wide THE APP SHALL show one column with no horizontal scroll, and the prices before any photo.

## Verification

- `npm run lint`, `npm run typecheck`, `npm run build`, `npm run check:auth`.
- `curl -s -o /dev/null -w "%{http_code} %{redirect_url}" localhost:3000/pricing` signed out → `200` with no redirect.
- Screenshots at 1440 and 390, signed out and signed in, beside the design, plus overflow checks at 1024 and 768.
- **The principle:** change Pro's `monthlyGenerations` in `lib/plans.ts` to 201 locally, then see the Pro card say 201 and a fresh workspace's header say 201 credits left. Revert it.

## Risks and open questions

- **Card width.** Three cards in the design's space are ~285 px at 1440 and ~255 px at 1280. Long lines ("Exports in 1:1, 4:5 and 16:9") wrap to two lines. If 1280 looks cramped, the intro column narrows before the cards do.
- **Crop quality.** The photo comes from a 1448 px mockup, so it's about 460 px wide, which is soft on a 2× screen. It's a placeholder until you supply a real photo.
- **Team price shape.** $49 a month flat for up to 5 people, not per seat, as asked. Clerk's organization plans work this way (a seat cap, a flat price).

## Result

`/pricing` is live for everyone. It shows Free ($0, 10 generations, 2 variations), Pro ($19, 200, 4, HD downloads, full chat history) and Team ($49, everything in Pro, 600 shared, up to 5 people), every number read from `lib/plans.ts`. Signed out, the header is the plain one and Get started goes to `/sign-up`. Signed in, it's the studio header with Pricing active (the test account showed 200 credits) and Get started goes to `/studio`. Upgrade to Pro and Start a team are `aria-disabled`, described by "Payments open soon." 0 generations spent.

Verified: lint, typecheck, build (`/pricing` is ◐ partial prerender), `check:auth` (10 entry points, unchanged). Signed out `curl` is 200 with no redirect. No horizontal overflow at 390, 768, 1024, 1280, 1439, 1440 and 1600, signed out, and at 1440 and 390 signed in. The 32 existing Button variant, size and align combinations give the same class set as before (compared against `HEAD` with a script). Principle: Pro set to 201 made the Pro card say "201 generations / month" and the signed in header say 201 credits, then reverted.

How it differed from the plan, and why:

- **The side by side layout starts at 1440 px, not 1280.** At 1280 "YOUR PLAN" wrapped to three lines and "$49 / month" broke, because each card was only ~262 px wide. A `--breakpoint-wide: 90rem` token (the design's width) adds the `wide:` variant. From 1024 to 1439 px the intro sits above three roomy cards.
- **The title is `text-hero-sm` (56 px), not `text-hero`.** "CHOOSE" measures 235 px wide on the design, and that matches 56 px of Chakra Petch. 82 px wrapped "YOUR PLAN".
- **Feature lines are 16 px below 1536 px and 19 px from there.** At 19 px "200 generations / month" wrapped, with "/" ending the line. The blurbs and buttons stay at 19 px from 1440 px.
- **The blurb holds 3 lines at 1024 px and from 1440 px, and 2 lines between**, so each card's divider and list start level.
- **A new `outline` Button variant** (an ink border 1.5 px) for Get started and Start a team. Passing `border-ink` to `secondary` would have fought its `border-line-soft`.
- **The arrow on Upgrade to Pro sits after the label, not pinned to the right edge.** Pinned, it covered the label on cards narrower than ~250 px.
- **Button labels (`cta`) and `featuredPlan` moved into the catalog**, so the page has no plan key literals.
- **Free has a note too, "No card needed."**, so all three buttons line up.
- **Files:** `free-plan-action.tsx` became `plan-actions.tsx` (Free's live and fallback buttons, and the paid one), plus `pricing-photo.tsx`, `app/design-system/_parts/pricing-states.tsx`, and a line in `extra-tokens.tsx`.
- **The photo's cream is mapped to white** in the crop. Multiply over the page cream left a darker rectangle until then.

The one short prompt that would have produced this in one pass: "Build /pricing from the design with Free, Pro and Team from one catalog in lib/plans.ts. Put the intro beside the cards only from 1440 px and above them below that. Free links to sign up or the studio, and paid buttons are disabled with a note until payments."

## What we learned

One catalog that both the credit counter and the page read means the price list can't drift from what the app enforces. A one line edit proved it end to end. And a three column layout drawn for 1440 px needs its own breakpoint at 1440: Tailwind's `xl` (1280) is the wrong place to switch, because content that fits the design's width is exactly what doesn't fit 160 px narrower.
