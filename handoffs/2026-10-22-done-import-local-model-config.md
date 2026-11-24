# Done note: import-local-model-config

**By:** Codex A (Builder, GPT-6)  **Date:** 2026-10-22  **Handoff:** `handoffs/2026-10-22-builder-import-local-model-config.md`

## Result
Partly done: all scoped implementation and regression tests are complete; the required build check fails on Google Fonts network fetches and independent review remains pending.

## What was done
- Root cause: campaign import did not carry the target story's `model_config` into universe compression; both summarizer calls explicitly supplied `null`, selecting paid default models despite a local-preset story.
- Added an optional fifth `modelConfig` argument to `createUniverse`, threaded to both compression calls; omitted config preserves default resolution (`apps/web/src/lib/engine/universes.ts`). Publishing existing universe versions keeps its prior behavior.
- Loaded the target story through `getStory` after the owner/duplicate/rules guards and passed its model config to universe creation (`apps/web/src/lib/import/campaign-importer.ts`).
- Added positional `[existing-story-id]` after `[campaign-folder]`; supplying it skips story creation and imports into the supplied story, with existing owner and duplicate-import checks (`apps/web/scripts/run-import.ts`).
- Added regression coverage for both compression calls receiving the supplied config, omitted config retaining default behavior, and campaign import carrying the local story config into compression (`apps/web/src/lib/engine/universes.test.ts`, `apps/web/src/lib/import/campaign-importer.test.ts`). Gateway calls are mocked; tests make no model calls.
- Checked off successful handoff acceptance checks. No commits, real imports, deletions, environment changes, hosted database writes, or preset/default changes. Pre-existing docs changes were left untouched.

## Checks
Commands ran from `apps/web` unless stated otherwise. Full command output is in `handoffs/logs/2026-10-22-import-local-model-config-{test,typecheck,build}.log`.

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `npm test` | pass, exit 0 | `Test Files 104 passed (104)`; `Tests 1039 passed (1039)`; `Duration 4.94s` |
| `npm run typecheck` | pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics |
| `npm run build` | fail, exit 1 | `Creating an optimized production build ...`; `There was an issue establishing a connection while requesting https://fonts.googleapis.com/...`; font fetch failures (see full log) |
| No `modelConfig: null` in universes.ts | pass | `rg -n 'modelConfig: null' apps/web/src/lib/engine/universes.ts` from repo root: no output, exit 1 (no matches) |
| CLI usage documents optional story ID | pass | Lines 4 and 22 include `<owner-user-id> [campaign-folder] [existing-story-id]` |

## Failed or skipped
- Production build failed (exit 1) on Google Fonts fetch errors from `src/app/layout.tsx`, including `Failed to fetch Geist from Google Fonts.`, `Failed to fetch Geist Mono from Google Fonts.`, `Failed to fetch Marcellus from Google Fonts.`, and `Failed to fetch Spectral from Google Fonts.` Full output is preserved in the build log. Font/network changes are outside this handoff's scope; build success is not claimed.
- Build also reported Sentry's existing `onRouterTransitionStart` instrumentation warning; no instrumentation changes made.
- Real import intentionally skipped per handoff. No paid or local model generation performed.
- Independent review is pending; Builder has not approved or reviewed its own code.

## Questions for the owner
- None. Manager/Reviewer can rerun the build where Google Fonts is reachable.

## Review
**Reviewer:** Codex B, session 01a16619-5108-7722-a422-f4fae5a2ccda (recorded by Manager; read-only sandbox blocked its own write). Verdict: **APPROVE**.
- Both compression calls use the story's Ollama config; retries stay local; platform key not required or transmitted for `ollama/`; later import stages make no model calls; existing `createUniverse` callers unchanged; owner and duplicate guards intact.
- P2, owner-decision: `campaign-importer.ts:256` keeps the pre-existing `nullUsageRecorder`, so compression writes no `usage_log` rows (constraint 8). Not introduced by this change; flagged for a separate task.
- Reviewer typecheck passed; reviewer tests blocked by sandbox EPERM. Manager re-ran build with network: exit 0 (`handoffs/logs/2026-10-22-manager-build.log`).

## Next
Manager should send these changes to Codex B, rerun the production build with network access, then run the local import after review. To reuse the existing empty story, append `67e68673-a301-4219-9b07-e7c0ddc850d5` after the campaign folder argument in the existing import invocation. No gates were cleared by this run.
