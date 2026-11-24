# Done note: model tiers Phase A review

**By:** Codex, Reviewer lane (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-model-tiers-phase-a.md`

## Result
Done: independent Phase A review completed; **CHANGES NEEDED** before acceptance. Untouched-story model resolution matches HEAD; four findings remain below.

What this change does: groups model selection into five tiers while keeping explicit role overrides above tiers and legacy defaults below them. It adds creation/settings controls and preserves hidden embedding/video configuration.

## What was done
- [x] Read project/shared rules, Builder brief and three-round done note, Phase A requirements/tasks and relevant design/proposal sections.
- [x] Compared HEAD roles, presets, story/premise merges and profile code against the working tree. Traced every production resolver caller and settings authorization.
- [x] Ran the two authorized checks and offline diagnostic probes using real changed modules with mocked persistence/providers. No source edits, model calls, network, database commands, build or promotion.
- Review write scope: this note and the logs listed below. No shared STATUS/source/spec/config file was edited. No separate Phase A review claim existed; this note records the completed Reviewer scope for Manager closure.

## Checks
| Check | Result | Real output or evidence |
|---|---|---|
| `npm test -- --configLoader native --pool threads` from `apps/web` | pass, exit 0 | `Test Files  118 passed (118)`; `Tests  1228 passed (1228)`; `Duration  4.51s` |
| `npm run typecheck` from `apps/web` | pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit` |
| Independent HEAD resolver comparison | pass | Null, empty, partial/full legacy maps, string `local`, hosted, fast, local and all-free: `[] changed roles (model/role/fallback)` for all 15 roles in every case. All four exported preset functions returned identical objects. |
| Strict-schema probes | pass | Numeric writer, array tiers, numeric version, unknown root key and unknown tier all printed `accepted=false`. |
| Profile, modality and UI diagnostics | findings | Exact outputs in `2026-11-22-model-tiers-review-probes.log` and `2026-11-22-model-tiers-review-extra-probes.log`; see review. These were diagnostic probes, not additions to the test suite. |
| Source/doc inspection | complete | Caller inventory and nine answers below. No docs build was authorized. |

Logs written under `handoffs/`:
- `2026-11-22-model-tiers-review-tests.log`
- `2026-11-22-model-tiers-review-typecheck.log`
- `2026-11-22-model-tiers-review-head-roles.log` (HEAD source captured for offline comparison)
- `2026-11-22-model-tiers-review-probes.log`
- `2026-11-22-model-tiers-review-extra-probes.log`

## Review
**Reviewer:** Codex Reviewer lane; separate review run from the Builder. No implementation was changed.

### Ranked findings

1. **P2, fix-now â€” Applying a profile silently shadows configured tiers** (`apps/web/src/app/stories/[storyId]/settings-actions.ts:39`). `applyProfile` spreads a full per-role preset over the saved config, retaining tier values but inserting higher-priority role values. Starting with writer=`custom/writer`, judge=`custom/judge`, the all-free action returns success while narrator and validator resolve to `openrouter/free`; both saved tier strings remain unchanged. All profile/reset actions share this helper. This recreates the preset-shadowing problem that creation's `mergeModelPreset` fixes, contrary to the Phase A requirement that preset application avoid unintentionally shadowing tier selections. Apply profile values beneath configured tiers using the shared table/merge behavior, and add an action test starting from a tier-only config. Keep the already-decided explicit-role precedence intact.

2. **P2, fix-now â€” Newly exposed advanced illustrator field bypasses known modality validation** (`apps/web/src/lib/ai/roles.ts:157`; `apps/web/src/app/stories/[storyId]/settings-actions.ts:117`). The refinement checks only `config.tiers`, while the action now accepts `illustrator`. Directly submitting `illustrator=anthropic/claude-sonnet-4.5` returns idle/success and stores it; submitting the same model as `tiers.artist` fails validation. The advanced picker also exposes this path to ordinary users. A known text-only model consequently reaches image generation. Validate known modality on newly submitted artist role overrides as well as tiers, preserving acceptance of unverified IDs and compatibility data. Add a direct-action regression for the known text override. This finding concerns newly accepted edits, not a request to rewrite existing stories.

3. **P2, fix-now â€” Override counts do not reflect submitted advanced choices** (`apps/web/src/app/stories/[storyId]/tier-model-picker.tsx:14`; `apps/web/src/app/stories/new/premise-model-grid.tsx:118`). Creation hardcodes every count to zero and does not lift advanced role values into parent state. Selecting a judge tier and an explicit validator still says `0 explicit role overrides take precedence`, although the server stores validator above the tier. Settings counts similarly inspect saved props, so clearing/adding an unsaved advanced override leaves the count stale. An offline component probe with an explicit narrator and `creation: true` rendered `[0," explicit role override","s"," take precedence."]`. Count current explicit form values, excluding materialized base-preset entries, and add a focused test for adding/clearing an override. No DOM dependency is required to test the calculation.

4. **P2, fix-now â€” The new legacy â€œsnapshotsâ€ derive expected defaults from the implementation under test** (`apps/web/src/lib/ai/roles.test.ts:47`; `apps/web/src/lib/engine/stories.test.ts:172`; `apps/web/src/lib/engine/premise.test.ts:227`). Their `before` values use current `LEGACY_DEFAULT_MODELS` and current preset functions. Accidentally changing a legacy ID in those tables changes both actual and expected values, so these tests still pass. The same weakness exists in the guided test at `stories.test.ts:265`. The independent HEAD comparison passes today, but the required durable regression protection is missing. Pin the historical per-role IDs and fallback flags in a literal fixture independent of the new tables; compare presets and null/partial maps to it.

### Answers to the handoff questions

1. **Untouched stories:** No role changed its resolved ID, declared role or fallback flag in the independent HEAD comparison. Both HEAD and current schemas reject preset-name strings as persisted config; a raw string reaching the resolver falls back identically because it has no named role entries. Hosted/full, fast, local and all-free preset objects are identical. Story and premise changes reduce to the old spread merge when tiers are absent; the profile module changes only index typing. Phase A changes no gateway sampling, token limits, endpoint convention or transport fallback options. Concurrent gateway evaluation-hook work was not reviewed as Phase A and no provider requests were made.

2. **Precedence:** The server resolves centrally in `resolveModel`. Production callers are `gateway.ts` (structured, embeddings, narrator), `media-gateway.ts` (image/video), `deployment-preflight.ts`, and the character/world page effective-model displays; all use that resolver. Settings/creation UI also use it, directly or through `resolveInheritedModel`. `mergeModelPreset` correctly removes only preset roles covered by selected tiers and restores explicitly supplied roles afterward, including explicit values equal to the preset. Creation's form reader duplicates the covered-role filtering for the all-free hidden preset values; it currently agrees for partial selections. Profile saves are the exception in finding 1. Clearing a tier before creation submission restores the selected base preset. Clearing it after creation/settings save falls back to legacy defaults for roles whose preset entries were omitted; the original preset is not stored separately. Probe: clearing a local-created writer tier resolved narrator to Sonnet, not the original local Qwen. That follows stored role/tier/legacy precedence; do not describe it as restoration of the original preset.

3. **Schema:** Root and nested tiers are strict Zod objects with optional values; only `defaults_version: 'legacy'` is accepted. Wrong types and unknown keys fail rather than being stripped from stored config. Settings starts from existing config, skips absent role fields and preserves hidden embedder, videographer and version keys; unknown existing keys cause refusal rather than silent loss. Extra unrecognized FormData fields are ignored and never become JSON keys. Non-string role FormData entries currently clear that role; non-string tier entries are ignored. This is input normalization before the JSON schema, not strict validation of raw FormData. The non-string role behavior predates Phase A. Finding 2 covers the new modality gap.

4. **Authorization:** `requireUser()` supplies the actor; no user ID is accepted from the form. Every model action eventually calls `updateStoryModelConfig`, which calls `requireRole(storyId, userId, ['owner','gm'])` before the service-role update. Membership queries filter both IDs; player/spectator/nonmember or a foreign story ID does not bypass it. Direct-action tests exist for player tier, role, reset/all-free profile and fallback rejection. They mock the engine authorizer, so they do not prove the real membership query or a foreign-story/spectator case end to end; there is no full direct-action matrix for every profile/clear path. Code inspection establishes the shared guard, not an integration-test claim.

5. **Modality and runtime:** Locally recognized image ID is the legacy Gemini image model; recognized text IDs are the legacy text defaults. The tier schema rejects cross-kind values from that finite set. Other catalog/custom/local IDs remain unverified and the UI labels them accordingly; there was no live-catalog verification. Advanced artist overrides bypass this guard (finding 2). A mocked text-only response for an unverified artist produced `MediaGenerationError`, one failed usage row and cost `0.01`. Structured invalid content is parsed through Zod with one retry and typed exhaustion; HTTP failures are logged but ordinary 400-class errors can be generic `Error`. Typed errors and usage are not universal: a mocked billed image response containing a remote image URL produced `Error: Image provider returned a URL, not inline data â€” remote fetch not implemented.` with `usageRows:0`. That decode-before-record gap exists in unchanged `media-gateway.ts:156` and belongs in a separately scoped Manager handoff, not a Phase A source edit.

6. **Constraints 1/6/7:** No new genre, universe or media-type branch in the Phase A engine changes, and no new hardcoded model ID at a model-call site. Tier-to-image compatibility checks are configuration validation. Every actual request still resolves a declared role; structured response parsing remains in the gateway. Existing separate media transport was not introduced by this change.

7. **UI/scoped clear:** `resolveInheritedModel` reuses `mergeModelPreset` and `resolveModel`, so it does not implement a competing resolver. Settings removes the current role when calculating its inherited label; creation supplies choices above the selected preset. Unsaved tier changes are propagated to advanced inherited labels. Counts disagree with pending form state (finding 3). Scoped clear deletes exactly the roles in the named tier; embedder/video/other tier roles are not part of that delete loop. The button says â€œand saveâ€ and submits the whole form, so unrelated pending edits are also saved. Invalid inherited property names such as `toString` hit the caught error path rather than clearing extra roles. Scoped role clearing can run during a locked turn when tier values do not change; the active-turn guard only checks tier differences, while profiles always check. This is a role edit, distinct from the Manager-accepted check/write race; no atomicity claim is made here.

8. **Test strength:** Reversing role/tier precedence fails `computes live inheritance for tier, role, cleared tier, preset and artist`, `resolves role before tier before legacy defaults and flags defaults`, `keeps explicit roles above tiers and tiers above preset values`, and `persists tiers above preset models and below explicit overrides`. The new schema/mapping tests, `preserves every resolved model for legacy role maps and presets`, both blank/premise legacy-preset parameterized tests, the guided test and settings serialization tests would still pass: they have no conflicting resolved role/tier pair. Changing the historical fallback/preset tables can pass the dynamic â€œbeforeâ€ tests in finding 4; some existing hardcoded fast/local assertions would catch specific changes, not every legacy ID. The guided test meaningfully checks that `createDraft` receives the unchanged local/hosted `modelPreset` and no tiers. Its separate story creation against a prepopulated universe is not publication-pipeline coverage, and its `readWorldPitch` mock does not assert routing arguments. This limitation matches the Manager's deferral.

9. **Docs:** Added configuration prose matches mapping, precedence, unverified IDs, hidden-key preservation and guided deferral, subject to the profile/UI findings. JSON braces are inside fenced code; no new bare-brace MDX hazard was found. The turn-loop correction matches the validator's applicable-rule gating. Existing model-role text still advertises video, says illustrator uses `gateway.ts` instead of `media-gateway.ts`, and says arc planning is hosted even in the local preset, contradicting `LOCAL_MODEL_PRESET`; these are pre-existing documentation debts for the planned Phase F cleanup. No docs build was run, so this is inspection rather than rendered verification.

## Failed or skipped
- Initial diagnostic attempt to invoke Git from Node failed: `Error: spawnSync git EPERM`, `errno: -4048`, `code: 'EPERM'`. Recovered by invoking `git show` directly in PowerShell, capturing HEAD under `handoffs/`, then loading that captured source. The replacement comparison completed successfully.
- Build, browser/keyboard exercise, DOM tests, Supabase commands, network/live catalogs and model calls were skipped as required. The Manager/owner browser step remains outstanding; task 1.5 remains unchecked. Graph generation was not run: no existing graph was present and creating one would exceed the note/log-only write scope.
- Diagnostic probes exposed the four findings and the pre-existing image usage gap; passing the repository checks does not resolve them.

## Questions for the owner
None required to complete this review. The Manager already assigned browser acceptance to the Manager/owner and accepted the Phase A race and guided-research deferral; those decisions were not reopened.

## Next
Manager should send findings 1â€“4 to the Builder in a bounded fix handoff, arrange independent re-review, and retain the existing build/browser acceptance steps. Separately scope the pre-existing media decode/usage failure and Phase F documentation debts. Do not promote on this review.

**Verdict: CHANGES NEEDED.**

## Re-review 1

**By:** Codex Reviewer lane  **Date:** 2026-11-22  **Scope:** Builder Round 4 and the owner's re-review instructions. Earlier findings and check results above are historical; the closure decisions below supersede them.

**Verdict: CHANGES NEEDED.** Findings 2 and 4 are closed; findings 1 and 3 are not fully closed.

### Finding closure

1. **NOT CLOSED â€” P2, fix-now / Manager decision on conflicting profile semantics.** `apps/web/src/app/stories/[storyId]/settings-actions.ts:41` now calls `mergeModelPreset(profile, story.modelConfig)`. All four profile/reset actions share this helper, so saved tiers and explicit roles correctly beat profile values. However, it fails this re-review's additional requirement to retain old profile behavior for a config with no tiers. With `{ narrator: 'custom/slow' }`, HEAD reset stores `openrouter/free`; current reset preserves `custom/slow`. Applying all-free to an existing local per-role preset similarly keeps the local models. HEAD actions replaced the config with the chosen profile; even the pre-Round-4 spread overwrote overlapping role values. The new test at `apps/web/src/app/stories/[storyId]/settings-actions.test.ts:206` explicitly expects the changed reset behavior rather than protecting the old result. Empty-config profile application still matches the chosen preset. Fix or explicitly resolve the no-tier compatibility requirement before closure, and test all four actions against a nonempty legacy role map. Preserving every explicit role while also matching HEAD's replacement behavior for that same map cannot both hold; the Manager must specify the exception rather than treating both checks as passed. No source change was made to choose that policy.

2. **CLOSED.** `apps/web/src/app/stories/[storyId]/settings-actions.ts:122` rejects a newly submitted known text-only illustrator ID before persistence, compares the trimmed submitted value against the stored value to permit unchanged compatibility values, and accepts unverified IDs. The direct-action tests at `apps/web/src/app/stories/[storyId]/settings-actions.test.ts:98` and `:103` cover rejection and the unverified/unchanged positive controls; they pass. Absent fields remain preserved. The strict tier schema remains unchanged.

3. **NOT CLOSED â€” P2, fix-now: counts become stale after a server save/refresh.** The helper at `apps/web/src/lib/ai/roles.ts:44` correctly counts nonblank explicit role fields. `apps/web/src/app/stories/[storyId]/tier-model-picker.tsx:15` uses it. Creation keeps explicit state separate from the base preset (`apps/web/src/app/stories/new/premise-model-grid.tsx:45`, `:107`, `:123`), so selecting/clearing advanced fields updates counts and materialized preset values are excluded. Settings wires the same pending-field callbacks (`apps/web/src/app/stories/[storyId]/model-settings.tsx:181`), but initializes `explicit` from props only once at `:59`. After a scoped clear is saved and revalidation delivers a config without narrator, the keyed advanced narrator picker remounts empty at `:174`, while the parent explicit state still contains the old narrator. The writer count stays 1 although the current form submits no narrator override. An offline render probe preserving hook state across refreshed props produced `narrator current=undefined; reported writer overrides=1`. Profiles that materialize new roles can leave counts stale in the opposite direction. Synchronize/reset the form's explicit state when committed configuration changes, preserving live pending edits between commits, and add a refresh/scoped-clear regression. The pure helper unit test alone cannot catch this state mismatch. No browser or DOM exercise was performed.

4. **CLOSED.** The fixtures at `apps/web/src/lib/ai/roles.test.ts:24`, `:33`, `:41`, `:49` are historical literal maps independent of the production tables. I captured a fresh `git show HEAD:apps/web/src/lib/ai/roles.ts`, evaluated its exports offline, extracted the test literal initializers, and deep-compared default, fast, local and all-free maps: all match HEAD exactly. The historical arrays at `apps/web/src/lib/engine/stories.test.ts:154` through `:158` and `apps/web/src/lib/engine/premise.test.ts:231` through `:238` also match HEAD's resolved role order, IDs and fallback flags. Their shared text/strict IDs are literals, not imports from tables under test. The guided-story regression now uses those literals at `stories.test.ts:274`; it remains a simulated published-universe test, as previously disclosed.

### Untouched stories and authorization

Independent offline comparison again found identical resolved IDs, roles and fallback flags for every role under null, empty, partial, hosted/full, fast, local and all-free configurations. All four current preset exports also match fresh HEAD exports. Round 4 does not alter story/premise engine routing or gateway request options. The no-tier incompatibility in finding 1 requires a profile action; passive, untouched stories do not change.

No new authorization gap was found. Every profile action continues through the shared helper and `updateStoryModelConfig`; role/tier/clear saves still reach that engine function. It calls `requireRole(storyId, userId, ['owner','gm'])` at `apps/web/src/lib/engine/stories.ts:235` before schema validation and service-role persistence. The actor still comes from `requireUser()`, and the membership query filters both story and actor IDs (`apps/web/src/lib/engine/membership.ts:140`). The new illustrator check does not bypass the write guard. Existing direct-action rejection tests pass, but still mock the engine authorization; no database authorization integration test was run.

### Observed checks

| Check | Result | Actual output |
|---|---|---|
| `npx vitest run src/lib/ai/roles.test.ts 'src/app/stories/[storyId]/settings-actions.test.ts' src/lib/engine/stories.test.ts src/lib/engine/premise.test.ts src/lib/engine/premise-schema.test.ts --configLoader native --pool threads` | pass, exit 0 | `Test Files  5 passed (5)`; `Tests  135 passed (135)`; `Duration  1.23s` |
| Full `npm test -- --configLoader native --pool threads` | fail, exit 1 | `Test Files  4 failed | 119 passed (123)`; `Tests  7 failed | 1262 passed (1269)`. Includes one suite failing during import, separately from the seven failed tests. |
| `npm run typecheck` | pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`. The Builder's earlier import type error was not present in this observed run. |
| Fresh HEAD/literal/resolver diagnostic | pass for historical comparisons; two remaining behavioral findings reproduced | Four literal-map comparisons and four story/premise array comparisons printed `PASS`; untouched resolver comparisons passed. No-tier reset and stale post-refresh count outputs are quoted above. |

Full-suite failures, recorded without changes to the concurrent jobs:
- `src/lib/engine/validator-audiences.test.ts`: suite import failure, `Invalid client environment configuration`, with undefined `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- `src/lib/engine/phase-8-exit-criterion.test.ts`: four failures; one queue expectation (`expected [] to deeply equal [ Array(1) ]`), three `Image prompt generation requires a story owner.` errors.
- `src/lib/import/entity-block-parser.test.ts`: two aggregate-label assertion failures, including `expected [ 'Three Regions', â€¦(4) ] to deeply equal [ 'Gate / Monument' ]`.
- `src/lib/import/review-fixes.test.ts`: one audience-order assertion, `expected [ 'gm', 'members' ] to deeply equal [ 'members', 'gm' ]`.

Evidence logs: `handoffs/2026-11-22-model-tiers-rereview1-focused.log`, `...-full.log`, `...-typecheck.log`, `...-head.log`, and `...-probes.log` (each uses the same `2026-11-22-model-tiers-rereview1` prefix). Tests were run against a concurrently edited tree; these are observed results, not a frozen repository-wide release certification.

### Next / limits

Manager should resolve the no-tier profile compatibility policy and hand off the settings state-refresh fix, then request another focused review. Build, browser/keyboard exercise, network, model calls and database checks remain skipped under the dispatch limits. Only this review note and handoff logs were written; no source, configuration, spec, build output, live target or paid service was changed.

## Re-review 2

**By:** Codex Reviewer lane  **Date:** 2026-11-22  **Scope:** Builder Round 5, with the Manager's explicit whole-configuration profile replacement decision superseding Round 4 preservation semantics.

**Verdict: CHANGES NEEDED.** Finding 1 is closed under the new decision; finding 3 remains partly open. Findings 2 and 4 remain closed.

### Finding 1 — CLOSED

`apps/web/src/app/stories/[storyId]/settings-actions.ts:40` now passes only the selected profile to `updateStoryModelConfig`. All four actions use this helper: fast/free at `:213`, all-free at `:234`, local at `:258`, and reset at `:282`. No previous role, tier, version or hidden override is merged into the replacement. Consequently no old tier remains stored but silently shadowed. Hidden embedder/video overrides are replaced as the Manager explicitly decided; normal tier/role edits still preserve them.

I captured fresh HEAD roles, performance profiles and settings actions, transpiled them offline, and invoked both actual action versions with mocked persistence/catalogs. For each action I checked empty, nonempty legacy with hidden overrides, local-preset, and tier-plus-role prior configurations; the HEAD input had its `tiers` key removed. All **16/16 stored configurations were identical**, and every current result lacked `tiers`. Fast/free used the same empty catalog inputs for both versions. Its implementation still receives live catalog arrays unchanged; the shared helper introduces no catalog-dependent merge.

The test expectations at `apps/web/src/app/stories/[storyId]/settings-actions.test.ts:86` through `:92` are literal IDs/maps, with local literal text/strict aliases, independent of production preset functions. The four-action matrix starts at `:94` and asserts full config equality at `:105`. I independently compared its fast/free, all-free, local, fast and fallback-default literal maps against fresh HEAD exports; all matched. This is stronger than comparing two calls to the changed functions.

All four success messages explicitly say previous tier/role choices were replaced (`settings-actions.ts:215`, `:238`, `:262`, `:284`). `docs/docs/reference/model-roles.md:62` states complete replacement, including embedder/video overrides. No further profile-policy decision is needed.

### Finding 3 — NOT CLOSED: P2, fix-now

`reconcileModelFormState` at `apps/web/src/lib/ai/roles.ts:179` correctly retains the same state object when committed role/tier/version values are equal, regardless of object identity or property order. It resets writer counts after a scoped clear and resets tier/count state after a profile refresh. Settings consumes it at `apps/web/src/app/stories/[storyId]/model-settings.tsx:59`, and all four profile successes now refresh, including local at `:89`. The original saved-clear case is fixed.

**The remaining bug is resetting every pending field when any one committed value changes** (`roles.ts:185` through `:187`). Example: saved narrator is A, while the user has unsaved validator B and author-tier C. A refresh commits a new narrator D while the committed validator and author values remain unchanged. This can occur after another GM's save, or when the user edits an unrelated field while their own earlier settings request is in flight; model inputs are not disabled during that request. Reconciliation discards B and C from the parent's tracked state, although neither was superseded by the committed update.

The actual fields do not necessarily reset with that state: validator's key at `model-settings.tsx:180` and author's tier key at `:169` depend only on their own unchanged committed values. Their `RoleModelPicker` instances retain local input state (`role-model-picker.tsx:41` through `:43`). The screen can still submit B/C while the count claims zero validator overrides and advanced inheritance ignores author C. This is a form-state mismatch, not a claim that the text input itself always loses its contents.

Offline probe output with only narrator changed:
```json
{"pendingValidatorBefore":"pending/judge","trackedValidatorAfter":null,"pendingAuthorBefore":"pending/author","trackedAuthorAfter":null,"validatorPickerKeyBefore":"validator:","validatorPickerKeyAfter":"validator:","authorPickerKeyBefore":"author:","authorPickerKeyAfter":"author:"}
```
The same probe verified unchanged-value re-render preservation, scoped-clear writer count `0`, and profile refresh empty tiers/writer count `1`. The test at `roles.test.ts:57` covers those successful cases but does not assert retention of unaffected pending fields after a different committed field changes.

Keep unaffected pending edits when reconciling a partial committed change and keep parent tracking aligned with the actual fields. An explicit profile switch may deliberately reset the whole form, but its fields and tracked state must reset together, including fields whose previous and new committed values happen to match. Add a regression with a pending validator/author choice and a narrator-only committed update. No implementation changes were made by this Reviewer.

### Findings 2/4, untouched stories and authorization

- **2 remains CLOSED:** the illustrator guard is still at `settings-actions.ts:121`; passing direct-action regressions at `settings-actions.test.ts:110` and `:115` reject a new known text ID and accept unverified/unchanged legacy IDs.
- **4 remains CLOSED:** literal legacy fixtures at `roles.test.ts:25`, `:34`, `:42`, `:50` remain independent of the production tables. Fresh offline comparisons of all four maps against HEAD passed again. Historical story/premise arrays and fallback expectations remain in the focused passing tests.
- **Untouched stories remain unchanged:** every role's ID, declared role and fallback flag matched fresh HEAD for null, empty, partial, hosted/full, fast, local and all-free configurations. Profile replacement occurs only through the explicit action; there is no automatic migration. No new model-call option or routing change was introduced by Round 5.
- **No new authorization gap found:** the profile helper still reads through `getStory`, checks the active turn, and writes through `updateStoryModelConfig`; that function still checks owner/GM membership at `apps/web/src/lib/engine/stories.ts:235`. The actor still comes from `requireUser()`. The accepted non-atomic turn-lock race remains unchanged.

### Observed checks

| Check | Result | Actual output |
|---|---|---|
| Five Phase A files with the same `npx vitest run <files> --configLoader native --pool threads` command recorded in Re-review 1 | pass, exit 0 | `Test Files  5 passed (5)`; `Tests  135 passed (135)`; `Duration  1.09s` |
| `npm run typecheck` | pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit` |
| Full `npm test -- --configLoader native --pool threads` | fail, exit 1 | `Test Files  1 failed | 122 passed (123)`; `Tests  27 failed | 1252 passed (1279)`; `Duration  4.35s` |
| Independent offline probes | completed | 16/16 actual profile-action comparisons identical to HEAD; five action-fixture maps and four historical fixture maps matched fresh HEAD; untouched resolution matched; remaining reconciliation issue reproduced. |

All full-suite failures were in concurrent `src/lib/ai/model-bakeoff.test.ts`. Real examples: `expected ... to have a length of 24 but got 25`, and `Error: Invalid known-answer scoring: summarizer-1` at `scripts/model-bakeoff.ts:149`. They were observed and left to that job; the focused tests/typecheck are the Phase A basis requested by the Manager.

Evidence files under `handoffs/` use prefix `2026-11-22-model-tiers-rereview2`: `-focused.log`, `-typecheck.log`, `-full.log`, `-head.log`, `-head-profiles.log`, `-head-actions.log`, `-probes.log`, and `-fixtures.log`.

### Next / limits

Manager should hand off the remaining reconciliation case and request a focused re-review. No owner policy question remains. Build, browser/keyboard exercise, network, model calls and database commands were not run. Only this note and handoff logs were written; other jobs' source files were not modified.

## Re-review 3

**By:** Codex Reviewer lane  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-model-tiers-phase-a-rereview3.md`

**Verdict: APPROVE.** Finding 3 is closed for the scoped Round 6 reconciliation fix. Findings 1, 2 and 4 remain closed. Manager build and Manager/owner browser acceptance remain outstanding.

### Findings and requested answers

1. **Finding 3 CLOSED; no new fix-now finding.** `apps/web/src/lib/ai/roles.ts:179` compares each role and tier against its own previous committed value. Changed fields adopt the committed value (including removal); unaffected fields keep pending values. Settings consumes the reconciled state at `apps/web/src/app/stories/[storyId]/model-settings.tsx:59`. Tier keys at `:169` and role keys at `:180` use the same per-field committed values and the same nullish-to-empty normalization. Consequently changed pickers remount while unchanged pickers retain their inputs. The real picker submits its local value through the hidden input at `role-model-picker.tsx:55`; the probe verified that value against the parent's tracked value for every role/tier after each simulated refresh.

   Re-ran the inspected offline probe in `handoffs/logs/2026-11-22-model-tiers-rereview3-probes.cjs`. The Re-review 2 case now retains validator B and author C while adopting narrator D; judge count stays 1 and author inheritance resolves to C. Two successive partial refreshes retain the unaffected pending edits, and an equal-value refresh returns the same state object. All **60 role/tier cases passed**, covering commits equal to the pending value, server clears with pending edits, and different new committed values for all 15 roles and five tiers. Tier commits preserve pending overrides in that tier and their count. Hidden embedder/video roles are reconciled by the helper but do not have visible settings pickers; the all-role probe exercises picker behavior synthetically for those two fields.

   A profile update whose committed value happens to remain equal likewise preserves that field's pending edit in both parent and picker. The current rule is consistently per-field; the saved profile action still replaces the persisted configuration. Browser interaction and React scheduling were not exercised by this hook-state probe.

2. **No reopening of findings 1, 2 or 4 found.** Profile persistence still passes only the selected profile (`settings-actions.ts:40`); illustrator validation remains at `:121`; historical literal fixtures remain independent of production tables (`roles.test.ts:25`, `:34`, `:42`, `:50`). Their focused regressions pass. `updateStoryModelConfig` still checks owner/GM membership (`stories.ts:235`). Round 6 reports only `roles.ts` and `roles.test.ts` source changes, consistent with the fix inspected here; no picker/action change is required. **Provenance limit:** this shared dirty tree has no isolated Round 5 snapshot/commit available to this review, so an exact independent Round 5-to-6 changed-file inventory cannot be certified. HEAD includes earlier rounds and concurrent work; this review does not attribute that wider diff to Round 6. No new historical HEAD comparison was run; earlier comparison evidence remains in Re-review 2.

3. **Yes, the new regression detects whole-form reset.** Injected the former reset implementation into the transpiled module in memory and executed the actual checked-in reconciliation test bodies. `retains unrelated pending fields when a committed role changes` (`roles.test.ts:57`) rejected it: `Expected values to be strictly equal: + undefined - 'pending/B'`. The all-fields-change and existing scoped-clear tests survived that mutant, as expected. Thus the new partial-refresh test specifically protects this fix; those other tests alone would not.

### Observed checks

| Check | Result | Real output |
|---|---|---|
| Exact five-file Vitest command in the handoff, from `apps/web` | pass, exit 0 | `Test Files  5 passed (5)`; `Tests  137 passed (137)`; `Duration  411ms` |
| `npm run typecheck` | pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit` |
| Full `npm test -- --configLoader native --pool threads` | pass, exit 0 | `Test Files  123 passed (123)`; `Tests  1295 passed (1295)`; `Duration  3.93s` |
| Offline picker/reconciliation and mutation probe | pass, exit 0 | `PASS 60 role/tier cases: commits equal to pending, server clears, new values; pending role survives its tier commit.`; `PASS actual new partial-refresh regression rejects whole-form reset; all-fields-change and scoped-clear tests alone do not.` |

Evidence logs: `handoffs/2026-11-22-model-tiers-rereview3-focused.log`, `-typecheck.log`, `-full.log`, `-probes.log` (same prefix). The full suite is green as observed in this concurrently edited tree, including the bake-off tests; prior failures were not reproduced. The configured suite includes `src/**/*.test.ts`; it does not independently discover `scripts/model-bakeoff.test.ts`.

### Failed or skipped / next

No requested test command failed. An initial status-table patch failed to match its separator and made no change; the corrected patch succeeded. A diagnostic search using a literal wildcard path returned Windows error 123; the corrected `rg -g '*resume*.jsonl' ... handoffs/logs` succeeded. Exact round-to-round provenance is limited as stated above. Build, browser/keyboard exercise, DOM integration, network, paid/model calls, database commands, source/spec/config edits, commits and promotion were skipped under the handoff limits. Graph generation was skipped because there is no existing graph and writes are restricted to handoffs. No owner questions. Manager may close this code-review finding and continue the reserved build/browser acceptance steps; this verdict does not clear those steps or authorize promotion.
