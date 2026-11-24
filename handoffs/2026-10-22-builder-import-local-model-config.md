# Handoff: campaign import uses the story's model config for universe compression

**From:** Manager  **To:** Builder (Codex A)  **Date:** 2026-10-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** import-local-model-config

## Goal
The owner wants NarutoLarp imported into the local StoryForge with no paid model calls. Right now `scripts/run-import.ts` creates a story with `useLocalModelPreset: true`, but `importCampaign` -> `createUniverse` -> `compressCanonBible` calls `callStructured` with `modelConfig: null`. That falls back to `DEFAULT_MODELS` (OpenRouter, paid), so the import failed with `ProviderCreditError`. Done means the import's canon-bible compression resolves its models from the target story's `model_config`, so a local-preset story makes only `ollama/` calls.

## Read first
- `CLAUDE.md` (constraint 6: every model call resolves its model from `stories.model_config`)
- `apps/web/src/lib/engine/universes.ts` (`compressCanonBible`, `createUniverse`, about lines 120-260)
- `apps/web/src/lib/import/campaign-importer.ts` (the `createUniverse` call, about line 247)
- `apps/web/src/lib/ai/roles.ts` and `apps/web/src/lib/ai/gateway.ts` (how `modelConfig` and the `ollama/` prefix resolve, and how `apiKey` is used for ollama models)
- `apps/web/src/lib/engine/stories.ts` (how to read a story's `model_config`)
- `apps/web/scripts/run-import.ts`
- `apps/web/src/lib/engine/universes.test.ts`, `apps/web/src/lib/import/campaign-importer.test.ts`

## Scope
- **Do:**
  1. Add an optional `modelConfig` parameter to `createUniverse` (an options object is fine) and thread it into both `compressCanonBible` `callStructured` calls instead of `null`. Existing callers (`research/publish.ts`, tests) keep their current behavior when it is omitted.
  2. In `importCampaign`, load the target story's `model_config` and pass it to `createUniverse`.
  3. In `scripts/run-import.ts`, accept an optional existing story id (for example a third argument or a `--story <id>` flag). When it is given, skip `createStory` and import into that story. An empty story `67e68673-a301-4219-9b07-e7c0ddc850d5` was already created by the failed run and should be reused.
  4. Add or adjust unit tests: `createUniverse` passes a supplied `modelConfig` through to the summarizer calls; `importCampaign` passes the story's config.
- **Do not touch:** the hosted Supabase project, `.env.local`, migrations, `DEFAULT_MODELS`, or `LOCAL_MODEL_PRESET`. Do not run the real import; the Manager runs it after review.
- **Work in:** the current working tree on branch `docs/interview-showcase`. Do not commit.

## Decisions already made (do not reopen)
- Owner chose (2026-10-22) "pass the story's local preset" over skipping compression or paying for OpenRouter.

## Acceptance checks
- [x] From `apps/web`: `npm test` passes (exit 0)
- [x] `npm run typecheck` passes (exit 0)
- [ ] `npm run build` passes (exit 0)
- [x] `grep -n "modelConfig: null" src/lib/engine/universes.ts` returns nothing, or only lines on a path where no config was supplied
- [x] `run-import.ts` usage line documents the optional story id

## Self-check before handing back (Builder)
Paste the real exit codes and summary lines of the three checks in the done note. Write long output to `handoffs/logs/`.

## Return format
Write `handoffs/2026-10-22-done-import-local-model-config.md` (template: `~/.agents/templates/done-note.md`) listing the files changed and check output.

## If blocked
Stop and write the question in the done note.

## Gate
None. Codex B reviews before the Manager runs the import.
