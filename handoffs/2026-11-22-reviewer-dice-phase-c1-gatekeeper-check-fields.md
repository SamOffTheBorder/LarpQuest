# Handoff: review dice Phase C job C1 (Gatekeeper check fields and check catalog)

**From:** Manager  **To:** Reviewer (a different model than the author, a Claude Sonnet helper)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` task 4.1, first half, review 1

## Goal
Decide whether the two new schema factories let a model request a dice check only in the exact form allowed, whether the plain exports that every story uses today are untouched, whether the catalog function lists exactly the checks that would really work for a character, and whether the one change inside the dice registry altered any existing behaviour. Nothing calls the new pieces yet; the next job wires them into the Gatekeeper, so mistakes here become mistakes in every dice-enabled turn.

## Read first
- `handoffs/2026-11-22-builder-dice-phase-c1-gatekeeper-check-fields.md` (eight binding decisions) and `handoffs/2026-11-22-done-dice-phase-c1-gatekeeper-check-fields.md`
- `handoffs/2026-11-22-done-dice-phase-c-plan.md` sections 3 and 9; "Manager review of the Phase C plan" at the end of `openspec/changes/dice-roll-system/design.md`, point 3; `design.md` D5
- Code under `apps/web/src`: `lib/ai/gatekeeper-schema.ts` and its new test; `lib/ai/gatekeeper-batch-schema.ts` and its test; `lib/engine/dice-check-catalog.ts` and its test; `lib/engine/resolution-models.ts` and its test (the new optional `withinRollLimits` and the shared pool-limit helper that `roll` now uses)
- Read only: `lib/engine/gatekeeper.ts` (how the plain schemas are used today, how `callStructured` gets a schema), `lib/ai/gateway.ts` (how a schema is turned into what the provider receives and how a validation error is fed to the single retry)
- Versions before this job where they exist: `git show HEAD:apps/web/src/lib/ai/gatekeeper-schema.ts`; the batch schema, the catalog and the registry are new since HEAD, so for the registry compare `roll`'s behaviour through its existing tests and by reading
- `CLAUDE.md` constraints 1 and 7

## Questions to answer
1. **Plain exports unchanged.** `gatekeeperVerdictSchema` and `gatekeeperBatchSchema(ids)`: identical in what they accept, reject, strip and return, including that the plain per-action schema still strips an unknown `uncertain` key (not strict) and the plain batch schema still rejects it (strict)? Any shared helper they now pass through?
2. **Tuple rule.** For the per-action factory and for the batch factory, table every combination of `uncertain` (absent, null, false, true) with `check_key` and `difficulty_tier` (absent, null, valid, invalid): accepted or rejected, and is that what decision 2 says? Empty catalog: is a true `uncertain` rejected, and are null fields still accepted? Is the difficulty list taken from the engine's exported tuple?
3. **Reject never yields a check.** `gatekeeperCheckRequest` returns null for `reject` whatever the tuple; for `allow` and `allow_with_limits` with a valid true tuple it returns the key and tier. Is a malformed tuple on a `reject` still a schema error (the brief says shape is still validated)? Is that the right call, or does it spend a retry on a harmless inconsistency: say which the code does.
4. **Batch.** Each action validated against its own submission id's list, never the union; exact unique coverage; all existing bounds (1 to 8 actions, text lengths, limits array) kept. The builder says the schema is a union of per-id variants and a validation failure surfaces as a union error: read what error text the gateway's retry would append for (a) a key from another action's list, (b) a missing action, (c) a duplicated action. Is it specific enough for a model to correct itself, or would a refinement over a single object schema give a clearer message? Does the union break the exact-coverage check or allow one id's variant to be used twice? How does the JSON schema the provider receives look for 8 actions (size, nesting, `anyOf`): any provider strict-mode concern compared with the plain batch schema?
5. **Catalog.** A key is listed only when the model's own field resolution succeeds and the resulting roll is within the model's limits; no randomness; stable order; a model with automatic checks off gives an empty list; errors from field resolution are caught narrowly (only the configuration error type, not everything). Does it agree with what `roll` would do for the same inputs in every case (find a case where the catalog lists a key and `roll` would refuse or return null, or the reverse)? How does it behave for a standalone story, where the caller will pass a schema inferred from the entity's data?
6. **Registry change.** `roll` now uses a shared pool-limit helper: is its behaviour identical for every input (compare the condition before and after; the builder says existing tests were not edited: confirm), and is `withinRollLimits` optional on the interface so the other models need not implement it? Does the catalog treat "method absent" as within limits?
7. **Constraint 1.** No literal for a model name, check key, stat name, tier or grade in the three production files (run your own search), no branch on a model's name.
8. **Tests.** Which test fails if: the batch validated against the union of lists; `false` with a key were accepted; a `reject` produced a check request; the catalog ignored the pool limit; the plain batch schema started accepting `uncertain`. Name any that would not.
9. Anything outside the brief's scope touched? (`gatekeeper.ts`, prompts, hashes and `turns.ts` must be untouched; task 4.1 must not be ticked.)

## Scope
- **Do:** read; read-only git; from `apps/web` run `npx vitest run src/lib/ai/gatekeeper-schema.test.ts src/lib/ai/gatekeeper-batch-schema.test.ts src/lib/engine/dice-check-catalog.test.ts src/lib/engine/resolution-models.test.ts src/lib/engine/gatekeeper.test.ts`, the full suite `npm test` and `npm run typecheck` (real exit code). You may write throwaway probe scripts in the scratch area outside the repository to print a generated JSON schema or an error message; do not add files to the repository. Write only the review note under `handoffs/`.
- **Do not:** edit any source, test, spec or task file; run database commands, builds, a dev server, model or network calls, git commands that change anything; read or print `.env.local` or `.env.development.local`. Another agent is writing a new SQL migration and test under `supabase/`; that does not affect the app's tests.

## Return format
Write `handoffs/2026-11-22-done-dice-phase-c1-gatekeeper-check-fields-review.md`: the tuple table; ranked findings with file and line and a root cause, each marked fix-now or owner-decision; real check output; what was run versus read; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
