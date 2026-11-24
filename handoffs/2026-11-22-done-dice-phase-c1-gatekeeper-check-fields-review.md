# Review: dice Phase C1, Gatekeeper check fields and check catalog

**Reviewer:** Claude Opus (not the author; the author was a Claude Sonnet helper)  **Date:** 2026-11-22
**Brief:** `handoffs/2026-11-22-reviewer-dice-phase-c1-gatekeeper-check-fields.md`  **Builder note:** `handoffs/2026-11-22-done-dice-phase-c1-gatekeeper-check-fields.md`

**Verdict: CHANGES NEEDED.** Two fix-now findings. The catalog's catch swallows every error (F1). The batch union gives the retry a noisy error message (F2).

## Findings (ranked)

| # | Mark | File:line | Finding | Root cause | Fix |
|---|---|---|---|---|---|
| F1 | fix-now | `apps/web/src/lib/engine/dice-check-catalog.ts:19-25` | A bare `catch {}` around `model.resolveField(...)` and `model.withinRollLimits(...)` swallows every error. A probe showed that a `TypeError` thrown inside either one silently returns `[]`. A real bug would then look like "this character has no usable checks", and every dice-enabled turn would quietly lose its checks with nothing logged. The brief asks for "caught narrowly (only the configuration error type)". | The catch is not narrowed to `ResolutionConfigurationError`. | `catch (e) { if (!(e instanceof ResolutionConfigurationError)) throw e; }`. Add a test in which a stub model throws a `TypeError` and `usableCheckKeys` is expected to throw. No current test would catch a catch that is too broad. |
| F2 | fix-now (the union-type choice could be raised as owner-decision) | `apps/web/src/lib/ai/gatekeeper-batch-schema.ts:50` | A plain `z.union(variants)` makes every batch error an `invalid_union` that lists the errors from every variant. With 8 actions, a key taken from another action's list produced a 3,620-character message, almost all of it noise such as `expected "s0"`, `expected "s1"` and so on. The one useful issue is buried. The gateway appends `error.message` to the single retry (`gateway.ts:603`), so the retry gets a weak correction signal. | A union with no discriminator makes Zod try every variant and report every failure. | Use `z.discriminatedUnion('submission_id', variants)`. A probe confirmed it works with the superRefined strict variants. A foreign key then gives the precise `actions[7].check_key: expected "k7a"`, and a foreign id gives `Invalid discriminator value. Expected 's0' \| ... \| 's7'`. Tuple errors stay clean, coverage behaviour is the same, and the JSON schema shrinks from 6,449 to 4,481 bytes (1 `oneOf` plus 24 `anyOf`, against 25 `anyOf`). |
| F3 | fix-now (low) | `apps/web/src/lib/ai/gatekeeper-schema.ts:36` | When the usable list is empty, `z.never().nullable()` emits `check_key: {"anyOf":[{"not":{}},{"type":"null"}]}`. OpenAI-style strict mode does not support `not`. How Ollama or llama.cpp grammar conversion handles it was **not verified**. | Using `z.never()` to mean "null only". | Use `z.null()` (still followed by `.optional()`). It parses the same way and emits `{"type":"null"}`. |
| F4 | owner-decision | `apps/web/src/lib/ai/gatekeeper-schema.ts:42-52` (applied for every verdict) | A malformed tuple on a `reject` verdict is a schema error and uses up the single retry. Example: `uncertain:false` with a key, or `true` without a tier. The code does this deliberately and it matches the builder brief's decision 3 ("shape is still validated"). The alternative is to skip the tuple rule on `reject`, because `gatekeeperCheckRequest` returns null for it anyway, so the cost is a retry spent on something harmless. My recommendation is to keep the current behaviour (it is simpler, and it stops the model learning sloppy output), but the owner or Manager should choose. | A design choice, not a bug. | None unless the decision changes. |
| F5 | note for C3 | `apps/web/src/lib/engine/dice.ts:305` and `:228` | (a) `configuredDiceCheck` also refuses when the modifiers JSON is larger than 8,192 bytes. The catalog does not check this bound. It can only be reached with very long `entityType` or `fieldKey` strings, because the binding schema sets no maximum length, so the catalog could list a key that the roll then refuses. (b) `standaloneSchema` is private, and C3 will need it exported to give the catalog a schema inferred for a standalone story. | Out of C1 scope. | C3 should either check the same bound or cap the string lengths in the binding schema, and export `standaloneSchema`. |
| F6 | info, no action | `apps/web/src/lib/engine/resolution-models.ts:85, 111, 115` | `poolCountWithinLimits(count)` is `count >= 1 && count <= POOL_MAX`. The old check in `roll` was `count < 1 \|\| count > 100`. The two disagree only for `NaN`, and `roll` cannot receive `NaN` because the contribution has already passed an `isFinite` check and `baseDice` is an integer. Behaviour is unchanged. `withinRollLimits` is optional on the interface (line 57), and the catalog treats a model without it as within limits. | n/a | n/a |

## Q1. Plain exports unchanged
- `gatekeeperVerdictSchema` (`gatekeeper-schema.ts:10-16`) is text-identical to `git show HEAD:apps/web/src/lib/ai/gatekeeper-schema.ts`. A probe compared it with a verbatim HEAD copy over 10 fixtures and found 0 differences in success, output or stripping. The JSON schema is identical. The plain per-action schema still strips an unknown `uncertain` key and does not reject it.
- `gatekeeperBatchSchema(ids)` (`gatekeeper-batch-schema.ts:5-24`) is unchanged in substance and is still strict. The existing test `rejects dice` (an `uncertain` key) is still present and passes, as do the new parity cases.
- No shared helper is involved. Neither plain export goes through `checkFieldShape` or `addCheckTupleIssues`. Only the `WithChecks` factories use them, through `.extend` and `superRefine`.

## Q2. Tuple table (parsed by probe, not read)
The probe parsed all 64 combinations of `uncertain` {absent, null, false, true} × `check_key` {absent, null, valid, invalid} × `difficulty_tier` {absent, null, valid, invalid} through four paths: the per-action factory with verdict `allow`, the per-action factory with verdict `reject`, the batch factory, and an empty catalog. Per-action and batch gave the same results in every case.

| uncertain | check_key | difficulty_tier | Result (per-action and batch) | `gatekeeperCheckRequest` |
|---|---|---|---|---|
| absent / null / false | absent or null | absent or null | accepted (12 combos) | null |
| absent / null / false | any other value (valid or invalid) | any | rejected | n/a |
| absent / null / false | absent or null | valid or invalid | rejected | n/a |
| true | valid | valid | **accepted** (the only accepted `true` combination) | `allow` / `allow_with_limits`: `{key, tier}`; `reject`: null |
| true | absent / null / invalid | any | rejected | n/a |
| true | valid | absent / null / invalid | rejected | n/a |

- In total, 13 of the 64 combinations are accepted and 51 are rejected, on both `allow` and `reject`. A malformed tuple on `reject` is rejected (see F4). This matches decision 2.
- With an empty catalog, `true` + valid + valid is rejected because no key is valid, and the 12 null or absent combinations are still accepted. In the batch tests, `{ a: [], b: [...] }` rejects `true` on `a`.
- The difficulty list comes from the engine's exported tuple: `difficulty_tier: z.enum(DIFFICULTIES)`, imported from `@/lib/engine/resolution-models`.

## Q3. A reject never yields a check
`gatekeeperCheckRequest` (`gatekeeper-schema.ts:55-59`) returns null for `reject` whatever the tuple contains. It returns `{key, tier}` only for a non-reject verdict with a complete `true` tuple. A probe and the tests (reject normalisation in both test files) confirm this. On a reject, a malformed tuple is still a schema error, as decision 3 requires. Whether that is the right call is F4.

## Q4. Batch
- **Own list, never the union:** confirmed. Each variant is strict, has `submission_id: z.literal(id)` and its own `checkFieldShape(usableById[id])`. A key from another action's list is rejected, both in the test `key from another action` and in the 8-action probe.
- **Exact unique coverage:** kept. `.length(ids.length)` plus the "exactly once" superRefine. Using one id's variant twice is rejected with the custom message (c), and a missing action is rejected (b). The union does not weaken coverage.
- **Bounds kept:** 1 to 8 ids (the factory throws on `{}`, and the probe covered 8), text lengths of 600, the limits array of at most 8, and strict root and entry objects. The existing tests for these pass.
- **Error text the retry would append** (from a probe, 8 actions):
  - (a) Key from another action's list: `invalid_union` with every variant's errors nested, 3,620 characters. The relevant error is present but buried (F2).
  - (b) Missing action: `too_small` plus `Each submission must occur exactly once.` This is clear.
  - (c) Duplicated action: `Each submission must occur exactly once.` This is clear.
  - A tuple error alone gives the custom message with its path, which is clear. An unknown entry key or a foreign id gives a noisy union error.
- **Refinement over a single object schema versus per-id variants:** a single object whose `check_key` enum is the union of all lists, with a refinement, would give short messages. But the schema the provider enforces would then allow a foreign key. The model could pick one and spend the retry, and providers that do constrained decoding could not stop it. Per-id variants keep the constraint at the provider. A `z.discriminatedUnion` keeps per-id variants and fixes the messages. My judgement is to keep per-id variants and switch to the discriminated union (F2).
- **JSON schema for 8 actions:** 6,449 bytes with 25 `anyOf`, against 767 bytes for the plain batch schema. Nesting is `actions.items.anyOf[8 variants]`, with each `check_key` and `difficulty_tier` as `anyOf [enum, null]`. With the discriminated union it is 4,481 bytes with 1 `oneOf`. Strict-mode concerns:
  - `not:{}` appears for an empty list (F3).
  - Optional properties are missing from `required`. This applies equally to the plain schemas already in use, so the providers in use must already tolerate it. That is inferred, **not verified** against a live provider (no network or model calls allowed).

## Q5. Catalog
- **Behaviour:**
  - A key is listed only when `model.resolveField` succeeds and `withinRollLimits` is absent or returns true.
  - There is no randomness. The output is stable and follows model declaration order (`Object.keys(model.checks)`).
  - A disabled model returns `[]`.
  - Errors are **not** caught narrowly (F1).
- **Agreement with `roll`:** a probe compared `usableCheckKeys` with what `roll` actually does over 5,760 cases and found 0 mismatches. The cases covered `single_die`, `dice_pool` with `baseDice` 1, 50 and 100, and `none`, across value sets that included NaN, strings, out-of-bound values, wrong types and missing fields. The only known way to disagree is the 8,192-byte modifiers bound in `configuredDiceCheck` (F5a), which sits outside `roll` in the dice service.
- **Standalone story:** the catalog takes whatever schema it is given. With a schema inferred from the entity's data it behaves like any other schema. `standaloneSchema` is not exported yet, and C3 needs it (F5b). This was not exercised end to end because nothing calls the catalog yet.

## Q6. Registry change
The behaviour is identical (F6). The existing tests at `resolution-models.test.ts:77` and `:172` still assert `Pool size out of bounds` and pass. `withinRollLimits` is optional, `single_die` and `none` do not implement it, and the catalog treats it as absent, so those models are within limits.
- **Not verified:** that the pre-existing cases in `resolution-models.test.ts` and `gatekeeper-batch-schema.test.ts` were left unedited. Both files are untracked, so there is no git baseline. I confirmed only that the key assertions are present and pass.

## Q7. Constraint 1
I ran my own search from `apps/web/src/lib`:
```
grep -nE "single_die|dice_pool|'none'|\b(easy|standard|hard|extreme)\b|critical|partial|'success'|'failure'|\.name\b|name ===|sides|hitFace|baseDice|POOL_MAX|100" engine/dice-check-catalog.ts ai/gatekeeper-schema.ts ai/gatekeeper-batch-schema.ts; echo exit=$?
exit=1
```
It printed nothing. Reading the files found no branch on a model name either. The test `does not depend on a model name` (a renamed model gives the same result) also passes.

## Q8. Which test catches each regression
| Regression | Test that fails |
|---|---|
| Batch validated against the union of lists | `gatekeeper-batch-schema.test.ts` › `rejects key from another action` |
| `false` with a key accepted | `rejects false with key` (batch), plus the per-action equivalent in `gatekeeper-schema.test.ts` |
| A `reject` produces a check request | The reject normalisation tests in both files (`an empty list rejects true; a reject verdict normalises to no check`, and the per-action case) |
| Catalog ignores the pool limit | `dice-check-catalog.test.ts` › `excludes a pool check that would exceed or fall below the limits` |
| Plain batch schema accepts `uncertain` | `rejects dice` and `plain schema still agrees on fixed inputs` |
| **Gap:** catalog catches too broadly | No test. A bare catch passes everything today (F1). |

## Q9. Out-of-scope touches
None found.
- `gatekeeper.ts` was last modified at 15:40 and `turns.ts` at 20:36:08. Both times are before the builder handoff at 20:36:45.
- Both files do differ from HEAD (`git diff HEAD --stat`: gatekeeper.ts +/-232, turns.ts +/-283). Those changes are uncommitted work from earlier jobs. Their timestamps place them before this job, so they are not C1's.
- The only uncommitted prompt-related files under `lib/` are `engine/image-prompts.ts` and its test, which are unrelated to the Gatekeeper. Attribution here is by timestamp only, because the tree has no per-job git baseline.
- Task 4.1 is still unticked (`openspec/changes/dice-roll-system/tasks.md:32`).

## Checks run (real output, all after the probe was removed)
- Targeted, from `apps/web`: `npx vitest run src/lib/ai/gatekeeper-schema.test.ts src/lib/ai/gatekeeper-batch-schema.test.ts src/lib/engine/dice-check-catalog.test.ts src/lib/engine/resolution-models.test.ts src/lib/engine/gatekeeper.test.ts` gave `Test Files 5 passed (5)`, `Tests 96 passed (96)`, EXIT=0.
- `npm test` gave `Test Files 164 passed (164)`, `Tests 2073 passed (2073)`, exit 0.
- `npm run typecheck` (`tsc --noEmit`) gave exit 0.
- Probe file: `apps/web/src/zz-probe.test.ts` was created, run twice and removed. `git status --short apps/web/src | grep zz-probe` printed nothing (exit 1). The probe outputs are kept outside the repository in the session scratchpad.

## Run versus read
- **Run:**
  - The probes: tuple table, plain-schema parity against the HEAD copy, batch error texts, JSON schema sizes, the discriminated-union alternative, the 5,760-case catalog versus `roll` comparison, and the bare-catch `TypeError` case.
  - The targeted vitest, `npm test`, `npm run typecheck`, the literal grep, and read-only git (`show HEAD:`, `status`, `diff --stat`, `log`).
- **Read only:**
  - `gateway.ts` (how the schema is sent at lines 372-380, and how the retry appends errors at line 603) and `gatekeeper.ts`.
  - `dice.ts` (the 8,192-byte bound and `standaloneSchema`), the builder brief and done note, and the test files.
- **Not run:**
  - `openspec validate`, which was not in my scope list.
  - Any provider or model call, so how the generated JSON schemas behave under strict mode was not verified against a live provider.
  - `npm run build`, which was excluded.

**Verdict: CHANGES NEEDED.** Fix F1 and F2 (and F3 if convenient). F4 is the owner's choice. F5 goes to C3.

## Re-review 1

**Scope:** round 2 of the builder note (F1 to F3), checked against the Manager's decisions for the round. Same reviewer, and the same limits as the first review.

### 1. Status of findings
| # | Status | Evidence |
|---|---|---|
| F1 | **CLOSED** | `apps/web/src/lib/engine/dice-check-catalog.ts:23-26` now rethrows anything that is not a `ResolutionConfigurationError`. A probe confirmed that a `TypeError` thrown in `resolveField` propagates (`boom1`), a `TypeError` thrown in `withinRollLimits` propagates (`boom2`), and a `ResolutionConfigurationError` still returns `[]`. A regression test was added. |
| F2 | **CLOSED** | `apps/web/src/lib/ai/gatekeeper-batch-schema.ts:50` is now `z.discriminatedUnion('submission_id', variants)`. There is one strict, superRefined variant per id. The `.length(ids.length)`, the "exactly once" superRefine, the 1-to-8 factory bound (lines 33-35), the text limits of 1 to 600, the cap of 8 `imposed_limits`, and the strict root and entry are all kept. |
| F3 | **CLOSED** | `apps/web/src/lib/ai/gatekeeper-schema.ts:36` now uses `z.null()` when the list is empty. Neither the per-action nor the batch JSON schema contains `"not"` (see part 4 for the probe). |
| F4 | Kept by Manager decision | Unchanged. |
| F5, F6 | No change | Unchanged. `resolution-models.ts` was not modified after my first review note. |

### 2. Batch factory probes (I created a temporary `apps/web/src/zz-probe.test.ts`, ran it, and removed it)
- **Tuple table:** 13 of 64 combinations are accepted in each of the per-action allow, per-action reject, batch allow and batch reject columns. The cells are identical to the first review. With an empty list, 12 of 64 are accepted: `true` is always rejected, and the null or absent combinations are accepted.
- **8 actions:** each case below was parsed once. "Len" is the length of `error.message`, which is the text the gateway's retry appends (gateway.ts:603).

| Case | Result | Issue(s) | Len |
|---|---|---|---|
| Key from another action's list (action 7 uses `k0a`) | reject | `invalid_value` at `actions[7].check_key`: expected one of `"k7a"`, `"k7b"` | 218 (was 3,620) |
| Missing action (7 entries) | reject | `too_small` at `actions` (>=8 items), plus "Each submission must occur exactly once." | 343 |
| Duplicated id, length kept at 8 (`s0` twice, `s7` absent) | reject | "Each submission must occur exactly once." | 128 |
| Duplicated id as a ninth entry | reject | `too_big` at `actions` (<=8 items) | 213 |
| Unknown submission id `zz` | reject | `invalid_union` at `actions[7].submission_id`: "Invalid discriminator value", listing `s0` to `s7` | 434 |
| 9 actions (adds `s8`) | reject | discriminator error at `actions[8]`, plus `too_big` | 645 |
| `submission_id` missing | reject | discriminator error at `actions[1].submission_id` | 434 |
| `__proto__` or `toString` as the id | reject | discriminator error | 434 |
| Tuple error (`false` with a key) | reject | custom error at `actions[2].check_key` | 165 |
| Unknown entry key / unknown root key | reject | `unrecognized_keys` at `actions[3]` / at the root | 170 / 140 |
| Reasoning 601 characters, reasoning empty, 9 limits | reject | `too_big` or `too_small` at the exact field path | short, precise |
| Valid, reversed order, all 8 with valid checks | accept | n/a | n/a |

The factory throws for 0 ids and for 9 ids, and accepts 1 id. The discriminated form cannot defeat exact coverage. Two entries with the same id, an entry whose own variant is missing, and an unknown id are all rejected, either by the length check, by the superRefine, or by the discriminator.

- **Provider JSON schema for 8 actions:** 6,449 bytes (the plain batch schema is 767). It contains 1 `oneOf` with 8 branches at `actions.items`, 24 `anyOf` (the `[enum, null]` pairs), 8 `const` (the `submission_id` values), 0 `not`, 0 `allOf`, 9 `additionalProperties: false`, `minItems`/`maxItems` of 8/8, and 32 each of `minLength` and `maxLength`.
- **Correction to my first review:** I said the discriminated union would shrink the schema to 4,481 bytes. That figure was wrong, and my best explanation is that the probe used different lists. Measured on the round 2 code it is 6,449 bytes, because Zod emits the same branches and only changes the wrapper from `anyOf` to `oneOf`. A smaller schema is therefore not a benefit of F2. Clear error messages are the benefit.
- **Strict-mode constructs:** see N1 below, about `oneOf`. Nothing else is new compared with the first review. Optional fields are still missing from `required`, and `minLength`/`maxLength` are present, exactly as in the plain schemas already in production use.

### 3. Plain exports
I reran the fixture comparison.
- `gatekeeperVerdictSchema` matched the HEAD copy, with 0 differences across 10 fixtures, and its JSON schema is identical.
- `gatekeeperBatchSchema(ids)` matched my first-review copy, with 0 differences across 10 fixtures, and its JSON schema is identical.
- The source text of both, at `gatekeeper-schema.ts:10-16` and `gatekeeper-batch-schema.ts:5-24`, is unchanged.

### 4. Empty usable list
- The per-action JSON schema contains no `not`. Its `check_key` is now `{"anyOf":[{"type":"null"},{"type":"null"}]}`.
- The batch JSON schema contains no `not`. A batch of 8 with one empty list is 6,426 bytes and also has no `not`.
- `check_key` absent: accepted (per-action and batch).
- `check_key: null`: accepted (per-action and batch).
- `check_key` of `""`, `"k1"` or `"null"`: rejected (per-action and batch).
- `uncertain: true` with a null key: rejected (per-action and batch).

### 5. Scope
- The files modified after my first review note (20:51:04) under `apps/web/src` and `openspec/` are exactly these 3 sources and their 3 tests: `gatekeeper-schema`, `gatekeeper-batch-schema` and `dice-check-catalog`, each `.ts` and `.test.ts`.
- Not touched: `gatekeeper.ts` (15:40:36), `turns.ts` (20:36:08) and `resolution-models.ts`.
- Task 4.1 at `openspec/changes/dice-roll-system/tasks.md:32` is still `- [ ]`.

### 6. New findings
| # | Mark | File:line | Finding | Root cause | Suggested action |
|---|---|---|---|---|---|
| N1 | owner-decision (low) | `apps/web/src/lib/ai/gatekeeper-batch-schema.ts:50` | Zod emits the discriminated union as JSON Schema `oneOf`. OpenAI-style strict structured output supports `anyOf` but not `oneOf`. Because each branch is pinned by a distinct `const` `submission_id`, `anyOf` would mean exactly the same thing. This is from documentation knowledge only and was **not verified** against any provider, since no network or model calls were allowed. Practical impact is likely nil today, because the plain schemas already break OpenAI strict rules (optional fields not in `required`), so any provider in use already tolerates non-strict schemas. | Zod's mapping of `discriminatedUnion` to JSON Schema. | Leave as is unless a strict-mode provider is adopted. If one is, rewrite `oneOf` to `anyOf` when the gateway serialises the schema (the Zod parse side does not change). Either way, check this when C2 wires the factory in. |
| N2 | info | `apps/web/src/lib/ai/gatekeeper-schema.ts:36` | With an empty list, `z.null()` followed by `.nullable()` emits a redundant `anyOf` with two `{type:null}` entries. This is harmless and parses correctly. | `.nullable()` is applied on top of `z.null()`. | Optional: in the empty case, use `z.null().optional()` without `.nullable()`. Not required. |

### Checks (real output, run after the probe was removed)
- Targeted: `npx vitest run` on `gatekeeper-schema`, `gatekeeper-batch-schema`, `dice-check-catalog`, `resolution-models` and `gatekeeper` (`.test.ts`) gave `Test Files 5 passed (5)`, `Tests 100 passed (100)`, exit 0.
- `npm test` gave `Test Files 164 passed (164)`, `Tests 2077 passed (2077)`, exit 0.
- `npm run typecheck` exited 0.
- Probe: `git status --short apps/web/src | grep zz-probe` printed nothing (grep exit 1), so the probe file is gone. The probe output is kept outside the repository at `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\rr-c1-probe.txt`.

### Run versus read
- **Run:** a probe covering:
  - the tuple table: 6 columns × 64 combinations;
  - the batch cases at 8 actions;
  - the factory bounds and the JSON schema measurements;
  - the empty-list parse and JSON checks;
  - plain-export parity;
  - the catalog-vs-roll comparison and the propagation cases.

  Also run: the targeted vitest, `npm test`, `npm run typecheck`, file timestamps and read-only git.
- **Catalog vs roll:** rerun because the catch is now narrower. It made 25,344 comparisons and found 0 mismatches, and the catalog never threw. So for every one of these inputs, `resolveField` throws only `ResolutionConfigurationError`.
- **Read:** the round 2 section of the builder note, the three changed sources, and `resolution-models.ts:30-44`.
- **Not run:** `openspec validate`, the build, and any provider call (so N1 is unverified). I did not touch `supabase/`.

**Verdict: APPROVE.** F1, F2 and F3 are closed. N1 is a low-priority owner-decision for when a strict-mode provider is used. N2 is cosmetic.
