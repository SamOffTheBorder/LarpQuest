# Handoff: audience split, round 2 of the fixes

**From:** Manager  **To:** Builder (not Claude Opus, which reviewed this)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest (StoryForge)  **Task id:** `campaign-import-config` audience fixes 2

## Goal
The review `handoffs/2026-11-23-done-campaign-import-config-audience-fixes-review.md` returned REQUEST CHANGES. Fix its fix-now items only. Ambiguous text must go private (fail closed).

## Read first
- That review note: findings A, 12, B, C, and the fix-now part of E.
- `handoffs/2026-11-23-builder-campaign-import-config-audience-fixes.md` and its done note (`...-audience-fixes.md` under `done-`).
- `apps/web/src/lib/import/campaign-audience.ts` (around lines 10-11 and 57-59) and `campaign-audience.test.ts` (lines 53 and 113).

## What to do
1. **A (regression):** a `---` or `===` line directly after private body text (no blank line) must not end the private section or release its body. The text stays private, as it did before the round-1 fixes.
2. **12:** the tests at `campaign-audience.test.ts:53` and `:113` must check the actual lines, not count newlines. Make sure `interleaves` (or what replaces it) also covers the real-file reconstruction case.
3. **B/C:** labels with up to 3 emphasis characters, mixed or triple (`***GM-private***:`, `**_GM-private_**`), and headings where the label is followed by punctuation or `'s` (`## GM-private's notes`, `## GM-private.`) must be treated as private. The reviewer suggests the lookahead `(?![\p{L}\p{N}])`. Check that it does not make ordinary public words containing the label private by accident.
4. **E (fix-now part):** a footnote continuation after two blank lines must stay private. The 2-space-indent variant is an owner decision, so leave it.

Add a test for each of these that fails before your change and passes after it.

## Scope
- **Do:** `campaign-audience.ts`, `entity-block-parser.ts` (only if needed), their tests, and your done note.
- **Do not touch:**
  - D, the double BOM, the code-span heading and the escaped hyphen: these are owner decisions. Leave them, including the round-2 test that pins D.
  - Owner items 5, 7, 9, 10, 14, 15 and 16.
  - Any other file, migrations, `HunterXHunterLarp/` (read-only; never quote GM-private text from it), `package.json`, `.env*` (do not read these either), the vaults.
- No new dependency, no deletes, and no git commands that change anything.
- **Do not run** any database, model, network or build step, and never `supabase db reset`.

## Acceptance checks
- [ ] Each new test fails before your change and passes after it. Show both runs.
- [ ] The real-file entity counts are unchanged: 25/1/3, 17/1/4, 37/11/9.
- [ ] Run these from `apps/web` and paste the output as it is: `npx vitest run src/lib/import` and `npm run typecheck`.
- [ ] `grep -i -n "hunter\|naruto"` over both modules prints nothing.

## Return format
Write `handoffs/2026-11-23-done-campaign-import-config-audience-fixes-2.md` covering:
- each item and what was done;
- the files and lines changed;
- each check with its real output;
- anything that failed or was skipped.

## If blocked
Write what stopped you in the note.

## Gate
REVIEW GATE: a model other than you re-checks this work.
