# Done note: Claude subscription creation review

**By:** Codex Reviewer (GPT-6; independent of the Builder)  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-reviewer-claude-route-3b-creation.md`

## Result
Done: independent review completed; CHANGES NEEDED for the guided-to-story transition and the existing local retry path.

## What was done
What this change does: adds a Claude subscription base preset with model and effort controls. It carries that choice into direct story creation, premise generation and approval, guided world identification, and research first runs and reruns.

- [x] Read the two Builder briefs, both rounds of the Builder's done note, project/shared rules, D1/D5 and the creation scenario, scoped source/tests/diffs, and both draft migrations.
- [x] Traced related persistence, publication navigation and premise recovery callers to check whether the new optional field survives existing transitions.
- [x] Ran the four requested test files, the full suite and typecheck.
- Wrote only this review note. No source fixes, task checkboxes, claims table, history log or Manager decision log changed: the dispatch explicitly authorizes only one review note.

Paths below are relative to the repository; code paths beginning `src/` are relative to `apps/web/`.

## Review
**Reviewer:** Codex Reviewer, different model from the creation Builder named in the dispatch.

### Ranked findings

1. **P1 — fix-now: guided subscription selection is lost before the later story is created.** `src/app/stories/new/guided-actions.ts:97`, `src/app/universes/[draftId]/review/publish-button.tsx:26`, `src/app/stories/new/page.tsx:9`, `src/app/stories/new/intent-form.tsx:397`.
   - **What this is:** Choosing subscription, model and effort and pressing “Build the world, then the story” correctly stores them on the research draft and uses them for research.
   - **Problem/root cause:** The continuation after publishing is the bare `/stories/new` link. It carries neither draft identity nor subscription choice, and the destination page has no mechanism to restore them. The fresh grid starts with local selected (`premise-model-grid.tsx:44`). If More options stays closed, no preset fields submit and “Just write a premise” uses the hosted hybrid default (`premise.ts:160`); its premise role is `openrouter/free`. If the grid is mounted, it starts on Ollama. Neither preserves the requested subscription. This continuation was already generic for the old presets, but the new subscription path inherits that gap and does not meet the review brief's end-to-end guarantee.
   - **Fix:** Carry a validated, owner-scoped creation context from the research draft into the subsequent story form and initialize its model selection from that context. Manager must scope the publication/form files into a fix handoff; they were outside the original Builder edit list.
   - **If skipped:** The initial subscription choice applies only to world identification/research; the later premise/story can use another provider unless the person selects subscription again. This is a provider switch; the current default premise router is free, so this path alone does not prove a billed request. Later hosted roles can incur charges. Add a regression for guided subscription -> publication continuation -> premise -> story config.

2. **P2 — fix-now: “Try with local Ollama models” fails for a subscription premise draft.** `src/lib/engine/premise-schema.ts:95`, related caller `src/lib/engine/premise-drafts.ts:209`, exposed by `src/app/stories/new/[draftId]/actions.ts:198` and `review-controls.tsx:159`.
   - **What this is:** A failed premise can be retried with an explicitly selected local preset.
   - **Problem/root cause:** `switchDraftToLocalModelPreset` spreads the saved input, sets `useLocalModelPreset: true`, and clears overrides, but retains the newly introduced `subscriptionChoice`. The new mutual-exclusion refinement therefore throws “Choose either the local or Claude subscription preset.” before saving or retrying. Any subscription draft, including the recommended mix `{}`, reaches this failure.
   - **Fix:** Explicitly clear the subscription choice when switching to another base preset, and test recovery from a subscription draft through the real retry action. Audit the companion free-OpenRouter switch (`premise-drafts.ts:240`) too: it also retains the choice. Its complete overrides currently mask the stale subscription base, so it is not the same immediate failure.
   - **If skipped:** A person whose subscription generation fails cannot use the offered local recovery action. Existing recovery tests do not seed a subscription input, so the full suite remains green.

### Hop list: direct blank story

1. `intent-form.tsx:160` submits the blank form to `createStoryAction`; its shared ModelSection is mounted at line 212.
2. `premise-model-grid.tsx:82` submits `subscriptionPreset`; lines 86-87 submit model/effort from the canonical exports. Selecting subscription clears the local checkbox.
3. `premise-schema.ts:344` reads the selected choice. `actions.ts:42` validates the entire story input, including the choice at line 48 and overrides at line 50. Lines 53-55 return a validation error before line 57 calls `createStory`.
4. `stories.ts:45` includes the optional choice; line 57 rejects local plus subscription; line 281 parses again at the engine boundary.
5. `stories.ts:302` merges overrides over `resolveCreationPreset` at line 303 and passes the result as `p_model_config` to `create_story` at line 298. No model call occurs in this blank path.

### Hop list: premise draft and approved story

1. `intent-form.tsx:242` submits the main form to `generatePremiseAction`; ModelSection is mounted at line 397 when More options is open. The same grid/read helper carries the choice.
2. `actions.ts:91` validates premise input, with choice at line 102 and overrides at line 103. Invalid input returns at lines 106-108 before draft creation (110) or generation (113).
3. `premise-schema.ts:84` validates the optional choice with `subscriptionChoiceSchema`; line 95 refuses local plus subscription.
4. `premise-drafts.ts:88` parses again, line 93 stores the parsed input as JSON, and line 74 parses it when reading a saved draft.
5. `premise.ts:199` loads that draft; lines 203-207 pass its input into `callPremiseModel`. `premiseModelConfig` at lines 159-161 calls the shared resolver then merges overrides. `callStructured` receives role `premise` and that config at lines 177-178. Regeneration uses the same helper.
6. Approval forwards `useLocalModelPreset`, `subscriptionChoice`, and overrides to `createStory` at `premise.ts:480`, specifically lines 488-492. Story persistence is the same resolver/merge/RPC hop described above.

No choice-dropping hop was found in these ordinary premise/approval or direct blank paths. Finding 2 concerns a different, explicit recovery transition.

### Hop list: guided one-sentence start and research

1. `intent-form.tsx:413` invokes the guided action using the same form and grid. `guided-actions.ts:61` reads the choice, lines 62-64 validate it and reject simultaneous local, and line 65 derives `modelPreset: 'claude'` when selected.
2. `guided-actions.ts:79` calls `readWorldPitch`, passing `resolveCreationPreset(modelPreset, parsedChoice.data)` at line 86. This is the world-builder model config, before the research draft exists.
3. Lines 89-99 create the research draft with both preset and choice. `research/drafts.ts:106` validates with `draftInputSchema`; line 111 stores JSON input; line 127 sends the first-run event with the draft ID.
4. `research/schemas.ts:170` accepts `local | hosted | claude`; line 171 validates the optional choice. Existing stored input has neither new required fields nor a changed boolean meaning.
5. First run loads persisted input at `run-research-pipeline.ts:125` and casts it at line 135; `executeStage` forwards preset and choice at lines 98-99. Every model-backed stage calls this helper (lines 145, 151, 168, 175, 181, 188, 195). Gaps is computed without a model (`buildGapsReport`, line 217).
6. Rerun loads the draft at `rerun-research-stage.ts:57`, casts input at line 67, and forwards both values at lines 84-85.
7. Both reach `research/pipeline.ts:53`, which calls `resolveCreationPreset` and supplies the result to `callStructured` for role `researcher` (line 45).
8. `roles.ts:526` is the shared resolver: hosted -> null (existing research default resolution), Claude -> subscription config with requested choice, local/absent -> `localModelConfig()`.
9. Guided action redirects to the research review at line 111. The publication continuation does not carry this choice into the subsequent story form: finding 1.

Both research entry points rely on the validated writer and cast the stored JSON rather than reparsing at read time. That behavior predates this patch; it is not evidence of server validation on reads. The writer validates the new values.

### Answers: resolver, stored drafts, validation, overrides and screen

- **One resolver:** premise generation, story creation, guided world identification and both research handlers (through `runStage`) all use `resolveCreationPreset`. The handlers do not need separate direct calls. Premise/story map hosted null to the existing `fastDefaultModelConfig`; research intentionally preserves null. The grid uses the resolver for the subscription preview and the existing local/hosted/free helpers for its other previews. No new independently maintained role-name list: `CREATION_MODEL_ROLES` derives from `CONFIGURABLE_TEXT_ROLES` plus premise; the new resolver also uses the canonical export.
- **Stored premise drafts:** no choice remains valid with true or false local flag. The base resolves to the original local or fast config, and empty overrides preserve its shape. `premise.test.ts:227` pins the resolved models and fallback flags for both old inputs. It uses literal snapshots, not full raw-config equality against both original helper functions; that precise form of assertion is absent. `stories.test.ts:203` pins the analogous story results.
- **Stored research drafts:** local and hosted without a choice still parse; the resolver compares local to `localModelConfig()` and hosted to null in `research/model-preset.test.ts:63`. Both real-handler tests also compare full gateway configs against local/null (`run-research-pipeline.test.ts:340`). Absent research preset stays local. The old local/fast helpers themselves were not changed by the scoped creation patch.
- **Database constraints:** `universe_drafts.input` is JSONB (`20260818000001_universe_drafts.sql:22`); `story_premise_drafts.input` is JSONB (`20260827000001_story_premise_drafts.sql:25`). Neither migration constrains preset values inside the JSON. Their status CHECK constraints do not constrain the model preset. No migration needed for the third value.
- **Unknown subscription model/effort:** when selected, `roles.ts:520` validates against the exported enums. Both ordinary actions return the first Zod issue before engine creation/generation. The message is the Zod invalid-option message listing permitted values. Guided action returns the same type of issue at line 63, before `readWorldPitch` or `createDraft`.
- **Local plus subscription:** ordinary schemas return “Choose either the local or Claude subscription preset.” Guided action explicitly returns the same sentence at line 64. Both happen before a draft/story/model call, though authentication and the ordinary actions' rate-limit check have already run.
- **Choice fields without selected subscription:** they are **not refused**. `readSubscriptionChoice` at line 345 returns undefined immediately; even unknown strings in those fields are discarded, so nothing unvalidated from those fields reaches the generator or `createStory`. A valid remaining form can create a draft/story using its other/default preset. There is no test asserting refusal of this combination. If the brief intends refusal rather than safe omission, the Manager needs to make that additional validation expectation explicit in the fix handoff; the six binding Builder decisions did not require this particular mismatch to error.
- **Per-role overrides/media:** ordinary blank and premise paths validate overrides with `modelConfigSchema` and merge them after the subscription base (`stories.ts:302`, `premise.ts:161`), so explicit role picks win. The subscription preset supplies only configurable text roles plus premise. Embedder/illustrator/videographer stay absent from the preset and retain normal fallback behavior. The full suite includes raw config equality and media-omission assertions in `stories.test.ts:192`. Guided world identification/research carry only the base preset/choice, as before; they do not apply the form's per-role or tier overrides. This should not be represented as guided override coverage.
- **Schema validity:** input overrides are parsed; the selected enum values are formatted by the canonical subscription helper. The resulting subscription configs use schema-supported text-role keys and valid strings, and exclude the media/embedder keys. There is no extra parse of the complete merged config immediately before the RPC; the conclusion here follows the construction and passing schema tests, not a new runtime validation step.
- **Screen:** third checkbox, Model including Recommended mix, Effort including Default, and the required installed/signed-in/launcher help line exist (`premise-model-grid.tsx:82`). Both lists come from the role exports. No model/effort IDs are hardcoded in these new screen controls. Shared section reaches blank, premise and guided forms; no new Next.js server/client API misuse found by reading. `apps/web/AGENTS.md` read. No code was written, so the Next.js instruction to read guides before writing code was not triggered.
- **Constraint 1:** no added branch on genre, universe identity or source media type. Selecting a pinned universe or checking null is data/access handling, not a genre/provider dispatch condition. Research progression still uses the existing schema-produced capability flag.

### Test sensitivity

| Regression | Existing test that detects it | Limit |
|---|---|---|
| Rerun drops subscription choice | `stage rerun model preset > passes the stored subscription config to the researcher`, `run-research-pipeline.test.ts:340` | Exercises real handler and runStage, mocked database/gateway; rerun case uses scoping. |
| First run drops subscription choice | `first run model preset > passes the stored subscription config to the researcher`, same file | Checks every emitted model config, including stages that execute in that fixture. |
| Subscription premise generated with hosted config | `generatePremise > uses subscription for premise generation: %o`, `premise.test.ts:358` | Covers recommended mix and explicit opus/high from stored draft; does not test positive form submission or guided continuation. |
| Action accepts unknown effort | `blank story action > refuses unknown effort without creating anything` and corresponding `premise action`, `actions.test.ts:22`; guided `refuses invalid subscriptionEffort in the server action`, `guided-actions.test.ts:38` | Guided mock does not assert model config or positive draft input. |
| Stored research local resolves differently | First-run and stage-rerun `passes the stored local config to the researcher`; resolver equality test in `research/model-preset.test.ts:63` | Both use the real resolver. |
| Legacy premise local resolves differently | `premise model configuration > preserves each legacy preset model (local=true)`, `premise.test.ts:227` | Pins resolved values/fallback flags, not complete raw config shape. |

The older `routes every research stage to a local model unless hosted is explicit` test in `research/model-preset.test.ts:30` duplicates the old expression inside the test. It would **not** catch a regression in production `runStage`; the new real-handler tests address that weakness. The current guided tests do **not** verify the positive subscription config passed into `readWorldPitch`, persisted choice, or post-publication continuation. No current test covers local recovery from a subscription premise draft. The Builder's recorded mutation experiments were read, not independently repeated: review scope is read-only.

## Checks

| Check (from the handoff) | Result | Real output/evidence |
|---|---|---|
| Four requested test files | pass, exit 0 | `npm test -- --configLoader native --pool threads src/inngest/functions/run-research-pipeline.test.ts src/app/stories/new/actions.test.ts src/app/stories/new/guided-actions.test.ts src/lib/research/model-preset.test.ts`; `Test Files 4 passed (4)`; `Tests 25 passed (25)`; `Start at 00:49:09`; `Duration 1.04s`. |
| Full suite | pass, exit 0 | `npm test -- --configLoader native --pool threads`; `Test Files 172 passed (172)`; `Tests 2213 passed (2213)`; `Start at 00:49:22`; `Duration 7.40s`. |
| Typecheck | pass, exit 0 | `npm run typecheck` -> `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics. |
| Known concurrent failures | not reproduced | Full suite included `api-key.test.ts`, `roles.test.ts`, `roles-story-boundary.test.ts`, `deployment-preflight-badge.test.ts`; all passed. The badge type error was absent. No judgment made on the other Builder's implementation. |
| Read-only diff/source review | completed | Scoped tracked diffs read; untracked action/guided test files read directly (no baseline diff exists for untracked files). Git emitted an LF/CRLF warning for `research/model-preset.test.ts`; it did not fail. |

## Failed or skipped

- No requested automated check failed. The tree is shared and other builders are active; results describe the files present at the recorded run times.
- Builds, database commands, network/model calls, dev server, browser walkthrough and mutation experiments skipped as required by the dispatch. Findings 1 and 2 are established from reachable code paths, not a live application reproduction.
- Optional search for `src/lib/engine/premise-drafts.test.ts` returned `The system cannot find the file specified. (os error 2)`; that test file does not exist. Related tests in premise/actions were inspected instead.
- No existing graph at `graphify-out/graph.json`; no graph creation/install performed because the dispatch allows only this note to be written. No subagents used.

## Questions for the owner

- None required for the two fix-now defects. Manager should clarify only if the intended guided product behavior is to require a fresh explicit model selection after world publication; that would narrow the end-to-end subscription guarantee in the brief.
- If inconsistent unselected subscription fields must be rejected instead of discarded, include that requirement explicitly in the next validation handoff.

## Next

Manager: hand off fixes and focused regressions for findings 1 and 2, including the related publication/premise-recovery files; then request independent re-review. Keep task 2.4 acceptance with the Manager. No gates cleared by this review.

**Verdict: CHANGES NEEDED.**

## Re-review 1

**By:** Codex Reviewer (same independent review session)  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-reviewer-claude-route-3b-rereview.md`

### Result and earlier findings

What this change does: the publication link now carries the research draft ID, and the story page restores the owner's validated model preset. Both premise recovery switches now clear the subscription choice before saving and retrying.

- **Original finding 1: fixed as decided.** `src/app/universes/[draftId]/review/publish-button.tsx:26` links to `/stories/new?researchDraftId=<encoded id>`. `src/app/stories/new/page.tsx:14` awaits searchParams, validates a single UUID at line 16, loads the owner-scoped draft at line 18, parses its input at line 19, and passes initialPreset at line 51. `intent-form.tsx:157` initializes editable state, and lines 319-328 carry the preset while More options is closed. Opening the section uses the same preset state in the controlled grid. Subscription model/effort IDs remain derived from the role exports.
- **Original finding 2: fixed as decided.** `src/lib/engine/premise-drafts.ts:211` and line 243 explicitly set subscriptionChoice to undefined in both switches. Real retry actions call the switch before generatePremise (`src/app/stories/new/[draftId]/actions.ts:198` and line 225). The existing changes to local flag and overrides are retained. The new tests exercise both actions and the real persistence helpers for recommended mix and explicit opus/high.
- **Earlier unselected-field question: closed by Manager decision 3.** Subscription model/effort fields without the selected checkbox continue to be discarded. This is not a defect.

### New ranked finding

3. **P2 — fix-now: ordinary no-query creation no longer has the same model-section reset behavior.** `src/app/stories/new/intent-form.tsx:157`, `src/app/stories/new/premise-model-grid.tsx:50`, and the conditional model-section mount at `intent-form.tsx:329`.
   - **What this is:** Manager decision 1 requires the ordinary form, without a query value, to behave exactly as before round 3.
   - **Problem/root cause:** The model preset was moved from the conditionally mounted grid into IntentForm for every visit, including visits without initialPreset. Concrete sequence: open `/stories/new` without a draft ID; open More options; choose Claude subscription and a model/effort; close More options; reopen it. Before round 3, closing unmounted the grid and reopening initialized local=true, subscription=false and empty model/effort. Now the parent retains the subscription preset and its model/effort, and the remounted grid reads that retained state. Submitting after reopening therefore uses subscription rather than the previous local reset. The same difference occurs after selecting hosted. The closed no-query form still submits no model preset, so this finding concerns reopening after an edit, not its initial closed defaults.
   - **Fix:** Restrict the new preset restoration/persistence behavior to the draft-context path, preserving the previous reset behavior when no initialPreset was supplied. Add a no-query open/change/close/reopen regression, and separately assert that a draft-context choice survives the same interaction.
   - **If skipped:** The ordinary flow has a new observable state transition despite the binding unchanged-behavior requirement. Retaining the choice may be a reasonable product behavior, but it was not the Manager's decision for this round. If the Manager revises that standard explicitly, this can instead be accepted as an intentional change.

### Answers to the re-review questions

**2. Draft ID validation and access.** `page.tsx:16` accepts only a single string that passes Zod UUID validation. Missing, malformed or repeated/array query values skip getDraft. A well-formed ID is passed with the authenticated user ID to `research/drafts.ts:132`. That function uses the service-role client, selects the row by `.eq('id', draftId).maybeSingle()` (lines 134-138), then throws the same DraftNotFoundError when the row is missing or owner_id differs (lines 144-145), before converting or returning it. This is an application ownership check, not reliance on service-role RLS. The page catches every failure and renders the ordinary form without initialPreset. Thus another owner's preset, input or existence is not exposed in the rendered response by an explicit success/error distinction.

An owned draft that has **not** been published is also accepted: the page does not check status, universeId or publishedVersion. This is consistent with the stated Manager rule to load an owned draft; that rule did not require a publication gate. It restores only the preset/choice, not world content or a publication capability. Corrupt input fails parsing and is ignored.

No constant-time or measured timing guarantee was established. The existing helper fetches a row before checking ownership, so a present foreign row and a missing row need not have identical database execution/transfer times; both take the same visible fallback path. No database/network/timing probe was authorized or performed. I found no demonstrated practical existence oracle and do not claim timing indistinguishability.

**3. Closed/open submission fields.** For a valid restored context, the preset-related successful controls are:

| Preset | More options closed | More options open |
|---|---|---|
| local | modelPreset=local; useLocalModelPreset=on | hidden modelPreset=local; checked local checkbox submits useLocalModelPreset=on |
| hosted | modelPreset=hosted | hidden modelPreset=hosted; neither base checkbox submits |
| Claude recommended | modelPreset=claude; subscriptionPreset=on; subscriptionModel=""; subscriptionEffort="" | hidden modelPreset=claude; checked subscription checkbox and its two selects submit the same three values |
| Claude explicit | modelPreset=claude; subscriptionPreset=on; subscriptionModel=stored model; subscriptionEffort=stored effort | hidden modelPreset=claude; checked checkbox and selects submit those same values |

The hidden local/subscription fields only mount when showMore is false. When true, only modelPreset remains hidden; the checkbox/select fields come from the grid. There is no duplicate preset field with conflicting values in those branches. Other existing per-role/tier inputs appear with the open section as before round 3. User changes update the parent preset; closing a restored section then emits its current values. Model-section HTML details being visually closed does not unmount the controls or stop submission.

The blank-story branch always mounts its ModelSection and needs no closed-More-options hidden controls; premise and blank actions interpret the checkbox fields directly. With **no draft context**, no new hidden preset fields mount. Initial closed form output and initial open grid values remain unchanged by inspection. The new `keeps the original closed form when no draft id is supplied` test (`page.test.ts:53`) checks absence of the three preset-marker names and absence of a draft lookup; it does **not** pin full byte-for-byte markup or the open state. No test pins ordinary open/change/close/reopen behavior: finding 3.

**4. Three presets and malformed stored choices.** `page.tsx:19` reparses the stored research input with draftInputSchema, which uses subscriptionChoiceSchema and the canonical model/effort enums. A retired model ID, malformed choice shape, unknown effort or invalid preset makes parsing throw; the entire restored context is ignored. A valid local or hosted preset initializes the corresponding checkbox state; an absent legacy preset defaults to local. Claude with absent/empty choice initializes Recommended mix and Default effort; an explicit valid model/effort initializes both selects and the matching hidden values. Local/hosted closed states and explicit Claude closed submission are tested. Recommended mix, stale/invalid stored choices, owned unpublished drafts and the open controls are established by code reading, not dedicated page tests.

**5. Server validation is unchanged.** Ordinary actions still call createStoryInputSchema.safeParse or premiseInputSchema.safeParse before engine creation/generation (`actions.ts:42`, line 91). The shared readSubscriptionChoice and enum schemas validate hidden fields just like visible ones. Invalid model/effort and local plus subscription remain refused, as confirmed by the unchanged action tests. The informational modelPreset hidden field does not bypass those schemas or directly select a subscription model in the premise/blank actions. Engine helpers still reparse their inputs.

**6. Recovery and legacy drafts.** The only new transformations in either recovery helper are the two subscriptionChoice: undefined assignments. All existing intent fields survive the spread and parse; the existing useLocalModelPreset and modelConfig replacements remain exactly as before. JSON serialization of the update omits an undefined property; toJson itself is just a type assertion. A draft with no subscriptionChoice has the same serialized saved input as before this round. This legacy equality is confirmed from the two-line diff, not a new recovery equality test. The action tests verify replacement saved input at the mocked generation boundary; generatePremise is mocked, so they do not execute a model call or prove gateway routing themselves. The real generator's unchanged premiseModelConfig uses the replacement local flag/overrides, and the earlier generator tests cover that resolution.

**7. Test sensitivity and what the page test really renders.**

- `links publication to story creation with the research draft id` (`publish-button.test.ts:7`) fails if the query-bearing link is removed. It renders the real PublishButton with React useActionState mocked to a successful published state and the publish action mocked; it does not publish a draft.
- `loads the owned draft and submits its subscription while more options remain closed` (`page.test.ts:24`) fails if draft restoration or subscription hidden fields are removed. It calls the real async page and renderToStaticMarkup renders the real IntentForm in its initial closed state. It extracts hidden input tags into FormData, supplies pitch/rating, and invokes the real generatePremiseAction. Auth, rate limiting, model/universe lists, getDraft, draft persistence and generation are mocked. The mocked getDraft rejects a mismatched owner argument; it does not exercise the production ownership query. Role/tier pickers and the free-model guide are mocked, and the pickers would not mount in this closed state anyway.
- Its extraction uses FormData.set, so it would overwrite duplicates; this test alone does not prove duplicate-field absence. The JSX's mutually exclusive branches establish that by inspection. It also does not drive React interactions, open More options, choose a blank story, generate a premise, approve one or persist a final story config.
- `switches subscription %o to local and retries` (`[draftId]/actions.test.ts:17`) and `switches subscription %o to free OpenRouter and retries` (line 24), each with recommended mix and explicit choice, fail if the corresponding clearing assignment is removed. They exercise real actions and switch/read helpers against an in-memory JSON database mock. The generation mock records saved input; no gateway call is made.
- Builder before/after failure output was read in Round 3; no code mutations repeated in this read-only re-review. The page tests cover another owner's draft and malformed ID, but not an explicitly mocked not-found error, repeated query values, invalid stored choice, or the newly identified ordinary reopening regression.

**8. Acceptance across rounds 1-3.** Both earlier defects are closed. Resolver, storage compatibility, validation, media exclusions and research first-run/rerun conclusions from the original review remain applicable. Finding 3 is the remaining mismatch with the binding round 3 standard; resolve it or explicitly revise the unchanged ordinary-flow requirement before accepting the creation half of task 2.4. No gate was cleared.

### Checks

| Check | Result | Real output |
|---|---|---|
| Changed tests plus ordinary creation/guided validation | pass, exit 0 | `npm test -- --configLoader native --pool threads 'src/app/stories/new/[draftId]/actions.test.ts' src/app/stories/new/page.test.ts 'src/app/universes/[draftId]/review/publish-button.test.ts' src/app/stories/new/actions.test.ts src/app/stories/new/guided-actions.test.ts`; `Test Files 5 passed (5)`; `Tests 22 passed (22)`; `Start at 00:59:54`; `Duration 1.69s`. |
| Full suite | pass, exit 0 | `npm test -- --configLoader native --pool threads`; `Test Files 178 passed (178)`; `Tests 2277 passed (2277)`; `Start at 00:59:54`; `Duration 7.30s`. |
| Typecheck | pass, exit 0 | `npm run typecheck` -> `tsc --noEmit`; no diagnostics. |
| Concurrent bridge tests | no failures reproduced | The full suite includes claude-bridge.test.ts; the five failures in the Builder's Round 3 report were absent. Other Builder changes were not judged. |

No requested check failed. One optional PowerShell rg search using an unexpanded `*.test.ts` path failed with `The filename, directory name, or volume label syntax is incorrect. (os error 123)`; explicit test files had already been read and all requested test runs completed. Browser interaction, builds, databases, network/model calls, timing probes and mutation runs were skipped under the dispatch. Only this section was appended; no other file or task status was changed. No owner question is needed for a fix conforming to the current Manager decision.

**Re-review 1 verdict: CHANGES NEEDED.**

## Re-review 2

**By:** Codex Reviewer (same independent review session)  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-reviewer-claude-route-3b-rereview2.md`

### Result and findings

What this change does: records whether the person changed the base preset or subscription choice, and preserves that choice in a closed ordinary form. It also sends the current base preset to the guided action when the edited section is open.

**No new findings.** Original findings 1 and 2 remain closed. Re-review 1 finding 3 is closed under the explicitly revised Manager standard in `handoffs/2026-11-23-builder-claude-route-3b-round4.md`: retaining a choice across reopening is now required. The additional closed-form submission change meets that standard. No fix-now, fix-later or owner-decision item is raised in this re-review.

### 1. Revised standard, points 1-3

- **Point 1 — met.** `src/app/stories/new/intent-form.tsx:157` stores selection in the parent that remains mounted when More options closes. The grid receives that state through ModelSection (`intent-form.tsx:133`, line 419), and derives checked state and model/effort values from it (`premise-model-grid.tsx:50-53`). A supplied research initialPreset initializes the same parent state. Neither closing nor reopening resets it, with or without a research draft.
- **Point 2 — met.** `intent-form.tsx:159` wraps every base/choice update in `setSelection({ preset: next, changed: true })`. The flag means an update callback has occurred, not that the current selection differs from its original value. It remains true after switching back to the initial choice. The local checkbox (`premise-model-grid.tsx:72`), subscription checkbox (line 86), subscription Model/Effort selects (lines 90-91), and all-free button's hosted-base update (line 98) all use this callback. While closed, `intent-form.tsx:321` emits fields whenever initialPreset is present **or** selection.changed is true. Model/effort edits and base switches therefore cannot lose their current base/choice through this condition.
- **Point 3 — met.** With no research context, initial changed=false and showMore=false emit no preset controls. Merely opening and closing the section does not invoke setPreset, so still emits none. `page.test.ts:53` checks actual static markup adjacency between the closed More options button and the existing submit container, as well as absence of preset controls and draft lookup. This pins the affected closed-form markup region; it is not a full-page byte snapshot. Reading the diff shows no other initial closed-form output changed by round 4.

The interpretation of “changed” is bounded to the base/subscription controls above. Tier/role callbacks only modify grid-local state and do not set selection.changed. The Customize roles button similarly does not update the base. Those are the explicit override exclusions in the revised standard, not an uncovered base-choice path. Switching to the blank-story branch uses the same parent selection and always mounts the actual grid controls (`intent-form.tsx:224`), so the main form's conditional hidden fields are not needed there.

### 2. Open section and the guided action

At `intent-form.tsx:330`, the old round 3 condition `showMore && initialPreset` becomes `showMore && (initialPreset || selection.changed)`. Thus an ordinary open form that has been changed now also sends one hidden modelPreset with the current local/hosted/claude base value. Previously only research-restored forms sent this marker while open.

This is correct for `guided-actions.ts:65`: a selected subscription choice takes precedence; otherwise modelPreset=hosted explicitly selects hosted, and absence defaults to local. In particular, turning off local in an ordinary open form now sends hosted instead of silently defaulting back to local in that action. An open untouched ordinary form needs no marker because its checked local checkbox and the guided default both mean local. The ordinary premise and blank-story actions continue to derive their base from their validated checkbox/choice input; the new marker does not bypass them.

### 3. Field uniqueness, value sources and server boundary

- Closed selection: one modelPreset; local also emits useLocalModelPreset=on; hosted emits no local/subscription controls; Claude emits subscriptionPreset=on plus subscriptionModel/subscriptionEffort (empty strings for Recommended mix/Default). These values are the current parent selection, not the initial snapshot.
- Open selection: the closed hidden group is absent. Only modelPreset remains hidden when a context/change exists. The grid supplies the checked local or subscription checkbox and, for Claude, the two select values. There is no second control named modelPreset in the grid. These mutually exclusive branches cannot submit competing closed/open values for the same field. Blank-story markup is a separate early-return form and does not coexist with the main form's hidden group.
- modelPreset and checkbox sentinels are the known local/hosted/claude and on values. Subscription model/effort options come from CLAUDE_CODE_MODELS/CLAUDE_CODE_EFFORTS (`premise-model-grid.tsx:90-91`); restored choices were parsed by the server page in round 3. Empty strings denote omitted choices. The UI's TypeScript casts are not runtime validation, and are not treated as such.
- `actions.ts:42` and line 91 still safeParse the complete ordinary inputs before creation/generation. `subscriptionChoiceSchema` in `roles.ts:520` validates the enums; the premise/story schemas still reject conflicting local plus subscription. `guided-actions.ts:62-65` validates the optional choice and conflict before resolving. Hidden values receive the same checks as visible values. No server-action bypass was added.

### 4. What the tests exercise and what rests on reading

`intent-form.test.ts:41`, **submits the changed subscription when closed and shows it when reopened**, manually calls the real IntentForm, ModelSection and PremiseModelGrid functions. It invokes the actual toggle, checkbox and select callbacks through this sequence: open; select subscription; select opus; select high; close; inspect the exact four hidden input name/value pairs; reopen; inspect the checked subscription control and both select values. Removing the ordinary selection.changed submission condition would make the hidden-value assertion fail. The Builder records that pre-fix failure as `expected [] to deeply equal ...`; I did not mutate code to repeat it.

The test replaces React useState with an indexed array and setters, resets a cursor between calls, and manually reserves three parent state slots before invoking the grid. useActionState is stubbed; actions and advanced pickers are mocked. It does **not** use React's renderer, browser event handling, HTML FormData submission, server actions, hydration or real mount/unmount lifecycle. Its slot array is not cleared on the simulated grid unmount, so it cannot establish that grid-local overrides actually reset. The assertions on subscription persistence are still meaningful: those values are read from parent props and actual callback results, rather than the grid-local slots.

The test directly exercises the ordinary explicit subscription path; local/hosted edits, Recommended mix, a dirty selection changed back to its initial value, duplicate controls in the open form, and closing after a research-restored edit are established by the shared callbacks and conditional JSX, not separate interactive test cases. Existing `page.test.ts` still uses actual React static rendering for untouched and research-restored closed forms, and its explicit subscription test invokes the real premise action with extracted hidden fields and mocked persistence/generation. Its getDraft and external data sources remain mocked as detailed in Re-review 1.

Per-role/per-tier overrides and the all-free preset's individual role fields remain grid-local and are dropped when More options closes; they do not return on reopening. This is explicitly reported by the Builder and excluded from this round by the Manager. No new retention claim is made for them, and no finding is reopened for this instructed limitation.

### 5. Checks

| Check | Result | Real output |
|---|---|---|
| Requested creation test folder | pass, exit 0 | `npm test -- --configLoader native --pool threads src/app/stories/new`; `Test Files 5 passed (5)`; `Tests 22 passed (22)`; `Start at 01:07:45`; `Duration 1.49s`. |
| Full suite | pass, exit 0 | `npm test -- --configLoader native --pool threads`; `Test Files 180 passed (180)`; `Tests 2282 passed (2282)`; `Start at 01:07:45`; `Duration 10.61s`. |
| Typecheck | pass, exit 0 | `npm run typecheck` -> `tsc --noEmit`; no diagnostics. |
| Concurrent import/scripts work | no failures reported | No failures appeared in the full suite. The other builders' changes were not judged. |

No requested check failed. The full suite yielded a running session after its RUN line, then completed successfully when polled; no interruption or rerun was needed. Browser walkthrough, build, database commands, network/model calls and mutation experiments were skipped under the dispatch. Only this Re-review 2 section was appended; no source, task checkbox, log or claim was changed.

### 6. Acceptance and next

Across rounds 1-4, no remaining reviewed issue blocks accepting the **creation half** of task 2.4 under the revised Manager standard. The earlier provider-choice continuation and recovery defects are fixed; the ordinary edited closed-form gap is now closed; untouched defaults remain intact. This verdict does not accept the other half of task 2.4, other builders' work, or production promotion. The Manager retains task acceptance and closure. No owner questions.

**Re-review 2 verdict: APPROVE.**
