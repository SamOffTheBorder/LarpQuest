# Done: profile library slice 1A cleanup (L1-L5)

Builder: Claude Sonnet subagent. Date: 2026-11-26. No git, build, database, network or model calls.

## Changes
- **L1** `apps/web/src/lib/engine/universes.test.ts` (v1/v2 test): v2 row is now inserted before v1, so a loader without the version filter returns v2 and fails. Mutation: temporarily removed `.eq('version', version)` from `universe-version-loader.ts` (in place, with a backup; restored byte-identical, verified with `cmp`, CR/LF 95/95 unchanged, not a scratch copy). Result: 2 failed (the new test and the loadMergedUniverseVersion test), 32 passed.
- **L2** `openspec/changes/profile-character-library/tasks.md:6` and `specs/base-character-fields/spec.md` (line 33 and line 49) now name `universe-version-loader.ts` instead of `memory-worker.ts`. `openspec validate profile-character-library`: `Change 'profile-character-library' is valid`.
- **L3** `apps/web/src/lib/engine/base-fields.test.ts` scan regex now catches multi-line lists, aliases (`schema:entity_schema`) and trailing spaces. Self-test extended with those three forms. Not covered: `select('*')` on `universe_versions`, and a column list assembled by concatenation or a variable at runtime.
- **L4/L5** `universes.test.ts` line 4 CR removed.

## Line endings (CR / LF)
| File | Before | After |
|---|---|---|
| universes.test.ts | 1 / 827 | 0 / 828 (LF; one new comment line) |
| base-fields.test.ts | 0 / 187 | 0 / 190 (LF) |
| tasks.md | 34 / 34 | 34 / 34 (CRLF) |
| spec.md | 185 / 185 | 185 / 185 (CRLF) |
| universe-version-loader.ts | 95 / 95 | 95 / 95 (restored) |

Note: the earlier done note's CRLF table was wrong (see review L4); I did not edit that note.

## Acceptance
`npx vitest run src/lib/engine/universes.test.ts src/lib/engine/base-fields.test.ts` (from apps/web):
```
 Test Files  2 passed (2)
      Tests  50 passed (50)
```
