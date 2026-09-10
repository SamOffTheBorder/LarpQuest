## Why

`arc-plan-structure-and-ai-drafting` routed the "Draft with AI" / "Edit with AI" arc-plan calls through the `researcher` role. On the live NarutoLarp story `researcher` resolves to the local strict-schema model (`dolphin3-abliterated:8b` via Ollama), and a full arc-plan generation times out after 180 s on that box. `researcher` also serves the World Advisor and (in the local presets) sits with the strict-schema roles, so the only way to move arc planning to a faster hosted model today is to drag the World Advisor with it. Arc planning is a low-frequency, GM-only authoring action that wants a capable hosted model by default; it should be its own role.

## What Changes

- **New model role `arc_planner`** in the role table, in `CONFIGURABLE_TEXT_ROLES` (a GM can pick its model per story from Model Settings, like the other text roles).
- **Hosted default.** `DEFAULT_MODELS.arc_planner` and `fastDefaultModelConfig().arc_planner` both point at a hosted model (a mid-tier structured-output model), so out of the box arc drafting does not depend on Ollama.
- **Local preset routes it hosted too.** `LOCAL_MODEL_PRESET.arc_planner` is set to the same hosted model (not `dolphin3`), with a comment that arc planning is a heavy one-shot JSON generation the 8B local model cannot do inside the timeout. A GM who wants it fully local can still override it.
- **The arc-plan calls switch role.** `draftArcPlan` / `reviseArcPlan` in `world-authoring.ts` declare `role: 'arc_planner'` instead of `'researcher'`. No other behavior changes — still Zod-validated against `arcPlanSchema`, one retry, `usage_log` per attempt, GM-only.
- A `LOCAL_ROLE_IDENTITIES.arc_planner` entry and a `ROLE_LABELS.arc_planner` UI label.
- Tests updated: `roles.test.ts` (the new role resolves, defaults are hosted, `CONFIGURABLE_TEXT_ROLES` iteration still passes), `world-authoring.test.ts` (asserts the call now uses `arc_planner`).

Non-goals: no change to what arc planning does, its schema, its preview-then-confirm flow, or any other role's model. No data migration — existing `model_config` rows simply gain the ability to carry an `arc_planner` key.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `ai-gateway`: the defined role table gains `arc_planner` (a configurable text role with a documented hosted default).
- `world-authoring`: the AI arc-plan draft/revise calls declare the `arc_planner` role rather than `researcher`.

## Impact

- **`apps/web/src/lib/ai/roles.ts`:** add `arc_planner` to `MODEL_ROLES`, `CONFIGURABLE_TEXT_ROLES`, `DEFAULT_MODELS`, `fastDefaultModelConfig()`, `LOCAL_MODEL_PRESET`, `LOCAL_ROLE_IDENTITIES`. `modelConfigSchema` picks it up automatically (it is built from `MODEL_ROLES`).
- **`apps/web/src/lib/engine/world-authoring.ts`:** `role: 'researcher'` → `role: 'arc_planner'` in `runArcPlannerCall`; the `contextualizeSystemPrompt`/identity comment updated.
- **`apps/web/src/app/stories/[storyId]/model-settings.tsx`:** `ROLE_LABELS` gains `arc_planner: 'Arc planner'`.
- **`apps/web/src/lib/ai/roles.test.ts`, `world-authoring.test.ts`:** updated assertions.
- **Docs:** `docs/docs/architecture/schema-system.md` (arc-plan AI note: role `arc_planner`, hosted by default), `local-deployment.md` (why `arc_planner` stays hosted in the local preset), the role list in `ai-gateway` docs if one is enumerated.
- **Live NarutoLarp story:** its `model_config` currently has no `arc_planner` key, so it will use the new hosted default immediately — the timeout is fixed without a manual settings change. A GM can still point it elsewhere.
- **Ordering:** stacks on `arc-plan-structure-and-ai-drafting` (that change added the calls this one re-roles). Apply and archive after it.
