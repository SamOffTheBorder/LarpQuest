# Handoff: dice Phase C job C1: the Gatekeeper's optional check request (schemas and catalog, no wiring)

**From:** Manager  **To:** Builder  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` task 4.1, first half (plan job C1)

## Goal
Give both Gatekeeper output contracts (per action and batch) an optional way to say "this action is uncertain: check it with this check at this difficulty", validated against the checks that are really usable for that action's character, and build the pure function that produces that list of usable checks. Nothing calls the new pieces yet: wiring into `gatekeeper.ts` is the next job (C3). A story whose dice model is off must see no change of any kind.

## Read first
- `handoffs/2026-11-22-done-dice-phase-c-plan.md` sections 3 and 9, and the section "Manager review of the Phase C plan" at the end of `openspec/changes/dice-roll-system/design.md` (points 3 and 12); `design.md` D5
- `apps/web/src/lib/ai/gatekeeper-schema.ts`, `gatekeeper-batch-schema.ts`, `gatekeeper-batch-schema.test.ts`; `apps/web/src/lib/engine/resolution-models.ts` (the `ResolutionModel` interface, `resolveField`, `DIFFICULTIES`, where a pool that is too large is refused) and its test; `apps/web/src/lib/engine/schema.ts` (entity schema types); `apps/web/src/lib/engine/gatekeeper.ts` (read only: how the two schemas are used today, lines about 229 to 327)
- `openspec/changes/model-tiers-and-pass-consolidation/design.md` Manager amendments 5, 7 and 8
- `CLAUDE.md` constraints 1 and 7

## Manager decisions (binding)
1. **Three optional fields, same names in both contracts:** `uncertain` (boolean), `check_key` (one of the action's usable check keys), `difficulty_tier` (one of the engine's difficulty names, taken from the exported tuple, never retyped). Each may be absent or null.
2. **The tuple rule, enforced inside the schema** (so the gateway's existing single retry handles a violation and no second retry loop is added): either `uncertain` is true and both `check_key` and `difficulty_tier` are present and valid for that action, or `uncertain` is false, null or absent and both other fields are null or absent. Anything else is invalid. An empty list of usable checks allows no true `uncertain`.
3. **A rejected action never yields a check.** When the verdict is `reject`, a present tuple is still validated for shape, but the normalised result carries no check. Export one small pure function that turns a parsed verdict into its normalised check request (`{ key, tier }` or null), used by both contracts.
4. **Schemas are factories that take the usable checks; the existing exports stay byte-for-byte what they are.** `gatekeeperVerdictSchema` and `gatekeeperBatchSchema(ids)` called as today must accept and reject exactly what they do now (the batch test that rejects `uncertain` on the plain schema stays and stays green). The new behaviour is reached only through a new per-action factory and an additional, optional argument or sibling factory for the batch that maps each submission id to its own list of usable checks. In the batch, each action is validated against its own list, never the union. Exact unique coverage and every existing length bound are kept.
5. **The catalog function** (new file `apps/web/src/lib/engine/dice-check-catalog.ts`) is pure: given a resolved resolution model, an entity schema, an entity's type and its field values, it returns the check keys usable for that entity, in a stable order: a key is usable only when the model's own field resolution succeeds for it and the roll it would lead to is within the model's limits (for example the pool size bound). It draws no randomness and reads no database. A model with automatic checks disabled yields an empty list for every entity. No model name, check key, stat name, tier or grade is spelled in the file.
6. **Additive help from the registry is pre-authorised.** If knowing "this check would be refused at roll time" needs logic that today lives inside `roll`, add one additive, randomness-free method or helper to `resolution-models.ts` that shares that logic, leaving `roll`, `grade`, `resolveField` and every existing export behaving exactly as before (the existing tests must pass unchanged).
7. **Layering.** The schema files in `lib/ai` may import the difficulty tuple and types from `resolution-models.ts` (it is pure). They must not import anything that touches the database or `server-only` modules beyond what they import today.
8. **Not in this job:** any change to `gatekeeper.ts`, prompts, hashes, persistence, `turns.ts`, or the standalone-schema inference in `dice.ts`.

## Scope
- **Do:** `apps/web/src/lib/ai/gatekeeper-schema.ts` with a new `gatekeeper-schema.test.ts`; `gatekeeper-batch-schema.ts` and its test; new `apps/web/src/lib/engine/dice-check-catalog.ts` and test; the additive helper in `resolution-models.ts` with its test if decision 6 needs it; the done note. Do not tick task 4.1 (it is finished by job C3).
- **Do not touch:** `gatekeeper.ts`, `turns.ts`, `dice.ts`, `validator*.ts`, `gateway.ts`, `roles.ts`, migrations, `database.types.ts`, docs, `package.json`, any `.env*` file.
- Checks from `apps/web`: the full suite and `npm run typecheck` (Codex in its sandbox: `npm test -- --configLoader native --pool threads`); from the repository root `npx --no-install openspec validate dice-roll-system`. No network or model call, no database commands, no build, no dev server, no new dependency, no git branch or commit steps.

## Acceptance checks
- [ ] Per-action and batch, with a catalog: absent, null and false tuples accepted as no check; a full valid tuple accepted; true without key or tier, false with a key or tier, an unknown key, an unknown tier and a key from another action's list (batch) each rejected; an empty catalog rejects true; a `reject` verdict with a valid tuple parses and normalises to no check.
- [ ] Legacy outputs: a verdict object exactly as today's models produce parses through the new factory with a catalog and through the old export, with identical parsed core fields.
- [ ] The plain exports are unchanged: for a fixed set of inputs (valid, invalid, with an `uncertain` key) the old and current plain schemas agree on accept or reject (pin with tests; the existing batch test is not edited except to add cases).
- [ ] Catalog: keys whose field is missing, non-numeric, of the wrong entity type or out of the contribution bound are excluded; a pool check that would exceed the model's limit is excluded; order is stable; a disabled model yields an empty list; a test registry entry with a made-up name behaves the same (no dependence on a model name).
- [ ] A search of the three new or changed production files finds no literal for a model, check, stat, tier or grade value (show the command and its output).
- [ ] Full suite green, typecheck exit 0, spec valid (paste totals).

## Return format
Write `handoffs/2026-11-22-done-dice-phase-c1-gatekeeper-check-fields.md` from `~/.agents/templates/done-note.md`: the exported names and signatures job C3 will use, what was added to the registry if anything, real check output, anything not done as decided.

## If blocked
An additive export is not a block. Stop only for something that would change what an existing export accepts or returns, or needs a file outside the scope; then write the question in the done note.

## Gate
None.
