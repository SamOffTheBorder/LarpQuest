# Done note: experimental Jev option (task 5.1)

**By:** Codex, Builder  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-model-tiers-5-1-jev-option.md`

## Result
Partly done: implementation and focused checks are complete, but the final full suite and typecheck fail in concurrent, out-of-scope Sentry tests; task 5.1 remains unchecked pending clean verification and independent review.

## What was done
- Added a single experimental model table and schema restrictions for all tier and role paths, leaving modality checks, profiles and defaults intact (`apps/web/src/lib/ai/roles.ts`).
- Settings pickers derive the option, experimental label and unresolved help from the table, only on judge fields; creation fields exclude it and catalog lists filter it out (`apps/web/src/app/stories/[storyId]/role-model-picker.tsx`, `tier-model-picker.tsx`). A custom ID is still subject to server schema validation.
- Added eligible/ineligible path, picker, cross-tier inheritance and unchanged full historical resolution checks, including an empty config and the existing presets (`apps/web/src/lib/ai/roles.test.ts`). Existing historical maps pin legacy, fast, local and all-free resolutions including embedding.
- Documented the option, unknowns, promotion evidence and owner decision (`docs/docs/reference/model-roles.md`). No catalog check or network model call was made.
- Price finding: `gateway.ts` normalizes provider-reported `usage.cost` to zero if absent, records that cost in `usage_log`, and the guard checks previously recorded spend, not a model price table. Thus missing provider costs can undercount both story and user caps; crossing and concurrent calls can also overshoot. The routed price is unknown and direct vendor price is not evidence of it.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| Full web suite, first run | pass | 142 test files passed; 1850 tests passed. |
| Full web suite, final run | fail | 1 failed / 141 passed files; 6 failed / 1852 passed tests. All six failures are in `src/lib/sentry-scrub.test.ts`: supplied beforeSend, beforeSendTransaction and beforeBreadcrumb hooks were not called or their drop results preserved. This file appeared during concurrent work and is outside scope. |
| Typecheck, initial run | fail | `roles.test.ts(340,78)` and `(346,35)` TS2532 possibly undefined; corrected in this task. |
| Typecheck, final run | fail | Five errors in `src/lib/sentry-scrub.test.ts` at lines 68, 74, 98, 104, 128 (TS2322 and TS2339); no errors reported in scoped files. |
| Schema mutation | pass | Temporarily removed experimental schema checks, ran the focused test: 1 failed, 44 skipped; `expected true to be false` at `roles.test.ts:340`. Restored original file afterward. |
| OpenSpec validate | pass | `Change 'model-tiers-and-pass-consolidation' is valid` |
| Docs build | pass | `[SUCCESS] Generated static files in "build".` Docusaurus additionally printed an update-check config-store warning. |

## Failed or skipped
Final suite and typecheck fail as above. The first mutation command had a wrong working-directory path and the second encountered Python Windows output decoding errors; the repeated mutation completed with the expected assertion failure and restoration. Browser inspection was not performed: check the long option description and selected help for readability, custom entry and settings save behavior. Web production build, database commands, catalog checks, paid calls and live-place writes were not run, per handoff. The task checkbox remains open because required final checks are not clean.

## Questions for the owner
- Manager decision needed: should unknown or missing provider-reported prices be refused or otherwise accounted for before this experimental model is used, given they currently contribute zero to recorded spend and the cap? No budget code was changed.

## Review
**Reviewer:** pending independent reviewer.

## Next
Manager: arrange independent review and rerun the full suite and typecheck when the concurrent Sentry work is stable; tick task 5.1 only after acceptance checks pass. Owner approval is required for any future default promotion.


## Round 2

**Result: partly done; blocked on scope.** The three reviewed paths have scoped fixes, but the full suite now fails because an out-of-scope bake-off test uses Jev as a writer. A further out-of-scope free-model guide recommends every catalog entry for general prose and extraction, potentially including Jev. Please authorize the Manager to scope corrections to `apps/web/scripts/model-bakeoff.test.ts` and `apps/web/src/components/free-model-role-guide.tsx`, or issue a new handoff for them. Task 5.1 remains unchecked.

**Root causes and changes:**
- Eligibility existed only at saved-config validation; hand-built one-call configs bypassed it. `roles.ts` now supplies canonical matching, one role eligibility function, a typed `ExperimentalModelRoleError` and enforcement in schema and resolver. `entities/actions.ts` and `world/schema-actions.ts` return an ordinary form error for forbidden submitted overrides before invoking the model service. `schema-editor-call.ts` also refuses its direct override. The safe message names the role, e.g. `Experimental model is not allowed for role character_designer.`
- Catalog-driven selection did not filter experimental entries. `performance-profiles.ts` now uses the shared exclusion helper; settings and character assistant catalog lists use the same helper. A Jev-only catalog acts like an empty catalog.
- Exact-only comparison missed variants. Matching trims, lowercases, and removes a colon suffix; additional prefixes stay distinct. `gateway.ts:281-297` routes a literal `ollama/` prefix to Ollama after stripping it and otherwise sends the configured hosted id verbatim; therefore `openrouter/typesafe/jev-router` is not normalized into Jev. No remote equivalence or availability was checked. Documentation includes the restriction and variant rule.
- Source trace: `callStructured` resolves before its attempt loop and request (`gateway.ts:497`); `streamNarration` and media generation resolve before provider requests and outside transport catches (`gateway.ts:817`, `media-gateway.ts:101,201`). Stream/media budget lookup happens first but does not spend. The typed exception propagates without model fallback; normal action catches display the safe message. No gateway, budget or usage code changed.

**Tests:** `refuses experimental models in hand-built writer, bookkeeper and author configs`; `rejects an experimental character draft override before calling the model`; `rejects an experimental schema editor override before calling the model service`; `does not offer experimental models in the character assistant`; `treats an experimental-only catalog as empty`; `recognizes experimental model variants without conflating different prefixes`. The existing schema path tests still cover each role and tier. Focused run: **5 files, 53 tests passed**.

**Before-fix evidence:** resolver test failed with `expected [Function] to throw an error` (`roles.test.ts:372`). Character action test failed with `expected 'Cannot read properties of undefined (reading 'data')' to match /experimental.*role/i` because its mocked `callStructured` was reached before the fix. The initial attempt to create the tests used a path relative to the wrong working directory, then an initial action run failed on missing mocked environment dependencies; both were corrected before the meaningful before-fix run.

**Search:** searched source for `resolveModel\(`, `modelConfig:`, `modelConfig\s*:\s*\{`, `modelConfig\s*=\s*\{`, `modelOverride`, `requestedModel`, `freeModels.map`, `localModels.map`, `chooseFreeModel`, and catalog/model-list usage. Besides the two one-call overrides, story creation builds overrides validated by its input schema and persisted updates use the saved-config schema; the resolver backstop covers hand-built configurations. Settings and creation use RoleModelPicker; character drafting used a separate picker. `src/components/free-model-role-guide.tsx` also maps the catalog and recommends each entry for tasks including prose or extraction; it is outside the permitted files and remains uncorrected. This search is not a proof against dynamically constructed paths.

**Checks:**
- Full `npm test -- --configLoader native --pool threads`: **143 passed / 1 failed files; 1865 passed / 1 failed tests**. `scripts/model-bakeoff.test.ts:144` expects two writer chapters but receives one because its second writer candidate is Jev, now rejected by the required resolver backstop. The test is outside scope. This full run preceded renaming the new component test to `.test.ts`, so the latter was verified in the focused run instead.
- `npm run typecheck`: **pass**, `tsc --noEmit` with no diagnostics; run before the component-test extension change.
- `npx --no-install openspec validate model-tiers-and-pass-consolidation`: **pass**, `Change 'model-tiers-and-pass-consolidation' is valid`.
- Docs `npm run build`: **pass**, `[SUCCESS] Generated static files in "build"`; Docusaurus printed a nonfatal update-check configuration-store warning.
- No browser inspection, network/catalog check, paid model calls, database commands, app build, branch or commit.

**Further review risk:** the settings screen calls `resolveInheritedModel` while previewing unsaved selections; a forbidden typed tier value may now throw during render before the save schema can report it. The tier picker also calls `resolveModel` for its preview. This needs a scoped UI check and, if confirmed, a preview-only error treatment without weakening provider-boundary enforcement. The character assistant render test is static, not a browser interaction test. Existing cost-accounting question remains open.


## Round 3

**Result: done within the authorized implementation scope; independent review pending.** All required executable checks passed. The report now carries a refusal but its existing badge does not render that field; the exact follow-up is below for the Manager to coordinate. Task 5.1 remains unchecked for Manager acceptance.

- Changed the second writer in the blind-output test to ordinary `test/dummy`, preserving its two-writer assertion. Previously the bake-off caught a resolver refusal inside its job loop and recorded only a generic failed status/error name; no request was sent but the safe reason was not visible. The script now records the eligibility refusal in the existing plan/manifest/report skip reason before scheduling attempts, so other candidates run and no request or spend occurs for the refused candidate. Existing judge unknown-price and bounded-judge tests remain unchanged.
- `FreeModelRoleGuide` filters experimental catalog entries through the shared helper. Static test checks one ordinary and one experimental option.
- Added `previewModel`, which returns the effective choice, refusal flag and safe message; `resolveModel` still throws on an ineligible choice. `resolveInheritedModel` and tier previews use the nonthrowing resolution; `RoleModelPicker` displays the refusal inline for an entered or inherited value. Static writer-tier rendering and a mocked gateway test cover both behaviors. The character and world pages use preview resolution and display the message. The deployment preflight stores the refusal in the role report without throwing.
- No docs were changed in this round. No defaults, budget, usage, engine, dice, creator, migrations, reserved story page or live targets were changed.

**Caller table** (searched `resolveModel\(` and `resolveInheritedModel\(` in `apps/web/src` and `apps/web/scripts`, excluding tests):

| Caller | Handling |
|---|---|
| `lib/ai/gateway.ts` structured, embedding, streaming; `lib/ai/media-gateway.ts` image and video | Provider paths retain throwing `resolveModel`. |
| `lib/engine/gatekeeper.ts` | Generation path retains throwing resolver, unchanged. |
| `lib/ai/roles.ts` `resolveInheritedModel`; `stories/new/premise-model-grid.tsx` | Display helper now uses preview; creation grid continues using it. |
| `stories/[storyId]/model-settings.tsx` | Display uses `resolveInheritedModel`; picker shows the applicable refusal. |
| `stories/[storyId]/tier-model-picker.tsx` | Uses preview; role picker displays inline refusal. |
| `stories/[storyId]/entities/[entityId]/page.tsx`; `stories/[storyId]/world/page.tsx` | Use preview and display the safe refusal next to the relevant assistant/editor. |
| `lib/ai/deployment-preflight.ts` | Uses preview and carries `refusal` on its existing per-role entry. |

**Checks:**

| Check | Result |
|---|---|
| Full `npm test -- --configLoader native --pool threads` | Pass: **147 files, 1881 tests passed**, including `character-ai-assistant.test.ts`. |
| `npm run typecheck` | Pass: `tsc --noEmit`, no diagnostics. |
| `npx --no-install openspec validate model-tiers-and-pass-consolidation` | Pass: `Change 'model-tiers-and-pass-consolidation' is valid`. |
| Refused-candidate test before fix | Failed as intended: 1 failed, 84 skipped; `toMatch() expects to receive a string, but got object` for null plan skip. After fix it passed in the full suite. Ordinary candidate sent requests; Jev had none and zero spend; manifest contains the safe reason. |
| Docs build | Skipped: no documentation changed in round 3, as instructed. |

The first attempt to run the before-fix test from the project root failed with npm `ENOENT` for the root `package.json`; rerunning from `apps/web` produced the intended failure above. Browser interaction was not run. No real catalog, network or paid call was made; bake-off tests use mocked provider requests.

**Preflight display coordination:** `RolePreflight.refusal` is present on the report, but `apps/web/src/app/stories/[storyId]/deployment-preflight-badge.tsx` only renders role/locality and fallback. To expose it, after its existing line `{r.usedFallback ? ' (default, not explicitly set)' : ''}` add `{r.refusal && <span role="alert"> ? {r.refusal}</span>}` inside the same `<li>`. The parent story `page.tsx` already passes the report to the badge and needs no change. The badge was left unchanged because it was not included in the specific expansion. The accounting policy question recorded in round 1 remains open.


### Round 3 addendum

Added the authorized refusal alert next to the affected role in `deployment-preflight-badge.tsx`; a static render test checks that a refusal appears once with `role="alert"` and an entry without one has no alert. The reserved story `page.tsx` was not touched.

- `npm run typecheck`: pass, `tsc --noEmit` with no diagnostics.
- `npm test -- --configLoader native --pool threads`: failed twice with the same result: **147 passed / 1 failed files; 1880 tests passed**. The new badge test passed. The unrelated `turn-panel-progress.test.ts` suite loaded zero tests because `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_ANON_KEY` were undefined during `env.ts` import. This failure persisted on the required rerun and was not edited.


## Round 4

**Result: done; independent review pending.** R1's root cause was that eligibility covers all roles while preflight and the editable settings subset excluded hidden overrides. Preflight now previews every registered role and carries the safe refusal to the existing badge, including for a refused local-classified entry. Its existing `fullyLocal` meaning remains based on configurable text roles and deployment origins. During a model settings save, only hidden role overrides refused by `isModelAllowedForRole` are removed before validation; allowed hidden values remain unchanged, and refused visible choices still fail validation. A successful cleanup returns a message naming the removed roles, which the settings form displays.

**Regression evidence:** `removes a refused hidden override and reports it while preserving other hidden keys` initially failed before the fix with `expected 'error' to be 'success'` (1 failed, 33 skipped). After the fix the full suite passed: the fixture uses uppercase Jev for embedder, retains an ordinary videographer override, saves a new narrator, verifies embedder removal and checks the returned name. Additional tests cover the embedder refusal and the complete role registry in preflight, and rejection of a retained forbidden visible narrator.

**Checks from `apps/web`:** `npm test -- --configLoader native --pool threads` passed **152 files / 1913 tests**; `npm run typecheck` passed (`tsc --noEmit`, no diagnostics). No changes to resolver, defaults, budget, usage, engine, dice, export or account-export files. No live write, network call or browser check was performed.
