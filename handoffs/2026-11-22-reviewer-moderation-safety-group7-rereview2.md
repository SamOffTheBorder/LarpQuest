# Handoff: moderation safety before batching (group 7), re-review 2 (finding R6)

**From:** Manager  **To:** Reviewer (Codex B)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` tasks 7.1 to 7.3, re-review 2

## Goal
Decide whether finding R6 is closed without reopening R1 to R5, so group 7 can be closed. This is a correctness review of our own application code, migration and tests.

## Read first
- Your "Re-review 1" section in `handoffs/2026-11-22-done-moderation-safety-group7-review.md`
- `handoffs/2026-11-22-builder-moderation-safety-group7-round4.md` (the Manager's binding decisions) and the "Round 4" section of `handoffs/2026-11-22-done-moderation-safety-group7.md`
- `supabase/migrations/20261123000012_moderation_hash_scope.sql` (new), `supabase/tests/moderation_completion.sql`
- `apps/web/src/lib/engine/turns.ts` (`evaluateTurnProposals`, `recordTakeAsFactException`, `buildProposalSubmissions`), `turns.test.ts` (section on attribution maintenance)
- `openspec/changes/model-tiers-and-pass-consolidation/design.md` D2, `specs/room-safety/spec.md`, `docs/docs/architecture/turn-loop.md`

## The decision being verified
The recorded proof now covers `content, proposals, take_as_fact` of the turn's submissions and no longer `entity_id` or `user_id`. A set-null of attribution never touches the turn, in any status. Stored hashes that matched under the old definition were translated in the migration. Detaching attribution may only make handling stricter (a `take_as_fact` action whose author is gone is ruled by the Gatekeeper instead of bypassing it).

## Manager evidence (local database, 2:55 PM)
`supabase migration up` applied `20261123000012` only. `moderation_completion.sql` printed five OK notices (original block; failed edits, claim serialization and locked recovery; hash translation; attribution maintenance preserving every turn field, live completion and publication proof; parent purge and orphan turn deletion). The other ten SQL tests pass, RLS coverage OK, local advisors no issues. Both `turns` triggers are enabled after the migration. Local turns with a stored hash: 0, so the translation changed no real row here; it is covered by the fixture replay only. App suite 1405 of 1405, typecheck clean, OpenSpec change valid.

## Questions to answer
1. Is R6 closed? Trace the schedule you described (pass committed, generation claimed, attribution detached, worker continues) for `generating`, `validating` and `locked` with a live claim, and say what is recorded on the published turn.
2. **Is the narrower hash sound?** With attribution outside the proof, can any write that the guard permits change what is narrated or how an action is handled (bypass, ruling, which character acts) without invalidating the proof, other than a detach to null? Consider an attribution change from one value to another in each status, duplicate submissions with identical content, and copied continuation rows.
3. **Decision 4.** Is the handling of a `take_as_fact` action whose author or entity is gone always at least as strict as before, at both timings? Does treating a foreign-key violation on the audit insert as "no bypass" hide any other error?
4. **The translation.** Is the update correct and limited to the one column; does it run with the protection trigger active under the migration role on the hosted platform as well as locally; is disabling and re-enabling `turns_touch_updated_at` safe inside the transaction; what happens to a turn whose stored hash did not match?
5. **Tests.** Does the SQL fixture now publish through the real publication function without forcing a status by hand? Which tests fail if the guard went back to clearing the proof on maintenance, or if the hash went back to including attribution? Name any that would not.
6. Are R1 to R5 still closed, and do spec, design and docs match the code?

## Scope
- **Do:** read; run `npx vitest run src/lib/engine/turns.test.ts src/lib/engine/turn-state.test.ts src/lib/moderation/moderate.test.ts src/lib/engine/deadlines.test.ts src/lib/engine/exit-criterion.test.ts --configLoader native --pool threads`, the full suite, and `npm run typecheck` from `apps/web`. Write only under `handoffs/`.
- **Do not touch:** any source, spec, migration or config file. No `supabase` commands, no build, no network, no model calls, no database access.

## Return format
Append a "Re-review 2" section to `handoffs/2026-11-22-done-moderation-safety-group7-review.md`: findings by `file:line`, each marked fix-now or owner-decision, real check output, and a one-line verdict: APPROVE or CHANGES NEEDED. Repeat verdict and findings in your final message.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
