# Handoff: campaign import job 6, fix the write-review finding

**From:** Manager  **To:** Builder (not Claude Opus, which reviewed this)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest (StoryForge)  **Task id:** `campaign-import-config` job 6 fix

## Goal
Privacy review part 2 (`handoffs/2026-11-23-done-campaign-import-config-write-review.md`) returned REQUEST CHANGES with one fix-now item. Fix it, plus two small items, so the Manager can run the local import tonight.

## Read first
- The review note above: fix-now item 1, later items 4, 5 and 6.
- `apps/web/src/lib/import/campaign-importer-configured.ts` (around lines 93-98) and its test; `campaign-importer.ts:262` (legacy passes a context policy); `apps/web/src/lib/engine/universes.ts` (`DEFAULT_CONTEXT_POLICY`, `canon_compression`, line 161).

## What to do
1. **Context policy (fix-now).** Pass an explicit `contextPolicy` to `createUniverse` from the configured importer: `{ ...DEFAULT_CONTEXT_POLICY, canon_compression: 'summary' }` (Manager's choice: the reviewer's recommendation; it keeps plot threads within budget). Import the default from where the engine exports it; no engine change for this. Add a test that asserts the exact policy reaches `createUniverse`.
2. **Garbled characters (review nit 6).** `campaign-importer.ts` lines 53 and 60 (and the other garbled characters in that file, about 14) and `universes.ts:161` (the summarizer prompt) contain mis-encoded characters that are not in `git show HEAD:<file>`. Restore each affected line's characters to what HEAD has, changing nothing else on those lines. `universes.ts` may be touched for this line only. Report every line you changed.
3. **Canary gap (review item 5).** Add a canary case where the private section is the last section in its file. The other gaps are later work; leave them.
4. Missing space at `scripts/run-import.ts:418` (review nit 6).

## Scope
- **Do:** the files named above and their tests; your done note.
- **Do not touch:** anything else under `src/lib/engine/`, `campaign-audience.ts`, `entity-block-parser.ts`, `campaign-preflight.ts`, `campaign-plan-types.ts`, migrations, `HunterXHunterLarp/`, `package.json`, any `.env*` file (do not read them either), the vaults. No new dependency. No deletes. No git commands that change anything. Do not tick tasks.
- **Do not run** `scripts/run-import.ts`, any database, model, network or build step, and never `supabase db reset`.

## Acceptance checks
- [ ] New contextPolicy test fails before the change and passes after.
- [ ] `git diff` of `universes.ts` touches line 161 only; legacy `importCampaign` behaviour unchanged.
- [ ] From `apps/web`: `npx vitest run src/lib/import` and `npm run typecheck`, output pasted as it is.
- [ ] `grep -i -n "hunter\|naruto" apps/web/src/lib/import/campaign-importer-configured.ts` prints nothing.

## Return format
Write `handoffs/2026-11-23-done-campaign-import-config-6-fix.md`: what was done item by item, files and lines changed, checks with real output, failed or skipped.

## If blocked
Write what stopped you in the note.

## Gate
REVIEW GATE still applies: a different model re-checks this before the import runs.
