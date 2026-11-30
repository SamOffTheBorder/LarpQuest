# Review: HxH map F1-F3 and usage follow-ups (2026-11-26)

Reviewer: Claude Opus subagent (author was Claude Sonnet). Standard: `handoffs/2026-11-26-builder-map-and-usage-followups.md`. Review only; no files under review were edited.

## Status

| Item | Status | Where |
|---|---|---|
| F1 widthKm bounds | Fixed | `apps/web/src/lib/world-map/overrides.ts:68-71`; test `overrides.test.ts:75-82` (undefined, NaN, Infinity, 99, 10001, 1000.5, MAX_SAFE+1 rejected; 100 and 10000 accepted) |
| F2 name characters | Fixed (code); test partly off-brief | Regex `overrides.ts:62` uses `\u` escapes and the `u` flag; test `overrides.test.ts:68-74` writes 11 of the 13 characters as literal bytes (finding 1) |
| F3 exact score and tie-break | Partly | Exact breakdown and 583 at `overrides.test.ts:174-177`; new tie-break `:187-194` is sound. The fixture does not exercise the island rule (finding 2) |
| Usage 1: id tie-break order | Fixed (already present) | `page.tsx:42-44`; guard `page.test.ts:10-16` |
| Usage 2: "-" for agy tokens | Fixed (already present) | `page.tsx:138-140`; guard `page.test.ts:17-21` |

## Findings (ranked)

1. **fix-now (minor).** `overrides.test.ts:69` holds U+FFFE, U+FFFF, U+202A-U+202E and U+2066-U+2069 as literal UTF-8 bytes (confirmed with `od -c`: `357 277 276`, `342 200 252` and so on); only the two surrogates are escaped. The brief said to write the characters as `\u` escapes, never literal, and this is the same hidden-character hazard F2 is about (a bidi override in source reorders how the line displays in editors and diffs). Replace with `'￾', '￿', '‪'` ... `'⁩'`.
2. **fix-now.** The 583 test pins the land weight, the near rule and the fact that a water island counts in `islandTotal`, but not the island rule itself. The fixture's only island pin is in water, so it is rejected, and `fit.ts:51-55` only increments `islandOk` over *placed* pins. Inverting the rule (`p.component !== main` to `=== main`, or dropping the `!== null` check) leaves the breakdown at `islandOk: 0` and the score at 583, so the test still passes. Q4 answer: it pins the fixture and part of the rule; inverting the island rule would not fail it. Add a fixture with an island pin placed on land (on the main component, expect `islandOk: 0`) and, if a seed gives one, on a separate component (expect 1). `pins-1` land vertices from different components can be found through `w.components`.
3. **cleanup.** `overrides.ts:60-61`: the new comment was put between `// eslint-disable-next-line no-control-regex` and the regex, so the directive now covers the comment. eslint reports `60:1 warning Unused eslint-disable directive`. Move the comment above the directive, or drop the directive if the rule no longer fires.
4. **note, no action.** Line endings: the Manager's "all CRLF, 0 bare LF" count is wrong (likely `grep -c $'\r$'` in Git Bash, which counts every line). Counting `\r` bytes with `tr`: `src/lib/world-map` is mixed (generate, region, render, routes, routes.test, sites, terrain CRLF; fit, fixtures, overrides, overrides.test, types, random, styles and other tests LF). `usage/page.tsx` is CRLF. The three changed files are pure LF: overrides.ts 6922 B (CR 0, LF 157), overrides.test.ts 10067 B (CR 0, LF 200), page.test.ts 1039 B (CR 0, LF 22). Whether the first two were CRLF before the edit cannot be confirmed without git (out of scope); the Manager should check `git diff --stat` for whole-file noise. No `.gitattributes` exists.

## Questions answered

2. **Shared regex with `source`.** Yes, in principle: a `source` note (or name) containing a bidi control, isolate, U+FFFE/U+FFFF or a lone surrogate passed before and is now rejected. None of these belong in a provenance note, and a lone surrogate would already have broken UTF-8 output, so I see it as an intended tightening. I did not open the pins file (forbidden), so whether the real file has such a character is unverified; running the campaign script once will tell. The new widthKm check is not a regression: the script passes `input.widthKm` into both `validatePins` and `fitSeeds`, and `generate.ts:42-45` already required a safe integer within the same `BOUNDS`, so any file rejected now would have failed in `fitSeeds` anyway (earlier and clearer now).
3. **Surrogates.** Correct. With the `u` flag the regex reads code points, so a valid pair (for example U+1F3F0) is one astral code point in no `Cs` class and does not match; only unpaired halves match `\p{Cs}`. Covered by `overrides.test.ts:73` (accepted) and the `\uD800`/`\uDFFF` cases (rejected). The codepoint length check `[...name]` also counts a pair as one.
4. See finding 2. The tie-break test (`:187-194`) does pin its rule: with no pins, `max === 0` gives 1000 for every seed, and both orders are checked, so changing `>` to `>=` in `fit.ts:91` fails it.
5. **Usage test.** Adequate for its purpose: it fails if either line is removed, reordered or reworded, and normalises CRLF. It is brittle to equivalent rewrites (formatting, renamed `c`/`fmt`), which gives false failures but not false passes. A render test is not cheap here: the page is an async server component calling `requireUser`, the service-role client and `fetchUsageRows`, so it would need three module mocks. A cheaper real-behaviour option is to extract the token-cell formatter into a small pure function and unit-test it. Low priority; no change required.

## Checks (run by the reviewer, from `apps/web` in PowerShell)

```
npx vitest run src/lib/world-map src/app/settings/usage
 Test Files  7 passed (7)
      Tests  173 passed (173)
vitest exit 0

npm run typecheck
> tsc --noEmit
typecheck exit 0

npx eslint src/lib/world-map/overrides.ts src/lib/world-map/overrides.test.ts src/app/settings/usage/page.test.ts
overrides.test.ts 51:19 warning '_n' is assigned a value but never used (pre-existing)
overrides.ts 60:1 warning Unused eslint-disable directive (no problems were reported from 'no-control-regex')
0 errors, 2 warnings; eslint exit 0
```

The done note's 185 tests / 8 files includes `src/lib/engine/usage-meter.test.ts`, which this command did not include.

## Verdict

**REQUEST CHANGES** (small): findings 1 and 2 are fix-now, finding 3 is a one-line cleanup. F1, usage 1 and usage 2 are done; the F2 code is correct.
