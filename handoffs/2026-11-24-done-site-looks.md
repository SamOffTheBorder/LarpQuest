# Done: site looks (2026-11-24)

## What was built
Six looks, a registry, a picker, a no-flash inline script. Per-browser only (localStorage); no DB, no migration, no new dependency.

| Look (id) | Tier label | What it changes |
|---|---|---|
| Classic (`classic`) | free | Nothing. Default, no CSS block. |
| Paper and Ink (`paper`) | free | Warm paper/ink tokens, line-height 1.7, rounder radius, no background glow. Dark themes get a sepia night variant; the Parchment theme gets the light paper variant. |
| High Contrast (`contrast`) | free | Near-black/white (inverse on Parchment), bright yellow accent, 500 weight, 1.4 line height, 0.25rem radius, strong borders, 3px focus outline. |
| Shooting Stars (`stars`) | sample-premium | Header bar only: faint static star dots plus three streaks sliding across (7s loop). |
| Water Stream (`water`) | sample-premium | Header bar only: two inline-SVG wave layers drifting in opposite directions (data URI, no network). |
| Slow Gradient (`aurora`) | sample-premium | Header bar only: 3px gradient band drifting (16s loop). |

Animated looks leave all tokens alone, so contrast is whatever the chosen theme gives. Animation is background-position on header pseudo-elements (3-10px strips), never behind chapter text. Stops under `prefers-reduced-motion: reduce` and under `html[data-reduce-motion="true"]` (also stops the generation progress bar). Pure CSS, so nothing to pause on hidden tabs.

## Files
- New: `apps/web/src/lib/looks.ts` (registry, storage helpers, init-script builder), `apps/web/src/lib/looks.test.ts`, `apps/web/src/app/looks.css`, `apps/web/src/components/looks/look-picker.tsx`.
- Edited: `apps/web/src/app/layout.tsx` (import looks.css + inline `<head>` script only), `apps/web/src/app/settings/appearance/page.tsx` (renders `<LookPicker />`).
- Not touched: voice-lab, ai, engine, migrations, supabase, package.json.

## Where the picker is
Settings > Appearance page, new "Look" card above the turn-prefs card: swatch per look, "Sample of a paid look" pill on the three animated ones, and a "Reduce motion" checkbox. I did not add a user-menu picker.

## How to add a look
1. Add an entry to `LOOKS` in `src/lib/looks.ts` (id, name, description, tier, swatch, animated).
2. Add an `html[data-look="<id>"]` block in `src/app/looks.css`. The picker and init script read the registry, so no component edits. For a static look, copy the paper block and also add the id to the shared derived-tokens selector.

## Checks (from apps/web)
- `npx vitest run`: Test Files 206 passed (206); Tests 2624 passed | 1 skipped (2625). (Run before the one-line typecheck fix; looks.ts alone re-run: 7 passed.)
- `npm run typecheck`: clean after fixing one `Look | undefined` error in `getLook`.
- New tests cover: registry well-formed, unknown id falls back to default, throwing/missing storage does not throw, the init script runs against throwing storage and rejects stale ids.

## Not verified
I did not see any of this rendered; no browser, no dev server. Unchecked: the visual quality of the star/water/gradient strips (sizes, speed, whether the 10px strip clips well under the header's backdrop-blur), real contrast ratios (chosen by oklch lightness, not measured), the sepia/light variants across all six themes, and hydration behaviour of the inline `<head>` script in Next 16 (html already has suppressHydrationWarning). `npm run build` was not run per scope.

## Open questions
- Paper and Contrast do not rescale font size (the text-scale setting owns html font-size); they use line height, weight and radius. Want a size change too?
- Dark variant applies to every theme except Parchment, which is treated as the only light preset.
- Add a compact picker to the user menu?
