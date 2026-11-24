# Handoff: moderation safety (group 7), fix round 4: finding R6

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` tasks 7.1 to 7.3, fix round 4

## Goal
Close finding R6 of the independent re-review: a set-null of a submission's `user_id` or `entity_id` (account or entity deletion) during an active generation clears the turn's recorded moderation result, yet the generation can still publish, leaving a published turn with no recorded result. R1 to R5 are closed and must stay closed.

## Read first
- `handoffs/2026-11-22-done-moderation-safety-group7-review.md`, section "Re-review 1" (finding R6 and answers 2, 3, 4, 8)
- `supabase/migrations/20261123000010_moderation_completion.sql` (`moderation_submission_hash`, lines 15 to 20) and `20261123000011_moderation_followups.sql` (`guard_frozen_submission`). Both are applied locally: do not edit them.
- `supabase/tests/moderation_completion.sql` (the maintenance block, about line 322, which forces `failed` by hand)
- `apps/web/src/lib/moderation/moderate.ts` (`buildModerationPrompt`: the moderator receives the content rating and each submission's `content` only)
- `apps/web/src/lib/engine/turns.ts`: how `take_as_fact` is honored at generation (`evaluateTurnProposals`, `recordTakeAsFactException`)

## Root cause (Manager)
The recorded hash covers `entity_id, user_id, content, proposals, take_as_fact`. Attribution is not something the moderator judges, but because it is in the hash, detaching it made the proof stale, and round 3 answered that by clearing the proof in every unpublished status, including while a generation owns the turn. The Manager's round 3 decision R3 ("allowed in every status") did not say what happens to the proof; that gap is the Manager's.

## Manager decisions (binding)
1. **The proof covers what was judged, not who wrote it.** `moderation_submission_hash` becomes the hash of `content, proposals, take_as_fact` for the turn's submissions, same canonical ordering and encoding as now, without `entity_id` and `user_id`. A detach of attribution therefore never makes a proof stale.
2. **Attribution maintenance touches nothing on the turn, in any status.** In `guard_frozen_submission`, the maintenance branch (exactly as round 3 defines it: only `user_id` and/or `entity_id` going from a value to null, every other column equal) returns without updating the turn: no cleared result, no cleared claim, no `failure_reason`. An in-flight moderator completes normally, an in-flight generation publishes with its recorded result intact, and a locked or failed turn keeps a still-valid result. Ordinary writes are unchanged: open turns accept them, failed turns accept them and invalidate the result, every other status refuses them.
3. **Existing recorded hashes.** In the same migration, before replacing the function, translate stored hashes: for every turn whose `moderation_input_hash` equals the old-definition hash of its current submissions, set it to the new-definition hash. Leave every other row alone (a turn whose rows no longer match stays unmatched and is moderated again on retry, as today). Only this one column changes; say so in a comment. Check that this update passes `turns_moderation_protection` when run by the migration role.
4. **Detaching may only make handling stricter.** Check how generation treats a `take_as_fact` submission whose author no longer exists (`user_id` null): if the bypass would still apply without an author to record in its audit row, or the audit insert would fail, then such a submission is not bypassed and goes through the Gatekeeper like any other action. Report what you found and what you changed. A submission whose entity was removed is narrated as it already is for a missing entity.
5. Update the wording in the OpenSpec change (design D2 and `specs/room-safety/spec.md`) and the docs page so they say what the proof covers. Scenario headers keep exactly four hashtags.

## Scope
- **Do:** one new migration `supabase/migrations/20261123000012_moderation_hash_scope.sql` (hash translation, replaced hash function with the same signature and grants, replaced guard); `supabase/tests/moderation_completion.sql`; `apps/web/src/lib/engine/turns.ts` only for decision 4 if needed; `turns.test.ts`; `database.types.ts` only if a signature changes (none should); the OpenSpec and docs wording.
- **Do not touch:** applied migrations; everything outside the moderation path; `gatekeeper.ts`, `validator.ts`, `private-universe.ts`, `stories.ts`, `roles.ts`, gateway, image, bake-off, dice, creator and Cloudflare files; `package.json`, the lockfile, campaign folders, `.env*`. Do not revert anything you did not write.
- **Database:** no Docker in your sandbox. No `supabase` commands, never `supabase db reset`. The Manager applies the migration with `supabase migration up` and runs the SQL test.
- No model calls, no network, no commits, no `npm run build`. Tests: `npm test -- --configLoader native --pool threads`.

## Acceptance checks
- [ ] SQL test, replacing the hand-forced failure in the maintenance block: for a turn in `generating` and one in `validating`, delete the submitting user and the submitted entity with real deletes, assert the turn row is unchanged (status, result, hash, config, claim, `failure_reason`), then publish through the real publication function without changing the status by hand and assert the published turn keeps its recorded result and that the stored hash equals the current hash. For `locked` with a live claim: the in-flight completion succeeds after maintenance. For `locked` and `failed` with a recorded pass: the generation claim succeeds after maintenance with no new moderation. A null-plus-content update is still refused in frozen statuses.
- [ ] SQL test for the translation: a turn with an old-definition hash matching its rows ends with the new hash; a turn with an unmatched hash is left as it was.
- [ ] R1 to R5 regressions still pass unchanged, except assertions that expected an invalidated result after maintenance: list each changed assertion and why.
- [ ] Unit test through the real engine with the database faked: attribution is detached between the generation claim and context loading, and separately after context loading; in both, the moderated text equals the narrated text, publication succeeds and no moderation field is written by the application. Add the decision 4 test if code changed.
- [ ] Focused five files, the full suite and `npm run typecheck` pass (paste totals); `npx openspec validate model-tiers-and-pass-consolidation` exits 0.

## Return format
Add a "Round 4" section to `handoffs/2026-11-22-done-moderation-safety-group7.md`: root cause, changes, files, tests by name, real output, the SQL commands for the Manager, anything you could not do as decided.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None for the build. The hosted database is changed only with the owner's approval.
