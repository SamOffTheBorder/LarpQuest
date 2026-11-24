# Done note: dice Phase B part 3b settings page review

**By:** Codex, Reviewer lane (independent of the Builder)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-dice-phase-b3b-settings-page.md`

## Result
Done: reviewed task 3.4 and its connected services; no blocking findings. **APPROVE.**

## What was done
What this change does: adds owner/GM dice configuration and future hidden-roll audience controls to the existing settings page. Registry metadata supplies the choices, defaults and configuration guidance; pinned resolution settings remain read-only.

- Read project/shared instructions, both build handoffs and the Builder done note, design D1 and Manager amendments, the relevant resolution requirements, task 3.4, the prior services review, the form/helper/tests, page wiring, registry, settings services/actions/tests, and the settings RPC and safe error mapping.
- Applied the ponytail review workflow: traced inputs, authorization, validation, writes and returned settings through connected code. No application code was changed.
- Ran all three checks requested by this review handoff and independently searched both new implementation files for model-specific literals.
- Only this review note was intentionally written. The handoff's narrower “write only the review note” scope takes precedence over adding a separate claim/log entry. No graph exists here; generating graph artifacts was outside that scope.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Focused Vitest run | Pass, exit 0 | `Test Files 5 passed (5)` / `Tests 79 passed (79)`; duration 394ms |
| Full suite | Pass, exit 0 | `Test Files 156 passed (156)` / `Tests 1940 passed (1940)`; duration 4.53s |
| Typecheck | Pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics |
| Model-specific literal search | Pass | No matches; ripgrep exit 1 (normal no-match result), command below |
| Task 3.4 | Verified by reading | `openspec/changes/dice-roll-system/tasks.md:26` is ticked and describes the implemented scope; Manager acceptance remains separate |

Commands run from `apps/web`:

```text
npx vitest run "src/app/stories/[storyId]/dice-settings.test.ts" "src/app/stories/[storyId]/dice-settings-page.test.ts" src/lib/engine/stories.test.ts src/lib/engine/resolution-models.test.ts "src/app/stories/[storyId]/settings-actions.test.ts" --configLoader native --pool threads
npm test -- --configLoader native --pool threads
npm run typecheck
```

Literal search run from the repository root:

```text
rg -n 'single_die|dice_pool|gm_only|all_members|critical_failure|critical_success|\bnone\b|\beasy\b|\bstandard\b|\bhard\b|\bextreme\b|strength|dexterity|constitution|intelligence|wisdom|charisma|hitFace|baseDice|partialMargin|naturalCriticals|criticalSurplus|fieldKey|entityType|tiers|checks|scale|offset' -g dice-settings.tsx -g dice-settings-data.ts apps/web/src/app/stories
```

## Review
**Reviewer:** Codex Reviewer, separate from the Builder identified in the handoff.

No ranked fix-now findings or new owner-decision findings. Approval concerns this settings-page slice, not deployment or the whole dice feature.

### Answers to the review questions

1. **Additive exports.** `resolution-models.ts:20-25` exposes the existing no-resolution slug and the same schema instances used by factories. Neither parsing nor factory behavior changes. `stories.ts:20-21,454` exports the two existing audience values and uses `z.enum(DICE_HIDDEN_AUDIENCES).parse(audience)`. It still accepts only the same two strings, with a root-level Zod issue for an invalid scalar, caught by `diceServiceError` and returned as the same safe invalid message. No coercion or default was added. The exact pre-job source snapshot is not available in this working tree: these conclusions use current code, accepted service behavior and the scoped change description, rather than a historical byte comparison.

2. **Authorization and forged forms.** `settings/page.tsx:23` retains the owner/GM gate before story, model-list and dice reads. Submitted fields are exactly `resolutionModel`, `resolutionConfig` and `hiddenAudience`. Story id is bound to each action; actor id comes from `requireUser()`. Added form actor/story fields do not select the write target. Calling an action with another story id still encounters service/database authorization. A forged valid resolution update on a pinned story reaches `set_story_resolution`, which rejects a non-null universe id with DR409 (`20261123000020_dice_resolution.sql:213-214`). The UI displays the safe conflict message: “The dice request conflicts with the current state. Reload and retry.” Invalid forged configurations can be refused earlier by the registry. Pinned audience editing remains available.

3. **Off.** `dice-settings.tsx:40,49` supplies one empty-valued Off option and an empty hidden configuration field. `initialDiceForm` maps the effective no-resolution model to Off; the accepted read service maps both stored no-resolution and unset resolution to that model. The registry entry is filtered using `NO_RESOLUTION_MODEL`, without a model literal in either new file. The existing action translates empty/empty to null/null and refuses empty/nonempty.

4. **Configuration.** Model options come from the runtime registry. JSON Schema input defaults supply the preset; required object fields without defaults begin as `{}`. Server `resolveResolutionModel` validates before the settings RPC, so the empty required check object cannot be saved. The textarea is controlled and the error path does not replace its state; the safe action message is adjacent to it. The generated schema reflects structural limits, key patterns and defaults. It omits custom refinements: check count 1-32, tier ordering, and the pool threshold relative to sides. Thus it is incomplete rather than a complete validator; the adjacent text explicitly says additional cross-field rules are checked on save. The check-count refinement is also omitted despite not being cross-field. This is a guidance limitation, not permission to persist invalid data. DR409 for a live turn uses the same normal inline conflict message, without exposing database text.

5. **Audience.** Page props copy the engine-owned two-value list; the component maps that list rather than inventing values. The prospective-only note is present. Page and write paths enforce owner/GM. Existing receipts are not updated by this form.

6. **Fresh effective settings.** Both successful actions revalidate story/settings paths; both client success effects call `router.refresh()`. The page calls `getStoryDiceSettings` on each server render and passes the returned effective settings. **The key at `settings/page.tsx:33` is random, not derived from loaded settings.** It consequently remounts on every fresh render, including when an audience write was lost and the effective value equals the previous server value. That avoids retaining the optimistic submitted selection merely because stored props did not change. It also resets unsaved dice edits on unrelated page refreshes. This satisfies the Manager's narrowed effective-settings contract. It does not fix the accepted non-atomic service race: a later competing write after the fresh read can still change storage, and a failed refresh cannot establish fresh truth. Neither is claimed solved here.

7. **Constraint 1.** Independent search above returned no matches. Manual reading also found no genre/universe/media dispatch or hardcoded stat/check/tier/grade/audience values in the two new files. Presentation branches depend on metadata, selection and read-only state.

8. **Server/client boundary.** The client imports server actions through their existing action module, plus a browser-safe helper. That helper imports Zod and the pure registry, whose runtime dependency is pure dice notation; schema imports are type-only. It does not import `stories.ts`, database clients or secure random code. Actual Zod schema objects are not passed as props: model names and JSON strings are. Effective configuration contains configured binding metadata intended for these authorized owners/GMs, not credentials or roll secrets. The helper's shared placement may include pure registry code in the browser bundle, but introduces no server-only import or secret.

9. **Tests and concrete regression coverage.** See below. No mutation testing was performed because source/test writes were forbidden.

10. **Task status.** Task 3.4 is accurately ticked as implemented. All mandated review checks now pass; the earlier export failure is absent in this run. Browser verification and Manager close are still outstanding, as explicitly distinguished from implementation completion.

### Which tests catch the requested regressions

| Regression | Evidence / limit |
|---|---|
| Off renders/submits the no-resolution slug | `dice-settings.test.ts:18`, “renders a single off choice and the action field names”, checks selected empty option, empty config and absence of the slug. `settings-actions.test.ts`, “clears an empty model only with an empty config”, protects action translation. Actual browser submission is not exercised. |
| Player can load page | `dice-settings-page.test.ts:48`, “does not open the existing settings page to player”; also asserts no dice read. Spectator has the same case. |
| Pinned resolution becomes editable | `dice-settings.test.ts:34`, “keeps the model read-only when pinned and leaves audience editable”, rejects a named model control and checks configuration text. It does not explicitly assert absence of a configuration textarea, so that narrower regression could survive. |
| Prefill ignores default | `dice-settings.test.ts:41`, “derives choices, defaults and field limits from the registry”, checks every emitted property default and `chooseDiceModel` output. A broken component onChange wiring would survive these static tests. |
| Audience list diverges from engine/schema | **No end-to-end regression test.** `stories.test.ts:364` protects engine list/schema agreement, but component tests use synthetic audiences and the page test mocks both stories and DiceSettings without checking the audience prop. A hardcoded or filtered form/page list could survive. Current wiring was verified by reading. |
| Success stops refreshing/remounting | **Not covered by mounted tests.** The page test calls the server page twice with different reads and renders a mocked DiceSettings. It does not execute effects or reconcile a mounted component, so deleting the refresh effect or key could survive. Current wiring was verified by reading. |

## Failed or skipped

- No mandated check failed. The previously reported `export.test.ts:171` failure did not recur.
- One auxiliary search used a PowerShell path wildcard literally: `rg: apps/web/src/app/stories/*/settings: IO error ... (os error 123)`. Repeated successfully with the concrete parent directory and `-g page.tsx`; relevant page lines were found.
- Browser, dev server, build, database, model/network calls, mutation edits and OpenSpec CLI validation were not run, per this review's scope. No paid calls, deletes, promotion or git mutations were performed.
- Browser follow-up should verify model switching/defaults, invalid JSON/config retaining text with inline errors, repeated success/refresh with effective settings, pinned display, audience choices and keyboard access. Static rendering cannot prove those interactions.

## Questions for the owner
None newly raised. Prior services-review F2 remains the existing accepted/recorded concurrency limitation; this page implements the required fresh read rather than changing that service.

## Next
Manager: record acceptance of task 3.4 and arrange browser verification when permitted. For later test hardening, protect the page-to-form audience prop and mounted success/refresh behavior; these are explicitly unproven by the present static tests.

**Verdict: APPROVE.**
