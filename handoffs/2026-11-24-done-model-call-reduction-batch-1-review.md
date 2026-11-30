# Review: model-call-reduction batch 1 (0.1, 0.2, 0.3, 1.1, 1.2, 1.4, 5.1, 5.2)

Reviewer: Claude Opus subagent (not the author). Date 2026-11-24. Read-only apart from this note. Reviewed against `openspec/changes/model-call-reduction/` (design.md, tasks.md, specs) and the builder's done note `handoffs/2026-11-24-done-model-call-reduction-batch-1.md`. I ignored the files that belong to other rounds (world-map, looks, private-content-check, `supabase/migrations/20261124*`).

## Verdict: APPROVE

This batch changes no runtime behaviour for existing stories, and both checks pass. I found two small fix-now items. Neither needs to block the commit; both can go in the next Builder handoff. I also found three owner-decision items. These must be settled before task 1.3 (wiring the code checks into the validator) and before the slice that ships a `retrieval` select.

## Findings (ranked)

1. **owner-decision (blocks 1.3 design): `capability_gating` cannot fire on real data.**
   - Where: `apps/web/src/lib/engine/rules/code-checks.ts:107-108`. The checker skips any submission without `capabilityId`. The field is declared at `:27` and `:48`, and the file's own comment says no current submission shape carries it.
   - Effect: the spec scenario "a submission uses a capability" (`specs/deterministic-validator-checks/spec.md`) assumes data that does not exist.
   - Decision: either 1.3 (or a prior task) adds a way to link a submission to a capability, or the spec says this rule is unreachable until one exists.

2. **owner-decision (blocks 1.3 design): `destroyed_stays_destroyed` will rarely fire.**
   - Where: `code-checks.ts:69` (`touchedEntities`). The check reads only the ACTING entities of submissions, and in real play the acting entity is a claimed character.
   - Effect: a destroyed item or location is almost never the actor, so expected recall is near zero.
   - Decision: should the check also cover target or mentioned entities? That needs a source for "entities a submission references".

3. **owner-decision: the 1.4 "11 of 11 agree" result does not show real recall.**
   - Where: `apps/web/scripts/fixtures/code-check-snapshots.json`. The cases are hand-built to match the checkers' assumptions:
     - the destroyed entity is the actor;
     - the submissions carry a `capabilityId` that real ones lack.
   - The `--local` mode in `scripts/measure-code-checks.ts` has a further problem:
     - it applies the fixture file's progression rather than the story's own model;
     - its submissions carry no `capabilityId`, so it would produce zero capability findings.
   - Effect: the 1.4 gate before 1.3 should not be cleared on this number alone.

4. **fix-now (minor): the fixture uses a capability status that does not exist.**
   - Where: `scripts/fixtures/code-check-snapshots.json:3` and `:55-57` use status `"locked"`.
   - That is not an `ability_unlock` status. `CAPABILITY_STATUSES` in `lib/engine/schema.ts:48` starts `proposed, developing, available, ...`.
   - Fix: replace it with a real non-usable status such as `developing` or `sealed`, or derive the fixture progression from the registry entry (`ABILITY_UNLOCK.statuses` / `usableStatuses`) in the test so it cannot drift.

5. **fix-now (low): the per-role section snaps shut while you edit it.**
   - Where: `apps/web/src/app/stories/[storyId]/model-settings-advanced.tsx:49`, `<details open={count > 0}>`. The count comes from the live `explicit` form state (`model-settings.tsx:64-67`, updated at `:208`).
   - Effect: clearing the last override in an open section closes it mid-edit and drops keyboard focus.
   - Fix: compute `open` from the committed `modelConfig`, or use an uncontrolled initial `open` (useState initialiser).
   - Not affected: saving. Inputs inside a closed `<details>` still submit, so overrides are still saved.

6. **owner-decision (future, low): saving any setting will write `retrieval: 'vector'` into old stories once the retrieval select ships.**
   - Where: `model-settings-advanced.tsx:36`, `defaultValue={row.current(config)}`, plus `settings-actions.ts:42` and `:202-208` (`retrieval` has keepExplicit=true).
   - Effect: after `retrieval` joins `SHIPPED_PASS_KEYS`, saving any setting on an old story submits `retrievalPass=vector` and stores `retrieval: 'vector'`.
   - Spec conflict: this contradicts the letter of `specs/lexical-retrieval/spec.md:5`, "No existing story's model_config MUST be rewritten to set a retrieval value".
   - Behaviour today: unchanged, because absent and `vector` resolve the same.
   - It would matter if 2.3b (owner decision 5, unusable-embedder fallback) treats an explicit `vector` differently from an absent key.
   - Options:
     - (a) render the select with no preselected stored value, or submit only when changed;
     - (b) accept the write and amend the spec sentence.
   - Today `SHIPPED_PASS_KEYS` is empty, so nothing is written.

7. **owner-decision (low): the 1.4 script test is not in `npm test`.**
   - Where: `scripts/measure-code-checks.test.ts` sits outside the vitest include (`vitest.config.mts:16`, `src/**/*.test.ts`). The existing `scripts/model-bakeoff.test.ts` is excluded the same way.
   - Typecheck does cover it.
   - It matters only as regression protection for the measurement tool.
   - Options: widen the include to `scripts/**/*.test.ts`, or leave it.

## Answers to the seven checks

### 1. No existing story changes behaviour: confirmed

- **Pass keys.** All four new pass keys are optional. Their resolvers in `roles.ts` (about lines 285-297) default to today's behaviour: `model`, `vector`, `model`, `separate`.
- **Gatekeeper.** An absent `gatekeeper` key still takes the per-action path in `turns.ts` `evaluateTurnProposals` (about lines 1181-1225). Batch runs only when the key is `batch`.
- **Validator pre-check.** `validator_rules` has no caller yet; 1.3 is on hold.
- **Settings action.** Absent form fields are skipped (`formData.get(field) === null`), and `passes` is dropped only when it is empty. No retrieval field is rendered, so no save writes `retrieval`.
- **"Retrieval always stored, including vector".** It is correct for its stated purpose (design.md:50: it stops an `fts` story drifting to `vector`). It is harmless while absent and `vector` resolve the same. Its one real risk is the future rewrite of old stories (finding 6). Rating: low, owner-decision.

### 2. New-story default

- **Where it is written.** It is applied in app code: `stories.ts` around line 306 wraps the `p_model_config` argument of the `create_story` RPC in `withNewStoryPassDefaults`. The SQL function is unchanged and there is no migration.
- **Who calls it.** `createStory` is the only caller of the `create_story` RPC. Its callers are:
  - `app/stories/new/actions.ts:57`
  - `lib/engine/premise.ts:480`
  - `scripts/run-import.ts:31`
- **Imports, forks, duplication.** Campaign imports also get `gatekeeper: 'batch'`. That is consistent with "new story" and acceptable, but the owner should know. No fork or duplication path exists in the code; grep found no other insert into `stories`.
- **Should it cover them?** Imports: yes, an import is a new story. Fork or duplicate, if added later: it should copy the source's `model_config` as is, not apply new-story defaults.

### 3. Batch gatekeeper correctness

This batch does not change `gatekeeper.ts`, `gatekeeper-batch-schema.ts` or the gateway. Its only effect is that new stories now use batch. I spot-checked the existing code.

- **Matched by id, not position.** `runGatekeeperBatch` (`gatekeeper.ts` about lines 282-313) looks rulings up by `submission_id` (`byId`).
- **Missing or duplicated rulings.** `gatekeeperBatchSchema(ids)` uses an id enum, `.length(ids.length)` and a uniqueness superRefine. A missing or duplicated ruling therefore fails Zod.
- **Retry, then typed error.** The gateway's `callStructured` retries once with the error appended, then throws `StructuredOutputError`. The batch then falls back to per-action `finishProposal(item, 'per_action_fallback')`.
- **Turn mapping.** `turns.ts` maps results back by a `rulingIndex` over the eligible submissions. That is consistent, because `evaluateProposals` returns results in input order.
- **Submissions and retry.** No submission is changed. Transport errors propagate and the turn fails in a retryable state.
- **Role and model.** Role is `'gatekeeper'` and the model comes from `modelConfig`.
- **Not re-verified in this round.** GM-only rule exposure and usage_log on billed failure both live in existing gateway and prompt code; I did not re-verify them in depth. They were in scope of the earlier gatekeeper review.
- **Call-count tests.** The 0.3 tests check call counts (batch 1, per_action 3) with mocks, and parse recorded bake-off outputs through the batch schema. Acceptable.

### 4. Validator pre-checks

- **Deterministic.** Matching is on whole, trimmed, lowercased values. The checker runs off a dispatch table (`CODE_CHECKS`, looked up with hasOwnProperty). Findings are sorted stably.
- **No genre, universe or field-name literals.** Status terms are plain English words in `code-check-data.ts`. Capability fields come from `context.capabilityFieldKeys(entity)`, not literals. `genre-agnosticism.test.ts` covers the new directory and passes. The earlier `compactEntityData` concern does not reappear here.
- **Note for 1.3.** `scripts/measure-code-checks.ts` `inferCapabilityFieldKeys` infers fields by data shape. That is fine in a script, but 1.3 must take field keys from the universe schema instead.
- **Visibility.** Each finding takes its visibility from the rule: `rule.visibility === 'gm' ? 'gm' : 'members'`, and the enum has only those two values. `renderMustNotLines` filters out `gm` findings.
- **Note for 1.3.** Finding descriptions embed entity name, status and capability name. When 1.3 routes findings, GM-only rule findings must go only to GM-visible context. Nothing is wired yet, so nothing can leak today.
- **Overflow.** `MUST_NOT_LIST_LIMIT = 8`: show everything if 8 or fewer, otherwise 7 lines plus `and N more`. This matches the spec.
- **`usableStatuses` only on `ability_unlock`.** This is not a gap. `standard.capability_gating` has `applies_when: { progression_model_in: ['ability_unlock'] }`, and an undeclared status gives no finding by design. If another model ever gains capability gating, it needs its own entry.

### 5. Settings

- **No role lost.** The role map is unchanged; it is only wrapped in `AdvancedRoleDetails`.
- **Overrides still saved.** Inputs inside a closed `<details>` still submit.
- **Count.** `countTierOverrides` counts entries with a non-empty trimmed value in that tier's roles. It is correct.
- **Keyboard.** Native `<details>`/`<summary>` is keyboard reachable.
- **Nothing shown that does nothing.** `NewPassSelects` renders null while `SHIPPED_PASS_KEYS` is empty, so `post_publish` and the other unshipped keys are hidden.
- **One issue.** The section collapses during editing (finding 5).

### 6. Publication

Nothing in this batch touches the publication or extraction path. Publication cannot be blocked or reversed by it.

### 7. Tests

- **0.1 / 0.2 / 5.2.** These tests check what they claim, including absent, explicit and unknown values, and the hidden-key preservation case. The grep assertion that only `stories.ts` calls `withNewStoryPassDefaults` is valid.
- **0.3.** These tests rely on mock call counters. That is acceptable for call counts.
- **1.4.** These tests prove only that the script agrees with hand-built fixtures (findings 3 and 4).
- **`npm test`.** `scripts/measure-code-checks.test.ts` is not run by `npm test` (finding 7). Typecheck covers it. It matters mildly.

## Check output (run from `apps/web`)

`npx vitest run src/lib/engine src/lib/ai "src/app/stories/[storyId]"`:

```
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  121 passed (121)
      Tests  1787 passed | 1 skipped (1788)
   Start at  19:18:03
   Duration  3.99s (transform 7.40s, setup 0ms, import 21.41s, tests 10.51s, environment 11ms)
```

`npm run typecheck`:

```
> web@0.1.0 typecheck
> tsc --noEmit

EXIT=0
```

Not run, as instructed: the full suite, the build, the scripts test, any database command, and any model call.
