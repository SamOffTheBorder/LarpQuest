# Handoff: saved Gatekeeper rulings, reused on retry (group 8, part 1 of 2)

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` tasks 8.1 and 8.3

## Goal
Every Gatekeeper ruling is saved once per action and reused when the same turn is generated again, so a retried or regenerated turn makes no second Gatekeeper call and writes no duplicate `proposals` row. This is the base the batched call (tasks 8.2 and 8.4, a later handoff) is built on. The number of model calls for a first-time generation, the prompts and the narrator's input do not change in this part.

## Read first
- `openspec/changes/model-tiers-and-pass-consolidation/design.md`: section D3a and "Manager review of revision 2"; `specs/gatekeeper/spec.md`; tasks 8.1 to 8.4
- `apps/web/src/lib/engine/gatekeeper.ts` (all of it), `apps/web/src/lib/ai/gatekeeper-schema.ts`, `apps/web/src/lib/engine/turns.ts` (`evaluateTurnProposals` and `recordTakeAsFactException`, about lines 1133 to 1227, and the generation path that calls them, about line 744), their tests
- `supabase/migrations/20260821000001_proposals_and_canon_exceptions.sql` (the `proposals` table), `20261123000010_moderation_completion.sql` and `20261123000011_moderation_followups.sql` (how a turn's generation is claimed, and the delete-action lessons below), `supabase/tests/moderation_completion.sql` (the pattern for SQL tests in this schema)
- `handoffs/2026-11-22-done-moderation-safety-group7-review.md`, findings R3 and R4 (foreign keys that blocked or cascaded real delete flows)
- Readers of `proposals`: `apps/web/src/lib/engine/canon-exceptions.ts`, `consistency-report.ts`
- `CLAUDE.md` constraints 1, 3, 5, 6, 7, 8

## What happens today (verified by the Manager)
`evaluateTurnProposals` calls `evaluateProposal` for every non-bypassed submission each time the turn is generated. `proposals` has no turn or submission column, so each retry of a failed turn calls the Gatekeeper again, can get a different verdict, and inserts another row.

## Manager decisions (binding; they amend D3a where they differ)
1. **Identity of a ruling.** A ruling answers one exact question. Compute an input hash (SHA-256, hex) over a canonical encoding of everything that determines the per-action ruling: the system prompt text, the user prompt exactly as `buildGatekeeperPrompt` produces it, the `privateContext` flag and whether the action is suppressed by a canon exception. The model id is not part of the hash: a settings change does not re-rule an action already ruled. Same turn, same submission, same hash: reuse the saved ruling with no model call. A different hash (the submission was edited, an entity or rule changed, a GM added an exception): a new ruling with the next `adjudication_revision` for that submission; older revisions are kept.
2. **Storage.** A new table for the full internal ruling (suggested name `gatekeeper_rulings`): story, turn, submission, `adjudication_revision`, input hash, mode (`per_action` now; leave room for `batch` and `per_action_fallback` as allowed values), source (`model`, `fallback`, `suppressed`), the validated verdict as JSON, the resolved model id, created time. Unique on (turn, submission, revision) and on (turn, submission, input hash). Same-story integrity for the turn and submission references. RLS in this migration (constraint 5): no client writes; reads follow the same rule as `chapter_private_flags` (current story owner and GMs), because a ruling may quote GM-only rules. `proposals` gains nullable `turn_id`, `submission_id` and `adjudication_revision` with a unique index over the three where they are not null; existing rows keep nulls and stay readable as now.
3. **One atomic write.** A service-only security-definer function with a fixed `search_path` records the internal ruling and its `proposals` row in one transaction and is idempotent: called twice with the same turn, submission and hash it returns the existing ruling and makes sure the `proposals` row exists (this repairs a ruling whose projection was lost). It verifies the submission belongs to the turn and the turn to the story. Revoke execute from `public`, `anon` and `authenticated`.
4. **No new lease.** D3a asks for a separate fenced adjudication claim. Not in this part: the turn's existing generation claim already admits one generator, and a second generator after a stale recovery is rare. When two do race, both may call the model, each call writes its own usage row (constraint 8), exactly one ruling is saved, and the loser adopts the saved ruling so both would narrate the same verdict. State this tolerance in the done note and the docs.
5. **Delete actions (learned from R3 and R4).** A ruling belongs to its submission: it is removed when the turn or the submission is removed (cascade). The `proposals` row is the public audit and survives as it does today: its new links become null when the turn or submission is removed (use a column list on a composite reference so `story_id` is never nulled). Nothing here may block or change `delete_orphan_turn`, `archive_chapter` then `delete_chapter`, rollback, deleting an entity, or deleting a user. No `restrict`.
6. **Player-readable text is unchanged.** With private context the `proposals` row carries only the verdict and today's fixed sentence, with limits, alternative and cost null, exactly as `persistProposal` does now. The narrator keeps receiving the full internal ruling, as now. The internal table is never selected by a member-facing page, export or Realtime channel.
7. **What is saved and reused.** Model rulings, the parse-failure fallback ruling (`FALLBACK`, reused on retry, not re-asked) and suppressed rulings. A `take_as_fact` action is unchanged: no ruling row, its `canon_exceptions` audit only. A transport, auth, timeout or budget error saves nothing and still fails the turn retryably.
8. **Dice fields are out of scope.** The dice tables and check catalogs do not exist yet (dice Phase B is not built). Add no dice column, no dice plan code and no dice field to any schema in this part.
9. **Nothing changes a default model, a prompt, or the `gatekeeper` role and schema.** No genre, universe or media-type branch.

## Scope
- **Do:** one migration `supabase/migrations/20261123000013_gatekeeper_rulings.sql`; `supabase/tests/gatekeeper_rulings.sql`; `apps/web/src/lib/engine/gatekeeper.ts`, `turns.ts` (only `evaluateTurnProposals` and what it needs passed in: turn id and submission ids), their tests; `apps/web/src/lib/supabase/database.types.ts` by hand; the two task checkboxes (8.3 only when complete; leave 8.1 unchecked, the Manager checks it after running the SQL) and the migration filename in task 8.1's text; a short section in `docs/docs/architecture/validation-gatekeeping.md`.
- **Do not touch:** applied migrations; the moderation functions, the submission guard and the moderation code paths in `turns.ts`, `turn-state.ts`, `moderate.ts`; `validator.ts`, `private-universe.ts`, `stories.ts`; `roles.ts`, tier and settings files; `gateway.ts`, `media-gateway.ts`, image files; `scripts/`; dice, creator and Cloudflare files; `package.json`, the lockfile, campaign folders, `.env*`. The tree holds uncommitted work from other jobs: do not revert anything you did not write.
- **Database:** no Docker in your sandbox. No `supabase` commands, never `supabase db reset`. Write the SQL so the Manager can apply it with `supabase migration up` and run the test through `docker exec -i supabase_db_storyforge psql`. In this schema signed-in users cannot call the membership helpers used by story policies (see Round 2 of `handoffs/2026-11-22-done-moderation-safety-group7.md`): write client-role assertions for what really happens, as `moderation_completion.sql` does.
- No model calls (mock them), no network, no commits, no `npm run build`. Tests: `npm test -- --configLoader native --pool threads`.

## Acceptance checks
- [ ] Unit tests, each failing on the current code: generating a failed turn a second time with unchanged submissions makes zero Gatekeeper calls and writes zero new `proposals` rows, and the narrator receives the same ruling lines as the first time; editing one submission of a failed turn re-rules only that submission; a saved fallback ruling is reused; a suppressed action makes no call and is saved once; a `take_as_fact` action behaves exactly as before; a transport error saves nothing and the turn fails retryably; a ruling whose `proposals` row is missing gets it written without a model call; private context stores the fixed sentence and nulls in `proposals` while the narrator line still has the full ruling.
- [ ] First-time generation: the same number of `callStructured` calls with the same role, prompts and schema as before (assert on the mock), one usage row per physical call.
- [ ] SQL test (the Manager runs it): grants and `search_path` of the function; RLS on the new table with no client write; idempotent double call; second hash gets revision 2 and both rows remain; a submission from another turn or story is refused; the real `delete_orphan_turn`, `archive_chapter` plus `delete_chapter`, an entity delete and a user delete each succeed with rulings removed or kept as decision 5 says and `proposals` rows still present with null links; legacy `proposals` rows with null links are unaffected by the unique index.
- [ ] Focused files plus the full suite and `npm run typecheck` pass (paste totals; name every failing file).
- [ ] `npx openspec validate model-tiers-and-pass-consolidation` exits 0.

## Return format
Write `handoffs/2026-11-22-done-gatekeeper-rulings-group8a.md` from `~/.agents/templates/done-note.md`: what changed and why, files, each acceptance test by name, real check output, the exact SQL commands for the Manager, anything you could not do as decided, and what the batched call (8.2, 8.4) will need from this base.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None for the build. The hosted database is changed only with the owner's approval.

## Manager amendment 1 (2026-11-22, after the builder's blocker)
The builder is right: `buildGatekeeperPrompt` wraps untrusted sections in fences with fresh random ids (`apps/web/src/lib/ai/untrusted.ts`), so the rendered prompt differs on every call and cannot be the identity of a ruling. Decision 1 is amended; the error was the Manager's.

- **The input hash covers the stable inputs, before fencing:** the exact system prompt text, the proposal text, the progression model, the universe rules text, the entity exactly as it is serialized into the prompt (the same compact form, or the placeholder used for a missing entity), the `privateContext` flag and the suppression flag. Encode them canonically (fixed key order, explicit separators or JSON) so two different inputs cannot produce the same encoding. No fence id, timestamp or other per-call value is in the hash.
- **Keep the hash inputs and the prompt inputs from drifting apart:** derive both from one function that returns the stable parts, which `buildGatekeeperPrompt` then fences. Add a test that fails if a new field is added to the prompt without being added to the hash (for example, by asserting that the rendered prompt with fence ids normalized is a pure function of the hashed parts).
- **Physical calls are unchanged:** every call still gets freshly fenced prompts. The "same prompts as before" acceptance check compares prompts with fence ids normalized, and separately asserts that two calls do not share fence ids.
- Do not change `untrusted.ts`.

Then finish everything the handoff lists: the generation-level tests in `turns.test.ts`, the SQL test, the docs section, the task filename, the full suite and typecheck.

## Manager note 2 (2026-11-22, 3:08 PM): continuing in a fresh session
The first builder session ran on an account that is out of usage until 6:51 PM. It stopped after a partial implementation and made no edits after amendment 1. You are a fresh session: everything is in the files.

- Read `handoffs/2026-11-22-done-gatekeeper-rulings-group8a.md` first: it lists what exists (draft migration `supabase/migrations/20261123000013_gatekeeper_rulings.sql`, draft changes in `gatekeeper.ts`, `turns.ts`, `database.types.ts`, `gatekeeper.test.ts`, `phase-6-exit-criterion.test.ts`), the 7 failing focused tests and what was never written (generation-level tests in `turns.test.ts`, the SQL test, the docs section, the task filename).
- Continue from the files as they are; do not start over and do not revert the draft. Review the draft against this handoff as you go and fix what does not meet it. The draft migration has not been applied anywhere, so you may edit it.
- Apply amendment 1 (stable pre-fence hash), then finish every item in Scope and Acceptance checks. Replace the "Blocked" result in the done note with the final state, keeping the history of the blocker.
- Run file-editing scripts from the project root so relative paths resolve.
