# Done: campaign import job 6 fix

1. Context policy: `campaign-importer-configured.ts` now imports `DEFAULT_CONTEXT_POLICY` from `@/lib/memory/schemas` (the same source the legacy importer and `universes.ts` use; the engine's `context.ts` has a different, unrelated constant) and passes `contextPolicy: { ...DEFAULT_CONTEXT_POLICY, canon_compression: 'summary' }` to `createUniverse`. New test "passes the explicit summary context policy to createUniverse" failed with the line removed and passes with it.
2. Mojibake: `campaign-importer.ts` 14 lines (4, 11, 18, 53, 60, 139, 146, 164, 170, 224, 230, 338, 344, 401): double-encoded em dash restored to the em dash HEAD has, nothing else on those lines. `universes.ts` line 161 only. Not fixed (out of scope, same defect): `universes.ts` lines 23, 24, 30, 40, 48, 170, 291, 347, 409 (comments only). Note `git diff` on universes.ts has many hunks from earlier uncommitted work, so the "line 161 only" check can only be judged for this job's edit.
3. Canary: added `rules/last.md` whose last section is a `### GM-private` block at end of file with no trailing newline, secret `lastSectionSecret`; the existing loop asserts it is absent from public sinks and present in private canon.
4. Missing space: the review's line 418 is stale; the real spot is `scripts/run-import.ts:70` (`||phase` to `|| phase`).

Checks (from apps/web): `npx vitest run src/lib/import`: 23 files, 263 tests passed. `npm run typecheck`: exit clean, no errors. `grep -i hunter|naruto` on the configured importer: no output.
Skipped: nothing. Legacy `importCampaign` untouched.

## Follow-up: stray U+009D

Removed the single C2 9D byte pair on line 161 of `apps/web/src/lib/engine/universes.ts` (after the em dash) with a Node Buffer script; nothing else touched, line endings kept. Offset 7491.
- `git diff -U0` now has no hunk for line 161 (it matches HEAD there); 9 C2 9D occurrences remain, all in the out-of-scope comment lines. `git diff --stat` for the file still shows 137 insertions, 25 deletions from earlier uncommitted work.
- `npx vitest run src/lib/import src/lib/engine/universes`: first run 1 file failed to load (290 tests passed, no failure message captured); rerun: 24 files passed, 315 tests passed.
- `npm run typecheck`: tsc --noEmit, exit 0, no errors.
