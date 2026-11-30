# Done: profile library slice 1A review fixes

Builder: Claude Sonnet subagent. Date: 2026-11-26. Handoff: `handoffs/2026-11-26-builder-profile-library-slice1a-fixes.md`. Paths under `apps/web/src`.

## Fixes
1. Old-version test: `lib/engine/universes.test.ts` (v1/v2 loader test), `lib/engine/turns.test.ts` (story pinned to v1 loads v1 with base fields; loader wrapper + versioned universe_versions mock), `lib/engine/dice.test.ts` (pinned-to-v1 test; loader wrapper). Caveat: production code was already correct, so these tests cannot fail without a fix; they close the coverage gap.
2. 1.3a scan: `lib/engine/base-fields.test.ts` now strips comments and flags any column-list literal (quote, constant or template) naming `entity_schema` outside the allow-list, plus a self-test of literal, constant and template forms (fails against the old scan). Allow-list deviation (loader module instead of `memory-worker.ts`) recorded in `openspec/changes/profile-character-library/design.md` (D4, 2026-11-26).
3. Base-key collision: `lib/engine/base-fields.ts` derived mode keeps a same-type schema field (own label and required flag); different type still falls back to base with a note; stored mode unchanged. Tests in `base-fields.test.ts` and `universes.test.ts` (`createUniverse` and `publishUniverseVersion`). design.md note added. The field schema is strict and has no per-field description, so only label and required are covered (the brief's "description" cannot apply).
4. `app/stories/[storyId]/world/schema-actions.ts` line 138 passes `entitySchema`. New test `schema-actions-warnings.test.ts` (fails without the argument).
5. `lib/engine/schema-editing.ts` `assertBaseFieldIntact` blocks only type changes (label-only edit on a clashing stored base field allowed); test in `schema-editing.test.ts`. `lib/research/merge-notes.ts` `schemaDerivationParseNote` plus a line in `app/universes/[draftId]/review/section-review.tsx`; test in `base-fields-research.test.ts`.

## Checks (from apps/web)
- `npx vitest run` on dice, turns, base-fields, universes, schema-editing, schema-editing-publish, research, campaign-importer-configured and the world folder: Test Files 19 passed (19), Tests 350 passed (350). After a final type fix, universes + base-fields re-run: 2 files, 50 passed.
- `npm run typecheck`: still exit non-zero. First run had 3 errors in my test files (base-fields.test.ts:92, universes.test.ts:814 and 822); fixed. Remaining errors: `lib/engine/account-deletion.test.ts(57,63)` TS2322 (a file I did not touch) and `lib/profile/test-support.ts(41,52)`, `(67,27)` TS2379 (slice 2/3, other builder). None are in my files. The vault-universe syntax errors seen by the reviewer did not appear this run.

## Line endings (CR / total lines, all consistent)
dice.test 410/410, turns.test 2496/2496, base-fields.ts 149/149, base-fields.test 187/187 (note: file is CRLF now, not LF as in the 1A note), universes.test 827/827, schema-editing.ts 305/305, schema-editing.test 268/268, merge-notes 33/33, base-fields-research.test 103/103, section-review.tsx 250/250, schema-actions.ts 178/178, schema-actions-warnings.test 36/36, design.md 155/155. Every file is fully CRLF.

## Skipped / notes
- tasks.md not edited. No git, build, db, network or model calls.
