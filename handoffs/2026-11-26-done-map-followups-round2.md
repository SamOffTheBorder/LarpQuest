# Done: HxH map follow-ups, round 2 (2026-11-26)

Builder: Claude Sonnet subagent. Files changed: `apps/web/src/lib/world-map/overrides.ts`, `overrides.test.ts` only (fit.ts touched temporarily for a mutation, restored byte-identical).

## Fixes

1. Bad characters now `\u` escapes in `overrides.test.ts:69` (`￾ ￿ ‪-‮ ⁦-⁩ \uD800 \uDFFF`); the `Café` on :73 is now `Café`. Byte scan (PowerShell and `grep -P '[^\x00-\x7F]'`): overrides.test.ts bytes > 127 = 0, overrides.ts = 0.
2. Added island pin `isl` on land (same point as m1, so on the main component) to the seed-fit fixture. Breakdown now `landOk 3/4, islandOk 0/2, nearOk 1/1`; score 588 (got 10, max 17). Mutation reasoned and run: `p.component !== main` to `=== main` in fit.ts:54 makes `isl` count (islandOk 1) and the test FAILED ("scores deterministically with a breakdown", deep-equal mismatch). fit.ts restored (byte length equal); suite green afterwards.
3. overrides.ts: the eslint still reported "Unused eslint-disable directive" even with the directive directly above the regex (the rule does not fire on `\u` escapes), so I deleted the directive and kept the comment above the regex. Deviation from the brief wording; `npx eslint src/lib/world-map/overrides.ts` now prints nothing, exit 0.

## Checks (from apps/web, PowerShell)

```
npx vitest run src/lib/world-map
 Test Files  6 passed (6)
      Tests  171 passed (171)
npm run typecheck   -> tsc --noEmit, no output, passes
npx eslint src/lib/world-map/overrides.ts -> no output, exit 0
```

Line endings: overrides.ts CR 0, LF 156; overrides.test.ts CR 0, LF 202 (both LF).

## Incident

My first scripted edit of overrides.test.ts failed mid-write and left it empty (the file is untracked, so no git copy). I rebuilt it in full from the review-time read of the file with only the intended changes. Reviewer: diff the test against the original contents by eye; all 171 tests pass.

## Open questions

None.
