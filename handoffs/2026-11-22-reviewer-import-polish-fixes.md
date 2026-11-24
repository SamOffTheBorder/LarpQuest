# Handoff: re-review import-polish fixes

**From:** Manager  **To:** Reviewer (Codex B)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** campaign-import-polish, re-review 1

## Goal
Decide whether the Builder's fix round closes the three fix-now findings from your 2026-10-22 review, with no new leak or regression, so the Manager can approve the change for a fresh local import.

## Read first
- `handoffs/logs/20261022-201203-2026-10-22-reviewer-import-polish-f80dc4.last.md` (the earlier findings)
- `handoffs/2026-11-22-builder-import-polish-fixes.md` (the fix brief: required behavior per finding)
- `handoffs/2026-11-22-done-import-polish-fixes.md` (Builder's done note) and `handoffs/logs/2026-11-22-import-polish-fixes-dryrun.log`
- The files the done note lists as changed, plus their callers
- `openspec/changes/campaign-import-polish/` (new task group 4 and added scenarios)
- `CLAUDE.md` constraints 1 and 3

The tree is not committed, so there is no diff against the first round. `git diff -- apps/web/src/lib/import` shows both rounds against HEAD; use the done note's file list and the brief to find the fix-round code. A separate chapter-search fix round is in the same tree (`lib/search/`, `chapter-reader.tsx`, `supabase/migrations/20261122000001_*`, `gateway.test.ts`); it is out of scope here.

## Questions to answer
1. **F1 privacy.** Run the dry run or the builders directly against `NarutoLarp/` and search every player-readable output (rule `check` text, canon bible / canon source bundle values, anything `rules/page.tsx` or a universe page renders, the dry-run report) for text from the passages marked `GM-private` in `NarutoLarp/canon-exceptions.md` (for example lines 58, 94 onward, 114). Does any of it survive, whole or as a fragment? Is there a sink the fix missed? Does the block-level rule drop public text it should keep (line 113, the player-facing bullet)? Does it fail closed on shapes it does not recognise?
2. **F1 regression.** Is entity-sheet private stripping unchanged for the nine PC sheets?
3. **F2 counter.** Walk each failure ordering in the import loop. Can any leave a chapter row above `current_turn`, or block a retry? Is a counter ahead of the last chapter really harmless for `open_turn` and publication?
4. **F3 merging.** Are the merge rules structural only (constraint 1: no names, genres or universe terms in engine or importer code)? Check the merge list in the dry-run log for wrong merges (two different people folded together) and for the duplicates you flagged. Any history rows or references that would now point at a dropped name?
5. **Tests.** Do the new tests fail without the fix (spot-check by reading, or by reverting a hunk in a scratch copy outside the tree)? Any assertion so loose it would pass on the old behavior?

## Scope
- **Do:** read; run `npm test` and `npm run typecheck` from `apps/web`, and the dry run. Write only your done note and logs under `handoffs/`.
- **Do not touch:** any source, spec or campaign file. This is a read-only review even though the sandbox allows writes. Do not run `npm run build`, `supabase` commands, or anything that writes to a database.

## Return format
Write `handoffs/2026-11-22-done-import-polish-fixes-review.md`: ranked findings with `file:line`, each marked fix-now or owner-decision, the real output of the checks you ran, and a one-line verdict: APPROVE or CHANGES NEEDED. Repeat the verdict and findings in your final message.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
