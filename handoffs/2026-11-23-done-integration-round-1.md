# Done: integration round 1 (2026-11-23)

## 1. Test failures (10 in 3 files)

| Test | Cause | Test or behaviour at fault |
|---|---|---|
| `stories.test.ts` legacy preset snapshot (local=false/true) and guided local/hosted (4 tests) | `MODEL_ROLES` gained `voice_caster` at the end. `fastDefaultModelConfig()` and `LOCAL_MODEL_PRESET` (built from `CONFIGURABLE_TEXT_ROLES`) both set it to the qwen3 text model, so the resolved list is one longer | Test (stale expectation). Intended per design.md D3 (bookkeeper tier, resolves like every role). Appended the qwen3 model and `false` fallback flag (lines 168-170) |
| `premise.test.ts` legacy preset (local=false/true) (2 tests) | Same | Test. Appended qwen3 model and fallback flag (lines 233-234, 238) |
| `settings-actions.test.ts` all-free, local, reset (3 tests) | Saved profile now carries `voice_caster` (all-free: `openrouter/free`; local and reset: qwen3) because those profiles derive from `CONFIGURABLE_TEXT_ROLES` / `fastDefaultModelConfig()` | Test. Added `voice_caster` to the `allFree`, `local`, `fast` expectations (lines 157-159) |
| `settings-actions.test.ts` fast-free (1 test, line 175) | Saved config equals the expected one (no `voice_caster`), but the role then resolves to `LEGACY_DEFAULT_MODELS.voice_caster`, `anthropic/claude-haiku-4.5`, which is paid | **BEHAVIOUR. Left failing on purpose.** |

### Open behaviour problem (needs a decision)
`buildFastFreeModelConfig()` in `apps/web/src/lib/ai/performance-profiles.ts` does not set `voice_caster`. Applying the "fast-free" profile replaces the whole config, so `voice_caster` falls through to the paid legacy default (Haiku 4.5) instead of the free/local bookkeeping model. Its sibling bookkeeper roles (`extractor`, `summarizer`) get `bookkeeping`. A "free" profile should not silently spend credits.

Suggested fix (file is outside my scope): add `voice_caster: bookkeeping,` next to `summarizer`, and add `voice_caster: 'openrouter/free'` to the `fastFree` expectation at `settings-actions.test.ts:156`. `describeFastFreeModelConfig` can stay as is. The test needs no change to `defaults` (and I did not add a `voice_caster` entry there, so it would not bless the paid fallback).

## 2. Picker wording
`apps/web/src/app/stories/[storyId]/role-model-picker.tsx`:
- Added `inheritsFromTier` (before `preview`): true when the field is a role listed in `MODEL_TIER_ROLES` and not a `tier.*` field.
- The default option reads "Tier default" when `inheritsFromTier`, otherwise "Project default" (tier pickers, creation `model.*` fields, and roles outside a tier such as `premise` pickers/embedder).
- The hint reads "(inherited from tier default, else project default)" for tier roles, else "(inherited from project default)". The picker does not know whether the tier is actually set, hence "else project default".

## 3. Stale links
- `chapter-import-actions.ts`: redirect is now `/stories/{id}/chapters#chapter-N`. Also added `revalidatePath('/stories/{id}/chapters')` so the new page is fresh (small addition beyond the ask; remove if unwanted).
- `src/lib/search/text.ts` `chapterSearchHref`: now `/stories/{id}/chapters?q=...#chapter-N`. Confirmed in `chapters/page.tsx`: it reads `searchParams.q` and anchors are `chapter-${turnNumber}`.
- `src/lib/search/text.test.ts:26` updated to `/stories/s/chapters#chapter-0`. `chapter-import-actions` has no test.

## Checks (from apps/web)
`npx vitest run` tail:
```
 Test Files  1 failed | 190 passed (191)
      Tests  1 failed | 2464 passed (2465)
```
Only failure: `settings-actions.test.ts > tier settings > replaces every prior config with the HEAD fast-free profile` (the behaviour problem above).

`npm run typecheck` tail: `> tsc --noEmit` with no errors printed (clean).

## Left failing
1 test (fast-free), pending the `performance-profiles.ts` fix.
