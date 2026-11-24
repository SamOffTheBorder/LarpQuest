# Handoff: dice Phase B part 1, round 2: fixes from review 1

**From:** Manager  **To:** Builder (the part 1 author)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` tasks 2.1 to 2.3, override half of 2.4, 2.5, round 2

## Goal
Close findings F1 to F7 of `handoffs/2026-11-22-done-dice-phase-b1-schema-review.md` (verdict CHANGES NEEDED). Read that note in full first: it has line numbers, probes and the list of 39 mutations with the six that were missed. The decisions below settle every item the reviewer left open.

## State
Migration `20261123000020_dice_resolution.sql` has **not** been applied anywhere, so edit that file in place: no follow-up migration. Verify exactly as in round 1, inside one transaction that rolls back.

## Manager decisions (binding)
1. **F1, tests.** Add a test aimed at each rule the mutations showed unprotected or protected only by accident: faces that disagree with the die sum; a submission that belongs to another turn; the 20-per-actor limit counting GM-requested rolls as well as free rolls; a free roll carrying a success count, an outcome, a tier, a binding or hidden flag (each on its own); and the rules M11, M24 and M35 that were caught only by a table constraint. Fix the assertion that cannot fail (events readable by members, test line 416), assert the `denied` value computed near line 440, remove the dead code near line 236. Add regression cases for: archive plus `delete_chapter` with rolls attached, and deleting the account of an override author, both under `set constraints all immediate`.
2. **F2, modifier bound.** `modifier_total` is bounded to -100..100, as design D1 bounds a field contribution (the literal constant keeps its own -1000..1000). The modifier list is a JSON array of at most 8 entries. The function does not try to re-add the list (the pool model uses its contribution as dice, not as a sum); say so in a comment.
3. **F3, free rolls carry nothing but dice.** A roll without a check key must have: no objective, no resolution snapshot, no modifiers and a modifier total of zero, no outcome, tier, target or success count, not binding, not hidden. Enforce in the function and, where it can be expressed, as a table check. Whether a check key is valid for the story's dice model stays a TypeScript registry decision (constraint 1): do not add model names to SQL. Record in the done note that the TypeScript part must refuse a configured check when the resolved model does not define that check key.
4. **F4, text and grants.** Bring `specs/dice-resolution/spec.md`, design D3, the Risks and Migration Plan sections, and the wording of tasks 2.1 and 2.2 in line with the Manager amendments (three tables in this part, lifecycle follows the story, append-only by grants, no RESTRICT, no blocking triggers). Edit the text where it is; keep the amendments section as the record of why. Scenarios keep exactly four hashtags and the change must still validate. **Grants (decided):** `service_role` gets SELECT and INSERT on the three tables and nothing else, so even the server cannot rewrite or delete a receipt; cascades and set-null still work because referential actions do not run as the caller. Prove both in the test: as `service_role`, UPDATE and DELETE on each table are refused, and deleting a story, a turn, a submission, an entity and an account still succeeds.
5. **F5, settings race.** `set_story_resolution` locks the story row and the story's unpublished turn rows before it checks that no turn is locked, generating or validating, so a turn lock running at the same moment either sees the new settings or makes the settings change refuse.
6. **F6, replay.** Authorization (membership and current role) runs before the replay lookup. A request key that exists for the same story is a replay only when the same actor sent it for the same turn with the same hash; a different turn, a different actor or a different hash is a conflict (DR409). A replay of a hidden roll by someone who is no longer owner or GM is refused like any forbidden request. A unique-key collision from two simultaneous requests is caught and answered the same way, never as a raw database error.
7. **F7.** `set_story_resolution` arguments `p_model` and `p_config` are nullable in `database.types.ts`.
8. The five `deferrable initially deferred` clauses: the reviewer showed they are not needed and harmless. Remove them (simpler is better), keep the column-list `set null`, and keep the lifecycle tests passing under `set constraints all immediate`.

## Scope
- **Do:** `supabase/migrations/20261123000020_dice_resolution.sql`, `supabase/tests/dice_resolution.sql`, the dice entries in `apps/web/src/lib/supabase/database.types.ts`, the dice OpenSpec change (`design.md`, `specs/dice-resolution/spec.md`, `tasks.md`), the done note.
- **Do not touch:** applied migrations; `20261123000019` and every creator mode file (another job); other SQL tests except `rls_coverage.sql` if the grant change requires it; any TypeScript besides the types file; `.env.local`, `.env.development.local`. Other jobs edit `database.types.ts` too: re-read before each edit, change only your own lines.
- **Database:** rolled-back transactions only, as in round 1. Do not load `20261123000019`. Never `supabase db reset`, `supabase migration up`, `supabase db push`. Afterwards no dice table or function exists in the database.
- No network, no model calls, no commits, no `npm run build`.

## Acceptance checks
- [ ] Rerun the reviewer's missed mutations (M01, M09, M33, M39) and the three caught by accident (M11, M24, M35) against the new test: each is now caught by a test aimed at the rule. Paste the result per mutation. The reviewer's scratch files are listed at the end of its note; make your own copies.
- [ ] The migration and `dice_resolution.sql`, then `rls_coverage.sql`, `delete_chapter.sql`, `delete_orphan_turn.sql`, `archive_restore_chapter.sql`, `creator_viewer_polls.sql`, `gatekeeper_rulings.sql`, in one rolled-back transaction: exit 0.
- [ ] `npm run typecheck` clean; `npm test` totals pasted (failures in files you did not touch are reported, not fixed); `npx openspec validate dice-roll-system` from the repository root exits 0.

## Return format
Append a "Round 2" section to `handoffs/2026-11-22-done-dice-phase-b1-schema.md`: per finding what changed and the test that proves it, mutation results, real check output, final function signatures, anything not done as decided.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None. The Manager applies the migration locally after re-review.

## Round 3 (Manager, after re-review 1): three small fixes
Re-review 1 found F1 to F7 closed and three new items. See the "Re-review 1" section of `handoffs/2026-11-22-done-dice-phase-b1-schema-review.md`. Migration 020 is still unapplied: edit in place.
- **N1 (deadlock, caused by decision 5 above).** `set_story_resolution` locks the story row `for update`, then the turns; recording a roll or submitting an action locks a turn first and then takes a key-share lock on the story through a foreign key. The reviewer reproduced the deadlock with two sessions. Change the story lock to `for no key update` (it does not conflict with the key-share lock foreign keys take), keep the turn locks, and extend the test's source-order check so it requires `for no key update` on the story row and fails on `for update`. Add a comment in the function saying why.
- **N2 (decided: revoke).** `service_role` gets SELECT only on the three dice tables; INSERT is revoked as well. All writes go through the three security definer functions, which are owned by `postgres`. In the test: as `service_role`, a direct INSERT on each table is refused, and the three functions still succeed when called as `service_role`. Update the grant wording in the design and spec text to say select-only for every non-owner role.
- **N3 (test).** The race test near lines 400 to 404 copies a roll with the same id, so it collides on the primary key instead of the request key its label names. Insert the copy with a fresh id so the request-key collision is what the handler answers; also keep a case for the one-binding-check-per-submission collision.
- The table checks (`dice_rolls_nocheck_shape`, `dice_rolls_free_shape`, `dice_rolls_check_shape`, the modifier bounds) are unreachable through the function. Keep them as a second line and add one raw-insert test per check, run as the table owner, so their removal is noticed.
Checks as in round 2: the migration, `dice_resolution.sql` and the listed existing SQL tests in one rolled-back transaction; typecheck; `npx openspec validate dice-roll-system`. Append a short "Round 3" section to the done note. Never anything that commits to the database.
