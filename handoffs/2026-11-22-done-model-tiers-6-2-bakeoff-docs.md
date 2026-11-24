# Done note: model tiers 6.2 bake-off docs

**By:** Codex, Builder  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-model-tiers-6-2-bakeoff-docs.md`

## Result
Done; documentation and task tick are ready for independent review.

## What was done
- Added the bake-off operator page and sidebar entry (`docs/docs/architecture/model-bakeoff.md`, `docs/sidebars.ts`). Sources by section: inputs and estimates, commands and outputs: `apps/web/scripts/model-bakeoff.ts`, `apps/web/scripts/bakeoff/README.md`, `apps/web/scripts/bakeoff/fixtures/`, `apps/web/scripts/bakeoff/prices.snapshot.json`, and the 2026-11-22 bake-off Manager close in `handoffs/history/done-notes-log.md`.
- Added moderation recovery and scheduler guidance to `docs/docs/architecture/validation-gatekeeping.md`, alongside its existing saved-ruling and batch sections. This page already holds the related Gatekeeper material. Sources: `apps/web/src/lib/engine/turns.ts`, `apps/web/src/lib/moderation/moderate.ts`, `apps/web/src/lib/engine/gatekeeper.ts`, migrations `20261123000010` through `20261123000013`, `apps/web/src/app/api/worker/`, `apps/web/src/lib/worker/auth.ts`, `.github/workflows/workers.yml`, `apps/web/vercel.json`, and the group 7 and 8 Manager close entries and binding design amendments.
- Corrected the image prompt role to `summarizer` and documented the existing privacy projection and payer (`docs/docs/architecture/media-generation.md`); sources: `apps/web/src/lib/engine/image-prompts.ts`, `apps/web/src/lib/engine/image-context.ts`, and the image group 1 Manager close.
- Checked task 6.2 in `openspec/changes/model-tiers-and-pass-consolidation/tasks.md`.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Docs build from `docs` | pass | Exit 0: `[SUCCESS] Generated static files in "build".` Docusaurus also printed `@docusaurus/core update check failed` because its local update config store was inaccessible. |
| Internal links and braces | pass | The added internal link targets the new `model-bakeoff.md` page; no braces appear in the added prose. Existing page links were checked by the Docusaurus build with broken links set to throw. |
| Source provenance | pass | Sources are listed by section above; no paid run or provider call was made. |

## Failed or skipped
An accidental `npm run build` from the project root failed with `ENOENT: Could not read package.json` before the successful build from `docs`. The build printed an update-check failure as noted above. The bake-off itself and database checks were not run, as directed. Not every listed supporting file was read in full; the relevant code, README, amendments and close entries were used for the documented claims. Independent review is pending.

## Questions for the owner
- The parallel bake-off change is in progress: the current planner marks role-ineligible models skipped using `ExperimentalModelRoleError`. Should the documentation be updated after that builder's refusal-reporting change lands and is reviewed?

## Review
**Reviewer:** Pending independent reviewer.

## Next
Manager: hand off independent review and reconcile the bake-off refusal description with the parallel change.


## Round 2 ? 2026-11-22

Result: done; four review findings and the current role-refusal description corrected, pending independent re-review.

- F1: documented live price and per-attempt bound checks, repeated reservations, uncertain billing and routing/transport stops, artifact inspection and the limits of a local ceiling in `docs/docs/architecture/model-bakeoff.md`. Checked against `apps/web/scripts/model-bakeoff.ts:187-212,267-315` and `apps/web/scripts/model-bakeoff.test.ts:361`.
- F2: qualified the five-action example as logical rulings and per-action initial calls, distinguished retries and linked saved and batch behavior in `docs/docs/architecture/validation-gatekeeping.md`. Checked against `apps/web/src/lib/engine/turns.ts:1191-1208` and `apps/web/src/lib/engine/gatekeeper.ts:195-201,243-247`.
- F3: named the three worker endpoints, GET/POST methods, scheduler methods and configuration files on the same page. Checked against `.github/workflows/workers.yml:24-62`, `apps/web/vercel.json:3-6`, and the three `apps/web/src/app/api/worker/` route files.
- F4: corrected the prompt payload to cleaned names and types and changed the diagram to the summarizer role in `docs/docs/architecture/media-generation.md`. Checked against `apps/web/src/lib/engine/image-context.ts:25-45` and `apps/web/src/lib/engine/image-prompts.ts:196-206`.
- Clarified that a role-refused candidate is recorded as skipped with a safe reason before any attempt, incurs no request or spend, and does not stop other candidates. Checked against `apps/web/scripts/model-bakeoff.ts:208-214,251-253` and `apps/web/scripts/model-bakeoff.test.ts:138`. This resolves the Round 1 question about the current code; no owner decision is needed for the correction.

**Check:** `npm run build` from `docs` exited 0: `[SUCCESS] Generated static files in "build".` Docusaurus also printed `@docusaurus/core update check failed` because its local update config store was inaccessible. No provider, paid, or database calls were run.

**Review:** Independent re-review pending.
