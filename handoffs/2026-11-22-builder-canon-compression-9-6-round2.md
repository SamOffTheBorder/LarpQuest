# Handoff: canon compression 9.6, round 2: usage logging on the import path

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` task 9.6, round 2

## Goal
Close the findings of `handoffs/2026-11-22-done-canon-compression-9-6-review.md` (verdict CHANGES NEEDED). Read that note first.

## Findings and Manager decisions (binding)
1. **P1, fix now.** `apps/web/src/lib/import/campaign-importer.ts` (around line 247) calls `createUniverse(..., undefined, undefined, story.modelConfig)`. With no usage recorder supplied, `createUniverse` falls back to the no-op recorder, so every canon compression call made during an import (separate or combined, successful or failed) writes no `usage_log` row. That breaks project constraint 8 ("every model call writes a `usage_log` row, including calls that fail after tokens were billed"). The gap predates task 9.6 but task 9.6 added a new model path behind it.
   - The importer passes a real usage recorder and a real budget guard to `createUniverse`, built the same way the app's other server-side callers build them for a story (find how story creation or universe publishing from the app does it and reuse that; do not invent a second mechanism). Usage is attributed to the story being imported and to whoever pays for that story's calls under the existing rules.
   - If the importer cannot build them with what it has in hand (for example it runs as a script without a user session), stop and describe exactly what is missing in the done note instead of guessing.
   - Then make the omission hard to repeat: `createUniverse` and `publishUniverseVersion` must not silently use a no-op recorder when a canon bible is supplied. Either make the recorder and guard required parameters, or throw a typed error when a bible is present and no real recorder was passed. Choose the smaller change that keeps every existing caller and test honest, and list every caller you touched.
2. **P3, do it (small).** Strengthen the audience tests in `universes.test.ts`: give the mocked model different outputs derived from each audience's sentinel, and assert separately that the public result is stored in the public version data and the private result in the private data, so that swapping the two bibles or the two destinations fails a test.
3. The reviewer's note on call counts is correct and needs a wording fix only: when the combined call is invalid twice and falls back, the provider sees four requests (two combined attempts, then two separate calls), not three. Correct the paragraph in `docs/docs/reference/model-roles.md` if it says otherwise, and the test title if it implies three provider requests.
4. No change to prompts, schemas, the `passes` config, or the settings action.

## Scope
- **Do:** `apps/web/src/lib/import/campaign-importer.ts` and its test; `apps/web/src/lib/engine/universes.ts`, `universes.test.ts`; other callers of `createUniverse` / `publishUniverseVersion` only as far as decision 1 requires; `docs/docs/reference/model-roles.md` (decision 3 only); the done note.
- **Do not touch:** migrations, SQL tests, `database.types.ts`; `roles.ts`; creator mode files (`apps/web/src/lib/creator`, `app/viewers`, `app/overlay`, `app/api/creator`, `app/settings/creator`, `app/stories/[storyId]/creator-*`), the Sentry setup files, `rate-limit.ts`; dice files; `package.json`; `.env.local`, `.env.development.local`. Other jobs are editing those right now: a typecheck or test failure located only in them is theirs, report it and do not fix it (three known TS2379 errors in `creator-actions.ts` are from a build in progress).
- From `apps/web`: `npm test -- --configLoader native --pool threads`, `npm run typecheck`. No database commands, no network, no model calls, no `npm run build`, no git branch or commit steps.

## Acceptance checks
- [ ] A test that fails without the fix: an import with a canon bible records usage through a real recorder for each compression attempt (assert on the recorder calls reaching the mocked persistence, not on a stand-in recorder that the test itself supplies to `createUniverse`).
- [ ] A test that a canon bible with no real recorder cannot silently proceed (per the option you chose).
- [ ] The strengthened audience tests fail when the two bibles or the two destinations are swapped (show it once, then restore).
- [ ] Focused files and the full suite pass; typecheck is clean apart from failures located only in files of other jobs (paste the output).

## Return format
Append a "Round 2" section to `handoffs/2026-11-22-done-canon-compression-9-6.md`: what changed and why, callers touched, tests by name, real check output, anything not done as decided.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None.
