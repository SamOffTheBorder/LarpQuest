# Done: audience split, round 3 (finish finding A)

## What was done
- `apps/web/src/lib/import/campaign-audience.ts` `sectionEnd` (about lines 54-58): removed the setext branch. Inside a private section only an ATX heading at the same or a higher level (or end of file) ends it. Fail closed.
- `apps/web/src/lib/import/campaign-audience.test.ts`:
  - Added 4 tests (dashes, equals, second paragraph on top of underline, whitespace-only blank line), all private. Before the change all 4 failed.
  - Changed the keep test (was "ends a private setext section at the next heading of the same or higher level"), now "fails closed: a setext heading after a private section stays private". Why: per the Manager decision, a setext heading after a private section now stays private; an ATX heading of the same level still ends it (asserted).
  - Removed unused `priv` in the real-file loop.

## Checks
- Before the change: `npx vitest run src/lib/import/campaign-audience.test.ts` -> 5 failed | 61 passed (the 4 new tests plus the changed keep test).
- After: `npx vitest run src/lib/import` -> Test Files 23 passed (23), Tests 308 passed (308). This includes the existing count checks (25/1/3, 17/1/4, 37/11/9) and the real-file interleave checks; no count test changed.
- `npm run typecheck` -> `tsc --noEmit` clean, no output.
- `grep -i -n "hunter\|naruto"`: no hits in `campaign-audience.ts`. The test file has 2 pre-existing hits (lines 49 and 100), path strings `'../../HunterXHunterLarp'` used to read the real files. Not removed (out of scope); the checklist expected none.

## Failed / skipped
Nothing failed. No DB, model, network or build step run. No git commands. I did not separately print the 25/1/3, 17/1/4, 37/11/9 counts; I relied on the existing tests that pass.
