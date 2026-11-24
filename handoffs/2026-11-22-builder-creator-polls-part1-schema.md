# Handoff: creator mode and viewer polls, part 1: tables and the poll-to-action boundary

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `creator-mode-and-viewer-polls` tasks 1.1, 1.2, 1.3 (reduced), 1.5

## Goal
Add the database base for creator mode: the creator capability flag, per-member creator settings, viewer links, polls and votes, and one atomic way for a creator to turn a closed poll's result into their character's action for the turn. No pages, routes or UI in this part.

## Read first
- `openspec/changes/creator-mode-and-viewer-polls/`: `design.md` sections 1, 2, 5 and 6, `specs/creator-viewer-polls/spec.md`, `specs/creator-viewer-links/spec.md`, `specs/turn-loop/spec.md`, tasks group 1
- What changed under this design after it was written (all applied locally, do not edit): `supabase/migrations/20261123000010_moderation_completion.sql`, `…011_moderation_followups.sql`, `…012_moderation_hash_scope.sql`, `…013_gatekeeper_rulings.sql`; and the review trail `handoffs/2026-11-22-done-moderation-safety-group7-review.md` (findings R2, R3, R4, R6)
- `supabase/migrations/20260812000003_turns_and_submissions.sql` and later changes to `submissions` (grep), `story_members` and `profiles` definitions and policies
- `apps/web/src/lib/engine/turns.ts`: `createSubmission`, `updateSubmission`; `apps/web/src/lib/engine/deadlines.ts`
- `supabase/tests/moderation_completion.sql` and `gatekeeper_rulings.sql` (the pattern for SQL tests here)
- `CLAUDE.md` constraints 1, 4, 5

## Manager amendments to the design (binding)
The design's section 6 was written before the moderation work. Since then a trigger on `submissions` (`submissions_freeze`, function `guard_frozen_submission`) locks the turn row and refuses every insert or ordinary update, from any role, unless the turn is `open` or `failed` with no live moderation claim; and `continue_fight_turn` already creates its turn open, copies, then locks, in one transaction. So:

1. **Do not build a general `insert_submission_if_open` path.** Do not reroute `createSubmission` for ordinary actions, do not change deadline placeholders, do not redefine `continue_fight_turn`, do not revoke existing insert grants or policies. The existing trigger is the insertion boundary. Task 1.4 is superseded: leave it unchecked and add one line under it saying so and why. (Two writers adding an action for the same entity at the same instant is an existing condition outside this change.)
2. **One function for poll confirmation.** A service-only security-definer function with a fixed `search_path` that, in one transaction: locks the poll row; closes it lazily if its deadline has passed; checks that the caller is the poll's creator, still a member with the capability and still controls the poll's entity, and that poll, turn, entity and story agree; inserts the submission with `source_creator_poll_id`, `content` and `proposals = {text: content}` as `submitAction` does, `take_as_fact = false`; and writes `creator_polls.submission_id`. The turn-state rule is enforced by the existing trigger: do not duplicate it, but map its refusal to a clear typed result. Idempotent on the unique `source_creator_poll_id`: the same creator repeating the same content gets the original row back, even after the turn has locked; different content or entity is a conflict and changes nothing.
3. **Poll-origin actions are immutable, with one exception.** A separate trigger refuses any change to a row whose `source_creator_poll_id` is set, or any attempt to set or change that column on an existing row, for every role including owner and GM. The exception is detaching: `user_id`, `entity_id` or `source_creator_poll_id` going from a value to null with every other column equal (account, entity or poll removal) is always allowed. `updateSubmission` in `turns.ts` also refuses a poll-origin row with a clear message before touching the database.
4. **Detaching must keep working in every turn status (the R3 lesson).** `guard_frozen_submission` treats only `user_id` and `entity_id` as detachable. Replace it (create or replace, in this migration, same signature and grants, otherwise unchanged) so `source_creator_poll_id` going to null is detachable too. The moderation hash is not changed: it stays `content, proposals, take_as_fact`.
5. **Delete actions (the R4 lesson).** Decide each new foreign key by ownership: votes belong to their poll; polls and links belong to their story and creator; a poll does not own the turn, the entity or the submission it points to, and a submission does not own its poll. No `restrict`. Nothing here may block or change deleting a story, a user, an entity, an orphan turn, or `archive_chapter` then `delete_chapter`, and none of them may delete a submission that would have survived before this change. Prove it with real deletes in the SQL test.
6. **Policies that really work.** In this schema signed-in users cannot execute `is_story_member` or `is_story_owner` (see the moderation done note, Round 2), so a policy built on them denies everyone. Write the new tables' select policies with a helper that signed-in users can execute (see how `gatekeeper_rulings` and the private-universe tables do it) or with direct `story_members` subqueries, and assert with real roles that the creator and the story's owner and GMs can read and that players, spectators, outsiders and anon cannot. No client writes on any new table; votes have no client policy at all.
7. **`profiles.creator_enabled` and `story_members.creator_settings`** as the design says, with a database check that the settings value is a JSON object. A member must not be able to change `role`, `user_id`, `story_id` or the approval part of their settings through any existing update policy: check what `story_members` allows today and report it; add no broad member update policy.
8. **Migration file:** `supabase/migrations/20261123000014_creator_viewer_polls.sql` (this replaces the filename in tasks 1.1 and 1.2; update the task text). RLS in this migration for every new table (constraint 5).
9. No model call is added anywhere. No genre, universe, media-type or plugin-slug branch in engine code.

## Scope
- **Do:** the migration; `supabase/tests/creator_viewer_polls.sql`; `apps/web/src/lib/supabase/database.types.ts` by hand; in `apps/web/src/lib/engine/turns.ts` only `updateSubmission` (the refusal) and a small exported function that calls the confirmation function and maps its results to typed outcomes; tests in `turns.test.ts`; task checkboxes 1.3 when complete (1.1, 1.2, 1.5 are checked by the Manager after running the SQL) and the notes on 1.4 and the filename.
- **Do not touch:** applied migrations; moderation and Gatekeeper code paths; `evaluateTurnProposals`; `deadlines.ts`; `roles.ts`, gateway, image, bake-off, dice, Cloudflare files; any page, route or component; `package.json`, the lockfile, campaign folders, `.env*`. Do not revert anything you did not write.
- **Database:** no Docker in your sandbox. No `supabase` commands, never `supabase db reset`. The Manager applies the migration with `supabase migration up` and runs the SQL test through `docker exec -i supabase_db_storyforge psql`. You cannot run SQL, so read it twice: an earlier test file failed on an unparenthesized `case` inside a PL/pgSQL `if` condition.
- No model calls, no network, no commits, no `npm run build`. Tests: `npm test -- --configLoader native --pool threads`. Run file-editing scripts from the project root.

## Acceptance checks
- [ ] SQL test (the Manager runs it): grants and `search_path` of every new function; RLS on all three tables with the read matrix of amendment 6 and no client write; one vote per poll and voter digest; cross-story poll, turn or entity refused; a poll's title, options and sign-in mode cannot change after open; one open poll per creator, turn and entity.
- [ ] Confirmation: succeeds on an `open` turn and on a `failed` turn with no live claim; refused with a clear result on `locked`, `generating`, `validating` and `published`; identical repeat returns the original row, also after the turn locks; different content is a conflict; a non-creator, a creator who lost membership or entity control, and a poll that is not closed are refused; the poll's `submission_id` is set in the same transaction.
- [ ] Immutability: owner, GM, the creator and the service role cannot change a poll-origin row's content, proposals, `take_as_fact`, turn or source; an ordinary row cannot be given a source.
- [ ] Moderation still holds for poll-origin actions: on a `failed` turn the confirmation clears the recorded moderation result like any other new action; the hash of a turn is the same with and without the source column value.
- [ ] Real deletes, each with a poll-origin submission present on `open`, `failed`, `locked` and `published` turns: the creator's account, the entity, the story, an orphan turn, `archive_chapter` then `delete_chapter`. Each succeeds; submissions on surviving turns survive with their text; the published turn's recorded moderation result is unchanged.
- [ ] All existing SQL tests keep passing (the Manager runs them); say which, if any, you expect to be affected.
- [ ] Unit tests: `updateSubmission` refuses a poll-origin row for every role without a database write; the confirmation wrapper maps success, repeat, conflict, refused state and refused actor to distinct typed outcomes.
- [ ] Focused files, the full suite and `npm run typecheck` pass (paste totals); `npx openspec validate creator-mode-and-viewer-polls` exits 0.

## Return format
Write `handoffs/2026-11-22-done-creator-polls-part1-schema.md` from `~/.agents/templates/done-note.md`: what changed and why, each foreign key with its delete action and reason, what `story_members` update policies allow today, files, tests by name, real check output, the SQL commands for the Manager, anything you could not do as decided.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None for the build. The hosted database is changed only with the owner's approval.
