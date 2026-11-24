# Handoff: moderation safety before batching (group 7), re-review 1

**From:** Manager  **To:** Reviewer (Codex B)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` tasks 7.1 to 7.3, re-review 1

## Goal
Decide whether findings R1 to R5 of your review are closed and whether the follow-up introduced anything new, so group 7 can be closed. This is a correctness review of our own application code, migration and tests.

## Read first
- `handoffs/2026-11-22-done-moderation-safety-group7-review.md` (your review)
- `handoffs/2026-11-22-done-moderation-safety-group7.md`, section "Round 3" (root causes, changes, new tests)
- `supabase/migrations/20261123000011_moderation_followups.sql` (new) with `20261123000010_moderation_completion.sql` (unchanged) for context; `supabase/tests/moderation_completion.sql` (extended)
- `apps/web/src/lib/engine/turns.ts` (locked branch of `recoverStaleGeneration`), `apps/web/src/app/stories/[storyId]/turns/[turnId]/generate/route.ts`, `apps/web/src/lib/engine/turns.test.ts` (section on application moderation recovery entry points), `apps/web/src/lib/supabase/database.types.ts`

## Manager decisions the builder worked to
- R1: recovery must be reachable from the real route and action handlers, and must never cancel a moderation claim that is still live.
- R2: submissions on a `failed` turn stay editable; such an edit clears the recorded moderation result so the next attempt moderates the edited set.
- R3: referential set-null updates of `submissions.user_id` and `entity_id` are allowed in every turn status.
- R4: the lineage reference is `on delete set null (moderation_source_turn_id)`; the child keeps its own recorded result. This replaces the Manager's earlier cascade instruction, which was wrong.
- R5: fix the hand-edited `open_turn` return type.

## Manager evidence (local database, 2:43 PM)
`supabase migration up` applied `20261123000011` only. `moderation_completion.sql` printed all four OK notices (original block; failed edits, claim serialization and locked recovery; user and entity set-null across frozen statuses; parent chapter purge and orphan turn deletion). `rls_coverage`, `gm_only_rule_visibility`, `delete_chapter`, `delete_orphan_turn`, `archive_restore_chapter`, `search_story_visibility`, `edit_chapter_prose`, `gm_canon_edit`, `rollback_conflict`, `take_as_fact_audit`: all pass. Local advisors: no issues found. App suite 1400 of 1400, typecheck clean.

## Questions to answer
1. R1 to R5: closed or not, each with `file:line`.
2. **Set-null maintenance during an active generation.** In the replaced `guard_frozen_submission`, a maintenance update on a turn in `generating` or `validating` clears the recorded result and writes `failure_reason = 'moderation_pending'` while the status stays as it was. Trace what the in-flight generation then does: can it still publish, does it publish with no recorded result on the turn, and is the turn left in a consistent, retryable state either way? Is setting `failure_reason` on a turn that has not failed harmful to any reader of that column? Same question for `locked` with a live claim (the claim is cleared by the maintenance update: what does the in-flight moderator's completion do?).
3. **The maintenance test.** Is the condition exact: only `user_id` and/or `entity_id` going from a value to null, every other column equal? Does the existing touch trigger on `submissions` (which changes a timestamp) run before or after this guard, and does that ordering make the comparison fail or pass by accident? Can an ordinary service-side update be shaped to qualify as maintenance while changing what gets narrated (for example, does nulling `entity_id` change the narrated content or the hash)?
4. **Failed-turn edits.** Edit first then claim; claim first then edit; edit while the retry is between moderation completion and the generation claim. In each, is the set that is narrated the set that was moderated?
5. **`recover_turn_moderation`.** Authorization, grants, `search_path`; what it returns for a turn that is not `locked` and whether the callers treat each return value correctly; whether an expired claim's late completion is refused after recovery.
6. **The route change.** For both modes, is anything now reachable by a member who could not reach it before? Does a locked turn with a live claim return a clear in-progress response with no model call? Is the non-moderation stale-generation recovery unchanged?
7. **Lineage.** After the parent is removed, can the child still be retried and published on its own recorded result, and does a child whose own result was inherited (not moderated itself) remain valid or become retryable with a fresh moderation?
8. **Tests.** Which new tests would fail if (a) the route stopped calling recovery, (b) the live-claim check were removed from recovery, (c) the failed-edit invalidation were removed, (d) the maintenance exemption were removed, (e) the reference went back to cascade? Name any that would not. The SQL fixture exercises both lock orderings in one session, not two sessions: is that sufficient for the claims made?
9. Anything in the spec, design or tasks that no longer matches the code.

## Scope
- **Do:** read; run `npx vitest run src/lib/engine/turns.test.ts src/lib/engine/turn-state.test.ts src/lib/moderation/moderate.test.ts src/lib/engine/deadlines.test.ts src/lib/engine/exit-criterion.test.ts --configLoader native --pool threads`, the full suite, and `npm run typecheck` from `apps/web`. Write only under `handoffs/`.
- **Do not touch:** any source, spec, migration or config file. No `supabase` commands, no build, no network, no model calls, no database access.

## Return format
Append a "Re-review 1" section to `handoffs/2026-11-22-done-moderation-safety-group7-review.md`: findings by `file:line`, each marked fix-now or owner-decision, real check output, and a one-line verdict: APPROVE or CHANGES NEEDED. Repeat verdict and findings in your final message.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
