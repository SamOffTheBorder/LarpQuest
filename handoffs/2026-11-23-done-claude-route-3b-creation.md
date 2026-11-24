# Done note: Claude subscription route, part 3b creation

**By:** Codex, Builder lane  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-builder-claude-route-3b-creation.md`

## Result
Partly done: the creation and research preset paths are implemented and tests pass, but the handoff's complete before-change and entry-point test evidence is not complete.

## What was done
- In Model settings on story creation, select **Claude subscription (this computer)**, then choose **Model** (including Recommended mix) and **Effort**; the same section is available under More options for the guided start and on the blank-story form. Lists come from the role exports and the help line describes the launcher and sign-in (`apps/web/src/app/stories/new/premise-model-grid.tsx:82`).
- The actions read the optional selection (`actions.ts:48`, `actions.ts:102`, `guided-actions.ts:61`); the shared Zod choice schema validates model and effort (`apps/web/src/lib/ai/roles.ts:499`), and premise and story schemas reject simultaneous local and subscription choices (`apps/web/src/lib/engine/premise-schema.ts:95`, `stories.ts:57`). Guided action validates and refuses the same conflict (`guided-actions.ts:62`).
- `resolveCreationPreset` is the additive shared resolver (`apps/web/src/lib/ai/roles.ts:505`). Premise generation resolves the preset then merges overrides (`apps/web/src/lib/engine/premise.ts:160`); approval carries the choice to story creation (`premise.ts:489`), which resolves the same base and merges overrides (`stories.ts:303`). Guided world pitch uses the resolver and saves the selection (`guided-actions.ts:86`, `:98`). The research draft schema accepts the optional choice and third preset (`apps/web/src/lib/research/schemas.ts:170`); first run and rerun carry both fields (`apps/web/src/inngest/functions/run-research-pipeline.ts:98`, `rerun-research-stage.ts:84`) to `runStage` (`apps/web/src/lib/research/pipeline.ts:53`).
- Existing fields remain optional or unchanged; the research and premise inputs are unconstrained JSONB (`supabase/migrations/20260818000001_universe_drafts.sql:22`, `20260827000001_story_premise_drafts.sql:25`). Existing local/hosted model snapshots still pass, and the resolver tests compare local and hosted results to the original configurations.
- No task checkbox changed. No migrations, settings screen, gateway, launchers, docs, packages, database, or live target changed by this task.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| New resolver test before implementation | fail as expected | 1 failed, 5 passed: `TypeError: resolveCreationPreset is not a function`. |
| Focused tests: research preset, guided action, premise schema, premise, stories | pass | 5 files passed, 108 tests passed. Tests cover recommended and explicit subscription configs for premise and story, overrides, media omission, guided invalid model/effort/conflict, and resolver legacy values. |
| Full suite `npm test -- --configLoader native --pool threads` | pass | Exit 0; 170 files passed, 2181 tests passed. |
| `npm run typecheck` | pass | Exit 0; `tsc --noEmit`. |
| Each new behavior shown failing before change | skipped in part | Only the shared resolver test was run before the implementation; other new tests were added afterwards. |
| Explicit first-run and rerun entry-point tests, creation-action invalid-input tests | skipped | The wiring and shared schema were implemented; dedicated tests exercising each entry point/action were not added. The guided action validation tests pass. |
| Browser walkthrough / model call / database / build | skipped | Handoff prohibits network/model calls, database commands, build and dev server. No browser walkthrough was run. |

## Failed or skipped
The first attempt to append the pre-change test used the wrong relative path and failed with `Could not find a part of the path`; the corrected attempt produced the expected failing test. A focused run initially failed because an existing roles mock lacked the new schema; removing the obsolete mock fixed it, and the subsequent focused run passed. Before-change evidence and dedicated research entry-point and creation-action validation tests remain incomplete as stated above. No independent review performed.

## Questions for the owner
- None identified. Manager should decide whether to hand off the missing verification before acceptance.

## Review
**Reviewer:** pending, a different agent than the author.

## Next
Have a different agent review the implementation and add or request the missing action and research entry-point coverage; Manager controls acceptance of task 2.4.

## Round 2

**Tests added:** `apps/web/src/inngest/functions/run-research-pipeline.test.ts` runs both real Inngest handlers and `runStage` with mocked database and gateway. For each handler, it checks the researcher's complete gateway `modelConfig` for `claude` with `opus@high`, `local` with no choice, and `hosted` with no choice. The full pipeline checks every resulting model call; the rerun checks scoping. `apps/web/src/app/stories/new/actions.test.ts` invokes both actual actions with unknown model, unknown effort, and both presets selected, asserts a plain error, and verifies that `createStory`, `createPremiseDraft`, and `generatePremise` are not called. No external services or model calls were used.

**Before/after evidence:**
- Temporarily replacing both actions' `subscriptionChoice: readSubscriptionChoice(formData)` with `subscriptionChoice: undefined` made all six action cases fail. Output for each of the six: `FAIL ... refuses unknown model/unknown effort/local and subscription together without creating anything`; each reached the mocked creation path and failed with `TypeError: Cannot read properties of undefined (reading 'id')`. Restoring the lines yielded 6 passed.
- Temporarily replacing `subscriptionChoice: input.subscriptionChoice` with `subscriptionChoice: undefined` in both entry points gave `Tests 2 failed | 6 passed (8)` and `FAIL ... first run model preset > passes the stored subscription config to the researcher`, plus the corresponding `stage rerun` failure. The assertion reported `AssertionError: expected { role: 'researcher', …(1) } to deeply equal ...`. Restored both lines.
- Local and hosted behavior predates this change, so reverting the new subscription line cannot make their correct legacy behavior fail. To check sensitivity instead, temporarily changed each entry point's `modelPreset` argument to select hosted for local and local otherwise. Output: `Tests 6 failed | 2 passed (8)`; each first-run and rerun subscription/local/hosted case failed with the same modelConfig deep-equality assertion. Restored both lines.
- An initial mutation run's captured output failed to decode with `UnicodeDecodeError: 'charmap' codec can't decode byte 0x9d`; the source was restored, and the experiment was rerun with UTF-8 to obtain the evidence above. An initial focused run failed due to missing test environment variables; the test setup was fixed and rerun successfully.

**Defects found:** None in the scoped implementation; no production source fixes were made.

**Checks after restoration:**
- `npx vitest run src/inngest/functions/run-research-pipeline.test.ts src/app/stories/new/actions.test.ts --configLoader native --pool threads`: exit 0, 2 files passed, 14 tests passed.
- `npm test -- --configLoader native --pool threads`: exit 1, 4 files failed / 168 passed, 5 tests failed / 2200 passed. In `api-key.test.ts`, the two lookup-failure tests expected rejection but got `{ key: '', source: 'platform' }` and `{ key: 'owner-secret', source: 'owner' }`; `roles.test.ts` and `roles-story-boundary.test.ts` each expected malformed Claude input to be rejected but got `true`; `deployment-preflight-badge.test.ts` expected the missing-key memory notice but received markup without it. These are outside the round's allowed source scope and were not fixed.
- `npm run typecheck`: exit 2: `src/app/stories/[storyId]/deployment-preflight-badge.test.ts(13,113): error TS2353: Object literal may only specify known properties, and 'storyId' does not exist in type '{ report: PreflightReport; }'.` This other agent's file was not changed.
- No independent review, browser walkthrough, network, model call, database command, build, dev server, or git steps performed. Task checkbox remains unchanged.

## Round 3

**Finding 1 — guided continuation.** Root cause: the publication continuation linked to a fresh story form without the research draft identity, so the saved preset never reached that form. The publication link now includes the draft ID (`apps/web/src/app/universes/[draftId]/review/publish-button.tsx:26`); the server page validates the UUID, uses the existing owner-scoped `getDraft`, parses its stored input and silently ignores inaccessible or invalid drafts (`apps/web/src/app/stories/new/page.tsx:12`). The form initializes the editable model grid from the saved local, hosted or Claude choice (`apps/web/src/app/stories/new/intent-form.tsx:157`, `premise-model-grid.tsx:43`) and submits hidden preset fields while More options is closed (`intent-form.tsx:319`); no query retains the prior closed-form default.

Tests: `publish-button.test.ts` checks the actual continuation link; `page.test.ts` exercises an owner-scoped subscription draft through server page render, closed-form fields and the real premise action (mocked persistence/generation), checks another owner's draft and malformed ID, and checks local, hosted and no-query defaults. The owner lookup is mocked to enforce its owner parameter; the existing `getDraft` owner check itself was not separately retested. Before the fix: `FAIL ... links publication to story creation with the research draft id` with received `href="/stories/new"`, and `FAIL ... loads the owned draft and submits its subscription while more options remain closed` with `expected "vi.fn()" to be called ... Number of calls: 0`.

**Finding 2 — retry preset switches.** Root cause: both switches spread the old input without clearing `subscriptionChoice`, producing a conflicting local selection or retaining a stale subscription base under the free overrides. Both explicitly clear it (`apps/web/src/lib/engine/premise-drafts.ts:211`, `:243`). `apps/web/src/app/stories/new/[draftId]/actions.test.ts` drives both real retry actions and draft-switch persistence against a mocked JSON database for recommended mix and explicit model/effort, verifies saved input and that generation receives the replacement preset. Before the fix: `4 failed`; local tests received `Choose either the local or Claude subscription preset.` instead of idle, and free tests failed `expected ... to not have property "subscriptionChoice"`.

**Checks:**
- Focused tests (`npx vitest run 'src/app/stories/new/[draftId]/actions.test.ts' 'src/app/stories/new/page.test.ts' 'src/app/universes/[draftId]/review/publish-button.test.ts' src/app/stories/new/actions.test.ts src/app/stories/new/guided-actions.test.ts --configLoader native --pool threads`): exit 0, 5 files passed, 22 tests passed.
- `npm run typecheck`: exit 0, `tsc --noEmit`, no diagnostics.
- `npm test -- --configLoader native --pool threads`: exit 1; 1 file failed / 177 passed, 5 tests failed / 2268 passed (2273 total). All failures were in out-of-scope `src/lib/ai/claude-bridge.test.ts`: `recovers dead instances without touching a live instance` expected not to include `dead`; `sends fixture responses and removes prompt files on success and failure`, `kills on timeout and disconnect and removes the prompt`, and `settles and cleans up even if a child never closes` each expected an empty directory but found a UUID directory; `recovers only its UUID prompt files and synchronously cleans registered resources` expected only `keep.txt` but also found `12345678-1234-4123-8123-123456789abc.txt` and `owner`. These files were not changed. A preceding full-suite invocation remained without output after its RUN line and was interrupted; a diagnostic process query returned `Get-CimInstance : Access denied`. Subsequent runs completed and reported the same five failures.
- Independent re-review, browser walkthrough, network/model calls, database commands, build, dev server and git steps were not performed. No task checkbox changed. No owner questions.

## Round 4

**Change:** `apps/web/src/app/stories/new/intent-form.tsx:157` tracks whether the person changed the base selection, model or effort; `:321` submits that selection in hidden fields when More options is closed, even without a research draft. `:330` also supplies the selected preset to the guided action while the section is open. The existing lifted selection still restores the controls after reopening. An untouched ordinary closed form emits no preset fields.

**Tests:** `apps/web/src/app/stories/new/intent-form.test.ts`, `submits the changed subscription when closed and shows it when reopened`, drives the component callbacks and state through open, subscription selection, model and effort changes, close and reopen; it inspects submitted hidden element values and the reopened controlled values (React hooks are simulated; this is not a browser interaction test). Before the fix it failed with `AssertionError: expected [] to deeply equal [ [ 'modelPreset', 'claude' ], ...(3) ]`. `apps/web/src/app/stories/new/page.test.ts`, `keeps the original closed form when no draft id is supplied`, pins the rendered adjacency between the closed More options button and submit-button container as well as the absence of preset fields. The unchanged Round 3 draft tests pass.

**Per-role/per-tier overrides:** They are dropped when More options closes because the model grid is unmounted; they are not submitted as hidden fields and do not return upon reopening. The grid-local all-free OpenRouter preset similarly loses its individual role fields on close. This round did not change that behavior, as directed.

**Checks:**
- `npx vitest run src/app/stories/new/intent-form.test.ts src/app/stories/new/page.test.ts --configLoader native --pool threads`: exit 0, 2 files passed, 7 tests passed.
- `npm test -- --configLoader native --pool threads`: exit 0, 180 files passed, 2282 tests passed.
- `npm run typecheck`: exit 0, `tsc --noEmit`, no diagnostics.
- During construction of the markup assertion, two deliberate inspection runs failed while obtaining the exact rendered substring; the first matched an unrelated select trigger and the second exposed the intended More options markup. A further focused run failed because the shell converted the triangle character to `?`; the assertion was corrected to use `\u25b8` and the focused run passed.
- No independent review, browser walkthrough, network/model calls, database commands, build, dev server or git steps performed. No task checkbox changed. No owner questions.
