# Review: UI redesign step 5 (model picker and model settings)

Reviewer: Claude Opus (subagent). Author: Claude Sonnet. Brief: `handoffs/2026-11-23-builder-ui-redesign-model-picker.md`. Builder done note: `handoffs/2026-11-23-done-ui-redesign-model-picker.md`. Read-only review; nothing was fixed.

## Verdict: REQUEST CHANGES

One fix-now blocker: `model-settings.tsx:27` no longer typechecks now that `voice_caster` is in `CONFIGURABLE_TEXT_ROLES`, so `next build` would fail. Everything else meets the brief or is minor.

## Findings (ranked)

1. **fix-now: `apps/web/src/app/stories/[storyId]/model-settings.tsx:27`.** `ROLE_LABELS` is typed `Record<(typeof CONFIGURABLE_TEXT_ROLES)[number], string>`, a full record. Another track added `voice_caster` to `CONFIGURABLE_TEXT_ROLES` in roles.ts at 20:54, after the builder finished at 20:53. The result is `TS2741 Property 'voice_caster' is missing`. At runtime it renders fine, because the label falls back with `?? r`, but typecheck and build fail. The builder's done note says "no errors in my files", which was true when written, and says a role unknown to the tier table "simply is not listed and nothing breaks". That holds at runtime but not at the type level. Fix either way: type the map as `Partial<Record<...>>`, or add a `voice_caster` label.
2. **fix-now (minor) or owner-decision: `role-model-picker.tsx:161` against `openspec/changes/ui-redesign/specs/ui-redesign/spec.md:53-59` (scenario "Inherited role").** The spec says an inherited role shows "Tier default". The picker shows "Resolves to: ... (inherited from tier or project default)", and the select option still reads "Project default" (line 87). The meaning is close, but the wording differs from the spec and the done note does not mention it. Either change the wording or amend the spec.
3. **owner-decision (low): `apps/web/src/lib/ai/model-cost-kind.ts`, the `ollama/` branch.** Every `ollama/` id is tagged local with no charge. An Ollama cloud-hosted model (a `:cloud`-style tag) routed through the local server may count against a paid Ollama plan. Nothing paid by OpenRouter is ever mislabelled.
4. **owner-decision (low): `model-cost-kind.ts`, the free test.** A custom paid slug with `:free` appended by hand is tagged free. OpenRouter then serves the free variant or rejects the id, so you cannot be billed under a free label. A catalog cached for an hour could also briefly tag a model that has just stopped being free as free. A failed fetch gives an empty list, so models show as paid, which is the safe direction. Acceptable as is. Recorded for completeness.
5. **note (latent): `model-settings.tsx:186-213` against `settings-actions.ts`.** The pickers render from `MODEL_TIER_ROLES`, while the action saves from `[...CONFIGURABLE_TEXT_ROLES, 'premise', 'illustrator']`. Today every rendered role is in the saved list. But a future role added to a tier and not to the action list would render a picker whose value is silently dropped. This was not introduced by this job, but the redesign makes the coupling more visible. A test asserting that the rendered roles are a subset of the saved roles would close the gap.
6. **note: no component test for the picker.** Only the helper is tested, and save has not been click-tested in a browser. The builder flagged both. A one-time manual save test is still recommended before closing.

## Acceptance checks

1. **Saving unchanged: PASS (by inspection).** Every control keeps its name, and each one traces to the action:
   - role hidden inputs `name={role}` (role-model-picker.tsx:76) for all 14 roles in `MODEL_TIER_ROLES`;
   - `tier.${tier}` (via `TierModelPicker`);
   - `clearTierOverrides` (submit button, value = tier);
   - `gatekeeperPass` (only `batch` is kept);
   - `validatorPass` (only `compact` is kept);
   - the presets `profile=fast-free` and the Claude preset's `model`/`effort`.

   `settings-actions.ts` and `role-model-value.ts` are untouched, and so are compose, parse and the `onValueChange` calls. Pickers moved out of a `<details>` element still submit. The suite failures below come from roles.ts (another track), not from this job.
2. **Cost kind: PASS.** The rules:
   - `claude-code/` is subscription and `ollama/` is local;
   - a namespaced slug is free only with `:free`, as `openrouter/free`, or when it is in the live zero-priced catalog;
   - any other namespaced slug is paid;
   - an id with no namespace, or empty, is unknown and never free.

   Prefixes come from roles.ts constants, and there are no per-model branches. No normal path labels an OpenRouter-billed model free. See findings 3 and 4 for the edge cases.
3. **Effective model matches the engine: PASS.** `model-settings.tsx` passes `resolveInheritedModel(r, { ...modelConfig, [r]: undefined, tiers })`. That calls `previewModel`, which calls `resolveModelChoice`, the same resolver the engine's `resolveModel` uses. It is not re-implemented, so it cannot drift. The tier picker uses `previewModel` too. Display trims the id and the engine does not, but the action trims on save, so they agree.
4. **Rule 6: PASS.** The new code has no hardcoded model strings. The model choices come from the live catalog, `RECOMMENDED_FREE_MODEL`, `CLAUDE_CODE_MODELS` and the Ollama list. The help text at model-settings.tsx:234 has example copy (`anthropic/claude-sonnet-4.5`), but it was already there and is not a call site.
5. **Unknown role (voice_caster): PARTIAL.** Rendering and saving are fine: labels fall back, and roles come from the tier table. Typecheck breaks (finding 1).
6. **Scope: PASS.** Only the builder's files and the tasks 5.1/5.2 ticks changed. No `components/ui` file was created. `package.json` (2026-11-22 09:06) and `package-lock.json` (2026-11-22 06:24) predate the job. Caveat: the working tree has a lot of uncommitted work from other tracks, so the diff alone cannot isolate this job. The judgement uses file contents and modification times.
7. **Client/server boundary: PASS.** `role-model-picker.tsx` is `'use client'`. Its import from `openrouter-models.ts`, which is `import 'server-only'`, is `import type { FreeModel }` and is erased at build time. `model-cost-kind.ts` imports only roles.ts constants (roles.ts imports only zod). The catalog is fetched on the server by `listFreeModels()` and passed down as props, so no key reaches the client.

## Check output (from apps/web, real)

### Vitest, run 1
`npx vitest run src/lib/ai/model-cost-kind.test.ts "src/app/stories/[storyId]/settings-actions.test.ts"`
```
 Test Files  1 failed | 1 passed (2)
      Tests  4 failed | 55 passed (59)
```
- `model-cost-kind.test.ts`: all 7 passed.
- `settings-actions.test.ts`: 4 failed at line 173, `expect(state.saved).toEqual(expected)`. The received config contains an extra `"voice_caster": "ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M"`. The cause is the other track's `voice_caster` addition to roles.ts (default/preset now includes it), not this job.

### Vitest, run 2 (moments later, same command)
```
Transform failed ... PARSE_ERROR Expected `,` or `}` but found `Identifier`
  at src/lib/ai/roles.ts:599:25
 Test Files  2 failed (2)
```
Both suites failed to load because another builder was editing roles.ts at the time (inside `LOCAL_ROLE_IDENTITIES`, line 567). This is not attributable to this job.

### `npm run typecheck`: exit 1
In this job's files:
```
src/app/stories/[storyId]/model-settings.tsx(27,7): error TS2741: Property 'voice_caster' is missing in type ... (ROLE_LABELS)
```
In other builders' files (listed separately, not this job):
```
src/app/stories/new/premise-model-grid.tsx(160,7): error TS2741: Property 'voice_caster' is missing ...
src/lib/ai/roles.ts(567,7): error TS2741: Property 'voice_caster' is missing ...
```
The story-sections errors in the builder's done note did not appear in this run.

## Recommended next step
Fix finding 1 in a small follow-up (a one-line type change or a label), decide on finding 2's wording, then re-run both checks once roles.ts has settled and click-test save once.
