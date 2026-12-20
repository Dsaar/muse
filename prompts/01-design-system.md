# 01 · Design system

Status: done

<!-- review → approved → done, or dropped. Only the user approves. -->

**Request:** "Build the design system exactly as shown in the attached image. Turn every color, font, size, radius and glow into theme tokens, and every element into a reusable component with its states. Then add a page that shows them all, in development only, so we can compare it with the image on desktop and phone."

The attached image is 1448 × 1086 px, a desktop board titled "DESIGN SYSTEM, the visual language of AdMuse". A fresh session without the image builds from the Design section below. Every value there was measured or sampled from the image.

## Goal

AdMuse gets one visual language. Tokens live in `app/globals.css` (`@theme`), the components in `components/ui/` cover every element on the board with hover, focus, active, disabled and selected states, and a page at `/design-system` (development only) lays them out like the board at 1440 px and stacks them sensibly at 390 px.

## Out of scope

- Real data in the header. The credits pill, bell and avatar take props, and the showcase passes sample values labelled as samples. They get wired up when Clerk and entitlements land.
- The Clerk theme (`appearance` on `ClerkProvider`). That comes with auth, pointing at these tokens.
- Dark mode. The design has none, so the starter's dark mode block goes.
- Real menus behind the avatar chevron and the bell. They're shown as buttons with states only.

## Decisions

- **Display face: Chakra Petch** (700 for headings, 500 or 600 for uppercase button and pill labels), because the user chose to match the rendered image over the card's "Space Grotesk" label. The Typography card's copy says "Chakra Petch (Display)".
- **Body face: Inter** (400, 500, 600), as the card says and the image shows.
- **Mono face: Share Tech Mono** for the tracked uppercase text: the tagline, the header nav, the credits pill, the hero's side list and the hex codes. It's the closest Google mono to the squared, even-width letters in the image. This is my default, and easy to swap since it's one `next/font` call and one token.
- **Photos are cropped from the design image** (user's choice), saved under `public/design-system/` and marked as placeholders in code and here. They're local, so `next.config.ts` needs no remote host.
- **Icons: `lucide-react`**, pinned exactly at 1.94.0 (user approved the dependency). Stroke 1.75 to match the board.
- **Logo: an SVG redrawn from the image** (user's choice), in a `Logo` component, so a real file can replace it in one place.
- **Palette hexes come from the board's printed labels**, not the sampled pixels. The image renders mint, teal and yellow slightly more saturated (sampled `#B6EDD5`, `#63CBBA`, `#FEC94E`), but the printed values are the declared intent. Tints that aren't printed (borders, the grey FREE pill, the ghost button, the credits pill) were sampled and became new tokens.
- **Dev only: `notFound()` when `process.env.NODE_ENV !== "development"`** on the first line of the page. `NODE_ENV` is inlined at build, so production serves a 404 and the page tree is dead code. I rejected the `pageExtensions` trick (`page.dev.tsx`) because it renames every page in the app.
- **No `requireUserId()` on `/design-system` for now.** Auth doesn't exist yet, and the page holds no user data. When `proxy.ts` lands it must either allow `/design-system` in development or the page gains `requireUserId()`. This is noted for the auth plan.
- **Panel gutters are 20 px** (measured 20 to 22). The spacing scale tokens stay 8, 16, 24, 32 and 48 as the board states. Component internals sit on that scale wherever the measurements allow.
- **The starter home page is replaced** by a small token-based AdMuse placeholder, because it uses raw zinc colors and the removed `--background` and `--foreground` variables. It would break the "no raw colors" rule and the build.
- **No `clsx`, `tailwind-merge` or `cva`.** A five-line `cn()` joins class names, and variants are plain objects, so nothing else needs approving.
- **Add the `typecheck` script** (`tsc --noEmit`), as AGENTS.md asks.

## Context

- Read: `package.json` (Next 16.5.3, React 19.3.1, Tailwind 4.3.3 through `@tailwindcss/turbopack`), `next.config.ts` (cacheComponents on), `app/layout.tsx`, `app/globals.css`, `app/page.tsx`, `prompts/TEMPLATE.md`.
- Docs: `node_modules/next/dist/docs/app/getting-started/fonts.md`, `…/images.md`, `…/config/next-config-js/pageExtensions.md`. Font availability is checked in `next/dist/compiled/@next/font/dist/google/font-data.json`: Chakra Petch 300 to 700, Inter variable, and Share Tech Mono 400 are all present.
- No earlier plans. This is the first.

## Design

- **Principle:** one source of truth for look. Every visual value is a token in `@theme`, components only use token utilities, and a showcase page proves the two match the design.
- **Data:** none. No tables, no migration.
- **Flow:** `GET /design-system`. The page checks `NODE_ENV`, then calls `notFound()` outside development. It is a static server component, with the password eye toggle and the ratio chips as small client islands. No network calls, no transactions.
- **Invariants:** none of the ten are touched, since no user data, credits, jobs or Cloudinary are involved. The "UI" ownership rule (tokens in `globals.css`, primitives in `components/ui/`, no raw colors, fonts or radii elsewhere) is what this plan establishes.
- **Failure modes:** a font download fails at build, so `next build` fails loudly, and a retry fixes it. A production deploy without the guard can't happen, because the guard is in the page itself and Verification checks the 404.
- **Trade-offs:** Tailwind `@theme` tokens with utility classes, over CSS modules or a CSS-in-JS theme object. It's the stack already installed, AGENTS.md names `@theme` as the token home, and opacity modifiers (`bg-ink/10`) work on the tokens with no extra code.

### Tokens (`app/globals.css`, `@theme`)

Colors (printed on the board):

| Token | Value | Used for |
|---|---|---|
| `--color-cream` | `#FAF6ED` | page background |
| `--color-ink` | `#0B0F1A` | text, primary button, active top nav, corner marks |
| `--color-mint` | `#CDEFE4` | PRO pill, selected ratio chip, card icon tile, spacing blocks |
| `--color-teal` | `#6ECFC0` | logo, checkbox, AI dot, focus ring, glow, rule |
| `--color-yellow` | `#FFD45C` | Action button, active side nav, the one main action |

Proposed tokens (sampled, not printed):

| Token | Value | Sampled from |
|---|---|---|
| `--color-paper` | `#FCF8F1` | panel fill, a touch lighter than cream (`#FBF5ED` vs `#FAF4EB`) |
| `--color-sand` | `#F0EEE6` | FREE pill |
| `--color-mint-soft` | `#DDF2E8` | Ghost button (`#DAEFE1`) |
| `--color-mint-wash` | `#E8F1E8` | credits pill (`#EAEFE5`) |
| `--color-ink-muted` | `#3A3D45` | hex codes, secondary text (`#38393A`) |
| `--color-ink-subtle` | `#6B6F78` | captions like "48 / Bold", placeholders |
| `--color-line` | `#5F646C` | panel and header border (darkest pixel `#616366`) |
| `--color-line-soft` | `#9EA1A6` | outline buttons, pills, nav items (`#929498` to `#9EA1A4`) |
| `--color-line-faint` | `#C9CAC8` | inputs, dividers, icon buttons (`#BDBDB8` to `#CBCDCB`) |
| `--color-teal-deep` | `#1FB5A3` | centre of the teal rule, check mark on hover |

Fonts: `--font-display` (Chakra Petch), `--font-sans` (Inter, the body default), `--font-mono` (Share Tech Mono). Each points at a `next/font` CSS variable set on `<html>`.

Type scale (`--text-*` with paired `--line-height` and, where set, `--font-weight` and `--letter-spacing`):

| Token | Size / line height | Face, weight | Where |
|---|---|---|---|
| `--text-hero` | 88 / 0.9 | display 700 | "DESIGN SYSTEM" (56 px on phone) |
| `--text-specimen` | 136 / 1 | display 700 | "Aa" |
| `--text-h1` | 48 / 1.05 | display 700 | H1 sample |
| `--text-h2` | 24 / 1.15 | display 600 to 700 | H2 sample and panel titles |
| `--text-body` | 16 / 1.5 | sans 400 | body |
| `--text-label` | 15 / 1 | display 500, tracking 0.02em, uppercase | buttons, pills |
| `--text-nav` | 18 / 1 | mono 400, tracking 0.06em, uppercase | header nav, side list, credits |
| `--text-tagline` | 20 / 1 | mono 400, tracking 0.32em, uppercase | "THE VISUAL LANGUAGE OF ADMUSE" |
| `--text-sm` | 14 / 1.4 | sans 500 | side nav items, input text |
| `--text-xs` | 12 / 1.35 | sans 400 | captions, card description |

Radii: `--radius-sm` 6 px (checkbox), `--radius-md` 10 px (icon buttons), `--radius-lg` 14 px (inputs, inner card, icon tile, image tiles), `--radius-xl` 16 px (panels), `--radius-2xl` 24 px (header, hero image), plus Tailwind's `rounded-full` for buttons, pills, nav items and avatars.

Spacing: `--spacing` stays 4 px (Tailwind's base), so `p-2`, `p-4`, `p-6`, `p-8` and `p-12` are exactly 8, 16, 24, 32 and 48. The Spacing card renders these five.

Shadows and glow:

- `--shadow-panel`: `inset 0 1px 0 rgb(255 255 255 / 0.7)`. This is the faint white inner highlight sampled just inside every border (`#FFFBF4`).
- `--shadow-raised`: `0 1px 2px rgb(11 15 26 / 0.08), inset 0 1px 0 rgb(255 255 255 / 0.8)`. Icon buttons.
- `--shadow-focus`: `0 0 0 3px rgb(110 207 192 / 0.45)`. The teal focus ring on every interactive element.
- `--shadow-glow`: `0 0 32px 8px rgb(110 207 192 / 0.45)`. The teal halo.
- `--blur-glow`: 18 px. The blur on the hero's teal streaks.
- `--animate-spin` stays Tailwind's default, for the loading button.

### Components (`components/ui/`)

Each one takes `className`, forwards native props, and uses only token utilities. States are hover, active (pressed), focus-visible (teal ring), disabled (50% opacity, no pointer) and, where it applies, selected or checked.

| Component | Variants and states | Measured |
|---|---|---|
| `Button` | `primary` (ink fill, cream text), `action` (yellow fill, ink text, for the one main action), `secondary` (transparent, `line-soft` border), `ghost` (`mint-soft` fill). Optional leading icon. `loading` swaps the icon for a spinner and disables the button. `asChild` isn't needed, so a separate `ButtonLink` wraps `next/link` | h 38, min w 158, px 20, gap 12, icon 18, `text-label`, `rounded-full` |
| `IconButton` | one style. Required `aria-label`. Hover goes to `bg-paper` with an ink border, pressed drops the shadow | 46 × 40, `radius-md`, `line-faint` border, `shadow-raised`, icon 20 |
| `Tag` | tones `mint` (PRO), `sand` (FREE), `outline` (NEW, GENERATED). Optional `icon`, or `dot` (teal 12 px dot, for AI ENHANCED). Static, not interactive | h 32, px 16, gap 8, `text-label` at 14 px |
| `ChoiceChips` (client) | a radio group of chips. Selected is `mint` fill with no border, the rest are outline. Arrow keys move between chips | chip h 30, w 76, `text-label` at 14 px |
| `TextField` | leading icon, placeholder in `ink-subtle`, focus gives an ink border and the focus ring, `invalid` gives an ink border and a message below, disabled | h 38, `radius-lg`, `line-faint` border, px 16, icon 18, gap 12 |
| `PasswordField` (client) | a `TextField` with a trailing eye toggle that switches between `type="password"` and `"text"`. The toggle has `aria-pressed` and a label | same |
| `Checkbox` | native input, unchecked outline, checked teal fill with a cream check, focus ring, disabled | 22 px box, `radius-sm`, label `text-sm` 16 px gap |
| `Panel` | the titled section box: title, optional muted suffix ("(8PT SYSTEM)"), children | `radius-xl`, 1 px `line` border, `bg-paper`, `shadow-panel`, p 24 to 28 |
| `ActionCard` | a link card: icon tile, title, description, arrow circle. Hover lifts the border to ink and the arrow nudges 2 px | 292 × 108, `radius-lg`, tile 56 `mint`, arrow 32 circle |
| `ImageTile` | rounded `next/image` with fixed aspect and `object-cover` | 131 × 136, `radius-lg` |
| `SideNav` and `SideNavItem` | active is yellow fill with no border, the rest are outline. Hover gives a `mint-soft` fill. `aria-current="page"` when active. Items are links, or a button for Sign Out | h 32, `rounded-full`, icon 18, px 20, gap 24, `text-sm` |
| `AppHeader` | composes `Logo`, `TopNav` and `TopNavLink` (active is an ink pill with cream text, the rest are bare text with an icon), `CreditsPill` (teal bolt, `mint-wash`), `NotificationButton` (52 round, `line` border), `AvatarButton` (54 avatar plus chevron). Every value comes in as a prop | h 74, `radius-2xl`, `line` border, px 40 |
| `Logo` | an SVG mark (two teal leaves) plus the "AdMuse" wordmark in display 700 at 28 px. `markOnly` for phones | mark 66 × 30 |
| `Avatar` | a round `next/image` with initials fallback | 54 |
| `CornerFrame` | draws four L brackets around its children. `size` and `stroke` props | arm 26, stroke 2, corner radius 8, `ink` |
| `Barcode` | decorative and `aria-hidden`. A deterministic bar pattern from a seed string, horizontal or vertical, with an optional digit column | 146 × 34, `ink-muted` |
| `GlowStreak` | decorative. A blurred teal diagonal streak, absolutely positioned, with angle and length props | 120 × 18, `blur-glow`, rotate −55° |
| `Divider` | a 1 px `line-faint` rule | |
| `TealRule` | a short teal gradient underline (`teal` → `teal-deep` → `teal`) | 80 × 3, rounded |
| `cn.ts` | joins class names | |

Lucide icons used: `Box`, `Tag`, `Zap`, `Bell`, `ChevronDown`, `Sparkles`, `Download`, `Plus`, `Mail`, `Lock`, `Eye`, `EyeOff`, `Check`, `Image`, `ArrowRight`, `House`, `SlidersHorizontal`, `LogOut`, `Upload`, `Pencil`, `Trash2`, `Heart`, `LoaderCircle`.

### Showcase page (`app/design-system/page.tsx`)

Showcase-only pieces (`Swatch`, `TypeSpecimen`, `SpacingScale`, the hero) live in `app/design-system/_parts/`, since nothing else will reuse them. The page renders the board in this order.

1. `AppHeader` with sample props: credits 240, avatar `public/design-system/avatar.jpg`, Pricing active. Each is marked `{/* sample */}`.
2. **Hero.** A `CornerFrame` spanning the width holds a left column with the faint circle and diagonal hairlines (`line-faint`), two `GlowStreak`s, "DESIGN SYSTEM" (`text-hero`) and the tagline. Next comes the portrait (447 × 248, `radius-2xl`), then the mono side list (COMPONENTS, TOKENS, PATTERNS, GUIDELINES, 33 px apart) with a `TealRule` and a vertical `Barcode` at the far right.
3. **Row 1** (5 : 7 columns). Color palette (5 swatches 92 × 80, `radius-lg`, name in sans 600, hex in mono `ink-muted`). Typography ("Aa" | the two face descriptions | H1, H2 and Body samples with "48 / Bold" captions, split by `line-faint` rules).
4. **Row 2** (4 columns, about 388 : 306 : 316 : 318). Buttons (2 × 3 grid: Primary with Sparkles, Action with Zap, Secondary, Export with Download, Ghost, Add with Plus). Pills and tags (PRO, FREE, NEW / AI ENHANCED, GENERATED / chips 1:1, 4:5, 16:9). Form elements (email, password, Remember me checked). Cards and containers (Generate Ad).
5. **Row 3** (4 columns, about 400 : 278 : 328 : 324). Image styles (perfume, lily, silk). Navigation (Home active, Plan & Billing, Preferences, Sign Out). Other elements (5 icon buttons, divider, corner frame 76 px, barcode). Spacing (mint squares labelled 8, 16, 24, 32 and 48. Their sizes scale 1.6× as on the board, so 13 to 77 px).
6. **States strip** (not on the board, below it). Each interactive component once more in its disabled, loading, invalid and unchecked states, so every state can be inspected. It's labelled "States" in a `Panel`.

Page frame: `max-w-[1448px]`, `px-7` (28 px), `gap-5` (20 px) between rows and panels, page `bg-cream`.

### Phone layout (390 px), derived

- Header: logo mark only, then a compact credits pill ("240"), bell and avatar. The chevron is hidden. Studio and Pricing drop to a second row inside the header as two equal-width links.
- Hero: one column. Title at 56 px, tagline at 14 px with 0.2em tracking, the image full width at 16 : 9, and the side list as a 2 × 2 grid. The barcode and glow streaks are hidden. The corner frame stays.
- Rows stack to one column with 16 px gaps and 20 px panel padding.
- Palette swatches go 3 + 2. Typography stacks "Aa", faces and samples with horizontal rules.
- The buttons stay a 2-column grid, filling the width. Pills wrap. Image tiles stay 3 across at about 104 px. Icon buttons wrap.

### Photos (placeholders cropped from the design)

All five are saved as JPG under `public/design-system/`, and each import carries a `// placeholder: cropped from design board` comment.

| File | Crop on the 1448 × 1086 board (x, y, w, h) |
|---|---|
| `hero-portrait.jpg` | 716, 128, 434, 236 (inset to drop the rounded corners) |
| `avatar.jpg` | 1314, 32, 50, 50 |
| `perfume.jpg` | 58, 920, 124, 128 |
| `lily.jpg` | 198, 920, 104, 128 |
| `silk.jpg` | 318, 920, 90, 128 |

They're low resolution (about 1×), which is fine for a comparison page and will look soft on retina screens.

## Cost

Zero generations. No Cloudinary calls.

## Steps

- [x] 1. Install `lucide-react@1.94.0` (exact) and add the `typecheck` script. (check: `npm ls lucide-react`, `npm run typecheck`)
- [x] 2. Tokens. Rewrite `app/globals.css` with `@theme` holding every token above, cream body and ink text, and no dark mode. Load the three fonts in `app/layout.tsx`, set metadata to AdMuse, and replace the starter `app/page.tsx` with a token-only placeholder. (check: `npm run build`, and grep finds no hex outside `globals.css`)
- [x] 3. Primitives: `cn`, `Button`, `ButtonLink`, `IconButton`, `Tag`, `ChoiceChips`, `TextField`, `PasswordField`, `Checkbox`, `Divider`. (check: typecheck, lint)
- [x] 4. Containers and decoration: `Panel`, `ActionCard`, `ImageTile`, `SideNav`, `Avatar`, `Logo`, `CornerFrame`, `Barcode`, `GlowStreak`, `TealRule`, `AppHeader`. (check: typecheck, lint)
- [x] 5. Crop the five placeholder photos into `public/design-system/`. (check: open each one)
- [x] 6. The showcase page with the dev-only guard, `_parts`, all rows, and the states strip. (check: `npm run dev`, and the page renders at `/design-system`)
- [x] 7. Compare loop. Screenshot at 1440 and 390, put them beside the board, list the differences, fix them, and repeat until only the differences noted below remain. (check: screenshots saved in the scratchpad and the differences list in Result)
- [x] 8. Production guard. (check: `npm run build && npm start`, then `curl -I /design-system` returns 404)

## Files

- Create: `components/ui/{cn.ts, button.tsx, icon-button.tsx, tag.tsx, choice-chips.tsx, text-field.tsx, password-field.tsx, checkbox.tsx, divider.tsx, panel.tsx, action-card.tsx, image-tile.tsx, side-nav.tsx, avatar.tsx, logo.tsx, corner-frame.tsx, barcode.tsx, glow-streak.tsx, teal-rule.tsx, app-header.tsx}`, `app/design-system/page.tsx`, `app/design-system/_parts/{hero.tsx, swatch.tsx, type-specimen.tsx, spacing-scale.tsx}`, `public/design-system/*.jpg`
- Change: `app/globals.css`, `app/layout.tsx`, `app/page.tsx`, `package.json`, `package-lock.json`, `prompts/README.md`, `AGENTS.md` (at close-out, with approval)

## Acceptance criteria

- WHEN `/design-system` is opened in development, THE APP SHALL show every element on the board in the board's layout at 1440 px.
- WHEN it is opened at 390 px, THE APP SHALL show the stacked phone layout with no horizontal scroll.
- WHEN the app runs in production, THE APP SHALL return 404 for `/design-system`.
- WHEN any interactive component is reached by keyboard, THE APP SHALL show the teal focus ring.
- WHEN grepping `components/` and `app/` (except `globals.css`) for `#[0-9a-f]{3,6}`, `rgb(`, `font-family` or arbitrary radius or color values, THE APP SHALL have none.
- WHEN the eye toggle is pressed, THE APP SHALL reveal the password and set `aria-pressed`.

## Verification

- `npm run lint`, `npm run typecheck` and `npm run build` all pass.
- The raw value grep above returns nothing.
- Screenshots of `/design-system` at 1440 × 1086 and 390 × full page through Playwright (`npx playwright screenshot`, with browsers already cached locally, so nothing is added to the project), placed beside the board, plus a written list of the differences remaining after the fix loop.
- Keyboard pass: Tab through the page and confirm every control shows the ring, chips move with the arrow keys, and the checkbox toggles with Space.
- Principle check: change `--color-teal` in `globals.css` once, and the logo, checkbox, dot, rule, glow and focus ring all change. Then revert.
- Production guard: `npm run build && npm start`, then `curl -s -o /dev/null -w "%{http_code}" localhost:3000/design-system` prints `404`.

## Risks and open questions

- Share Tech Mono is a best match, not an identification. If it reads wrong next to the board, the candidates are Kode Mono and JetBrains Mono, at one line each.
- The board is an AI rendering, so some details are approximate (barcode digits, glow shapes, hairlines). They're matched by eye, not to the pixel.
- The cropped photos are about 1× resolution and look soft on retina screens. Swap them for real assets later.
- When `proxy.ts` arrives, `/design-system` needs a decision: allow it in dev, or add `requireUserId()`.

## Result

Shipped as planned: tokens in `app/globals.css`, 20 components in `components/ui/`, and `/design-system` returns 200 in dev and 404 in production. It was compared against the board at 1448 px (the board's own width, so 1:1), 1440 px and 390 px over three screenshot rounds.

**How it differed from the plan, and why**

- Tailwind's default palette, radii, shadows and text sizes are cleared with `--*: initial`, so a raw `bg-zinc-50` produces no CSS at all. That's stronger than the grep in the plan.
- The focus ring is an `outline` (`focus-ring` utility), not `--shadow-focus`, so it doesn't fight the raised shadow on icon buttons.
- Values changed during the compare loop: hero 88 → 82 px with line height 0.92, tagline tracking 0.32 → 0.24em, specimen line height 0.8, glow blur 18 → 10 px, and a new `--text-label-xs` (12 px) for the denser AI ENHANCED and GENERATED tags (`Tag size="sm"`).
- `Panel` got an `inset` prop. A `className="md:px-5"` override can't reliably beat the built-in `md:px-6.5`, because two utilities fighting over one property resolve by stylesheet order, and there's no `tailwind-merge`.
- Grid columns use `minmax(0, Nfr)`. A plain `fr` column grew to its content (the form panel was 340 px against the board's 316).
- The spacing squares use the board's drawn sizes (18, 28, 40, 52 and 76 px), not 1.6×.
- An extra "Tokens (not on the board)" panel shows the sampled tints, the mono face, radii and glow, instead of a third font row inside Typography.
- The page title moved into `generateMetadata` behind the same guard, so the production 404 doesn't name the page.

**Differences left on purpose**

- Row 1 is about 34 px taller than the board. The board draws its "48 / Bold" H1 sample at roughly 34 px, and we render the true 48 px.
- The hero title is about 20 px wider than the board's at the same height, since the board's rendering is slightly narrower than Chakra Petch.
- Share Tech Mono is lighter than the board's tracked caps. It's the closest free match.
- The barcode, glow streaks and hairlines are matched by eye. The photos are 1× crops and look soft on retina screens.

**One prompt that would have done this in one pass:** "Build the attached design system board: Chakra Petch, Inter and Share Tech Mono; lucide-react; crop the photos from the image; redraw the logo as SVG; tokens only in @theme with Tailwind's defaults cleared; a dev-only /design-system page compared at 1448 and 390 px."

## What we learned

A design system is only a source of truth if nothing else can exist. Clearing Tailwind's defaults turns "don't use raw colors" from a rule people remember into something the build enforces. And measuring the board as numbers (column fractions, sampled pixels, glyph widths) and comparing at the board's exact width took three rounds to converge. Eyeballing at a different width wouldn't have converged at all.
