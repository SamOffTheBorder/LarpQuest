# Handoff: review saved Gatekeeper rulings reused on retry (group 8, part 1)

**From:** Manager  **To:** Reviewer (Codex B)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` tasks 8.1 and 8.3, review 1

## Goal
Decide whether each Gatekeeper ruling is now saved once per action and reused when the same turn is generated again, with no change to a first-time generation, to what players can read, or to any delete, rollback or publication flow. This is a correctness review of our own application code, migration and tests.

## Read first
- `handoffs/2026-11-22-builder-gatekeeper-rulings-group8a.md` (the brief, with nine binding Manager decisions, two of which amend design D3a: no separate adjudication lease, no dice fields) and `handoffs/2026-11-22-done-gatekeeper-rulings-group8a.md`
- `openspec/changes/model-tiers-and-pass-consolidation/design.md` D3a, `specs/gatekeeper/spec.md`, tasks 8.1 to 8.4
- `supabase/migrations/20261123000013_gatekeeper_rulings.sql`, `supabase/tests/gatekeeper_rulings.sql`
- `apps/web/src/lib/engine/gatekeeper.ts`, `turns.ts` (`evaluateTurnProposals` and its caller), their tests; `apps/web/src/lib/supabase/database.types.ts` (hand-edited). Compare with `git show HEAD:<path>`; other jobs changed `turns.ts` today (moderation recovery, GM-only rules, take-as-fact audit handling): say which edits belong to this job.
- Readers of `proposals`: `canon-exceptions.ts`, `consistency-report.ts`, and the pages that show rulings
- `CLAUDE.md` constraints 1, 3, 5, 6, 7, 8

## Manager evidence
Local database, 3:16 PM. `supabase migration up` applied `20261123000013_gatekeeper_rulings.sql` only. `gatekeeper_rulings.sql` first failed with a PL/pgSQL syntax error at its line 73 (`if affected <> case when ... then 2 else 0 end then`: the inner `then` ended the `if` condition). The Manager wrapped the `case` expression in parentheses, a one-line change to the test file only; please check that edit too. After it: `Gatekeeper rulings: grants, RLS, idempotence, repair, revisions, provenance, privacy and lifecycle assertions OK.` `moderation_completion.sql` five OK notices; `rls_coverage`, `gm_only_rule_visibility`, `delete_chapter`, `delete_orphan_turn`, `archive_restore_chapter`, `search_story_visibility`, `edit_chapter_prose`, `gm_canon_edit`, `rollback_conflict`, `take_as_fact_audit` all pass. Local advisors: no issues. App suite 1428 of 1428, typecheck clean.

History you need: the build ran in two sessions. The first stopped on a conflict in the handoff (the ruling hash was specified over the rendered prompt, which carries random fence ids); Manager amendment 1 at the end of the builder handoff replaced it with a hash of the stable inputs before fencing. Add to question 2: is the hash derived from the same source as the prompt, so a field added to the prompt cannot be left out of the hash, and does every physical call still get fresh fence ids?

## Questions to answer
1. **Reuse.** For a failed turn generated again with unchanged inputs, a narrator regeneration inside one generation, and a turn recovered from a stale generation: is any Gatekeeper call made, any `proposals` row added, and does the narrator receive the same ruling text as the first time?
2. **The input hash.** What exactly is hashed? Find any input that changes the ruling but not the hash (stale ruling reused wrongly), and any input that changes the hash without changing the question (needless re-ruling and spend). Consider: the submission edited on a failed turn, an entity's data or status changed, a rule or canon text changed, a canon exception added or removed, a GM override of an earlier ruling, the private-context flag, the model changed in settings.
3. **First-time generation unchanged.** Same number of model calls, same role, prompts and schema, one usage row per physical call, same narrator lines, same fallback and suppression behavior, same error propagation for transport, auth, timeout and budget errors?
4. **The atomic write.** Grants, `search_path`, what it verifies about turn, submission and story, behavior when called twice, when the ruling exists but its `proposals` row does not, and when two callers race with the same hash or with different hashes.
5. **What players can read.** Can any member-facing query, page, export or Realtime channel reach the internal ruling table? With private context, is the `proposals` row byte-for-byte what it was before (fixed sentence, nulls)? Is the RLS on the new table correct given that the membership helpers are not executable by signed-in users in this schema?
6. **Delete actions.** Do `delete_orphan_turn`, `archive_chapter` then `delete_chapter`, rollback, entity deletion, user deletion, story deletion and the fight continuation flow all still work, with rulings removed with their turn or submission and `proposals` rows surviving with null links? Is `story_id` ever nulled? Any `restrict`?
7. **Existing data.** Legacy `proposals` rows with null links: unaffected by the unique index, still shown where they were shown, GM override still works on old and new rows?
8. **The stated tolerance.** With no separate lease, two generators racing after a stale recovery may both call the model. Is it true that exactly one ruling is saved, each call has its own usage row, and the loser narrates from the saved ruling? Is there any path where this race is common rather than rare?
9. **Tests.** Which tests fail if reuse were removed, if the hash ignored the submission text, if the projection repair were removed, if the private-context substitution were removed? Name any that would not.
10. **Hand-edited types** match the migration? Docs and task text match the code?

## Scope
- **Do:** read; run `npx vitest run src/lib/engine/gatekeeper.test.ts src/lib/engine/turns.test.ts src/lib/engine/consistency-report.test.ts --configLoader native --pool threads`, the full suite, and `npm run typecheck` from `apps/web`. Write only your done note and logs under `handoffs/`.
- **Do not touch:** any source, spec, migration or config file. No `supabase` commands, no build, no network, no model calls, no database access.

## Return format
Write `handoffs/2026-11-22-done-gatekeeper-rulings-group8a-review.md`: ranked findings with `file:line`, each marked fix-now or owner-decision, real check output, and a one-line verdict: APPROVE or CHANGES NEEDED. Repeat verdict and findings in your final message.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
