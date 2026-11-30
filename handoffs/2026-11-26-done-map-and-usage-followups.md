# Done: HxH map F1-F3 and usage follow-ups (2026-11-26)

Builder: Claude Sonnet subagent. Needs review by another model.

## Changed
- `apps/web/src/lib/world-map/overrides.ts`: import `BOUNDS`; `validatePins` now rejects `widthKm` unless it is a safe integer within `BOUNDS.widthKm` (100..10000), before anything else (F1). `CONTROL` regex now also matches U+FFFE, U+FFFF, U+202A-U+202E, U+2066-U+2069 and lone surrogates (`\p{Cs}` with `u` flag), all written as `\u` escapes (F2). Note: `CONTROL` is shared, so the `source` field gets the same stricter check.
- `apps/web/src/lib/world-map/overrides.test.ts`: new tests for the bad-character list and a valid astral name; widthKm test (undefined, NaN, Infinity, 99, 10001, 1000.5, MAX_SAFE_INTEGER+1 rejected; 100 and 10000 accepted); exact breakdown assert in the "seed fit" fixture (landOk 2/3, islandOk 0/1, nearOk 1/1, score 583, derivation in comment); tie-break test replaced by two different seeds with an empty pin list (score 1000, earlier wins in both orders) (F3).
- New `apps/web/src/app/settings/usage/page.test.ts`: source-level guards (page is an async server component). Confirms `.order('created_at')` then `.order('id')` desc before `.range`, and '-' for all three token cells when `tokensReported` is false. `page.tsx` already had both (lines 42-43, 138-140), so it was not changed.

## Checks
- `npx vitest run src/lib/world-map src/app/settings/usage src/lib/engine/usage-meter.test.ts`: 8 files, 185 tests passed.
- `npm run typecheck`: exit 0.
- Bytes (all LF, CR=0): overrides.ts 6922, overrides.test.ts 10067, page.test.ts 1039. My earlier CRLF count was a faulty grep, so I cannot confirm the original line ending; if the originals were CRLF, the edit tool normalised them to LF. Please check the diff for whole-file line-ending noise.

## Skipped / caveats
- The usage test is a source-text check, not a render test. It would fail if either line were removed or reordered, but not on equivalent rewrites.
- No git, build, DB, network or model calls. Generated map files and pins were not opened.
