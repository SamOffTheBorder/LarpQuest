# Done note: model tiers 10.2 compact validator

**By:** Codex, Builder  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-model-tiers-10-2-compact-validator.md`

## Result
Done; compact validation is opt-in and awaits independent review and the owner's later bake-off decision.

## What was done
- Added the independent `passes.validator` setting and selector; default clears the key, and profiles retain all pass settings. (`apps/web/src/lib/ai/roles.ts`, `apps/web/src/app/stories/[storyId]/settings-actions.ts`, `model-settings.tsx`)
- Added table-selected validator contracts, a strict per-batch compact schema, fixed server-side reason mapping, and entity IDs from the exact entity list supplied to the call. The original standard prompt builder and response schema remain unchanged. (`apps/web/src/lib/ai/validator-call.ts`, `apps/web/src/lib/engine/validator.ts`)
- Added contract, settings, audience, retry, severity and suppression tests, and marked task 10.2 complete. The standard snapshot normalizes randomized fence nonces. (`validator-call.test.ts`, `__snapshots__/validator-call.test.ts.snap`, `roles.test.ts`, `settings-actions.test.ts`, `validator.test.ts`, `validator-audiences.test.ts`, `openspec/changes/model-tiers-and-pass-consolidation/tasks.md`)
- Rule IDs come from each batch's rules; entity IDs come from `args.entities`, the same list serialized into each prompt. The current validator context has no defined capability ID catalog, so production calls pass none and the compact capability field is null-only. The schema factory accepts an explicit catalog for future callers.

| Reason code | Server sentence |
|---|---|
| `no_violation` | No violation was found. |
| `contradiction` | The chapter contradicts an established fact or rule. |
| `unsupported_change` | The chapter contains an unsupported change. |
| `tone_drift` | The chapter departs from the required tone. |
| `binding_outcome` | The chapter contradicts a binding outcome. |
| `secret_disclosure` | The chapter discloses a secret. |
| `other` | The chapter violates the rule. |

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Full suite | pass | `Test Files 159 passed (159); Tests 2008 passed (2008)` |
| Typecheck | pass | `npm run typecheck`: `tsc --noEmit`, exit 0 |
| OpenSpec validation | pass | `Change 'model-tiers-and-pass-consolidation' is valid` |
| Contradiction mutation | pass | Removing the check yielded exit 1: both `rejects false with violation code` and `rejects true with no violation` failed; restored. |
| Audience mutation | pass | Including private rules in the member batch yielded exit 1: `keeps compact prompts and schema IDs isolated by audience` failed on `PRIVATE_RULE_MARKER`; restored. |
| Retry and usage | pass | The real gateway was exercised with mocked HTTP responses and the compact schema: invalid then valid and two invalid each made two attempts and two usage records; error-appended retry asserted. Validator call's structured error translation and transport propagation tested with mocked gateway. |
| Standard contract | pass with limitation | Original standard builder, system prompt and schema were retained; a fixture snapshots prompt and JSON schema. Snapshot was captured after implementation, not before; no independent pre-change snapshot comparison was made. |

## Failed or skipped
- Initial full run: 1 failed / 1975 passed because the new audience test imported environment-dependent gateway code. Mocking its unused dependencies fixed it. A later run failed only the standard snapshot due to random fence nonces; nonce normalization fixed it. A later retry test failed because the mock reused a consumed Response; returning a fresh Response fixed it. Final results are above.
- One attempted test command from repository root returned `ENOENT` for root `package.json`; rerun from `apps/web` passed. An initial mutation script hit a Windows output decoding error; it restored the file, and the repeated probes above completed.
- No real model, network, database, build, or live story was used. Whether a real judge fills this contract more reliably remains unknown. Separate end-to-end tests of compact prompt/schema contents through both audience calls were not added: the audience test inspects separate orchestration arguments and verifies the member schema excludes the private ID. Standard snapshot was created after the edit, as noted above.

## Questions for the owner
- None for this implementation. Enabling compact on a story remains the owner's later decision after the bake-off.

## Review
**Reviewer:** pending, different agent than author.

## Next
Manager: arrange independent review against the handoff and assess the noted test evidence limitations.

## Round 2

**Author:** Claude Sonnet helper  **Date:** 2026-11-22

### F2 (duplicate rule ids): fixed
- `apps/web/src/lib/ai/validator-call.ts` `buildCompactValidatorSchema` (about line 107): the enum, the array length and the coverage check now use `[...new Set(batchRuleIds)]`. The compact prompt still lists rules as given (a repeated id appears twice). The standard contract is untouched.
- Duplicate behaviour after mapping is the standard behaviour: `evaluateRules` builds `new Map(rules.map(r => [r.id, r]))`, so the LAST rule with an id supplies the severity and visibility (a research rule appended after the standard pack wins over the standard one). Each answered entry yields one flag. No deduplication was added in `validator.ts`, `turns.ts` or the rule engine.
- Tests: `validator-call.test.ts` ("builds the compact schema from unique rule ids...") and `validator.test.ts` ("compact validates a batch with a duplicated rule id and yields the same flags as standard", end to end through `runValidation`, gateway mocked, with a research rule reusing `standard.dead_entity_acts` and a gm rule reusing `standard.canon_contradiction` so the private batch duplicates too). The `validator.test.ts` gateway mock gained an opt-in (`state.violatedIds`) that answers one entry per unique prompt id through the call's own schema.
- Before the fix (tests written first): `Test Files 2 failed | 1 passed (3); Tests 2 failed | 31 passed (33)`, both new tests failing with a ZodError. After: `3 passed (3); 33 passed (33)`.

### F1 (capability ids): fixed after the Manager widened scope
- Initial stop: `RuleEntity` carries no field types and `RunValidationArgs` had no schema. Manager authorised passing the schema.
- `apps/web/src/lib/engine/validator.ts`: optional `entitySchema?: EntitySchema | null` on `RunValidationArgs` (type imported from `schema.ts`); new exported `capabilityIdsFromEntities(entities, entitySchema)`; `run()` passes `capabilityIds` next to `entityIds`, built per call from `args.entities`.
- Ids come from: for each entity, `entitySchema.entity_types[entity.type].fields` whose `type` is the capability-list type, then `compactEntityData(entity)[field.key]` items' string `id`. Using the compacted data means the ids are exactly those serialised into the prompt (compaction only removes character sheet keys such as identity/description and does not touch capability lists unless a capability field has one of those keys, in which case the id is also absent from the schema set: consistent). Unknown entity types, absent fields, non-array values and items without a string id are skipped silently.
- The capability-list type literal is only inside the Zod schema in `schema.ts` (not exported), so it is one named constant `CAPABILITY_LIST_TYPE: FieldType` with a comment; the `FieldType` annotation makes the compiler reject a wrong value.
- `apps/web/src/lib/engine/turns.ts`: the `runValidation` call (about line 863) passes `entitySchema: context.entitySchema`. Deviation to state: `TurnContext` did not hold the schema (it was a local in `buildTurnContext`), so I also added `entitySchema: EntitySchema | null` to the `TurnContext` interface (about line 1160) and to the object `buildTurnContext` returns (about line 1490), passing the already-parsed local. No new read, no reordering. `runValidation` has no other production caller. `turns.test.ts` needed no change.
- No schema given or no capability id found: compact field stays null-only. Standard contract untouched (it ignores `capabilityIds`; snapshot test passes without `-u`).
- Tests (`validator.test.ts`, "capability attribution under compact"), written first. Before the fix: `Test Files 1 failed (1); Tests 3 failed | 13 passed (16)` (suppression under compact, accepts present id, per-call set). After: all pass. They cover: capability-scoped exception suppresses under compact and standard alike (end to end, gateway mocked); schema accepts an id present in the call's entities and rejects `foreign`; unknown entity type, malformed value and missing schema do not throw and stay null-only; each of the two audience calls has its own set. Both audience calls receive the same entities today, so a private-only entity cannot arise yet; the test asserts per-call construction from each call's arguments.

### Final checks (from `apps/web`)
- Four files (three validator files and `turns.test.ts`): `Test Files 4 passed (4); Tests 155 passed (155)`.
- `npm test`: `Test Files 162 passed (162); Tests 2044 passed (2044)`.
- `npm run typecheck`: exit 0. `openspec validate model-tiers-and-pass-consolidation`: valid.

### F3
Cannot prove: whether providers accept this schema in strict mode with hundreds of enum values (bake-off question; no code).
