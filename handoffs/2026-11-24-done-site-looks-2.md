# Done: site looks, round 2 (2026-11-24)

Addresses the review in `2026-11-24-done-site-looks-review.md`. Scope and rules unchanged: no DB, migration, dependency, package.json, voice-lab, ai or engine changes.

## Fixes, with root cause

| Item | Root cause | Fix |
|---|---|---|
| F1 | React Strict Mode (dev) remounts and resets `<html>` attributes that the inline script set, so the look vanished until a manual pick. | New client component `components/looks/look-sync.tsx` (`useLayoutEffect`, runs on pathname change) re-applies look and reduce-motion from storage. Mounted first inside `AppearanceProvider` in `layout.tsx`. The picker also calls `applyLookToDom` on mount. |
| F2 | A raw `<script>` in the root layout triggers React's dev warning. | New `components/looks/inline-script.tsx`, the Next guide pattern (`type` text/javascript on the server, text/plain on the client, `suppressHydrationWarning`). `layout.tsx` uses it in `<head>`. |
| F3 | The High Contrast description promised something it did not do (larger text). | Reworded: "Near-black and white with a bright accent, bolder text and strong borders. Sharp edges, tight controls." |
| F4 | Light variants of Paper and High Contrast inherited the dark-theme warning/success colours, too pale on a light background. | Added `--warning: oklch(0.5 0.12 70)` and `--success: oklch(0.45 0.13 155)` to both parchment variants. Measured WCAG ratios (OKLCH to linear sRGB, then luminance): warning on Paper bg 5.55, card 5.89, secondary 5.00; on High Contrast white 6.15, card 5.64, secondary 4.85. Success on Paper bg 6.18, secondary 5.57; on High Contrast white 6.84, secondary 5.40. All at least 4.5:1. |
| F5 | Paper and High Contrast set body font weight, line height and letter spacing, which leaked into the overlay and viewer pages that have their own typography. | Routes excluded from looks entirely: `/overlay/*`, `/viewers`, `/share/*` (`LOOK_EXCLUDED_PATH_PATTERN` in `looks.ts`). The inline script skips them before first paint, and LookSync removes `data-look` and `data-reduce-motion` on those paths (covers client navigation). The brief said "overlay and viewer pages"; I also excluded `/share/*` because it is the same kind of standalone viewer page. Easy to narrow in one constant. |
| F6 | The radio group had no arrow-key support and every radio was a tab stop. | Roving tabindex (selected radio is the only tab stop), ArrowRight/Down/Left/Up with wrap, Home, End via `nextLookIndex`; selection follows focus. |
| F7 | Two CSS comments were wrong. | Rewrote the header comment: base blocks are (0,1,1) and beat the `[data-theme]` presets at (0,1,0); only the parchment variants are (0,2,1). Removed the "transform-free background-position" claim (now actually transform). |
| O2 | `background-position` animation repainted inside the backdrop-blurred header every frame. | All three animations now use `transform: translateX` on `::before`/`::after` strips with `will-change: transform`. Stars: two strips of streaks at different speeds (7s, 11s) plus static dots on the header background. Water: two layers, `calc(100% + 64px)` wide, moving exactly one 64px tile per loop for a seamless wrap. Aurora: a 200% wide band with two gradient periods moving -50%. Header gets `clip-path: inset(0 0 -100vh 0)` so strips clip left/right/top but dropdowns still overflow downward. |
| O5 | Shooting Stars were near-white on a pale header under Parchment, so invisible. | Parchment variants: navy dots and streaks for Stars, deeper blue wave fills for Water, darker gradient stops for Aurora. |

## Tests added (apps/web)
- `src/lib/looks.test.ts`: `applyLookToDom` (set, clear reduce-motion, unknown id fallback), `writeStoredReduceMotion` (1/0, throwing, null storage), `nextLookIndex` (arrows, wrap, Home/End, other keys, zero count), `isLookExcludedPath`, and the init script doing nothing on overlay, viewers and share routes. The existing init-script helper now passes a `location` argument.
- `src/components/looks/look-picker.test.ts`: server render via `renderToString`; radiogroup, one radio per look, exactly one `tabindex="0"`, the rest `-1`, one `aria-checked="true"`, the paid-sample label on each animated look, Reduce motion present.

## Checks (from apps/web)
- `npx vitest run`: Test Files 211 passed (211); Tests 2734 passed | 1 skipped (2735).
- `npm run typecheck`: clean (tsc --noEmit, no output).
- `npm run build` not run, per scope.

## Not this round (owner decisions)
- O1: the accent hue setting is ignored by Paper and High Contrast (they set their own `--primary`).
- O3: the Voice Lab iframe looks out of place under Paper and High Contrast.
- O4: Classic's existing contrast failures are untouched.

## Still needs a browser
I have not seen any of this rendered.
- Dev-mode check that Strict Mode no longer drops the look (F1) and that the F2 warning is gone.
- Visual quality of the three transform strips, seamless looping of Water and Aurora, and that `clip-path` neither clips dropdown menus below the header nor hides the strips under backdrop-blur.
- The parchment variants of Stars, Water and Aurora, and Paper/High Contrast light variants across themes.
- Client navigation into and out of `/overlay`, `/viewers`, `/share` clearing and restoring the look.
- Frame cost of the animations on a low-end device.
