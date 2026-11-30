# Review: site looks, round 2 (2026-11-24)

Reviewer: Claude Opus (subagent), read-only. Reviewed against `2026-11-24-done-site-looks-review.md` (round 1) and the builder's `2026-11-24-done-site-looks-2.md`. No build, no dev server, no browser.

## Verdict: APPROVE

Every round-1 fix-now item (F1 to F7) is fixed in code. O2 and O5 are addressed. Nothing blocks a merge. Three low notes (L1 to L3) can wait for a later pass. The owner has one decision to make (`/share`) and a short browser walk to do, because nothing here has been rendered yet.

## Checks run (from `apps/web`)

```
npx vitest run src/lib/looks src/components/looks
 Test Files  2 passed (2)
      Tests  16 passed (16)
vitest exit: 0

npm run typecheck
> web@0.1.0 typecheck
> tsc --noEmit
typecheck exit: 0
```

I did not run the full suite. The builder reports 211 files and 2734 passing tests, with 1 skipped.

## Round-1 items

| Item | Status | Evidence |
|---|---|---|
| F1 Strict Mode drops the look | Fixed in code; needs a browser check | See the F1 section below. |
| F2 dev `<script>` warning | Fixed | `components/looks/inline-script.tsx:1-15` matches the guide's helper (`preventing-flash-before-hydration.md:124-134`). It is a client component, which it has to be: the root layout is a server component, and without the directive the client would never render `text/plain`. Used at `layout.tsx:118`. The stored id is still checked against the registry before it becomes an attribute (`looks.ts:199`, `ids.indexOf(l)>-1?l:"classic"`). The pattern, keys and ids reach the script through `JSON.stringify`, so nothing can break out of the script. There is still no CSP in the repo, so no nonce is needed (guide line 244). |
| F3 High Contrast copy | Fixed | `looks.ts:46-47` |
| F4 status colours on light variants | Fixed | `looks.css:47-48, 80-81`. My recomputed figures match the builder's exactly; see the contrast section. |
| F5 overlay and viewer typography leak | Fixed | See the F5 section below. |
| F6 radiogroup keyboard | Fixed | `look-picker.tsx:42-50, 81-82`: roving tabindex, arrow keys wrap, Home and End work, selection follows focus. `nextLookIndex` is tested (`looks.test.ts:166-178`), and the server-render test checks for exactly one `tabindex="0"` (`look-picker.test.ts:16-20`). |
| F7 wrong comments | Fixed | The `looks.css:1-16` header comment now matches the specificity rules and the transform approach. |

### F1 in detail

`look-sync.tsx:19-31` runs a `useLayoutEffect` keyed on `usePathname()` and is mounted first inside the provider (`layout.tsx:123`).
- **Re-apply after the remount.** When Strict Mode remounts the tree in dev, layout effects run again, so `data-look` is restored before paint. This is the fix the guide gives (lines 486-513).
- **No flash loop.** The effect sets no React state, and `data-look` and `data-reduce-motion` are not JSX-managed attributes on `<html>`. Writing them therefore triggers no re-render and cannot feed back into itself.
- **No hydration warning.** `<html suppressHydrationWarning>` (`layout.tsx:108`) covers the attributes the script adds.
- **`usePathname` in the root layout** needs no Suspense boundary (only `useSearchParams` does).
- **Picker and page agree.** Both read the same `readStoredLook` and `readStoredReduceMotion`. The picker writes storage and the DOM in the same handler (`look-picker.tsx:36-40, 52-56`).
- **One harmless divergence.** If storage is blocked, the picker applies the look to the DOM but cannot save it. The next client navigation then re-reads storage and goes back to Classic. That is what the picker's message already promises ("applies to this page only").
- **Not covered:** a look change made in another tab is not synced (there is no `storage` listener). That is fine for a sample feature.

### F5 in detail

`LOOK_EXCLUDED_PATH_PATTERN = '^/(overlay|viewers|share)(/|$)'` (`looks.ts:82`).
- **What the pattern matches.** It matches `/viewers`, `/viewers/...`, `/overlay/<token>` and `/share/<token>`. It does not match look-alikes such as `/viewers-guide` (tested at `looks.test.ts:116-122`). The real routes are `app/overlay/[token]`, `app/viewers` and `app/share/[token]`. There is one root layout, plus a nested one under `stories/[storyId]`, so `LookSync` is always mounted.
- **Before paint.** The init script returns before it touches `<html>` on an excluded path (`looks.ts:196`; tested at `looks.test.ts:107-114`).
- **Client navigation in.** `LookSync` removes both attributes on an excluded pathname (`look-sync.tsx:23-27`).
- **Client navigation out.** `LookSync` re-applies from storage, so the look cannot stay stuck on or off.
- **Not unit-tested:** the in/out behaviour of `LookSync` itself (L3).

## O2: header `clip-path` and transforms

- **Animations.** All three now move pseudo-element strips with `transform` (`looks.css:184-191, 218-225, 256-259`). The loops are seamless:
  - Water moves exactly one 64px tile per loop, and both layers always cover the header.
  - Aurora's gradient repeats every 3 stops, which is 50% of a 200% band, and the band moves -50%.
  - Stars strips start fully off-screen left and end fully off-screen right.
- **Dropdowns, popovers and sheets.** `clip-path: inset(0 0 -100vh 0)` is applied only for stars, water and aurora (`looks.css:123-127`).
  - The user menu is portaled (`user-menu.tsx:22`, `MenuPrimitive.Portal`), so it renders outside the header and is not clipped.
  - The mobile nav is not a sheet. It is an inline `absolute right-0 top-11` dropdown inside `<details class="relative">` (`mobile-nav.tsx:27-39`). It opens downward, well within the 100vh allowance below the header, and its right-anchored `min-w-48` box stays inside the header's width. It is not clipped.
- **Focus rings.** Header content sits inside `px-4 py-3` padding (`app-header.tsx:16`), and rings are 3px. None reaches the clipped top, left or right edge. The thick High Contrast outline (3px plus a 2px offset) never meets the clip, because High Contrast is not an animated look.
- **Stacking and containing block.**
  - The header was already a stacking context (`sticky` plus `z-40`), so `clip-path` adds no new one.
  - `clip-path` does not create a containing block for `position: fixed` descendants. `backdrop-blur` already did that, before this change, and no header descendant uses `fixed`.
  - Sticky behaviour is unchanged: `clip-path` is paint-only.

## O5 and F4: recomputed contrast

Method: OKLCH to linear sRGB, clipped in gamma space, then WCAG luminance. Alpha layers are composited in sRGB. The script is at `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\contrast2.mjs`.

**F4: status text on the light variants**

| Surface | warning `oklch(0.5 0.12 70)` | success `oklch(0.45 0.13 155)` |
|---|---|---|
| Paper parchment bg | 5.55 | 6.18 |
| Paper parchment card | 5.89 | 6.55 |
| Paper parchment secondary | 5.00 | 5.57 |
| High Contrast parchment bg (white) | 6.15 | 6.84 |
| High Contrast parchment card | 5.64 | 6.27 |
| High Contrast parchment secondary | 4.85 | 5.40 |

All pass 4.5:1 and match the builder's figures. For the `Badge` variants (`bg-warning/15 text-warning`, `ui/badge.tsx:19-22`):
- On bg: warning 4.50 (Paper) and 4.94 (High Contrast).
- On card: warning 4.75 (Paper) and 4.56 (High Contrast).
- The only shortfall is a warning or success badge placed on a `secondary` or `muted` surface: 3.98 to 4.47 (L1). Classic parchment, which is unchanged, is worse.

**O5: parchment header strips vs the header background `oklch(0.96 0.01 85)`**

These are decorative, so 3:1 is a visibility yardstick here, not a requirement.

| Strip | Before (round 1) | Now |
|---|---|---|
| Stars streak heads | 1.02 (invisible) | 12.44 and 7.63 |
| Stars dots | n/a | 2.70 to 4.47 by alpha |
| Water | 1.36 and 1.75 | back layer 2.16; front 3.52; overlap 4.71 |
| Aurora stops | 1.69 to 2.55 | 3.18 to 4.77 |

The strips are now plainly visible on Parchment.

## Owner decision: excluding `/share/*`

The builder excluded `/share/*` on its own judgement. My recommendation is to remove it from the pattern; both options are a one-word change at `looks.ts:82`.
- **Why remove it.** `app/share/[token]/page.tsx` is not a standalone surface like the OBS overlay. It renders inside the normal app header and footer, with the standard `Card` and `ChapterProse` and app typography, which is exactly what the looks are built for.
- **A reading page suits Paper and Ink.** It is a long reading page, which is where Paper and Ink helps most.
- **The exclusion protects nothing.** A look is a per-browser setting, so an anonymous visitor only sees one if they picked it themselves.
- **The case for keeping it.** Excluding it does keep share pages identical for every visitor, if consistent presentation of shared stories matters to you.

`/viewers` and `/overlay/*` should stay excluded.

## Low notes (not blocking)

- **L1:** As above, warning and success badges on `secondary` or `muted` surfaces in the light variants land at 3.98 to 4.47. A tint below 15%, or a slightly darker warning, fixes it.
- **L2:** The wide strips (the 200% aurora band, translated stars strips, water +64px) extend past the right edge of the viewport. `clip-path` only stops them being painted; they still count towards scrollable width. Sideways scrolling is prevented today only by the existing `body { overflow-x: hidden }` (`globals.css:205`), which propagates to the viewport.
  - A sturdier option: `overflow-x: clip` on the header in place of, or alongside, the `clip-path`. It clips the paint, takes the strips out of scrollable overflow, does not affect `position: sticky`, and still lets the dropdown overflow downward.
- **L3:** `LookSync`'s clear and restore on navigation is not unit-tested. The tests cover only its helpers (`isLookExcludedPath`, `applyLookToDom`). A small jsdom test with a mocked `usePathname` would cover it.

## Owner browser walk (short)

1. **Dev mode, Strict Mode on (`npm run dev`).** Pick Paper, then hard-reload a story page. The look should stay with no flash, and the console should show no `<script>` warning and no hydration warning (F1, F2).
2. **Client navigation.** Go from a normal page to `/viewers` (look gone), then back (look restored). Hard-load an `/overlay/<token>` URL: it should be unstyled by any look (F5).
3. **Animated looks.** Try Stars, Water and Aurora on a dark theme and on Parchment.
   - Strips should be visible and loop with no jump.
   - Open the user menu, and on a phone-width window the mobile menu: neither should be clipped.
   - Turning on Reduce motion should stop the movement.
4. **Phone (or phone width).** With an animated look on, the page must not pan sideways (L2).
5. **Paper and High Contrast on Parchment.** Check that a warning or success message or badge reads well (for example `/settings/spending`).
6. **Low-end device.** Watch the frame cost of the animated looks.
