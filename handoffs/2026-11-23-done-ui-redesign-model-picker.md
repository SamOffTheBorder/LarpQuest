# Done: UI redesign step 5 (model picker and model settings)

Builder: Claude Sonnet. Tasks 5.1 and 5.2 ticked in `openspec/changes/ui-redesign/tasks.md`. Needs review by a different model (REVIEW GATE).

## What was done
- New `apps/web/src/lib/ai/model-cost-kind.ts`: `modelCostKind(model, freeModelIds?)` returns route, route label, cost kind (free, paid, subscription, local, unknown), tag and detail. Prefixes come from `CLAUDE_CODE_PREFIX` and `OLLAMA_PREFIX` in roles.ts, with no per-model branches. Free means: slug ending `:free`, the `openrouter/free` router, or an id in the live free catalog. A slug with a namespace and no free signal is paid. An id with no namespace, or empty, is `unknown` and never free.
- `role-model-picker.tsx`: the old "Using:" line is replaced by "Using / Resolves to: <model> via <route> [cost tag] (inherited...)". The tag is colour coded: free is green, paid amber, subscription blue, local violet, unknown grey. Uncensored and recommended-router hints are kept as a separate line. The select, hidden input, effort, custom id and value composing are untouched.
- `model-settings.tsx`: "Quick presets" with one explanatory line per preset. The tier pickers are now sections, each with its tier picker and its roles' pickers visible (no `<details>`). The gatekeeper and validator pass options sit in a visible "Pass options" block. Form field names (`tier.*`, role names, `clearTierOverrides`, `gatekeeperPass`, `validatorPass`) are unchanged.
- Roles come from `MODEL_TIER_ROLES`, so a role missing from it (for example the new `voice_caster`) is simply not listed and nothing breaks; labels fall back to the role id.
- No tooltip component was needed (tags use `title`); no `components/ui` files created. `package.json` untouched.

## Checks (from apps/web)
`npx vitest run src/lib/ai/model-cost-kind.test.ts "src/app/stories/[storyId]/settings-actions.test.ts"`:
```
 Test Files  2 passed (2)
      Tests  59 passed (59)
```
Cost-kind tests cover paid, `:free`, free router, live-catalog free id, Claude subscription, Ollama, and unknown prefix/empty/`weird:free` (all not free).

`npm run typecheck`: fails only outside my scope, in another track's files:
```
src/lib/story-sections.test.ts(47,54) ... (48,63) (52,63) (53,66) (54,64) (73,35) (74,35): TS2345 StorySection | undefined
src/lib/story-sections.ts(54,3): TS2322 string | undefined not assignable to string | null
```
No errors in my files. Not fixed.

## Saving behaves as before
Not run in a browser. Confirmed by inspection: `settings-actions.ts` and `role-model-value.ts` untouched; every form control keeps its `name`, the same hidden input per picker, and the same `onValueChange` state updates; `settings-actions.test.ts` is green. Moving role pickers out of a closed `<details>` does not change submission (closed details still submit). A reviewer should click-test save once.

## Free-model answer
The picker offers: the `openrouter/free` router (`RECOMMENDED_FREE_MODEL` in roles.ts, the default label "Recommended free OpenRouter router") plus the live list from `listFreeModels()` in `src/lib/ai/openrouter-models.ts`. That fetches `https://openrouter.ai/api/v1/models`, keeps entries priced "0" for both prompt and completion with text in/out, caches one hour, and returns an empty list on any failure (nothing unverified is shown). Which specific models appear today depends on that live catalog; I did not call it. These are shown under "Free OpenRouter models" and now carry a green "free model" tag. Caveat: a free id not ending `:free` is tagged free only when it is in that fetched list; custom typed ids without `:free` show paid.

## Design notes / not done
- Design said grouping "by route" in the select: it already groups by Claude, Local, Free; paid models only come via custom id, so there is no paid group.
- Combobox (D6) not built; native select kept per design.
- `settings-actions.ts`: no change needed.
- `TierModelPicker` (tier-model-picker.tsx, not in my list) is unchanged and inherits the new display through RoleModelPicker.
- No component test for the picker UI (no jsdom setup checked); only the helper is tested.

## Open questions
- Should a custom typed id with a free router id but no `:free` be treated as free? Currently no.
