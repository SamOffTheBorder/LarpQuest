# Handoff: dice Phase C job C3: the Gatekeeper asks for checks (adjudication adapters)

**From:** Manager  **To:** Builder  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` task 4.1, second half (plan job C3)

## Goal
Job C1 (accepted) built schemas that let the Gatekeeper's answer carry a dice check request, and a catalog function that lists the checks a character can really make. Nothing uses them yet. This job makes `gatekeeper.ts` use them when, and only when, the caller hands it a non-empty check catalog for an action; carries the request and the identity of the saved ruling back to the caller; and reports honestly when a ruling could not be obtained. For every call without a catalog (every story today) the prompt text, the ruling hash, the schema and the result must stay byte for byte what they are now. No roll is made here and nothing calls the new inputs yet: the preparation job does that.

## Read first
- `apps/web/src/lib/engine/gatekeeper.ts` (all 331 lines) and `gatekeeper.test.ts`
- C1's exports: `apps/web/src/lib/ai/gatekeeper-schema.ts` (`gatekeeperVerdictSchemaWithChecks`, `gatekeeperCheckRequest`, types), `gatekeeper-batch-schema.ts` (`gatekeeperBatchSchemaWithChecks`), `apps/web/src/lib/engine/dice-check-catalog.ts` (`usableCheckKeys`: read only, not called in this job); `handoffs/2026-11-22-done-dice-phase-c1-gatekeeper-check-fields.md` and its review note (findings F4, F5 and re-review N1)
- `handoffs/2026-11-22-done-dice-phase-c-plan.md` sections 2 and 3 and row C3 of the job table; "Manager review of the Phase C plan" at the end of `openspec/changes/dice-roll-system/design.md`, points 3, 4 and 9; `design.md` D5
- `supabase/migrations/20261123000013_gatekeeper_rulings.sql` (`record_gatekeeper_ruling`, the row's columns, how a winner is chosen and its `revision`)
- `apps/web/src/lib/ai/gateway.ts` (`callStructured`, `StructuredOutputError`, the single retry), `apps/web/src/lib/ai/untrusted.ts` (`PromptSection`)
- `CLAUDE.md` constraints 1, 6, 7, 8

## Manager decisions (binding)
1. **One new optional input per action:** `EvaluateProposalArgs.checks?: { keys: readonly string[]; tiers: readonly string[]; guidance: string }`. The caller builds it (from `usableCheckKeys`, the engine's difficulty tuple and the resolution model's own wording). `gatekeeper.ts` never looks at a resolution model, a story setting or a model name: an action is "check enabled" exactly when `checks` is present and `keys` is not empty. Absent, or present with no keys, means today's behaviour in full.
2. **Prompt and identity for a check-enabled action.** `gatekeeperPromptParts` gains one extra trusted section, placed after the existing four, listing the usable keys, the tiers and the guidance text, and one extra instruction paragraph appended to the system prompt (when a check is appropriate, the three fields and their all-or-nothing rule; never request a check on a `reject`; the outcome of the check is decided by dice the model never sees). The section is part of the same parts object that is hashed, so a changed catalog is a different ruling identity. **For an action that is not check enabled the returned parts, and therefore the prompt text and the input hash, are identical to today's: pin both with a test that compares against values computed from the current code before you change it** (hard-code the expected hash of a fixture).
3. **Schema.** Per action: `gatekeeperVerdictSchemaWithChecks(keys)` when check enabled, else `gatekeeperVerdictSchema` as today. Batch: when at least one action in the chunk is check enabled, `gatekeeperBatchSchemaWithChecks(map of submission id to its keys, an empty list for actions that are not check enabled)`; when none is, `gatekeeperBatchSchema(ids)` exactly as today. In the batch prompt the new section is per action (it is not one of the shared headings), since each character has its own usable keys.
4. **What is stored.** The saved verdict JSON keeps the three check fields exactly as the model returned them when the action was check enabled (`persistRuling`, the winner parse and the saved-row parse use the with-checks schema for that action's keys; otherwise the plain schema as today). The `proposals` projection written by `record_gatekeeper_ruling` is not changed in this job: if the SQL function copies the whole verdict into a member-readable place, do not work around it: report it in the done note (design amendment 8 handles member-readable text in a later job).
5. **What comes back.** `ProposalRuling` gains, additively: `rulingId`, `revision`, `inputHash`, `source`, `mode` (all from the winning saved row, so every racing caller sees the same values), `check: { key, tier } | null` (from `gatekeeperCheckRequest` on the winner's verdict; always null when the action was not check enabled or the verdict is `reject`), and `checkUnavailable: boolean`. Existing fields and their meaning are unchanged; existing callers must compile untouched.
6. **When no ruling could be obtained.** Today a twice-unparseable answer becomes the fallback verdict (source `fallback`). That stays, for every action. For a check-enabled action the fallback ruling additionally returns `checkUnavailable: true` and `check: null`: the preparation job will record that this action got no check because adjudication failed, not because none was needed. A suppressed ruling (GM exception) returns `check: null`, `checkUnavailable: false`. A model ruling returns `checkUnavailable: false`.
7. **Batch failure rules are unchanged.** A batch whose answer is still invalid after the gateway's retry falls back to per-action calls for that chunk, each with its own schema and its own usage row, mode `per_action_fallback`; transport, budget and auth errors are never turned into a fallback verdict and still fail the call; every sibling settles before the first error is rethrown. Keep the existing tests for these green and add the check-enabled variants.
8. **Constraint 1.** No literal check key, tier name, model name or stat name in `gatekeeper.ts`. The tiers and the guidance text arrive as data.
9. **Known limits to state in the done note, not to fix here:** provider strict mode has not been tried with the with-checks schemas (the batch one emits `oneOf`; a separate gateway job is queued); the catalog does not mirror the 8,192-byte modifiers bound (review F5): a roll for a listed key can still be refused later, and the preparation job must treat that as `check_unavailable`.

## Scope
- **Do:** `apps/web/src/lib/engine/gatekeeper.ts`, `gatekeeper.test.ts`; the done note. Minimal additive type exports from the two schema files only if a type you need is not exported (say which).
- **Do not touch:** `turns.ts`, `dice*.ts`, `resolution-models.ts`, `gateway.ts`, `validator*.ts`, the schema factories' behaviour, migrations, `database.types.ts`, specs, tasks (4.1 is ticked by the Manager after review), docs, `package.json`, any `.env*` file. Another agent is reviewing SQL under `supabase/`; leave it alone.
- Checks from `apps/web`: `npx vitest run src/lib/engine/gatekeeper.test.ts`, the full suite `npm test`, `npm run typecheck` (real exit codes; Codex in its sandbox: `npm test -- --configLoader native --pool threads`, and for the single file `npx vitest run src/lib/engine/gatekeeper.test.ts --configLoader native --pool threads`). No network or model call, no database commands, no build, no dev server, no new dependency, no git command that changes anything.

## Acceptance checks
- [ ] Not check enabled (no `checks`, and `checks` with empty keys): prompt parts, rendered prompt, input hash (pinned literal), schema object used, saved verdict and returned `verdict`/`suppressed` identical to the current code; `check` null, `checkUnavailable` false.
- [ ] Check enabled, per action: the model's valid request comes back as `check`; a `reject` with or without fields gives `check` null; a key outside the list is a schema failure that uses the gateway's one retry and then the fallback with `checkUnavailable` true; the saved verdict JSON holds the three fields.
- [ ] A different catalog (one key added, a tier renamed, guidance changed) gives a different input hash; the same catalog gives the same hash.
- [ ] Batch: mixed chunk (some check enabled) validates each action against its own keys; a key valid for a sibling is refused; twice-invalid batch falls to per-action calls with the right schema each; a transport error fails without any fallback row; all siblings settle.
- [ ] Reuse: a saved ruling found by hash returns the same `rulingId`, `revision`, `check` and flags without a model call; two racing callers get the winner's values (as far as the existing mock of the RPC can show: say what it cannot).
- [ ] Each new behaviour test shown failing before the change (run first, paste the failing summary).
- [ ] Full suite green, typecheck exit 0 (paste totals).

## Return format
Write `handoffs/2026-11-22-done-dice-phase-c3-gatekeeper-adapters.md` from `~/.agents/templates/done-note.md`: the exact new types and fields the preparation job will use, the pinned hash fixture, real check output, anything not done as decided, and what you found about the `proposals` projection (decision 4).

## If blocked
Stop and write the question in the done note. Do not widen scope. If a decision here contradicts the saved-ruling SQL (for example the winner row lacks a column decision 5 needs), report it and implement the rest.

## Gate
None.
