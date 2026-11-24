# Handoff: moderation safety before batching (group 7)

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` tasks 7.1, 7.2, 7.3

## Goal
A turn can never be narrated without a recorded moderation outcome for exactly the submissions being narrated, and a turn stuck in `locked` after a moderation transport error can be recovered. This closes a fail-open path that exists in the code today. No call is merged or batched in this job.

## Read first
- `openspec/changes/model-tiers-and-pass-consolidation/proposal.md`, `design.md` (D2, D3a and the section "Manager review of revision 2", which wins where it disagrees), `specs/room-safety/spec.md`, and tasks 7.1 to 7.3 in `tasks.md`
- `handoffs/2026-11-22-done-review-spec-model-tiers-and-images.md` (findings M1 to M4: the evidence for the bug)
- `apps/web/src/lib/engine/turns.ts` (lock at about line 630, `generateTurn` at about 726 and 760, continuation at about 1178 and 1506), `turn-state.ts` (lines 30 to 35), `apps/web/src/lib/moderation/moderate.ts`
- The latest turn lifecycle migrations under `supabase/migrations/` (grep for `lock_turn`, `claim_generation`, `moderation_status`), and `supabase/tests/rls_coverage.sql`
- `CLAUDE.md` constraints 1 to 8, especially 2 (publication never blocked), 4 (submissions persist; a failed turn is retryable and reuses the originals), 5 (RLS in the creating migration) and 8 (usage log on every call)
- `openspec/changes/gm-only-rule-visibility/design.md` (GM-only rules live in a private table; the moderator must receive none of it)

## Scope
- **Do:** tasks 7.1, 7.2 and 7.3 exactly as written, with their tests. Root cause of the bug goes in the done note.
- **Migration:** one new file, `supabase/migrations/20261123000010_moderation_completion.sql`, plus `supabase/tests/moderation_completion.sql`. New columns or tables carry RLS in this migration, gated through `story_members`; security-definer functions set `search_path` and are granted to `service_role` only unless the spec says a member calls them. Any foreign key states its delete action: rows follow the story (`on delete cascade` from `stories` and `turns`), never `restrict`. Existing rows: a legacy turn with no recorded outcome must be handled as the spec's "Existing stuck lock" scenario, and a turn already `published` is never touched.
- **Do not touch:** the Gatekeeper call shape or count (group 8), the summarizer, beat check or memory worker (group 9, deferred), image code, dice files, creator files, `apps/web/src/lib/ai/roles.ts` tier work, `package.json`, the lockfile, other OpenSpec changes, campaign folders, `.env*`.
- **Work in:** the existing working tree, which holds other jobs' uncommitted work. Before editing `turns.ts`, read its current state; do not revert anything you did not write.
- **Database:** you have no Docker. Do not run any `supabase` command. Write the SQL test so the Manager can run it with `docker exec -i supabase_db_storyforge psql`; follow the style of the existing files in `supabase/tests/`. Never `supabase db reset`.
- No model calls, no network, no commits, no `npm run build` (the Manager runs one build).

## Acceptance checks
- [ ] `npm test -- --configLoader native --pool threads` and `npm run typecheck` from `apps/web` pass (paste totals).
- [ ] A test that fails on today's code: moderator transport error at lock, then `generateTurn` is called; expected zero Gatekeeper and narrator calls and a retryable state with submissions intact.
- [ ] A test for each scenario in `specs/room-safety/spec.md` (name the test next to the scenario in the done note).
- [ ] A test with a secret sentinel string in a GM-only rule: the moderator's prompt input and every member-readable reason contain none of it.
- [ ] A turn that fails for any reason keeps every submission row unchanged (assert on the rows).
- [ ] Publication of a parent chapter is unaffected by a continuation's moderation state.
- [ ] `npx openspec validate model-tiers-and-pass-consolidation` exits 0; tasks 7.1 to 7.3 checked off only for what is complete.
- [ ] `database.types.ts` updated by hand to match the migration (the generator needs Docker); say so.

## Return format
Write `handoffs/2026-11-22-done-moderation-safety-group7.md` from `~/.agents/templates/done-note.md`: root cause, scenario-to-test table, files changed, real check output, the exact SQL commands the Manager should run, and anything in the spec you could not implement as written.

## If blocked
If the spec requires a change outside the scope above, stop and write the question in the done note. Do not widen scope on your own.

## Gate
None for the build. The migration is applied locally by the Manager and to the hosted database only with the owner's approval.
