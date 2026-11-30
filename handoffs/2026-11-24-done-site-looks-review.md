# Review: site looks (2026-11-24)

Reviewer: Claude Opus (subagent). Author: Claude Sonnet. Brief: review the look switcher in `handoffs/2026-11-24-done-site-looks.md`. Read-only apart from this note; no code edited, nothing started, built or deleted.

## Verdict: REQUEST CHANGES (small)

The design is sound. The registry is clean, the inline script is safe, the token overrides reach what the app actually reads, the animation is confined to the header and stops on both switches, and the overlay stays transparent and still. One problem will make the owner's walk look broken: under `next dev`, Strict Mode clears the `data-look` attribute and nothing puts it back (F1). That fix, the dev script warning (F2) and three small copy and CSS fixes (F3 to F5) are about an hour of Builder work. Nothing here needs a redesign.

## Checks run (from apps/web)

`npx vitest run src/lib/looks` (there are no tests under `src/components/looks`):
```
 Test Files  1 passed (1)
      Tests  7 passed (7)
   Start at  05:11:11
   Duration  258ms (transform 20ms, setup 0ms, import 36ms, tests 4ms, environment 0ms)
EXIT vitest: 0
```
`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit
EXIT typecheck: 0
```
Not run, as the brief scoped: build, dev server, browser.

## Findings

### Fix-now

**F1. In dev, Strict Mode wipes the look on every load.** Files: `apps/web/src/app/layout.tsx:116` and `apps/web/src/components/looks/look-picker.tsx:26-29`.
- The Next 16 guide `node_modules/next/dist/docs/01-app/02-guides/preventing-flash-before-hydration.md:486-513` ("Re-applying attributes in development") says Strict Mode's dev remount resets `<html>` to the attributes JSX manages. That clears anything an inline script set.
- `next.config.ts` does not set `reactStrictMode`, so the App Router default applies (`true`, per `reactStrictMode.md:8`).
- Nothing re-applies `data-look` or `data-reduce-motion` after that remount. `AppearanceProvider` never touches them, and the picker's mount effect only sets React state; it does not call `applyLookToDom`.
- Result: in `next dev`, a saved look will probably flash and then revert to classic on every reload, and the picker will show the stored look as selected while the page shows classic. Production is unaffected.
- Fix: add a small client component mounted once in the root layout (or a `useLayoutEffect` in `AppearanceProvider`) that runs `applyLookToDom(readStoredLook(), readStoredReduceMotion())`. That is the docs pattern. Separately, the picker's mount effect should also call `applyLookToDom`.

**F2. Dev console warning from the raw `<script>`.** File: `apps/web/src/app/layout.tsx:116`.
- The same guide, line 122: "React also warns in development when rendering produces `<script>` tags."
- It recommends either an `InlineScript` helper (lines 124-134: `type` is `text/javascript` on the server and `text/plain` on the client, with `suppressHydrationWarning`) or `useServerInsertedHTML` (line 148 and line 298, which says this suits document-level scripts like a theme).
- This is a dev-only warning and harmless in production, but fix it together with F1.

**F3. The High Contrast description is wrong.** File: `apps/web/src/lib/looks.ts:47`.
- It says "larger, bolder text". Nothing enlarges text: `looks.css:105-109` sets only weight 500 and line-height 1.4, and the done note itself says font size is not rescaled.
- Change the copy (for example "bolder text"), or settle the done note's open question about size first.

**F4. High Contrast leaves status colours at theme values, and one fails.** Files: `apps/web/src/app/looks.css:49-77`, which overrides no `--warning` or `--success`.
- The parchment theme's warning colour is 3.98:1 on the High Contrast white background and 3.59:1 on the Paper light background.
- That is below 4.5 on a look whose whole promise is contrast.
- Add `--warning` and `--success` to both contrast blocks, and the Paper parchment block. `text-warning` is used in only 2 files, so the impact is small.

**F5. The overlay picks up the look's body typography.** Files: `apps/web/src/app/looks.css:100-109` and `apps/web/src/app/overlay/[token]/page.tsx`.
- The overlay's injected style clears the background and hides the header and footer, so it stays transparent and still.
- But under Paper the overlay text gets `line-height: 1.7` and letter-spacing, and under High Contrast it gets `font-weight: 500` and `line-height: 1.4`. The overlay client sets only `fontFamily`.
- OBS has its own storage, so this appears only if a look was picked inside OBS or the overlay URL is previewed in a normal browser. Still, the brief says the overlay must not be restyled.
- Fix: reset `font-weight`, `line-height` and `letter-spacing` in the overlay's injected style, or exclude the overlay route from the body rules.

**F6. Picker keyboard behaviour.** File: `apps/web/src/components/looks/look-picker.tsx:53-63`.
- `role="radiogroup"` with button `role="radio"` promises arrow-key movement and a single tab stop. Neither is implemented, so every card is a separate tab stop and arrow keys do nothing.
- Either add a roving tabindex with arrow keys, or use native `<input type="radio">` elements styled as cards.
- Minor.

**F7. CSS comments are inaccurate.** File: `apps/web/src/app/looks.css:6` and `:11`.
- Line 6 says the static looks use specificity (0,2,1). The base blocks are (0,1,1), which still beats `[data-theme]` at (0,1,0); only the parchment variants are (0,2,1).
- Line 11 says "transform-free background-position", which reads as a claim of cheapness (see O2).
- This is comment-only.

### Owner-decision

**O1. Paper and High Contrast ignore the user's accent hue.** Files: `apps/web/src/app/looks.css:27`, `:42`, `:58` and `:73`.
- These looks set a fixed `--primary` and do not read `--accent-hue`, so the Appearance accent slider does nothing while they are active.
- That is defensible for High Contrast, because a guaranteed accessible accent matters more there. For Paper it is a choice.
- Options: keep this and note it under the slider; or derive Paper's primary from `--accent-hue` at fixed lightness and chroma (0.78/0.09 dark, 0.42/0.09 light keeps the contrast in the table).

**O2. Animation cost.** Files: `apps/web/src/app/looks.css:153`, `:170`, `:174` and `:195`.
- All three looks animate `background-position` forever, on every page, on strips inside a sticky header that has `backdrop-blur` (`app-header.tsx`).
- `background-position` is not compositor-accelerated, so the strip, and possibly the blurred header layer, repaints every frame. Browsers do pause rendering on hidden tabs.
- For a 3-10px strip this is likely cheap on desktop, but it never idles, and on low-end phones it is a steady battery cost.
- Option: a wider pseudo-element moved with `transform: translateX()`, which the compositor can run. That is fine for a sample, and should be decided before any look becomes a real paid tier.

**O3. Voice Lab does not match the page.** File: `apps/web/src/app/stories/[storyId]/voice-lab/workspace.tsx:131`.
- The iframe gets `theme` and `font` from appearance prefs, not the look. It is correctly not restyled or animated, as the brief requires, but under Paper or High Contrast it will sit visibly off-palette inside the page.
- Options: accept it, or pass `look` through as another query parameter later.

**O4. Classic contrast failures are older than this change.**
- Under every theme, primary-button text on primary is 3.94:1 at the default hue 300. Links fail on parchment (3.72 on the background), and several theme/card pairs fail (4.21 to 4.36). See the table.
- These come from globals.css, not this change. The three animated looks inherit them, because they leave the tokens alone.
- Worth a separate change; not a blocker here.

**O5. Shooting Stars on the parchment theme.** File: `apps/web/src/app/looks.css:139-150`.
- The star dots and streaks are near-white (oklch 0.95-0.96), which is likely close to invisible on parchment's light header. Water (blue) and Slow Gradient (mid-lightness) should still show.
- Options: accept stars as dark-theme-only, or add a parchment colour variant.

## What passed

**Init script** (`looks.ts:160-171`).
- The ids, keys and default are `JSON.stringify` of registry constants, and the test enforces `^[a-z][a-z0-9-]*$`, so there is no `</script>` or injection path.
- Storage access sits in its own try/catch, with an outer try/catch around everything.
- The stored value is checked by exact `indexOf` against the id list inside the script, so a stale or bogus value falls back to classic. `setAttribute` does not parse HTML.
- Safe.

**Hydration in production.**
- `<html suppressHydrationWarning>` was already present (`layout.tsx:106`), and React leaves attributes it does not manage alone on later re-renders. The look should survive soft navigation and `router.refresh()`.

**CSP.**
- None is set anywhere: `next.config.ts` sets only Cache-Control and Referrer-Policy on viewer and overlay routes, and `proxy.ts` only refreshes the session. No nonce is needed today.
- If a CSP is added later, this script needs a nonce or hash (guide line 244).

**Token coverage.**
- The static looks override every token globals.css defines and the `@theme inline` map reads: background, foreground, card, popover, primary, secondary, muted, accent, destructive, border, input, ring, chart-1, sidebar-*, radius and bg-glow. The exceptions are `--success`, `--warning` (F4) and `--chart-2..5`.
- Light and dark both use the existing `[data-theme]` mechanism: the base block is dark, and `[data-theme="parchment"]` is the light variant. Unlayered looks.css rules beat the `@layer base` body rule for the `background-image: none` overrides.

**Animation confinement.**
- The selectors are `body > header::before/::after`, and `AppHeader` is a direct child of body (`AppearanceProvider` renders no DOM). Page-level `<header>` elements are untouched.
- The pseudo-elements are absolutely positioned inside the already-sticky header, with `left: 0; right: 0`, so they cause no horizontal overflow, and `pointer-events: none` means no click interference.
- Every loop is seamless: water shifts by one 64px tile, and aurora's -300% at 300% size works out to two full periods.

**Motion off.**
- `@media (prefers-reduced-motion: reduce)` (`looks.css:202-207`) and `html[data-reduce-motion="true"]` (`:208-211`) both set `animation: none !important` on the pseudo-elements.
- At rest, the stars streaks sit off-screen (only the static dots remain), and water and aurora sit still.
- The toggle also stops `.generation-progress-bar` (`:212-215`, specificity (0,2,1), which beats the original rule).

**Scope.**
- Overlay: the injected `html, body { background: transparent !important }` and `header { display: none !important }` remove both the background glow and the animated pseudo-elements, so it stays transparent and still (only F5 applies).
- Voice Lab: the iframe is cross-origin and is not restyled (O3 is a matching issue only).
- Share and viewer pages: these are ordinary pages, and each visitor sees their own stored look, or classic. Nothing leaks between users.

**Registry.**
- Adding a look takes one `LOOKS` entry plus one CSS block; a static look also needs its id added to the shared derived-tokens selector (`looks.css:79-80`), which the done note documents.
- `tier` is read only by `tierLabel()` for a pill. Nothing branches on it, gates on it or checks payment.

**Tests** (`looks.test.ts`). They test what they claim:
- the registry is well-formed, unique ids match the regex, and animated implies sample-premium
- unknown ids fall back
- throwing or missing storage reads safely
- the init script, run via `new Function` against fake globals, applies a stored look and reduce-motion, rejects stale ids, and survives throwing storage

Gaps (not misclaims): `applyLookToDom`, `writeStoredReduceMotion` and the picker component are untested, and no test would catch F1, which needs a browser.

## Contrast table

These figures come from a script that converts OKLCH to sRGB, clipping to the sRGB range, and then computes WCAG ratios: `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\contrast.mjs`.

- Values in **bold** are below 4.5:1. None of the failing values is below 3:1, so all would pass at large-text sizes.
- "Classic" rows use each theme's own tokens with the default accent hue 300. The animated looks (stars, water, aurora) inherit these rows exactly.
- Links in the app are a mix of `text-primary` and underlined foreground text, so both "link" columns use primary.
- The destructive button is `bg-destructive/10 text-destructive`, so the destructive column is destructive text on the background.

| Look / mode | body fg/bg | fg/card | muted/bg | muted/card | muted/secondary | button text (prim-fg on prim) | link (primary on bg) | link on card | destructive on bg |
|---|---|---|---|---|---|---|---|---|---|
| paper / dark themes | 13.87 | 12.79 | 7.30 | 6.73 | 5.99 | 8.92 | 8.91 | 8.22 | 5.87 |
| paper / parchment | 14.08 | 14.93 | 7.69 | 8.15 | 6.93 | 8.42 | 7.95 | 8.42 | 5.95 |
| contrast / dark themes | 20.01 | 19.12 | 12.60 | 12.04 | 10.60 | 14.17 | 14.37 | 13.73 | 7.17 |
| contrast / parchment | 20.79 | 19.06 | 12.69 | 11.63 | 10.01 | 13.18 | 13.18 | 12.09 | 7.82 |
| classic / dark-arcane | 16.03 | 15.18 | 6.62 | 6.27 | 5.70 | **3.94** | 4.59 | **4.34** | **4.42** |
| classic / parchment | 15.41 | 16.82 | 6.62 | 7.23 | 5.87 | **3.94** | **3.72** | **4.06** | 4.76 |
| classic / midnight | 16.02 | 15.53 | 5.14 | 4.98 | 4.68 | **3.94** | 4.86 | 4.71 | 5.09 |
| classic / ember | 16.27 | 15.21 | 6.69 | 6.26 | 5.55 | **3.94** | 4.67 | **4.36** | 4.88 |
| classic / forest | 15.58 | 14.40 | 6.42 | 5.94 | 5.34 | **3.94** | 4.56 | **4.21** | 4.77 |
| classic / ocean | 15.83 | 14.74 | 6.52 | 6.07 | 5.50 | **3.94** | 4.63 | **4.31** | 4.84 |

Status colours taken from the theme (not overridden by the looks), measured on the look's background:

| Pair | Ratio |
|---|---|
| warning (parchment) on paper light background | **3.59** |
| warning (parchment) on contrast white | **3.98** |
| success (parchment) on paper light / contrast white | 4.98 / 5.51 |
| success (dark) on paper night / contrast black / classic | 6.05 / 8.22 / 6.00 |

Summary: Paper and High Contrast pass every text pair. The only failures inside this change are the inherited warning colours (F4). The classic failures are older than this change (O4).

## What only a browser walk can settle

1. **F1 in dev.** Pick Paper, then reload under `next dev`. Does it stick, or flash and revert to classic? Compare with a production build.
2. **Dev console.** Is the script-tag warning present (F2)? Is there any hydration warning on `<html>`?
3. **Strip visuals.** Do the stars, water and gradient strips read well at their sizes and speeds? Do they sit cleanly at the header's bottom edge under `backdrop-blur`?
4. **Paint order.** Do the strips paint over header link text? At text-scale 0 the 10px strip overlaps about 1px into the link boxes.
5. **Stars on parchment.** Are they visible at all (O5)?
6. **All looks across all six themes.** Check Paper and High Contrast in every theme, including how the sepia and white variants feel next to the Voice Lab iframe (O3).
7. **Mobile mode** (390px body). Stars travel to 110vw, so most of each loop is off-screen.
8. **Motion off.** With the OS reduce-motion setting on, and separately with the toggle, check that all three animations stop and the generation progress bar sits still.
9. **Overlay previewed in a normal browser with a look set.** Confirm it is still transparent and check the typography change (F5).
10. **Picker on first render.** Does classic visibly flash as selected before the stored look shows? Check keyboard navigation (F6).
11. **Frame cost.** A short Performance trace on a low-end or throttled profile to see the per-frame repaint cost of the strips (O2).

## Open questions for the owner

- O1: should Paper follow the accent slider?
- O2: should the animation move to transforms before any look becomes a real paid tier?
- O3: should Voice Lab follow the look?
- O5: should Shooting Stars be dark-theme-only?
- Done note's open question: should High Contrast also enlarge text? This decides the F3 copy.
