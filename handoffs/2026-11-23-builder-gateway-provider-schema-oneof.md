# Handoff: the schema sent to the provider must not contain `oneOf`

**From:** Manager  **To:** Builder  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** follow-up to `dice-roll-system` job C1 (review finding N1); no task tick
**Do not start before** `handoffs/2026-11-22-done-usage-followups.md` exists and is accepted: both jobs edit `gateway.ts`.

## Goal
`callStructured` turns a Zod schema into JSON Schema (`gateway.ts` about line 517) and sends it with `strict: true` (about line 378). A Zod discriminated union serialises as `oneOf`. Providers that enforce strict structured output commonly accept `anyOf` and refuse `oneOf`, so the new batch Gatekeeper schema (a union discriminated on `submission_id`) may be refused outright once it is wired in. Make the copy of the schema that goes to the provider use `anyOf` wherever the serialiser produced `oneOf`. The Zod schema stays the only authority on what is accepted: every response is still parsed through it, so a looser provider copy cannot let anything through.

## Read first
- `apps/web/src/lib/ai/gateway.ts` (`callStructured`, `postChatCompletion`, how `jsonSchema` is passed), `gateway.test.ts` (how the request body is asserted)
- `apps/web/src/lib/ai/gatekeeper-batch-schema.ts` (`gatekeeperBatchSchemaWithChecks`: the one schema that produces `oneOf` today)
- `handoffs/2026-11-22-done-dice-phase-c1-gatekeeper-check-fields-review.md`, section "Re-review 1", finding N1
- `CLAUDE.md` constraints 6, 7, 8

## Manager decisions (binding)
1. One small pure function in `gateway.ts` (not exported unless a test needs it) that returns a copy of a JSON Schema with every `oneOf` key renamed to `anyOf`, at any depth, through objects and arrays. If a node already has both `oneOf` and `anyOf`, leave that node as it is (do not merge, do not drop either). It never mutates its input.
2. `callStructured` applies it to the serialised schema before the request is built. Nothing else about the request, the retry, the validation or the usage recording changes.
3. A schema without `oneOf` is sent byte for byte as today (assert it for one existing schema by comparing the serialised request body before and after the function).
4. No provider name, model name or role is consulted: this applies to every structured call.
5. Not in this job: making the existing schemas satisfy the rest of strict mode (optional properties, `additionalProperties`); that is an open bake-off question recorded elsewhere.

## Scope
- **Do:** `apps/web/src/lib/ai/gateway.ts`, `gateway.test.ts`; the done note.
- **Do not touch:** the schema files, `gatekeeper.ts`, `usage.ts`, anything dice, migrations, docs, `package.json`, any `.env*` file.
- Checks from `apps/web`: full suite and `npm run typecheck` (Codex in its sandbox: `npm test -- --configLoader native --pool threads`). No network or model call, no database commands, no build, no dev server, no new dependency, no git branch or commit steps.

## Acceptance checks
- [ ] A test builds `gatekeeperBatchSchemaWithChecks` for two actions, calls `callStructured` with a mocked fetch, and asserts the request body's schema contains no `oneOf` at any depth and still contains each action's variant under `anyOf`; shown failing before the change.
- [ ] A valid and an invalid response for that schema are still accepted and rejected by Zod exactly as before (the invalid one uses the single retry).
- [ ] Unit cases for the function: nested `oneOf` inside `properties`, `items` and `anyOf`; arrays; a node with both keys left alone; input not mutated.
- [ ] Decision 3's byte-identity assertion.
- [ ] Full suite green, typecheck exit 0 (paste totals).

## Return format
Write `handoffs/2026-11-23-done-gateway-provider-schema-oneof.md` from `~/.agents/templates/done-note.md`.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None.
