# Done note: experimental Jev option review (task 5.1)

**By:** Codex, Reviewer (runtime model identifier not exposed)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-model-tiers-5-1-jev-option.md`

## Result

Done: independent review completed; CHANGES NEEDED despite all required executable checks passing. I would not tick task 5.1 yet.

## What was done

- Read the builder handoff and done note, shared/project rules, CLAUDE.md, design D1/D8 and Manager amendments, the experimental-model spec, and all files named by the review handoff.
- Traced model-config persistence and catalog-driven profiles, and inspected additional per-call authoring overrides discovered during the search.
- Ran the four required commands and supplementary in-memory schema/profile probes and static React rendering checks. No source, test, spec or documentation edits; this note is the only intentional review artifact.
- No claim/status/log edits: the handoff expressly limits writes to this review note. No existing `graphify-out/graph.json`; no graph rebuild was attempted because it would exceed that scope.

## Checks

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Focused roles tests, from apps/web | pass | `npx vitest run src/lib/ai/roles.test.ts --configLoader native --pool threads`: exit 0; `Test Files 1 passed (1)`; `Tests 45 passed (45)`; duration 387ms. |
| Full suite, from apps/web | pass | `npm test -- --configLoader native --pool threads`: exit 0; `Test Files 142 passed (142)`; `Tests 1858 passed (1858)`; duration 5.21s. |
| Typecheck, from apps/web | pass | `npm run typecheck`: exit 0; `> tsc --noEmit`; no diagnostics. |
| Docs build, from docs | pass | `npm run build`: exit 0; `[SUCCESS] Generated static files in "build".` Also printed `@docusaurus/core update check failed` and a local config-store access suggestion; this did not fail the build. |
| Schema variants, supplementary | executed; gaps found | In-memory TypeScript transpilation using installed TypeScript and Node; actual `modelConfigSchema.safeParse` results are below. No files created. |
| Catalog-driven profile, supplementary | executed; gap found | Actual `buildFastFreeModelConfig([{id: EXPERIMENTAL_MODELS[0].id, name: 'Jev'}], [])` put Jev in every returned role; schema validation of that result was false. Synthetic catalog input, no catalog request. |
| Picker static rendering, supplementary | pass for checked cases | Actual RoleModelPicker rendered with ReactDOMServer, real roles module and stubbed Input/model-label helpers. Saved exact Jev selected on `tier.judge` and `validator`; experimental label and price help present. No Jev option on `tier.writer`, `narrator`, or `model.validator`, even when supplied in the free catalog. This checks initial rendering, not browser interaction. |

Checks started at 19:41:37 local tool time. The concurrent Sentry failures described by the builder did not recur. No retry was necessary.

## Review

**Reviewer:** Codex Reviewer; independent of the builder run identified in the handoff as gpt-6.1-terra.

### 1. P2, fix-now: per-call authoring overrides bypass the new restriction entirely

**Files:** `apps/web/src/app/stories/[storyId]/entities/actions.ts:63`, `:70`; `apps/web/src/app/stories/[storyId]/world/schema-actions.ts:86`; `apps/web/src/lib/ai/schema-editor-call.ts:122`; enforcement lives only at `apps/web/src/lib/ai/roles.ts:188`.

The character drafting action accepts a submitted `model` string and builds `{ ...story.modelConfig, character_designer: model }` directly for callStructured. The schema editor similarly accepts a model and creates a world_builder override. Neither path parses the resulting model config, and callStructured/resolveModel do not apply the experimental eligibility check. Thus an authenticated user can submit the exact table ID for an author-tier role and reach the provider request, although saving that same configuration through story settings would reject it. This is a source-traced path, not a live provider test.

**Root cause:** eligibility is enforced on persisted config validation, while existing one-call overrides construct configs after that boundary. The character assistant also renders the supplied free catalog directly (`entities/[entityId]/character-ai-assistant.tsx:53`) rather than using the filtered settings picker. If the catalog includes Jev, it can visibly offer the model for character prose without the experimental help.

Manager should scope a follow-up to validate these effective configs with the shared table/schema before any call and filter non-judge choices consistently. These files are outside the builder's original edit allowance; I did not change them. If the intended restriction covers only persisted settings, explicitly narrow the promise in the acceptance criteria/docs instead of describing all use as judge-only.

### 2. P2, fix-now: fast profile selection does not exclude experimental entries

**Files:** `apps/web/src/lib/ai/performance-profiles.ts:29`, `:35`, `:51`; `apps/web/src/app/stories/[storyId]/settings-actions.ts:225` (buildFastFreeModelConfig call; function starts at :211).

The picker filters catalog entries against EXPERIMENTAL_MODELS, but chooseFreeModel does not. A catalog containing only the experimental ID makes the real fast-profile builder return Jev for researcher, arc_planner, beat_checker, premise, narrator, validator, extractor, summarizer, gatekeeper and moderator. This is not an explicit experimental selection. With local models present, hosted author/narrator assignments still take that ID.

**Root cause:** experimental exclusion is local to RoleModelPicker, not applied to the catalog selection used by the profile. The schema correctly rejects the generated config when the action tries to save it, so this does NOT prove unintended paid use through that action. It does prove the generic fast-profile button can fail rather than choosing an eligible fallback, and violates decision 4's exclusion from fast choices. No claim is made that the real catalog currently returns this ID at zero price; network verification is forbidden here. Exclude experimental entries before automatic selection and cover a Jev-only catalog. Manager must authorize the small scope expansion.

### 3. P2, owner-decision: variant handling is undefined and untested

**Files:** `apps/web/src/lib/ai/roles.ts:190`, `:195`; `apps/web/src/lib/ai/roles.test.ts:336`.

The guard matches only the exact, case-sensitive table ID (with whitespace trimmed for comparison). Actual local probe output:

```text
id                               writerTier narrator
typesafe/jev-router               false      false
 typesafe/jev-router              false      false  [leading AND trailing spaces supplied]
TYPESAFE/JEV-ROUTER                true       true
typesafe/jev-router:nitro          true       true
typesafe/jev-router:free           true       true
openrouter/typesafe/jev-router    true       true
ollama/typesafe/jev-router        true       true
```

Exact and padded IDs produced issue paths `["tiers","writer"]` and `["narrator"]`. Accepted variants had no issues. Exact whitespace checks work; role schemas preserve the original padded value on allowed roles, whereas tier schemas trim their values. Settings actions trim both before saving.

**Root cause:** free-form IDs are accepted, while experimental membership uses exact equality. The tests exercise only the table's exact ID. No provider request was made, so I cannot establish which variants identify the same remote endpoint. In particular, `ollama/` deliberately switches transport and must not simply be treated as the hosted router. Manager/owner should define whether recognized routing suffixes/case aliases must be rejected or canonicalized; add offline coverage for that policy. Do not claim all of these variants actually route to Jev based on this validation result alone.

## Answers to the handoff questions

1. **One table:** yes for implemented settings behavior. `rg -n 'jev|EXPERIMENTAL_MODELS|experimentalModelsForPicker' apps/web/src` found the sole literal ID at roles.ts:45. Schema, settings option label, eligibility and unresolved help read the table. No literal-ID branch exists elsewhere in src. Automatic profiles and separate authoring controls do not consult that table (findings 1/2).
2. **Schema and writes:** exact Jev is accepted for judge and all four judge role overrides, rejected at precise paths for every other tier/role; the focused test loops all roles including embedder/videographer. Variants are listed above. The source search found the production story model-config writes in stories.ts:250 and :298: updateStoryModelConfig parses at :245; createStory parses createStoryInputSchema at :277, whose modelConfig field uses this schema at :52. Creation FormData is trimmed by readCreationModelConfig and then parsed by creation/premise input schemas; premise-schema.ts:92 embeds modelConfigSchema. Profile/reset/recommended fallback actions call updateStoryModelConfig. Import uses existing story configuration, and no separate model-config persistence bypass was found under API routes, import or universe code. This is a source audit, not a database/RLS assertion. Separate per-call overrides do bypass validation as finding 1 describes.
3. **Resolution:** roles outside judge remain equal for `{}`, defaultModelConfig, fastDefaultModelConfig, localModelConfig and allFreeOpenRouterModelConfig in the cross-tier test (:348). An actual local probe of validator with judge=Jev and validator=`custom/other` returned `{role:"validator",model:"custom/other",usedFallback:false}`. resolveModel uses role before tier before immutable legacy defaults. The cross-tier test leaves existing explicit judge roles intact; choosing a tier does not clear them automatically. Gateway postChatCompletion (:420) sends the selected model without choosing Jev as fallback. Catalog-driven fast selection remains a gap (finding 2).
4. **Defaults:** yes. `preserves every resolved model for legacy role maps and presets` (:123) checks the complete role map and usedFallback flags against independent literal headDefaults/headFast/headLocal/headAllFree values (:29-57), including empty/null configs, embedder and media fallback. No Jev is in a preset/default/profile constant. There is no baseline commit for historical verification; these literal expectations and the supplied prior-work description are the available evidence. Dynamic catalog profiles are distinct from those pinned presets.
5. **Pickers:** eligible exact choices, experimental labels and unresolved help work in source and the static render probe. Tier creation passes hideExperimental, advanced creation fields have the `model.` prefix, and both filter exact experimental entries out of supplied catalogs. A saved exact Jev on a judge field initializes selected even when absent from the catalog. Other saved IDs missing from a filtered catalog initialize as custom values rather than disappearing, so saving retains them (though an invalid existing non-judge Jev value is then rejected). ModelSettings keys pickers by saved config value to remount after a changed save. Browser readability, interaction, and an end-to-end reload/save were not run. Separate character authoring UI is finding 1.
6. **Price:** builder's reading is correct with the qualification that unknown catalog price alone does not force zero: a supplied `usage.cost` is used even when the price is unknown locally. A missing/null reported cost becomes zero at gateway.ts:129; callStructured records successful/invalid/failed attempts at :604/:574/:555; usage.ts:22-29 persists costUsd as cost_usd. spend.ts:39-56 reads spend_to_date and checkBudget; budget.ts:45-58 compares previously recorded story/user spend with caps. No conservative reservation is made. Missing cost can undercount both caps; crossing/concurrent requests may overshoot. The table's help (:54), picker-rendered text and model-roles.md:84 state that caps can undercount and do not promise bounded billing. This task should not silently fix the budget system.
7. **Test sensitivity (source-based; no reviewer mutations):** removing either tier or role eligibility loop makes `allows only eligible tiers and role overrides, with precise issue paths` fail on the relevant branch. Changing experimentalModelsForPicker to offer Jev on writer makes `offers the table entry only in judge settings fields` fail. Inserting a writer option directly in component JSX or dropping the creation hideExperimental prop is NOT covered by that helper test. Changing a static preset to resolve any judge role to Jev fails `preserves every resolved model for legacy role maps and presets`. The suite does NOT cover Jev-only automatic catalogs, case/suffix variants, or rejection of Jev in the one-call authoring paths. Builder reported an actual combined schema mutation failure at roles.test.ts:340; I read that evidence but did not repeat prohibited source edits.
8. **Docs:** the added experimental section (:82-86) accurately lists identity/schema/policy/rate/price uncertainty and D8 default-promotion conditions, owner decision and eligible non-router fallback. The broad judge-only claim is incomplete until finding 1 is addressed. Promotion summary does not enumerate every D8 measurement detail (p95, P=1/4/8), but does not contradict them. Existing links are root-relative without `/docs`; braces found in this file are confined to the fenced JSON example. Docs build passes.
9. **Tick 5.1:** no. The builder's concurrent-check obstacle has cleared, but the selection/validation gaps above need Manager disposition and a follow-up review. This review does not edit tasks.md.

## Failed or skipped

- All four required executable checks passed. No functional failure in the concurrently edited dice/stories/settings/Sentry tests appeared.
- Exploratory rg commands against guessed `lib/creator/*.ts` and `lib/creator/character-designer.ts` paths returned Windows glob/path errors (os error 123 / os error 2), and a guessed `entities/character-assistant.tsx` path returned os error 2. Repeated discovery with `rg --files`, directory-based globs and the actual `entities/[entityId]/character-ai-assistant.tsx` path resolved those searches; no missing source is treated as a pass.
- No source mutation tests, browser session, real save, web production build, database command, dev server, catalog request, model/network call, paid generation, git mutation, environment-secret read or live-place write. These were prohibited or outside the review scope. Static rendering is not browser verification.
- OpenSpec validation was not rerun: it was not one of this review's scoped commands; builder reported a pass. No spec files were changed by this review.
- The template's append-to-log instruction was skipped because this handoff explicitly permits writing only this review note.

## Questions for the owner

- Define the supported/rejected routing-variant policy for experimental model IDs (finding 3); remote alias equivalence remains unverified.
- Existing accounting question remains: should calls with missing provider cost be refused or accounted for conservatively? This is a separate budget-policy decision, not permission to change gateway/budget code in task 5.1.

## Next

Manager: authorize a bounded follow-up for shared eligibility at one-call override boundaries and automatic profile filtering, decide variant policy, add regression coverage, then obtain independent review. Keep task 5.1 unchecked. No default promotion is authorized.

**Verdict: CHANGES NEEDED.**

## Re-review 1

**By:** Codex Reviewer  **Date:** 2026-11-22  **Result:** review completed; original findings closed, one new recovery finding. Task 5.1 should remain unticked pending that finding's resolution.

Read the round 2 and round 3 handoffs in full, their binding decisions and scope answer, and the Round 2, Round 3 and Round 3 addendum in the builder's done note. Applied the Manager's variant policy as a decision already made, not an owner gate. The on-disk handoffs currently contain one section headed `Manager answer to the block` (round 3, 7:54 PM); no second separately headed answer was present. The current user instruction explicitly includes the badge/addendum in this review, so reviewing it required no clarification.

### Status of the original findings

| Finding | Status | Evidence |
|---|---|---|
| 1: one-call overrides bypass eligibility | CLOSED | roles.ts:62 defines eligibility; schema uses it at :210/:216; resolveModel throws ExperimentalModelRoleError at :436. Character action rejects a submitted forbidden override at entities/actions.ts:55; schema action rejects at world/schema-actions.ts:83; direct schema-editor-call.ts:113 also checks. Both action tests mock their model-service boundary and assert it was not called. The roles test `previews a refusal while the gateway rejects before a request` invokes real callStructured with mocked fetch and verifies no request. |
| 2: automatic catalogs can select experimental entries | CLOSED | performance-profiles.ts:51-53 filters hosted and local catalogs with filterExperimentalModelOptions. `treats an experimental-only catalog as empty` compares against empty input and includes the :free variant. Character assistant, RoleModelPicker and FreeModelRoleGuide use the same helper. Guide static-render test proves ordinary catalog text remains while experimental catalog text disappears. |
| 3: undefined variant handling | CLOSED under the binding Manager policy | roles.ts:58 trims/lowercases and takes the portion before the first colon (removing the colon and everything after it). The original ID is not rewritten for transmission. Test `recognizes experimental model variants without conflating different prefixes` covers exact, padded, uppercase, :free, :nitro, ollama/, openrouter/ and unrelated containing IDs. Schema/resolver share the eligibility function. Prefix distinctions agree with gateway.ts:281-297: literal ollama/ selects local transport and is stripped; all other hosted IDs are sent verbatim. No remote alias equivalence was inferred. |

### New ranked finding

**R1. P2, fix-now: a refused saved embedder override has no visible, scoped repair path.**

**Files/lines:** `apps/web/src/lib/ai/roles.ts:216` and `:436`; `apps/web/src/lib/ai/deployment-preflight.ts:87`; `apps/web/src/app/stories/[storyId]/model-settings.tsx:185`; `apps/web/src/app/stories/[storyId]/settings-actions.ts:118` and `:165` (read only).

The resolver now correctly refuses experimental models for every role, including embedder. However, the preview report covers only CONFIGURABLE_TEXT_ROLES, and the settings form adds only premise/illustrator to that list. Embedder remains hidden and survives unrelated saves. A previously saved uppercase or suffixed Jev embedder value, which round 1's exact-only schema permitted, therefore fails resolution and also causes every ordinary settings save to reject the retained hidden key. The new nonthrowing preview prevents crashes but does not expose this particular refusal or how to correct it.

Actual in-memory probe using the current roles module, with `{embedder: 'TYPESAFE/JEV-ROUTER', narrator: 'ordinary/writer'}`:

```text
resolve: ExperimentalModelRoleError: Experimental model is not allowed for role embedder.
unrelated model save: {"success":false,"issues":[{"path":["embedder"],"message":"Experimental model is not allowed for role embedder."}]}
preflight roles include embedder: false
whole-profile reset schema valid: true
```

**Real generation trace (read, not executed):** buildTurnContext calls retrieveRelevantSummaries when retrieval is enabled and submissions have text (turns.ts:1441); retrieval.ts:45 calls embedText, whose resolver at gateway.ts:657 throws before fetching. generateTurn catches at turns.ts:968 and records failure_reason at :1043. The SSE route forwards the safe Error.message (turns/[turnId]/generate/route.ts:91-95); the turn panel displays failureReason. Thus this is not a generic hidden exception, but the role named in the message has no corresponding editable control. Preflight only says embeddings are remote, with no embedder refusal.

**Root cause:** enforcement covers the whole role registry while preview/recovery controls cover only the ordinary configurable subset. Hidden compatibility overrides are intentionally preserved, so correcting visible fields cannot repair the config. This does not show that any real saved story currently contains the value or that Jev previously supported embeddings; it shows the behavior for an input the former schema accepted.

The whole-profile reset remains a workaround and would clear the invalid value, so the story is not permanently unrecoverable. It also replaces unrelated choices and is not identified as the remedy by the refusal. Add a visible explanation and supported recovery for a refused hidden override; a targeted clear can preserve unrelated choices, or explicitly explain the existing whole-profile reset and its consequences. Keep normal hidden-key preservation and provider refusal. Manager should scope the needed UI/action work; I made no such changes. Cover the saved hidden-key case, the displayed remedy and successful recovery in a regression check.

### Display and generation audit

- Repeated the caller search in both src and scripts for resolveModel, resolveInheritedModel, previewModel, eligibility and catalog filtering. The builder's caller table matches the current source: only gateway structured/embedding/streaming, media gateway image/video and engine Gatekeeper retain the throwing resolver. Display callers use previewModel or resolveInheritedModel, which now delegates to previewModel.
- RoleModelPicker recomputes refusal for its displayed effective model, so resolveInheritedModel returning only the string does not lose the inline error. TierModelPicker uses previewModel. The static writer-tier render test passes. An additional in-memory probe walked every tier/role pair with an inherited Jev value: previews did not throw and all non-judge roles were flagged. Judge selections were allowed. This is not browser interaction testing.
- Character/world pages use previewModel and show its safe message; the preflight report carries refusal for its enumerated roles, and the badge renders it with role=alert. Both preflight and badge tests passed in the full suite. The hidden-role coverage gap is R1 above; it is not a remaining render throw.
- Structured calls resolve before the request/attempt loop. Streaming, embedding and media paths resolve before fetch and outside transport catches; their preceding budget check only reads admission state and spends nothing. No refusal is silently converted to another model.
- Saved/inherited invalid choices on visible roles remain editable: they render their warning, failed turns can change tiers, and the form can replace/remove the offending field. The SSE error text and stored turn reason retain the safe role message. No additional failure/recovery blocker was found for those visible roles. A refusal at a later pipeline stage does not imply all preceding, separate calls were free; the guarantee is no request/spend on the refused call.

### Bake-off and unchanged behavior

- model-bakeoff.ts:208-211 maps candidate mode to role and assigns the safe refusal to plan.skip before building jobs. At :253 skipped entries are not scheduled. The estimate excludes their bound; manifest/report retains the plan reason. Existing ledger/reservation and price rules remain in place.
- `reports a refused experimental writer without sending it and continues other writers` passed: ordinary writer requests exist, experimental writer requests do not, and manifest contains the safe narrator refusal. The metrics zero-cost assertion is vacuous when no metrics exist for that candidate; the stronger evidence is skipping it before jobs/reservations plus the request assertion. No real spend was made in these tests.
- The restored blind-output fixture uses ordinary test/dummy and still verifies two blind writer outputs. The existing `unknown router is skipped until an explicit per-token bound is supplied` test passed: judge Jev remains skipped without a bound and produces 51 mocked structured case results with the documented bound. The eligibility addition does not promote or bypass the judge pricing rule.
- Literal historical resolved-map tests still pass for empty config and every static preset, including embedder/media fallback. Defaults, preset constants and embedding default match the first review's read. budget.ts, spend.ts and usage.ts have no working-tree diff against HEAD. gateway.ts has pre-existing evaluation/retry/accounting changes against HEAD which were already present in the first review's inspected code; without a per-round snapshot, a HEAD diff alone cannot attribute them to these rounds. The current resolver call sites/accounting behavior match that first inspection, and no additional round 2/3 budget or usage change was found. This is not a claim that the entire working tree has no gateway changes.
- The docs now state resolver enforcement and the binding variant rule; the prior price caveat remains accurate. No default promotion or accounting-policy change is authorized here.

### Real check output

All commands ran on the current working tree, beginning 19:57:34 local tool time:

| Command | Result | Real output |
|---|---|---|
| apps/web: `npx vitest run src/lib/ai/roles.test.ts --configLoader native --pool threads` | PASS, exit 0 | `Test Files 1 passed (1)`; `Tests 48 passed (48)`; duration 493ms. |
| apps/web: `npm test -- --configLoader native --pool threads` | PASS, exit 0 | `Test Files 152 passed (152)`; `Tests 1902 passed (1902)`; duration 5.29s. Includes the component/action/bake-off checks described above. |
| apps/web: `npm run typecheck` | PASS, exit 0 | `> tsc --noEmit`; no diagnostics. |
| docs: `npm run build` | PASS, exit 0 | `[SUCCESS] Generated static files in "build".` Nonfatal `@docusaurus/core update check failed` config-store warning also printed. |

No concurrent turn-panel-progress/NEXT_PUBLIC failure occurred; no rerun was needed. No new reviewer mutation tests were performed. The builder's recorded before-fix resolver/action/bake-off failures were read as evidence, not repeated source edits.

Exploratory reads of guessed role-model-picker.test.ts, model-settings.test.ts, roles-preview.test.ts and guessed API generation routes failed because those paths do not exist. File discovery and caller searches located the actual tier-model-picker.test.ts and stories/[storyId]/turns/[turnId]/generate/route.ts; those were read. These lookup failures are not test failures. No browser, real save, database, model/catalog/network call, web build, secret read, git mutation or live write was performed. Read-only git diffs were used only for the unchanged-code audit. OpenSpec validation was not rerun under the unchanged review command scope; the builder records its pass. Only this review note was intentionally edited; no task/status/log edits.

**Task 5.1:** do not tick yet; close R1 and obtain independent review of the recovery change. No new owner decision is required for the original three findings; variant policy is already settled. The separate missing-cost accounting question remains outside this task.

**Verdict: CHANGES NEEDED.**


## Re-review 2

**By:** Codex Reviewer  **Date:** 2026-11-22  **Result:** completed; R1 CLOSED. No new findings. Task 5.1 can be ticked by the Manager on acceptance; this review did not edit the task checkbox.

### R1 and the binding Round 4 decisions

- **Every role is reported:** deployment-preflight.ts:87 now maps MODEL_ROLES, with role typed as ModelRole (:18). Each effective choice is previewed and its safe refusal retained. This includes embedder, videographer, premise and illustrator. The privacy summary still computes fullyLocal over the former configurable-text subset (:102), preserving its established meaning. The badge includes an entry if remote OR refused (deployment-preflight-badge.tsx:17), and renders the refusal as an alert (:35), so locality cannot hide it.
- **Only refused retained hidden overrides are removed:** settings-actions.ts:121 copies the saved configuration. The visible list is fixed in source at :122; the cleanup loops the fixed role registry at :123 and deletes only when the role is absent from that list and the saved nonempty override fails isModelAllowedForRole (:125-127). Currently the hidden roles are embedder and videographer. The function does not rewrite an allowed value or normalize its stored spelling. Allowed hidden values and unrelated defaults_version/passes survive the cleanup. Existing tier/pass editing behavior remains separate.
- **Submitted fields cannot widen cleanup:** the decision reads the saved configuration before processing submitted visible fields. No form field selects the cleanup roles or changes the fixed visible list. Submitted embedder/videographer values are never consumed by the visible-field loop; fabricated cleanup/list fields are ignored. Existing clearTierOverrides only addresses the fixed tier table, which contains neither hidden role. An ordinary save intentionally triggers repair of a saved refused hidden override, as the Manager authorized; an input cannot turn an allowed saved hidden value into a cleanup target.
- **Visible refusals still reject:** a retained or newly submitted forbidden narrator remains in nextConfig and fails the full schema. The action returns error and never calls updateStoryModelConfig in that case. If cleanup and a visible validation error coincide, nothing is persisted: the copied object is discarded and no success/removal claim is returned. Saved input objects remain unmodified.
- **Successful cleanup reaches the form:** settings-actions.ts:185-187 returns success with the exact removed-role names only after updateStoryModelConfig succeeds. ModelSettings binds updateModelOverridesAction through useActionState and renders any state.message at model-settings.tsx:207-208, with role=status for success and role=alert for errors. The former error-only display condition has been removed. This is source verification plus action probes, not a browser session.

### Repeated in-memory probe

Executed the actual current settings action and preflight after in-memory TypeScript transpilation, with authentication/story storage/revalidation/environment dependencies stubbed. The resolver and schema were the real roles module; the fake persistence boundary also parsed the saved config. No database or provider request was made. Starting with `{embedder: 'TYPESAFE/JEV-ROUTER', videographer: 'keep/video', narrator: 'ordinary/writer'}`:

```text
before: ExperimentalModelRoleError: Experimental model is not allowed for role embedder.
preflight: Experimental model is not allowed for role embedder.
save: {"result":{"status":"success","message":"Saved. Removed refused hidden model overrides: embedder."},"saved":{"videographer":"keep/video","narrator":"ordinary/new"}}
after embedder: openai/text-embedding-3-small
allowed hidden values: unchanged including whitespace/prefixes; submitted hidden/cleanup fields ignored
two refused hidden roles: Saved. Removed refused hidden model overrides: embedder, videographer.
retained refused visible narrator: error; no save
submitted refused visible narrator: error; no save
```

Assertions also confirmed the preflight role list equals the entire registry and the original saved object is unchanged. Preservation probes used padded/case-sensitive ordinary hidden strings, local `ollama/typesafe/jev-router`, extra `openrouter/typesafe/jev-router`, defaults_version=legacy and passes.canon=combined. They were retained exactly despite fabricated embedder, videographer, visibleRoles, removedRoles and clearHiddenOverrides form fields. A second probe removed both genuinely refused hidden roles, reported both names and saved an empty config. Both visible-refusal cases returned error with no fake save. These targeted probes supplement the committed regression tests; they did not create test/source files.

### Other behavior and scope

No new finding. The resolver/canonical matcher/preview implementation matches Re-review 1, including throwing at provider-bound resolution and keeping display previews nonthrowing. The focused literal historical-map checks confirm unchanged defaults and every preset, including the embedding fallback. budget.ts, spend.ts and usage.ts still have no diff against HEAD; no new Round 4 gateway/accounting behavior was found. The earlier caveat remains: no separate per-round baseline commit exists, and the pre-existing gateway evaluation/accounting diff against HEAD is not attributable to Round 4. The reviewed recovery change adds no budget/usage/model call.

Read Round 4, current settings action and tests, preflight and tests, badge and form message display. Concurrent export.ts/account-export.ts/dice.ts work was not reviewed or edited. Only this review note was intentionally changed.

### Real check output

Commands ran from apps/web:

| Check | Result | Real output |
|---|---|---|
| `npx vitest run src/lib/ai/roles.test.ts src/app/stories/[storyId]/settings-actions.test.ts --configLoader native --pool threads` | PASS, exit 0 | `Test Files 2 passed (2)`; `Tests 83 passed (83)`; started 20:04:03; duration 892ms. |
| `npm test -- --configLoader native --pool threads`, first run | FAIL, exit 1; concurrent-work location | `Test Files 1 failed | 151 passed (152)`; `Tests 4 failed | 1909 passed (1913)`; duration 4.86s. All four failures were src/lib/engine/account-export.test.ts: empty history, own data, encrypted-key exclusion, other-member exclusion. Shared error: `DiceServiceError: Dice service is unavailable. Retry with the same request ID.` Stack: diceServiceError at src/lib/engine/dice.ts:33, safely at :36. |
| Same full-suite command, one rerun | PASS, exit 0 | `Test Files 152 passed (152)`; `Tests 1916 passed (1916)`; started 20:04:41; duration 8.16s. Counts changed while the disclosed concurrent export job was active. |
| `npm run typecheck`, initial and final runs | PASS, both exit 0 | `> tsc --noEmit`; no diagnostics. Final run followed the passing full suite. |
| In-memory recovery/preservation probes | PASS, exit 0 | Output above; all assertions passed. |

The initial concurrent failures are reported rather than treated as a clean first run; they disappeared on the single rerun. No docs build was requested for this re-review and none was run. No browser, live save, database commands, source mutations, dev server, web build, catalog/network/model call, paid generation, secret read, git mutation or live write was performed. Existing independent review findings 1-3 remain closed. The separate missing-provider-cost policy question does not block this explicit experimental option or authorize changes to accounting.

**Task 5.1 can be ticked on Manager acceptance.** No owner questions remain for this review.

**Verdict: APPROVE.**
