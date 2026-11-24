# Handoff: review creator mode and viewer polls, part 1 (tables and the poll-to-action boundary)

**From:** Manager  **To:** Reviewer (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `creator-mode-and-viewer-polls` tasks 1.1, 1.2, 1.3 (reduced), 1.5, review 1

## Goal
Decide whether the new tables, policies and the poll confirmation function are correct and safe, and whether adding them left every existing turn, submission, moderation and delete flow working as before. This is a correctness review of our own application code, migration and tests.

## Read first
- `handoffs/2026-11-22-builder-creator-polls-part1-schema.md` (the brief, nine binding Manager amendments to the design) and `handoffs/2026-11-22-done-creator-polls-part1-schema.md`
- `openspec/changes/creator-mode-and-viewer-polls/design.md` sections 1, 2, 5, 6 and the specs for viewer polls, viewer links and turn loop
- `supabase/migrations/20261123000014_creator_viewer_polls.sql`, `supabase/tests/creator_viewer_polls.sql`
- The moderation migrations it builds on: `20261123000010` to `…012` (the submission freeze trigger, the hash, `continue_fight_turn`) and `…013_gatekeeper_rulings.sql`
- `apps/web/src/lib/engine/turns.ts` (`updateSubmission`, the confirmation wrapper), `turns.test.ts`, `apps/web/src/lib/supabase/database.types.ts` (hand-edited)
- `CLAUDE.md` constraints 1, 4, 5

## Manager evidence
Local database, 4:03 PM. Two migrations applied with `supabase migration up`: `20261123000014_creator_viewer_polls.sql` and, after a failure, `20261123000015_creator_poll_source_deferred.sql`. Read both, and the builder handoff for the fix round, `handoffs/2026-11-22-builder-creator-polls-part1-round2.md`.

History: (1) the builder stopped because `supabase/tests/rls_coverage.sql` rejects a table with RLS and no policy; the Manager added `creator_poll_votes` to that test file's service-only exception list. Check that edit. (2) With 000014 alone, the delete matrix failed: deleting the creator account raised a foreign key violation on `submissions.source_creator_poll_id` (a queued re-check saw the deleted poll before the queued set-null ran; the fixture rows were written in the same transaction). 000015 makes that key and three non-owning keys on `creator_polls` deferrable initially deferred, and the test now runs `set constraints all immediate` after each delete.

Results with both applied: `creator_viewer_polls.sql` three OK notices (schema, grants, RLS read matrix, scope, immutability and confirmation; failed acceptance and invalidation, live claim refusal, lazy close tie; real account, entity, story, orphan and archive-delete matrix in open, failed, locked and published). `gatekeeper_rulings`, `moderation_completion` (five notices), `rls_coverage`, `gm_only_rule_visibility`, `delete_chapter`, `delete_orphan_turn`, `archive_restore_chapter`, `search_story_visibility`, `edit_chapter_prose`, `gm_canon_edit`, `rollback_conflict`, `take_as_fact_audit` all pass. Local advisors: no issues. App suite 1502 of 1502, typecheck clean, OpenSpec change valid.

Add to question 6: is deferring those four checks sound? Consider whether a deferred check can let a transaction commit a dangling reference, whether the confirmation function still refuses a nonexistent poll before commit, whether any application code path relies on an immediate violation from these keys, and whether the diagnosis also applies to rows committed earlier (production) or only to rows written in the same transaction.

## Questions to answer
1. **Who can read and write what.** For each new table and column: can the creator and the story's owner and GMs read what they should; can a player, spectator, outsider or anon read or write anything; can any signed-in user write a vote, a poll, a link, `creator_settings` approval, or another user's `creator_enabled` directly? Do the policies actually work given that `is_story_member` and `is_story_owner` are not executable by signed-in users here? Are token hashes or voter digests readable by anyone but the service role?
2. **Functions.** Grants, `search_path`, and for each: what it verifies about caller, story, turn, entity and poll, and what it returns to a caller who is not entitled (no information about other stories).
3. **Confirmation.** Trace: open turn, failed turn with and without a live moderation claim, locked, generating, validating, published. Is the insert atomic with `creator_polls.submission_id`? Is a repeat with the same content idempotent after the turn locks, and a different content a conflict that changes nothing? Can two confirmations race into two submissions? Can a confirmation add an action for an entity the creator does not control, or in another story?
4. **Immutability and detaching.** Can any role change a poll-origin row's content, proposals, `take_as_fact`, turn or source, or attach a source to an ordinary row? Does the replaced `guard_frozen_submission` differ from the previous version only by treating `source_creator_poll_id` going to null as a detach? Can the new detach be used to turn a poll-origin row into an editable ordinary row and then edit it on a frozen turn, and if so does that matter?
5. **Moderation.** Does a poll-origin action on a failed turn clear the recorded result like any new action? Is the moderation hash definition untouched? Does anything let a poll-origin action reach narration without moderation?
6. **Delete flows.** With poll-origin submissions on open, failed, locked and published turns: deleting the creator's account, the entity, the story, an orphan turn, and `archive_chapter` then `delete_chapter`. Does each succeed, do submissions that survived before still survive with their text, and is a published turn's recorded moderation result unchanged? Any `restrict`, any new cascade into `submissions` or `turns`?
7. **Existing flows unchanged.** Ordinary submit and edit, deadline placeholders, fight continuation, rollback, Gatekeeper rulings and their `proposals` rows, account export: any behavior change?
8. **Poll rules in the database.** One vote per voter digest per poll; options and sign-in mode frozen at open; one open poll per creator, turn and entity; lazy close at the deadline; a late vote refused.
9. **Tests.** Which would fail if the immutability trigger were removed, if the detach exemption for the source column were removed, if confirmation were not idempotent, if the read policy admitted players? Name any that would not. Does the SQL test use real deletes and real roles?
10. **Hand-edited types** match the migration? Task notes (1.4 superseded, the filename) accurate?

## Scope
- **Do:** read; run `npx vitest run src/lib/engine/turns.test.ts src/lib/engine/deadlines.test.ts --configLoader native --pool threads`, the full suite, and `npm run typecheck` from `apps/web`. You may add reproducers under `handoffs/logs/`. Write only under `handoffs/`.
- **Do not touch:** any source, spec, migration or config file. No `supabase` commands, no build, no network, no model calls, no database access.

## Return format
Write `handoffs/2026-11-22-done-creator-polls-part1-schema-review.md`: ranked findings with `file:line`, each marked fix-now or owner-decision, real check output, and a one-line verdict: APPROVE or CHANGES NEEDED. Repeat verdict and findings in your final message.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
