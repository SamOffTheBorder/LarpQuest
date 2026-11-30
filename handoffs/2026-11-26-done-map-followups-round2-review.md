# Review: HxH map follow-ups, round 2 (2026-11-26)

Reviewer: Claude Opus subagent (author was Claude Sonnet). Standard: `handoffs/2026-11-26-builder-map-followups-round2.md`. Review only; no files under review were edited, and no scratch files were needed.

## Verdict

**APPROVE** for the round 2 scope (findings 1-3 of the prior review are fixed). One unrelated typecheck failure in another file is flagged for the Manager (finding 1 below); it is not caused by this work.

## Findings (ranked)

1. **owner-decision / Manager (not this change).** `npm run typecheck` fails: `src/lib/import/vault-universe.ts(224,102): error TS1516: A character class range must not be bounded by another character class.` The line holds mojibake (`/[\s-â€-—]+/u`, an en/em dash class decoded as cp1252). That file's mtime was 00:56:35, then 00:56:39, during my run, so another agent is editing it right now. It is the only tsc error, so `src/lib/world-map` typechecks clean. The builder's "typecheck passes" was true when they ran it. Whoever owns `vault-universe.ts` needs to fix the encoding (write the dashes as `–—`).
2. **note, no action.** Fix 3: removing the directive is correct for the current config. `npx eslint --print-config` shows that neither `no-control-regex` nor `no-misleading-character-class` is enabled, so the directive was dead. Forcing the rules on (`--rule 'no-control-regex: error'`) fires `61:17 Unexpected control character(s) in regular expression: \x00, \x1f`. So if the project ever turns on `eslint:recommended`, `overrides.ts:61` will need the directive back. `no-misleading-character-class` does not fire.
3. **note, no action.** `fit.ts` matches the prior review on the island rule (`:51-55`, check at `:54`). The prior review cited the tie-break `>` at `fit.ts:91`, but in the current file it is at `:93` (`:91` is `const world = generateWorld(...)`). The rest of the file lines up with the prior citations and the done note's "byte length equal", so I take this as a miscount in the prior review rather than a two-line change. Without git (out of scope) I cannot prove the file is byte-identical. Current state: 4070 B, LF 97, CR 0, no bytes >127. The Manager can confirm with `git diff -- apps/web/src/lib/world-map/fit.ts` (fit.ts is tracked if the round 1 files were).
4. **note, no action.** `overrides.test.ts:51` `'_n' is assigned a value but never used` (eslint warning, already there before this change).

## Questions answered

1. **Escapes.** Yes. `overrides.test.ts:69` lists 13 escapes: `￾ ￿ ‪-‮ ⁦-⁩ \uD800 \uDFFF`, the same 13 characters the prior review listed. `:73` is now `'Café \u{1F3F0}'` (accepted case; the astral pair is still covered). Byte scan: overrides.test.ts 0 bytes >127, overrides.ts 0 bytes >127. In single-quoted JS strings these escapes produce the real code units, and the test builds `'a' + ch + 'b'`, so trim, length and id checks cannot reject it. Each case therefore exercises `CONTROL` (`overrides.ts:61`).
2. **Island pin.** Yes. The fixture now adds `isl` (island kind) at m1's exact point (`:165`). The test's own breakdown proves the mutation fails: `landOk 3` means `isl` is placed, with the same nearest vertex as m1, so the same component. `islandOk 0` means that component is `main`. Note that if m2 had been on a different component, the 1-1 tie could have gone to m2's component and given `islandOk 1`. Inverting `!==` to `===` at `fit.ts:54` makes `isl` count (`islandOk 1`; the score would be 705), and the deep-equal at `:177` and `toBe(588)` at `:179` fail. Arithmetic checked: got 3·3+0+1 = 10, max 3·4+2·2+1 = 17, floor(10000/17) = 588. One limit: dropping the `!== null` guard is still not caught, because `isl` has a non-null component. That is acceptable, since water pins never reach that loop (they are in `rejected`), and the guard only matters when a land pin has no nearest land vertex. fit.ts: see finding 3.
3. **eslint directive.** Correct under the current config; see finding 2. Output: `npx eslint src/lib/world-map/overrides.ts` prints nothing, exit 0.
4. **Rebuilt test file.** I read all of it and compared it against the prior review's line citations and the round 1 done note. All expected tests are present and none are weakened: the bad-character list (13 entries, `:68-74`), the astral accept, widthKm (all 7 rejects and both accepts, `:75-82`), names/controls/whitespace, the coordinate bounds, ids/near, the source/payload bound, placement/water/determinism, rendering/escaping/byte stability, the exact breakdown (now `:177-179`), the two-seed tie-break with both orders and score 1000 (`:189-196`), and the candidate bound. The line shifts (+2 after `:164`) match the added pin and the extra comment line. The test count is 171, the same as the prior review's world-map count (173 minus the 2 usage tests). LF went from 200 to 202 (+2 lines), and bytes from 10067 to 10312, in line with the escapes replacing the literals (`‪` is 6 bytes against 3) plus the new lines. Nothing looks lost.
5. **Checks** below.

## Checks (reviewer, from `apps/web` in PowerShell)

```
npx vitest run src/lib/world-map
 Test Files  6 passed (6)
      Tests  171 passed (171)
vitest exit 0

npm run typecheck   (run twice)
> tsc --noEmit
src/lib/import/vault-universe.ts(224,102): error TS1516: A character class range must not be bounded by another character class.
typecheck exit 2   <- unrelated file, being edited concurrently (finding 1)

npx eslint src/lib/world-map/overrides.ts src/lib/world-map/overrides.test.ts
overrides.test.ts 51:19 warning '_n' is assigned a value but never used
0 errors, 1 warning; eslint exit 0

npx eslint --rule 'no-control-regex: error' --rule 'no-misleading-character-class: error' src/lib/world-map/overrides.ts
61:17 error Unexpected control character(s) in regular expression: \x00, \x1f  no-control-regex   (probe only)
```

Byte and line-ending scan ([IO.File]::ReadAllBytes):

| File | Bytes | >127 | CR | LF |
|---|---|---|---|---|
| overrides.ts | 6877 | 0 | 0 | 156 |
| overrides.test.ts | 10312 | 0 | 0 | 202 |
| fit.ts | 4070 | 0 | 0 | 97 |

Both changed files are still pure LF, and the counts match the done note.
