# Done note: review of image style nits (2026-11-25)

Reviewer: Claude Sonnet. Verdict: APPROVE.

1. Tightened test (`chapter-illustration.test.ts:649-659`) asserts that every row inserted during the re-run carries RETRY_MARKER (non-empty and `every(e === RETRY_MARKER)`). If the marker were dropped (`chapter-illustration.ts:177`), inserted errors would be null and the test would fail. Yes.
2. `state.imageInsertErrors` is declared at line 31, pushed at 182 and 193 (both insert paths), reset in `beforeEach` at line 269. Independent. OK.
3. `media-gateway.ts:155-160`: doc comment now reads "Render one illustration image from an illustrator-role prompt." Style-neutral. A diff was not possible (no git per rules), so "only the comment changed" is not verified beyond the surrounding lines looking untouched.

Nits (non-blocking): the second-stall exhausted case relies on the existing test at lines 661-671, which is adequate. The `.every` assertion is guarded by a length > 0 check, good.

## Check
`npx vitest run chapter-illustration media-gateway` (apps/web):
```
 Test Files  3 passed (3)
      Tests  72 passed (72)
   Start at  02:16:07
   Duration  342ms
```
