# Review: model tiers 10.2 compact validator

**Reviewer:** Claude Opus subagent (the author was Codex on gpt-6.1-terra)  **Date:** 2026-11-22
**Handoff:** `handoffs/2026-11-22-reviewer-model-tiers-10-2-compact-validator.md`  **Builder note:** `handoffs/2026-11-22-done-model-tiers-10-2-compact-validator.md`

## Verdict
CHANGES NEEDED. The standard path is unchanged and audience isolation holds. But compact drops capability attribution, which breaks capability-scoped canon-exception suppression (F1). Compact also fails every turn whose rule batch contains a duplicate rule id (F2).

## Findings (ranked)

### F1: compact `capability_id` is always null, so capability-scoped canon exceptions stop suppressing flags (fix-now, before compact is enabled on any story)
- **Where:**
  - `apps/web/src/lib/ai/validator-call.ts:157` builds the schema with `args.capabilityIds ?? []`.
  - `apps/web/src/lib/engine/validator.ts:70-80` never passes `capabilityIds`, so the field is `z.null()` in production.
- **Root cause:** the builder's premise that the validator context has no capability catalog (done note, line 12) is wrong.
  - `capability_list` items carry an `id` (`apps/web/src/lib/engine/schema.ts:139-143`, `capabilityItemSchema = z.object({ id, name, status })`).
  - Those ids are serialised into `entitiesText` through `compactEntityData`.
  - The standard system prompt asks for a `capability_id` matching an id given in context. Standard can therefore attribute a flag to a capability today.
- **Effect:**
  - A canon exception scoped to a capability has `capabilityId !== null`. These are created by the consistency override: `app/stories/[storyId]/consistency/page.tsx:96-103` calls `overrideValidationFlag` with the flag's own `entityId` and `capabilityId`.
  - `isSuppressed` (`apps/web/src/lib/engine/rules/exceptions.ts:29-33`) matches such an exception only when the flag names the same capability. In compact the flag's capability is always null, so the exception no longer applies after a story switches to compact.
  - For a block-severity rule, the result is regeneration and then a failed turn. Standard would have published.
  - This also misses binding decision 3 ("capability_id from capability ids present in that call's context").
  - A minor version of the same loss: an entity-scoped exception whose standard flag named an entity id outside `args.entities` can no longer match.
- **Fix:** in `validator.ts`, collect the capability item ids from the same `args.entities` list that is serialised into the prompt, and pass them as `capabilityIds`. Take the ids only from that call's entity context, never from private material. Add a test in which a capability-scoped exception suppresses a compact flag.

### F2: a duplicate rule id in a batch makes the compact schema impossible to satisfy (fix-now, low to medium)
- **Where:** `apps/web/src/lib/ai/validator-call.ts:117` (`.length(ruleIds.length)`) together with the duplicate check in the superRefine at lines 119-127.
- **Root cause:** the schema is built from the raw rule list, not from the unique ids. If the list contains id X twice, the schema requires N entries but refuses a repeated X. No output can pass, so every compact call ends in `ValidatorOutputError` and the turn fails.
- **How a batch gets a duplicate:**
  - Research rules are not deduplicated: `parseValidationRules` in `apps/web/src/lib/engine/turns.ts` (around line 1630) only runs `z.array(ruleSchema)`.
  - `applicableRules` concatenates `STANDARD_RULE_PACK` with the research rules, so a research rule can reuse a standard id.
  - `privateBatch` (`apps/web/src/lib/engine/validator.ts`, around line 66) appends `standard.canon_contradiction`, which duplicates any private rule that already has that id.
  - Standard tolerates all of these.
- **Fix:** build the schema and the expected count from the unique ids (`[...new Set(ruleIds)]`). Add a test with a duplicated rule.

### F3: compact JSON schema under provider strict mode is not verified (owner-decision: cover it in the bake-off)
- **Where:** `apps/web/src/lib/ai/gateway.ts:374-381` sends `strict: true` with `require_parameters`. The compact schema adds three things standard does not have:
  - an optional `detail`, which is left out of `required`;
  - `minItems`/`maxItems` from `.length`;
  - an entity enum with one value per story entity, which can run to hundreds of values.
- **Root cause:** some providers' strict modes reject optional properties or very large enums. Standard already sends nullish fields that are not in `required`, so this is a known class of risk, not a new one.
- **Status:** not verified, because the review allowed no model call. Include a large-entity story in the bake-off.

### Minor test gaps (not blocking)
- No test exercises the `modelConfig: null` path or the `passes`-present-but-key-absent path. The code handles both through `?.` and `??`, but nothing pins that.
- Nothing asserts that no standard call follows a compact `ValidatorOutputError`. This is true by inspection: there is a single `callStructured` call.

## Answers to the questions
1. **The standard contract is unchanged.** I compared it by hand against `git show HEAD:apps/web/src/lib/ai/validator-call.ts`.
   - These are byte-identical to HEAD:
     - the system prompt text;
     - the schema (nullish ids, `description: z.string()` accepting an empty string);
     - the filter to violated entries;
     - the `StructuredOutputError` to `ValidatorOutputError` translation;
     - the order of the arguments passed to `callStructured`;
     - the headings and fences of the Chapter draft, Entities and Rules sections.
   - Only two things differ: the exports, and the optional canon section, which comes from the earlier GM-visibility work rather than this job.
   - The standard builder ignores `entityIds` and `capabilityIds`.
   - An `undefined` config, a `null` config, and `passes` without the key all resolve to `'standard'`.
2. **Selection is a table lookup** (`validatorContracts[...]`) with no branch on genre, universe, media, model or rule.
   - An unknown stored value makes the contract `undefined`, which throws a TypeError. That error is not a `StructuredOutputError`, so it propagates and the turn fails. It does not fail open.
   - The strict enum in `roles.ts:204-208` prevents such a value from being stored.
3. **Compact schema:**
   - It is built per call from that call's own arguments.
   - Coverage of rule ids is exact and unique.
   - Entity ids form a closed set taken from that call's `args.entities`.
   - Both contradictory pairs are refused, `detail` is capped at 600 characters, objects are strict, and a field becomes null-only when its id set is empty.
   - Capability is null-only in production, which loses suppression that works in standard (F1).
   - Duplicate rule ids break the schema (F2).
   - Enum size is bounded only by the story's entity count and the number of rules (F3).
4. **Mapping:**
   - It yields the existing violation shape. The description is the fixed sentence plus `' ' + detail`.
   - Severity and suppression come only from `evaluateRules`. The strict object rejects a `severity` key.
   - For a member rule, `detail` reaches members exactly as the standard description does, capped at 600 characters.
   - Flags from the private batch are marked `visibility: 'gm'` and masked by `splitPrivateFlags`, so their detail does not reach members.
5. **Isolation holds in both contracts.**
   - Each compact prompt and schema is a pure function of its own call's arguments.
   - The member call gets member rules, public canon and its own rule ids. Its prompt omits severities (test at `validator-call.test.ts:40`).
   - `validator-audiences.test.ts` checks the member call arguments for the private markers and confirms the member schema refuses the private id.
   - Because the prompt is a pure function of the arguments, checking at argument level is enough: a leak would have to enter through the arguments.
6. **Failure behaviour:**
   - The role is `validator` and the model comes from config.
   - There is one retry, with the error appended, and `ValidatorOutputError` after two invalid outputs.
   - Transport and other errors propagate. There is no fallback to standard.
   - Zero rules means no call is made.
   - One usage row is written per attempt; the real `callStructured` was exercised with mocked fetch.
   - `MAX_BLOCK_RETRIES = 2` and the three outcomes are untouched.
7. **The switch:**
   - In `roles.ts`, `passes.validator` is optional, takes two values and is strict.
   - The action stores only `compact`. It deletes the key for the default and deletes `passes` only when it is empty (`settings-actions.ts:176-184`).
   - Profile apply and reset both go through `applyProfile`, which keeps `passes` (`settings-actions.ts:44`, used by `resetModelDefaultsAction` at line 308).
   - An invalid value fails `modelConfigSchema.shape.passes` and falls into the existing `{status:'error'}` path.
   - The selector (`model-settings.tsx:186`, label "Validator answers") sits inside the main overrides form.
   - Both the page and `updateStoryModelConfig` check the role: the page through `requireRole(['owner','gm'])` (`settings/page.tsx:23`), the write at `lib/engine/stories.ts:240`.
   - The optional key does not change how existing stored configs parse.
8. **Dice:** nothing dice-specific was added. The reserved reason codes exist only in the list.
9. **Tests:**

   | Change | Caught? |
   |---|---|
   | One word of the standard prompt changed | Yes, by the snapshot (`validator-call.test.ts:32`) |
   | Compact schema accepts a duplicate | Yes (line 16) |
   | Mapper takes severity from the model | Yes, by strict entries ("extra severity") and the `validator.test.ts:84` assertion that severity comes from the rule |
   | Member call receives a private rule id | Yes, by `validator-audiences.test.ts` |
   | Compact falls back to standard | Partly: the error translation is tested, but no test counts the calls after failure |
   | Settings action drops `gatekeeper` | Covered in `settings-actions.test.ts`, per the builder; I read the action code but not every assertion in that test |

   - A capability-scoped exception under compact (F1) and a batch with duplicate ids (F2) would both go unseen.
   - The nonce-normalised snapshot is sound for pinning the standard prompt from now on. It was captured after the edit, though, and its fixture has no canon section. My manual comparison with HEAD stands in for the missing "before" snapshot.
10. **Task 10.2** is ticked at `openspec/changes/model-tiers-and-pass-consolidation/tasks.md:78`. The tick is accurate except for F1 (capability ids) and F2.

## Checks (real output, run from `apps/web`)
- **Targeted:** `npx vitest run src/lib/ai/validator-call.test.ts src/lib/engine/validator.test.ts src/lib/engine/validator-audiences.test.ts src/lib/ai/roles.test.ts "src/app/stories/[storyId]/settings-actions.test.ts" --configLoader native --pool threads` gave `Test Files 5 passed (5); Tests 117 passed (117)`.
- **Full suite:** `npm test -- --configLoader native --pool threads` gave `Test Files 162 passed (162); Tests 2038 passed (2038)`.
- **Typecheck:** `npm run typecheck` (`tsc --noEmit`) printed no errors. The output was piped through `tail`, so I did not capture tsc's own exit code; I am judging it by the empty error output.

## Run versus read
- **Run:** the three checks above, plus read-only `git show HEAD:` and `git diff` of `validator-call.ts`, `validator.ts`, `rule-engine.ts` and `rules/types.ts`.
- **Read only:**
  - the brief and the builder's handoff and done note;
  - `validator-call.ts` and its test and snapshot;
  - `validator.ts` and its test;
  - `validator-audiences.test.ts`;
  - `roles.ts`, `settings-actions.ts` and `model-settings.tsx`;
  - `settings/page.tsx` and `stories.ts` `updateStoryModelConfig`;
  - `rules/exceptions.ts`, `schema.ts` (capability items), `consistency/page.tsx` and the `turns.ts` rule parsing;
  - `gateway.ts` `callStructured`;
  - `tasks.md`.
- **Not done:** no model or provider call, so F3 is unverified. No mutation testing of my own. `settings-actions.test.ts` was not read assertion by assertion.

## Re-review 1

Reviewer: Claude Opus (did not write round 1 or round 2; round 2 was built by a Claude Sonnet helper). Inputs: `2026-11-22-builder-model-tiers-10-2-round2.md` and the "Round 2" section of `2026-11-22-done-model-tiers-10-2-compact-validator.md`. Read-only; nothing edited except this appended section.

**1. F1: CLOSED.**
- Ids come from `capabilityIdsFromEntities` (`apps/web/src/lib/engine/validator.ts:57-73`). It reads `compactEntityData(entity)` (line 61), the same function that builds `entitiesText` for the prompt (line 98), so every allowed id is visible to the model.
- Field type is found through the entity schema (line 60) and one constant, `CAPABILITY_LIST_TYPE: FieldType = 'capability_list'` (line 50). No field key is spelled in code and there is no genre, universe or media branch.
- Fails safe: an unknown entity type or missing fields gives `[]` (line 60), a non-array value is skipped (line 65), and an item without a non-empty string `id` is skipped (lines 67-68).
- Built per call: `capabilityIds` is computed inside `run` (line 105), once for each of the member and private calls.
- Suppression matches standard: the compact mapper turns a null id into undefined and passes a real id through (`apps/web/src/lib/ai/validator-call.ts:163`), so `isSuppressed` gets the same `capabilityId` it would under standard. Test: `validator.test.ts:131`.

**2. F2: CLOSED.**
- `buildCompactValidatorSchema` deduplicates first (`validator-call.ts:109`). The enum (line 113), `.length` (line 119) and the missing-id check (line 129) all use the unique ids, and the duplicate-entry check stays (line 123).
- The prompt still lists the rules as given (line 145).
- Duplicates then resolve as under standard (`evaluateRules` keeps the last rule with an id). Test: `validator.test.ts:111` asserts equal flags under both contracts and `log` severity from the research rule.

**3. turns.ts: in scope (deviation accepted).**
- Round 2 adds three lines in `apps/web/src/lib/engine/turns.ts`:
  - the property `entitySchema: EntitySchema | null;` (line 1161);
  - the assignment `entitySchema,` in `buildTurnContext`'s return (line 1491), which reuses the local already destructured from `resolveUniverseContext` at line 1430 (no new read or query);
  - the argument `entitySchema: context.entitySchema,` at line 863.
- The schema is the pinned one: `resolveUniverseContext` reads the `universe_versions` row for `story.universe_version`. It returns null for a standalone story, a missing row, or a schema that fails `safeParse` (lines 1530-1565, 1592-1593). With null, the set is empty and the field is `z.null()` only.
- `TurnContext` is built only by `buildTurnContext` (line 1316). `turns.test.ts` needs no change, and typecheck passes.
- With the switch off, standard ignores `capabilityIds` and `entitySchema`, so behaviour does not change.

**4. Standard contract: unchanged.**
- The standard entry (`validator-call.ts:150-155`) uses the original schema, prompt and system text and never reads `capabilityIds`.
- The snapshot content is the same as the HEAD standard prompt, schema and system text I verified in review 1.

**5. Tests that catch each mutation:**
- **Empty set:** `validator.test.ts:145` fails (`accepts(0,'cap1')` would be false). `:131` also fails, because the mock names `cap1` and the parse would throw.
- **Count instead of unique ids:** `.length` would require more entries than the mock gives (it answers once per unique id), so `validator.test.ts:111` fails, as does `validator-call.test.ts:42`.
- **Set built from all story entities:** no test, but this cannot happen in this code. `runValidation` only receives `args.entities`, and `:157` asserts that each call builds its set from its own arguments. Not a finding.
- **Fail-safe paths:** covered by `:150`.

**6. Scope.**
- Round 2 changes are in `validator-call.ts`, `validator.ts`, `validator.test.ts`, `validator-call.test.ts` and the three turns.ts lines above. `turns.test.ts` is untouched.
- The working tree also has many unrelated modified files from other jobs, so git cannot prove that nothing else was touched. I found no round 2 edit outside these files.

**7. Task tick:** `openspec/changes/model-tiers-and-pass-consolidation/tasks.md:78` is `[x]`. That is accurate now that F1 and F2 are closed. F3 (provider strict-mode acceptance) stays an owner decision for the bake-off, as recorded in review 1, and does not block the tick.

**New findings:** none.

**Checks run (from `apps/web`, real output):**
- `npx vitest run src/lib/ai/validator-call.test.ts src/lib/engine/validator.test.ts src/lib/engine/validator-audiences.test.ts src/lib/engine/turns.test.ts --configLoader native --pool threads`: 4 files passed, 155 tests passed.
- `npm test -- --configLoader native --pool threads` (captured to a file, no pipe): exit 0, 162 files passed, 2044 tests passed.
- `npm run typecheck` (`tsc --noEmit`, output to a file, exit code read directly): exit=0.
- No build, database, dev server, network or model calls.

Verdict: APPROVE
