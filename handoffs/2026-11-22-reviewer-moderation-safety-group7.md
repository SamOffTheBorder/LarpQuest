# Handoff: review moderation safety before batching (group 7)

**From:** Manager  **To:** Reviewer (Codex B)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` tasks 7.1 to 7.3, review 1

## Goal
Decide whether the turn loop now guarantees that a chapter is only narrated after a recorded moderation result for exactly the submissions being narrated, that a turn left in `locked` by a moderation error can be recovered, and that nothing else about turns, submissions or publication changed. This is a correctness review of our own application code, migration and tests.

## Read first
- `handoffs/2026-11-22-builder-moderation-safety-group7.md` (the brief) and `handoffs/2026-11-22-done-moderation-safety-group7.md` (both rounds, root cause, scenario-to-test table)
- `openspec/changes/model-tiers-and-pass-consolidation/specs/room-safety/spec.md`, `design.md` sections D2, D3a and "Manager review of revision 2", tasks 7.1 to 7.3
- `handoffs/2026-11-22-done-review-spec-model-tiers-and-images.md`, findings M1 to M4 (the original evidence)
- `supabase/migrations/20261123000010_moderation_completion.sql`, `supabase/tests/moderation_completion.sql`
- `apps/web/src/lib/engine/turns.ts`, `turn-state.ts`, `apps/web/src/lib/moderation/moderate.ts` and their tests; the fixture changes in `deadlines.test.ts` and `exit-criterion.test.ts`; `apps/web/src/lib/supabase/database.types.ts` (hand-edited)
- Compare with `git show HEAD:<path>` for the three production files. Other jobs changed `turns.ts` today too (GM-only visibility: private rules loading and validator inputs): separate those edits from this job's and say which is which.
- `CLAUDE.md` constraints 2, 3, 4, 5 and 8

## Manager evidence (local database)
Migration applied with `supabase migration up`. `moderation_completion.sql`: `Moderation completion: grants, RLS, fencing, recovery, hashes, retained rows and continuation provenance OK.` RLS coverage OK. All other SQL tests pass (`gm_only_rule_visibility`, `delete_chapter`, `delete_orphan_turn`, `archive_restore_chapter`, `search_story_visibility`, `edit_chapter_prose`, `gm_canon_edit`, `rollback_conflict`, `take_as_fact_audit`). Local advisors: no issues. App suite 1382 of 1382, typecheck clean.
Background you need: in this schema, signed-in users cannot read or write `turns` or `submissions` directly (the membership helper used by those policies is not executable by them, since migration `20260813000001`); the application uses the service client after its own role checks. The SQL test was rewritten to assert that. Do not treat that older condition as a finding against this change, but do say if this change depends on it.

## Questions to answer
1. **The guarantee.** From every entry point that can lead to narration (lock, generate, retry of a failed turn, deadline sweep, continuation of a fight, any worker or route), is there any path that reaches the Gatekeeper or the narrator without a completed pass or flag whose recorded hash matches the current submissions? List the entry points you traced.
2. **Recovery.** Moderator transport error, timeout, auth error and budget refusal at lock: what state is the turn left in, can it be retried, and are all submission rows byte-identical afterwards (constraint 4)? A legacy turn already `locked` with no result: what happens on generate and on retry? A block: does the turn reopen with a safe reason and no downstream effects?
3. **Concurrency.** Two lock or retry calls at once; a slow moderator finishing after another recovery changed the state or the submissions; a claim that expires. Can a stale completion authorize narration, or can two generations start?
4. **The hash.** What exactly is hashed, is it stable across retries and copied rows, and does any edit to a submission, `take_as_fact`, or membership of the set change it? Can a submission be inserted or changed after moderation and still be narrated?
5. **Continuations.** Is the parent's result inherited only for identical copied content from a published parent in the same story, and does a missing or mismatched proof leave the child retryable without affecting the parent's publication (constraint 2)?
6. **What players can read.** Do moderation reasons and error messages shown to members contain only fixed text and the model's reason for their own submissions, with no provider diagnostics and nothing from GM-only rules or private canon? Is the moderator's input limited to content rating and the submitted text?
7. **Migration.** New columns and functions: grants, `search_path`, delete actions on foreign keys, RLS unchanged in effect, no change to any already published row, and whether replacing `continue_fight_turn` and adding the submission trigger can break an existing flow (opening a turn, submitting, editing a submission before lock, AI placeholder submissions in the deadline sweep, import of historical chapters, deleting an orphan turn, rollback).
8. **Behavior otherwise unchanged.** For a normal turn (moderation passes), is the sequence of model calls, their inputs and the published result the same as before, apart from the recorded proof? Any added model call, any changed prompt, any usage row missing (constraint 8)?
9. **Tests.** Which tests would fail if the generation prerequisite were removed, if the hash comparison were removed, or if recovery from `locked` were removed? Name any that would not. Were the two fixture updates limited to supporting the new functions, with no assertion weakened?
10. **Hand-edited types.** Does `database.types.ts` match the migration?

## Scope
- **Do:** read; run `npx vitest run src/lib/engine/turns.test.ts src/lib/engine/turn-state.test.ts src/lib/moderation/moderate.test.ts src/lib/engine/deadlines.test.ts src/lib/engine/exit-criterion.test.ts --configLoader native --pool threads`, the full suite, and `npm run typecheck` from `apps/web`. Write only your done note and logs under `handoffs/`.
- **Do not touch:** any source, spec, migration or config file. No `supabase` commands, no build, no network, no model calls, no database access.

## Return format
Write `handoffs/2026-11-22-done-moderation-safety-group7-review.md`: ranked findings with `file:line`, each marked fix-now or owner-decision, real check output, and a one-line verdict: APPROVE or CHANGES NEEDED. Repeat verdict and findings in your final message.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
