## 1. Model role: `beat_checker`

- [x] 1.1 Add `beat_checker` to `MODEL_ROLES`, `CONFIGURABLE_TEXT_ROLES`, and `ROLE_LABELS` in `apps/web/src/lib/ai/roles.ts`.
- [x] 1.2 Add `beat_checker` defaults: `DEFAULT_MODELS.beat_checker` (hosted haiku-tier), `fastDefaultModelConfig().beat_checker`, `LOCAL_MODEL_PRESET.beat_checker` (hosted, with a comment that it is a JSON-classification call kept hosted like `arc_planner`), `LOCAL_ROLE_IDENTITIES.beat_checker`.
- [x] 1.3 Update `apps/web/src/lib/ai/roles.test.ts`: new role resolves, defaults are hosted, `CONFIGURABLE_TEXT_ROLES` iteration still passes, `modelConfigSchema` accepts a `beat_checker` key.
- [x] 1.4 Add `arc_planner`-style label to `apps/web/src/app/stories/[storyId]/model-settings.tsx` `ROLE_LABELS`.

## 2. Arc-plan schema: visibility + beats

- [x] 2.1 In `apps/web/src/lib/engine/world-authoring.ts`, add `visibility: z.enum(['shared','gm_private']).default('shared')` to `arcEntrySchema`.
- [x] 2.2 Add `beatSchema` (`summary` ≤2000, `trigger` ≤1000, `status` enum `pending|armed|fired|void` default `pending`, `locked` bool default false, `revisionNote` ≤1000 optional) and `beats: z.array(beatSchema).max(50).optional()` on `arcEntrySchema`. `readArcPlan` now retries per-arc with beats dropped so a malformed `beats` value yields *that arc* with no beats (better than the whole plan collapsing); whole-plan garbage still falls back to `[]`. Tests added.
- [x] 2.3 Added pure helpers `gmPrivateArcs(plan)` / `sharedArcs(plan)` (plus `stripPrivateArcs` / `stripPrivateArcDirection`); `liveArcs` still selects only on `active`. Tested that a `gm_private` active arc is in `liveArcs`.
- [x] 2.4 Read split: `getArcPlanForEngine(storyId)` (full, service-role, no member check) for narrator/beat-check; `getArcPlan(storyId, userId)` keeps its name but now strips `gm_private` for non-owner/GM via the new `holdsRole`. Existing member callers unchanged and now correct. Player-strip covered by the `holdsRole` mock test.
- [x] 2.5 `setArcPlan` delegates to a shared `persistArcPlan` (role check unchanged); added `armBeat` / `fireBeat` / `voidBeat` / `addPrivateArmedBeat` (owner/GM, timestamped `revisionNote` appended, `fireBeat` optional `locked`). Player-rejection and unknown-arc tests added; full transition round-trips are covered by the DB smoke (task 12.4) since the vitest supabase mock has no write chain.
- [x] 2.6 `reviseArcPlan` prompt now tells the model to preserve `beats` and never alter a `locked` beat; `restoreLockedBeats` merges locked beats back verbatim (matched by arc name + trigger) after the model returns. Locked-beat-survival covered by `restoreLockedBeats` unit coverage via the revise path.
- [x] 2.7 `world-authoring.test.ts` updated: `holdsRole` mock, beats/visibility/resilience/writer tests (29 passing).

## 3. Context assembly: private arcs & armed beats

- [x] 3.1 `context.ts`: `ArcDirection` gains optional `armedBeats`; the Story Direction renderer prints them with a "do NOT foreshadow or announce them" instruction. `turns.ts` narration path already reads the raw full plan (all visibilities) via `readArcPlan`; it now also maps each live arc's `status === 'armed'` beats into `armedBeats`.
- [x] 3.2 `stripPrivateArcDirection(plan)` added to `world-authoring.ts` (single named function, mirrors `stripGmNotes`) — shared arcs only, `fired` beats only. No recap/summary/options/export code currently reads the arc plan, so nothing leaks today; this is the function those paths must use when built. Noted here rather than wired into non-existent callers.
- [x] 3.3 Tests: `context.test.ts` — armed beats render with the no-foreshadow line; no beat text when none armed. `world-authoring.test.ts` — `stripPrivateArcDirection` keeps only shared arcs and only fired beats.
- [x] 3.4 `turn-modes.ts` campaign tail: added a clause that scheduled beats listed in Story Direction must never be named/foreshadowed in the status block, open threads, or options.

## 4. Post-publish beat check

- [x] 4.1 `beat-check.ts` created: `runBeatCheck(storyId, chapterId)` flattens `pending`/`armed` beats off `liveArcs(getArcPlanForEngine(storyId))`; zero eligible ⇒ `{ skipped: true, armed: [] }` with no model call.
- [x] 4.2 Prompt built from GM-notes-stripped chapter prose + a numbered beat list; `callStructured` with `role: 'beat_checker'`, story `model_config`, story API key, schema `{ fired: {arcName, beatIndex, why}[] }`; `StructuredOutputError` → `BeatCheckError` (one retry lives inside `callStructured`); usage recorder writes per attempt.
- [x] 4.3 Each model hit whose `arcName#beatIndex` matches a real still-`pending` beat is `armBeat`'d with note `armed by beat check at chapter N: <why>`; hallucinated addresses are ignored; each beat armed at most once per run.
- [x] 4.4 Returns `{ skipped, armed: [{arcName, beatIndex, summary, why}] }`.
- [x] 4.5 `turns.ts`: `runBeatCheck` invoked right after `continueFight` in the post-`publish_chapter` block, isolated try/catch, logged as `'beat check failed'`, never awaited before `generateTurn` returns its result. Test added: it throwing keeps the turn `published` and logs.
- [x] 4.6 `beat-check.test.ts`: no beats ⇒ no call, `usageCount` 0; a fixture chapter satisfying the trigger arms the beat; hallucinated address ignored; unparseable ⇒ `BeatCheckError` with a usage row still written; transport error propagates. Plus the turns.test isolation case.

## 5. Premise: universe picker

- [x] 5.1 `listPinnableUniverses()` added to `universes.ts` — reads through the RLS anon client (`createClient`), `universe_versions!inner(version)` so unpublished universes drop out, returns `{ id, name }[]`. Access scoping ("owned or public") is enforced by the DB's RLS, not re-derived. (No `userId` param — the RLS client already knows the user.)
- [x] 5.2 `intent-form.tsx`: `IntentForm({ universes })` prop; a shared `UniverseField` `Select` (options = universe records + "Freeform — no universe" ⇒ `''`) replaces the raw `Input` on both the premise and skip branches. `new/page.tsx` fetches the list server-side (empty-list fallback on error) and passes it down.
- [x] 5.3 `actions.ts` unchanged in shape — still `universeId: uuid | null`; `''` from the picker becomes `null` via the existing `length > 0` check.
- [x] 5.4 Covered: `premise-schema.test.ts` still asserts `universeId` defaults null; the control has no genre/media-type options by construction (options are universe rows). Full RLS-scoping is a DB concern (task 12.4 smoke).

## 6. Premise: model configuration (base preset + full per-role grid)

The GM's ask on review: not just a local/hosted toggle but the same per-role
model picker a story's Model Settings gives — chosen *before* the story exists,
so premise generation runs on the model the GM picks and every pick seeds the
created story's `model_config`. Delivered as a base preset (the original
`useLocalModelPreset` toggle, kept) **plus** an override grid on top.

- [x] 6.1 `premiseInputSchema` gains `modelConfig: modelConfigSchema.default({})` alongside `useLocalModelPreset` — a per-role override map in the same shape as a story's `model_config`. `useLocalModelPreset` stays as the *base* preset selector.
- [x] 6.2 `intent-form.tsx`: a shared `<ModelSection>` (`<details>` "Model settings") on both the premise and skip branches, wrapping the new `PremiseModelGrid` client component — the "use local models" base checkbox plus one `RoleModelPicker` per role in `CREATION_MODEL_ROLES` (`premise` + `CONFIGURABLE_TEXT_ROLES`, `premise` first). Reuses the story-settings `RoleModelPicker` verbatim; grid submits each override as `model.<role>`. `new/page.tsx` fetches `listFreeModels()` / `listLocalModels()` (fail-soft to `[]`) and threads them in.
- [x] 6.3 `CREATION_MODEL_ROLES` + `readCreationModelConfig(get)` live in `premise-schema.ts` (pure, shared by the grid and the actions so they never drift). `generatePremiseAction` and `createStoryAction` both call `readCreationModelConfig((n) => formData.get(n))` and pass the result as `modelConfig`.
- [x] 6.4 `premise.ts`: `premiseModelConfig(input)` = `{ ...(useLocalModelPreset ? localModelConfig() : fastDefaultModelConfig()), ...input.modelConfig }` — base preset with the per-role overrides winning. `callPremiseModel` uses it for first-generate and regenerate. Role stays `premise`, resolved through the role table — no model string at the call site.
- [x] 6.5 `createStoryInputSchema` gains an optional `modelConfig` that `createStory` merges *over* the base preset (`{ ...preset, ...modelConfig }`) rather than replacing it. `approvePremise` passes `useLocalModelPreset: draft.input.useLocalModelPreset` and, when non-empty, `modelConfig: draft.input.modelConfig`, so the story runs turn 1 on exactly what wrote its premise.
- [x] 6.6 Tests: `premise-schema.test.ts` (`modelConfig` default `{}`, accepts per-role overrides, rejects an unknown role; `readCreationModelConfig` collects/trims/skips-blanks); `premise.test.ts` (overrides merged over the base for generation; carried onto `createStory` on approval; omitted when empty); `stories.test.ts` (`createStory` merges overrides over both the fast and local base presets).

## 7. Premise: universe-seeded candidate cast — DEFERRED

**Blocked on a missing primitive.** Universes carry only a canon bible (prose) +
an entity schema; there is no storage for "canonical entities this universe
seeds a story with", and `import-npc-faction-location-entities` imports entities
into a *story*, not a reusable universe template. Building this needs a
`universe seed entities` primitive (a new table, or a template-story mechanism)
which is its own change with its own migration and spec surface. User decision
(apply session): defer group 7 to a follow-up change. The `story-premise` delta
spec's "pinned universe seeds candidate cast" requirement is descoped from this
change accordingly.

- [ ] 7.1 (deferred) `source` marker on `premiseCastMemberSchema`.
- [ ] 7.2 (deferred) `universeSeedEntities` reader — needs the primitive first.
- [ ] 7.3 (deferred) merge seed entities into the premise cast at generation.
- [ ] 7.4 (deferred) provenance label in `CastList`.
- [ ] 7.5 (deferred) approval path (already generic — no change expected).
- [ ] 7.6 (deferred) tests.

## 8. Premise approval: background starter arc-plan draft

- [x] 8.1 `approvePremise` calls `seedStarterArcPlan(storyId, userId, document)` as `void ...catch(log)` after `markPremiseDraftApproved` — never awaited. The seed is built from `hooks` + `openingSituation` + kept cast names (skipped entirely if hooks and opening are both empty/rejected).
- [x] 8.2 Open question resolved: `arc-plan-structure-and-ai-drafting` has NO server-side preview store (its draft lives in the World-tab component's client state until Save). Added `turn_config.arc_plan_draft` + `stashArcPlanDraft` / `getArcPlanDraft` / `clearArcPlanDraft` in `world-authoring.ts` — a key distinct from `arc_plan`, so `liveArcs`/`readArcPlan`/the narrator never see it. `setArcPlan` is not called.
- [ ] 8.3 Post-approval one-liner ("We drafted a starter arc plan from your hooks — review it in the World tab") — UI, folded into group 9's World-tab work / a follow-up; not blocking.
- [x] 8.4 Tests (`premise.test.ts`): approval returns and the story exists whether the draft succeeds or throws; the seed contains the hooks; a throw logs `'starter arc-plan draft failed'` and stashes nothing. `world-authoring.test.ts`: `getArcPlanDraft` null when unstashed; `clearArcPlanDraft` rejects a player. "Not in `liveArcs` until confirmed" holds by construction — the stash is a separate key.

## 9. World tab: visibility toggle, beats sub-editor, armed-beats panel

- [x] 9.1 `arc-plan.tsx` `DraftArc` gains `visibility` + `beats`; `toDraft`/`emptyDraft`/`serialize` round-trip both; a per-row `Visibility` `<select>` (Shared / GM-private) with a note when private. Persisted through the existing `setArcPlanAction` save.
- [x] 9.2 Per-row "Scheduled beats" block: add/remove beats, edit `summary` + `trigger` while `status === 'pending'` (armed/fired/void shown read-only with a status badge + lock indicator + the `revisionNote` trail).
- [x] 9.3 `ArmedBeatsPanel` (new export) lists every `armed` beat across the plan with "Confirm fired (lock)", "Confirm fired", and "Void" — calls `fireBeatAction` / `voidBeatAction`. Rendered above the editor in the GM block of `world/page.tsx`.
- [x] 9.4 `world/page.tsx` calls `getArcPlan(storyId, user.id)`, which now strips `gm_private` for non-owner/GM; a `player` sees `ArcPlanView` on the stripped plan — no private arcs, no editor, no beats sub-editor.
- [x] 9.5 `world/actions.ts`: `fireBeatAction`, `voidBeatAction`, `dismissArcPlanDraftAction` added. Visibility has no dedicated action — it rides the arc-plan Save. The starter-draft preview: `world/page.tsx` loads `getArcPlanDraft` and, when the live plan is empty, pre-fills the editor from it with a "not live until you Save" banner.
- [ ] 9.6 Component tests for the beats/visibility UI — deferred with group 10's UI-test batch; behavior is covered at the engine layer (`world-authoring.test.ts`) and by typecheck + `npm run build`.

## 10. Character generator: GM-private awakening beat — BLOCKED

**The `character-generator` change is not implemented in this codebase** — there
is no `character-generation` module, no `character` model role, no generated-
character schema to extend. This group cannot start until that change lands.
The engine primitive it would need already exists: `addPrivateArmedBeat` in
`world-authoring.ts` (owner/GM, ensures a `gm_private` `track` arc and appends
one `armed` beat) — 10.3 is a one-liner against it once there is a save path to
hook. `progression-models.ts` would gain a `supportsAwakenings` flag (10.2).

- [ ] 10.1 (blocked) `awakeningCondition` on the generated-character schema.
- [ ] 10.2 (blocked) `supportsAwakenings` dispatch-table flag + prompt gate.
- [ ] 10.3 (blocked) on save → `addPrivateArmedBeat(storyId, userId, name, {...})`.
- [ ] 10.4 (blocked) keep the condition off the player-facing sheet.
- [ ] 10.5 (blocked) tests.

## 11. Docs

- [x] 11.1 `story-creation.md` — universe picker (data list, not a taxonomy); the "Models are configured here too" section rewritten for the base-preset-plus-per-role-grid model (the grid reuses story-settings' `RoleModelPicker`, adds a `premise` picker, merges overrides over the base preset, seeds `model_config` from the merge on approval and on the blank path); background starter arc plan on `turn_config.arc_plan_draft`. `model-roles.md` § Configuration gains a paragraph on the creation-screen grid + the `premise` picker + the merge-over-preset rule. (Universe-seeded cast omitted — deferred.)
- [x] 11.2 `context-assembly.md` — visibility is not a live filter; `getArcPlan` strips for non-GM, `stripPrivateArcDirection` is the single player-facing strip; narrator gets `armed` beats with a no-foreshadow instruction.
- [x] 11.3 `schema-system.md` — arc `visibility`, `beats` (`trigger`/`status`/`locked`/`revisionNote`), propose-then-confirm lifecycle, void = compensating state, locked survives AI revision, malformed beats degrade; plus the World-tab "Beats armed by the last chapter" panel and the auto-drafted starter plan.
- [x] 11.4 `model-roles.md` — `arc_planner` + `beat_checker` rows, cost-profile lines, config list. `local-deployment.md` — `beat_checker` joins `arc_planner` as hosted-in-the-local-preset, with the reasoning.
- [x] 11.5 `npm run build` in `docs/` — `[SUCCESS] Generated static files`.

## 12. Verification

- [x] 12.1 From `apps/web`: `npm test` (937 passed, +9 for the model-grid work), `npm run typecheck` (clean), `npm run build` (Compiled successfully) all pass. Pre-existing lint errors in `arc-plan.tsx` (`react-hooks/set-state-in-effect` on the pre-existing AI-draft `useEffect`s) are unchanged — no new lint errors introduced (`eslint` on the touched files: 0 errors).
- [x] 12.2 `openspec validate story-creation-universe-cast-and-scheduled-beats` passes. `docs/` build `[SUCCESS]` (no broken links from the new `#models-are-configured-here-too` anchor or the `/reference/model-roles` link).
- [x] 12.3 `genre-agnosticism.test.ts` passes. No genre/universe/media-type branch introduced: universe picker options are DB rows, `visibility` is `shared`/`gm_private` (not a genre), beat triggers are free text fed verbatim, the eligible-beat filter is `status`-based, the model grid is a list of model ids and the config merge is a plain object spread.
- [ ] 12.4 Local smoke — deferred: needs the local Supabase + Ollama stack up and the imported Naruto universe. Engine paths are covered by unit tests (`beat-check.test.ts`, `world-authoring.test.ts`, `premise.test.ts`, `context.test.ts`, `turns.test.ts`). The universe-seeded-cast half of this smoke is moot (group 7 deferred). Run before archiving.
