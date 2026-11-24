# Done note: docs touch-up for usage, validator and video

**By:** Codex (Builder; model identity not exposed)  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-22-builder-docs-touchup-usage-validator-video.md`

## Result
Done: corrected the three scoped pages; independent review is pending.

## What was done
- Replaced stale failure-accounting claims and documented limits, baseline and guided pitch accounting, and the no-op guard (`docs/docs/architecture/spend-caps.md`). Evidence: `apps/web/src/lib/ai/gateway.ts:121`, `:139`, `:529`, `:562`, `:573`, `:678`, `:691`, `:702`, `:834`, `:841`, `:880`, `:947`, `:971`; `apps/web/src/lib/ai/usage.ts:19`, `:34`; `apps/web/src/lib/engine/baseline.ts:46`, `:120`, `:122`; `apps/web/src/app/stories/new/guided-actions.ts:63`, `:77`; `apps/web/src/lib/ai/null-dependencies.test.ts:6`; `apps/web/scripts/model-bakeoff.ts` (own accounting). The Worker runtime and upper-bound limitations are recorded in the accepted close and review `handoffs/2026-11-22-done-gateway-usage-on-failure-review.md`.
- Documented the independent compact validator switch, its settings and preservation, contract, call counts and open bake-off questions; updated usage claims (`docs/docs/reference/model-roles.md`). Evidence: `apps/web/src/lib/ai/roles.ts:204`, `:206`; `apps/web/src/app/stories/[storyId]/settings/page.tsx:23`; `apps/web/src/app/stories/[storyId]/model-settings.tsx:179`, `:186`; `apps/web/src/app/stories/[storyId]/settings-actions.ts:37`, `:44`, `:176`, `:308`, `:317`; `apps/web/src/lib/ai/validator-call.ts:108`, `:115`, `:150`, `:156`, `:192`; `apps/web/src/lib/engine/validator.ts:57`, `:92`, `:99`, `:113`, `:117`; `apps/web/src/lib/engine/rule-engine.ts:45`. Bake-off questions: `handoffs/2026-11-22-done-model-tiers-10-2-compact-validator-review.md`.
- Clarified that video is parked, the existing flag does not itself dispatch a job, and the retained request path and placeholder remain (`docs/docs/architecture/media-generation.md`). Evidence: `apps/web/src/lib/engine/chapter-video.ts:51`, `:91`, `:104`, `:116`, `:120`, `:132`, `:154`; `apps/web/src/inngest/functions/generate-chapter-video.ts:37`, `:47`; `apps/web/src/app/api/inngest/route.ts:15`; `apps/web/src/lib/ai/media-gateway.ts:201`, `:203`; `openspec/changes/model-tiers-and-pass-consolidation/design.md:177`; `openspec/changes/image-generation-expansion/tasks.md:8`. A source search found no production callers of the retained request function.
- Left `turn-loop.md` unchanged: its existing per-batch call counts remain valid for either validator contract (`apps/web/src/lib/engine/validator.ts:99`, `:113`; `apps/web/src/lib/ai/validator-call.ts:192`). Pre-existing working-tree changes to that page were not part of this job.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Stale claims and two-switch wording | pass | Scoped search found no matching stale wording; passages corrected as above. |
| Corrected statements checked against code | pass | Locations listed above. |
| Remaining usage limits stated | pass | `docs/docs/architecture/spend-caps.md` covers missing cost, best-effort writes, timeout, upper bound and top-level usage. |
| Docs build | pass | Exit 0: `[SUCCESS] Generated static files in "build".` / `[INFO] Use \`npm run serve\` command to test your build locally.` |

## Failed or skipped
Two exploratory `rg` commands used Windows-incompatible wildcard paths and returned path errors; subsequent targeted searches supplied the evidence above. No web build, database command, network or model call, branch or commit was run, as required. The template's project-log append was skipped because the handoff limits writes to the listed pages and this done note. Independent review was not performed by the author.

## Questions for the owner
- Missing provider-cost policy and whether to enable compact validation remain existing owner decisions after the bake-off; no new decision is needed for this documentation change.

## Review
**Reviewer:** pending (a different agent than the author)

## Next
Manager: hand off independent review of the documentation and evidence.

## Round 2

- `docs/docs/architecture/spend-caps.md`: "For embedding and narration failures and structured-call provider failures, `recordFailedUsage` cannot replace the call's error: it waits at most two seconds, then the write continues independently. Structured answers that fail parsing or validation, and image and video failures, await the recorder directly; a stalled recorder delays the error and a throwing recorder can replace it." Checked `apps/web/src/lib/ai/gateway.ts:139`, `:573`, `:589`, `:594`, `:702`, `:834`, `:947`, `:971`, and `apps/web/src/lib/ai/media-gateway.ts:143`, `:239`.
- `docs/docs/architecture/media-generation.md`: "It resolves the model from the role via `resolveModel` and attempts to record usage for every submitted request, including failures. Recording is best effort: insert errors are logged, not raised. A request refused by the budget or model check before submission has no recording attempt. See [Spend caps](/architecture/spend-caps) for the limits." Checked `apps/web/src/lib/ai/media-gateway.ts:99`, `:101`, `:109`, `:143`, `:152`, `:199`, `:201`, `:211`, `:239`, `:247`, and `apps/web/src/lib/ai/usage.ts:19`, `:22`, `:34`.
- Docs build with `NO_UPDATE_NOTIFIER=1`: exit 0. Last lines: `[SUCCESS] Generated static files in "build".` and `[INFO] Use \`npm run serve\` command to test your build locally.`
- Two edit attempts failed before the final correction: an exact-text assertion failed because of shell encoding, and a subsequent attempt used a path relative to the wrong directory. Both were corrected; the build above ran after both passages were updated. Independent review remains pending.
