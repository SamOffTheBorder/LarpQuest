## 1. Database — schema, shared helper, lifecycle functions

- [x] 1.1 Create migration `supabase/migrations/20260905000003_chapter_lifecycle.sql`: `ALTER TABLE chapters ADD COLUMN archived_at timestamptz, ADD COLUMN archived_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;` plus partial index `chapters_archived_idx ON chapters (story_id) WHERE archived_at IS NOT NULL`.
- [x] 1.2 In the same migration, add PL/pgSQL helper `_reverse_chapter_diffs(p_chapter_id uuid, p_user_id uuid, p_evidence_prefix text) RETURNS TABLE(entity_id uuid, field text, outcome text)` — lift the reversal loop body verbatim from `rollback_chapter` (reverse `is_reversal = false` history rows newest-first, skip + report a field whose current value ≠ what this chapter set it to, write a compensating append-only row per reversal). Does NOT set `rolled_back_at`.
- [x] 1.3 In the same migration, `CREATE OR REPLACE FUNCTION rollback_chapter` and `delete_chapter` to call `_reverse_chapter_diffs` instead of their inline loops; bodies otherwise unchanged. Add to `delete_chapter` a guard: raise `check_violation` if `archived_at IS NULL`.
- [x] 1.4 In the same migration, `CREATE FUNCTION archive_chapter(p_chapter_id uuid, p_user_id uuid)` and `restore_chapter(...)` — set / clear `archived_at` + `archived_by`; raise `check_violation` on archive if already archived, on restore if not archived; raise `no_data_found` if the chapter is missing.
- [x] 1.5 In the same migration, `CREATE FUNCTION delete_orphan_turn(p_turn_id uuid, p_user_id uuid)` — verify the `turns` row is `published` and no `chapters` row shares its `story_id` + `turn_number`; `DELETE` it; raise `check_violation` otherwise.
- [x] 1.6 In the same migration, `CREATE FUNCTION edit_chapter_prose(p_chapter_id uuid, p_user_id uuid, p_new_prose text) RETURNS TABLE(reversed_count int, conflict_count int, changed boolean)` — `SELECT ... FOR UPDATE`; reject if `archived_at IS NOT NULL`; if `p_new_prose` byte-equals `prose` return `(0,0,false)`; else call `_reverse_chapter_diffs`, `UPDATE chapters SET prose = p_new_prose, extraction_status = 'pending', extracted_diffs = NULL`, upsert the `extraction_queue` row to `status='queued', attempt_count=0, claimed_at=NULL, last_error=NULL`, return counts + `true`.
- [x] 1.7 In the same migration, `REVOKE EXECUTE ... FROM public, anon, authenticated` on `_reverse_chapter_diffs`, `archive_chapter`, `restore_chapter`, `delete_orphan_turn`, `edit_chapter_prose`.
- [x] 1.8 Apply locally: pipe the migration through `docker exec -i supabase_db_storyforge psql -U postgres -d postgres`; confirm no errors.

## 2. Database — tests

- [x] 2.1 Confirm `supabase/tests/rollback_conflict.sql` still passes after the `_reverse_chapter_diffs` refactor (run it; assertions unchanged).
- [x] 2.2 Confirm `supabase/tests/delete_chapter.sql` still passes; add an assertion that purging a non-archived chapter raises.
- [x] 2.3 New `supabase/tests/edit_chapter_prose.sql`: a chapter applies two diffs, a later edit changes one field elsewhere, `edit_chapter_prose` reverses the clean diff, reports the conflict, sets `extraction_status='pending'`, re-queues extraction, and a byte-identical re-edit is a no-op. Transactional (`begin; ... rollback;`).
- [x] 2.4 New `supabase/tests/archive_restore_chapter.sql`: archive leaves `prose`/`turn_number`/history/entity `data` untouched; restore clears the flags; double-archive and restore-of-live both raise. Transactional.
- [x] 2.5 Run `supabase/tests/rls_coverage.sql` and `supabase db advisors --linked`; confirm no new RLS or `search_path` gaps introduced by this migration.

## 3. Generated types

- [x] 3.1 Hand-edit `apps/web/src/lib/supabase/database.types.ts` `Functions` block (alphabetical): add `archive_chapter`, `restore_chapter`, `delete_orphan_turn`, `edit_chapter_prose` signatures; keep the existing `delete_chapter` entry. `npm run typecheck` clean.

## 4. Engine — chapters.ts

- [x] 4.1 Add `ChapterArchivedError` and `ChapterNotArchivedError` classes; export `ArchivedChapter` / archive-view row types.
- [x] 4.2 `archiveChapter(chapterId, userId, storyId)` and `restoreChapter(...)`: `isOwner` guard, call the RPC, map `check_violation` → typed error, `revalidatePath` handled by the action layer.
- [x] 4.3 Update `deleteChapter` to map the new `check_violation` (`archived_at IS NULL`) to `ChapterNotArchivedError`.
- [x] 4.4 `listArchivedChapters(storyId, userId)`: owner-only; returns archived chapters (with `reversed`/`conflict` hints unavailable — just the rows) and orphaned `published` turn rows (`turn_number`, `created_at`).
- [x] 4.5 `deleteOrphanTurn(turnId, userId, storyId)`: `isOwner` guard, call RPC, map errors.
- [x] 4.6 `editChapterProse(chapterId, userId, storyId, newProse)`: `requireRole(storyId, userId, ['owner','gm'])`, call `edit_chapter_prose` RPC, return `{ reversedCount, conflictCount, changed }`, map archived-chapter error.
- [x] 4.7 Exclude `archived_at IS NOT NULL` in `listChapters` for all callers (not just non-managers). Add the filter and a colocated test in `chapters.test.ts`.

## 5. Engine — narrator revision

- [x] 5.1 In `turns.ts` (or a new `chapter-revision.ts` under `lib/engine/`), add `reviseChapterWithNarrator(chapterId, userId, storyId, instruction)`: `requireRole(['owner','gm'])`; reject archived chapter.
- [x] 5.2 Context assembly: if `chapters.turn_id` is non-null, rebuild the `Turn` and reuse `buildTurnContext`; if null, assemble a reduced context (story row, current entities, the 5 chapters with lower `turn_number`, no submissions) via the same `assembleContext` inputs.
- [x] 5.3 Call `streamNarration` with `role: 'narrator'`, model from `context.modelConfig`, `userPrompt = <base prompt/recap> + "\n\n## Revision instruction\n" + instruction + "\n\nRewrite the chapter accordingly. Output only the revised chapter prose."`. No hardcoded model string.
- [x] 5.4 On `result.completed && result.prose.trim().length > 0`: call `editChapterProse(chapterId, userId, storyId, result.prose)` so revision funnels through the same reconcile-and-requeue path. Else: throw `NarratorRevisionError`, leave the chapter untouched (the `usage_log` row from `streamNarration` still records spend).
- [x] 5.5 Unit-test `reviseChapterWithNarrator` with a mocked `streamNarration`: success replaces prose via `edit_chapter_prose`; failure/empty leaves prose unchanged; asserts no submission rows are read/written; asserts the model came from `model_config`.

## 6. Server actions

- [x] 6.1 In `rollback-actions.ts` (or a new `chapter-actions.ts`): `archiveChapterAction`, `restoreChapterAction`, `deleteOrphanTurnAction` — `requireUser`, call engine fn, `revalidatePath` the story page and `/stories/[storyId]/archive`, return typed state.
- [x] 6.2 `editChapterProseAction(storyId, chapterId, prose)`: `requireUser`, length-cap the prose (reject empty / > 200k chars), call `editChapterProse`, `revalidatePath`, return `{ reversedCount, conflictCount, changed }`.
- [x] 6.3 `reviseChapterAction(storyId, chapterId, instruction)`: `requireUser`, length-cap the instruction (reject empty / > 4k chars), call `reviseChapterWithNarrator`, `revalidatePath`, return typed state including a narrator-error message branch.

## 7. UI — chapter card

- [x] 7.1 New `ArchiveChapterButton` (owner-only, confirm dialog): "Archive chapter" → `archiveChapterAction`; on an archived chapter shown in the archive view it renders "Restore".
- [x] 7.2 New `ChapterEditPanel` (client, collapsed by default, owner/GM only): a disclosure toggle on the chapter card. Expanded: a `<textarea>` prefilled with `chapter.prose` + "Save prose" (calls `editChapterProseAction`, shows `Reversed N / M conflicts` or "No change"), and a separate "Revise with narrator" sub-form — instruction `<textarea>` + submit (calls `reviseChapterAction`, disabled-with-spinner while pending, shows narrator errors inline).
- [x] 7.3 Wire into `stories/[storyId]/page.tsx`: add `ArchiveChapterButton` to the header action row (replacing the moved `DeleteChapterButton`); render `<ChapterEditPanel>` in a `CardFooter` for owner/GM. Keep `RollbackButton` as-is.
- [x] 7.4 Remove `DeleteChapterButton` from the chapter card in `page.tsx` (it moves to the archive view in task 8).

## 8. UI — archive view

- [x] 8.1 New route `apps/web/src/app/stories/[storyId]/archive/page.tsx`: `requireUser` + `isOwner` guard, `notFound()` otherwise (mirror `baseline/[turnNumber]/page.tsx`). Lists archived chapters (title, turn number, prose preview) and orphaned turn rows.
- [x] 8.2 Per archived chapter: "Restore" (`restoreChapterAction`) and `DeleteChapterButton` (now `delete_chapter`, gated by the archived guard) — reuse the existing component, update its copy to note the chapter is being permanently removed.
- [x] 8.3 Per orphan turn row: "Delete turn record" (`deleteOrphanTurnAction`, confirm dialog) — explains this frees the turn number for a new turn.
- [x] 8.4 Empty state when there are no archived chapters and no orphan turns.
- [x] 8.5 Add an "Archive" link to the story page header nav (owner-only), next to "Consistency" / "Members".

## 9. Reader-surface exclusion

- [x] 9.1 `getSharedStoryView` (`share-links`): exclude `archived_at IS NOT NULL`.
- [x] 9.2 `story-export`: exclude archived chapters from every export format; add/adjust a test.
- [x] 9.3 `search_story` (or its app wrapper): exclude archived chapters from results.
- [x] 9.4 Grep `from('chapters')` across `apps/web/src` for any other reader that should skip archived rows; fix and note in the PR.

## 10. Docs & verification

- [x] 10.1 `docs/docs/architecture/` — add a short "Chapter lifecycle after publication" page (hide vs. rollback vs. archive vs. purge vs. in-place edit) and link it from the turn-loop doc. `npm run build` in `docs/` stays clean.
- [x] 10.2 From `apps/web`: `npm test`, `npm run typecheck`, `npm run build` all pass.
- [x] 10.3 Manual check against the live local NarutoLarp story: archive chapter 47, open the archive view, purge it, confirm `stories.current_turn` drops to 46 and the story page no longer shows 47; then delete the orphan turn-47 row and confirm a newly opened turn is numbered 47.
- [x] 10.4 `openspec validate chapter-management` passes; run `openspec archive chapter-management` after implementation is merged.

## 11. Turn-numbering follow-up (auto-cleanup of the orphan turn on purge)

- [x] 11.1 New migration `supabase/migrations/20260905000005_delete_chapter_cleans_orphan_turn.sql`: `_recompute_current_turn(p_story_id uuid, p_include_archived boolean)` helper (max `turn_number` over `turns` ∪ chapters, chapters filtered by `archived_at IS NULL` when `p_include_archived` is false); `REVOKE ... FROM public, anon, authenticated`.
- [x] 11.2 Same migration, `CREATE OR REPLACE delete_chapter`: after deleting the `chapters` row, `DELETE FROM turns WHERE story_id = <s> AND turn_number = <purged chapter's turn_number> AND NOT EXISTS (another chapter at that number)`; then `_recompute_current_turn(story, true)`. Body otherwise unchanged from `20260905000003`.
- [x] 11.3 Same migration, `CREATE OR REPLACE archive_chapter` / `restore_chapter`: call `_recompute_current_turn(story, false)` after flipping `archived_at`, so archiving a trailing chapter steps `current_turn` back and restoring steps it forward. `revoke` re-issued.
- [x] 11.4 Apply locally via `docker exec -i supabase_db_storyforge psql`; confirm clean.
- [x] 11.5 Update `supabase/tests/delete_chapter.sql`: after purging the highest chapter, assert its `turns` row is gone and `current_turn` dropped; add a case where a non-`published` turn holds that number and is left intact.
- [x] 11.6 Update `supabase/tests/archive_restore_chapter.sql`: archiving the trailing chapter drops `current_turn` to the prior number; restore raises it back; archiving a non-trailing chapter leaves `current_turn` alone.
- [x] 11.7 `database.types.ts`: no RPC signature change (helper is internal, `delete_chapter`/`archive_chapter`/`restore_chapter` keep their shapes) — confirm `npm run typecheck` still clean.
- [x] 11.8 Docs: in the "Chapter lifecycle after publication" page, note that purge now removes the chapter's own orphan turn row automatically and archive/restore move `current_turn` with visibility; the archive-view orphan-turn action remains for other orphans.
- [x] 11.9 One-off: apply the same `20260905000005` functions to the live local NarutoLarp DB (already done for the current gap by hand — this is the durable fix). Re-run `openspec validate chapter-management`.
