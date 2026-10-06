## Why

Story creation and story planning both stop short of what a GM running a real campaign actually needs. On the creation side: the universe pin is a raw UUID text box, a pinned universe's canonical cast has to be re-typed by hand into the premise, and the model choice is a single hosted/local checkbox that the premise path silently hardcodes to `false` — a GM who wants a specific OpenRouter model (paid or free) to write the premise and run the new story cannot pick one until after the story exists, and then only through story settings. On the planning side: the `arc_plan` is a flat list of one-paragraph arcs that are all player-visible and fire on a GM's "~N chapters away" guess — there is no way to record a GM-private scheduled beat with a *narrative trigger condition* ("awakens when a real fight nearly kills them, never on request"), which is the single most-used structural device in the reference campaigns (`NarutoLarp/GM.md` § SA-1 / TS-1 / AW-*, `BlackCloverLarp/rules/progression.md`). A premise already produces `hooks` that are exactly the raw material for a starter arc plan, but nothing connects them.

This change closes both gaps in one pass, since they share a surface (the story-creation flow) and a data path (the premise draft → `createStory` → `stories.turn_config`).

**Build-plan phase:** Phase 8 (Polish). Every dependency is shipped or in-flight in Phase 8: the premise flow (`story-premise-generator`), the character generator (`character-generator`), the arc plan and its AI drafting (`gm-world-authoring`, `arc-plan-structure-and-ai-drafting`, `arc-planner-model-role`), the entity system (Phase 2), and campaign import (`import-markdown-campaign`, `import-npc-faction-location-entities`). This adds no new engine primitive and introduces zero genre/universe/media-type branching — universe-driven behavior resolves through data lookups and dispatch, never a conditional on which universe it is.

## What Changes

### Story-creation surface

- **Universe picker replaces the UUID box.** The intent form (`/stories/new`) and the "skip and start blank" form present a `Select` populated from the universes the user can pin (their own, plus any published/marketplace universe already reachable), plus a "Freeform — no universe" default. The stored value is still a universe id or null; nothing downstream changes. No genre or media-type field is added — a universe row is a data record the user picks, not a category the engine branches on.

- **Full model configuration on the story-creation screen.** Both submit paths gain a "Model settings" section: a base preset selector (the existing `useLocalModelPreset` toggle) **plus** the same per-role model picker a story's Model Settings offers — one control per configurable text role, and additionally the `premise` role that only fires on this screen. Each picker offers free hosted models, locally installed Ollama models, or a free-text model id (`anthropic/claude-sonnet-4.5`), exactly like the story-settings grid it reuses. The base preset and the per-role overrides are stored on the premise draft's `input` and threaded through so that **(a)** premise generation resolves its `premise`-role model from `{ ...basePreset, ...overrides }` instead of always `fastDefaultModelConfig()`, and **(b)** `approvePremise` (and the blank-story path) pass both to `createStory`, which merges the overrides over the base preset into `model_config` instead of the hardcoded `false`. Still no hardcoded model strings at any call site — the grid supplies model ids, every call still declares its role and resolves through the role table.

- **Universe-seeded candidate cast in the premise — DEFERRED to a follow-up change.** The intent was: when a premise draft is pinned to a universe, its canonical entities are offered as pre-selected, per-member-cuttable cast entries. Implementation found there is no storage for "canonical entities a universe seeds a story with" — universes carry only a canon bible and an entity schema, and campaign import writes entities to a *story*, not a reusable universe. That primitive (a new table or a template-story mechanism) is its own change; the seeded-cast requirement is descoped here and the picker + preset + beats work ships without it.

### Scheduled story beats & auto-drafted arcs

- **Arc entries gain visibility.** Each arc entry gets `visibility: 'shared' | 'gm_private'` (default `'shared'`). A `gm_private` arc still feeds the narrator's context and the new beat-checker, but is stripped from every member-facing arc view and from any player-facing summary — the same discipline `stripGmNotes` applies to chapter prose. Only owner/GM can read or write `gm_private` arcs.

- **Arc entries gain ordered beats.** Each arc entry gets an optional `beats: Beat[]`. A `Beat` has `summary`, `trigger` (free text describing the narrative condition that fires it), `status: 'pending' | 'armed' | 'fired' | 'void'`, `locked: boolean` (once fired on real play it survives regeneration verbatim), and `revisionNote` (an audit line for GM rulings that rewrote it). Beats are advisory structure on the existing `turn_config.arc_plan` jsonb — no migration.

- **A `beat_checker` model role and a post-publish beat check.** After a chapter publishes (off the critical path, exactly like extraction — never blocking publication), a `beat_checker` call is given the story's `armed`/`pending` beats from live arcs and the chapter that just published, and returns which beats' trigger conditions now hold. A firing beat is marked `armed` → the narrator is told about it for the *next* chapter only (never pre-announced in setup, options, or narration), and a GM-visible note is surfaced. The GM confirms `fired`; the engine never auto-advances a beat past `armed` without GM confirmation, mirroring the World Advisor and arc-plan "propose then approve" rule.

- **Auto-drafted starter arc plan from the premise.** On premise approval, after the story and cast exist, `draftArcPlan` is invoked in the background (never blocking story creation) seeded from the premise's `hooks`, `openingSituation`, and cast. The resulting candidate plan is saved as an **unconfirmed** arc plan the GM reviews in the World tab with the existing preview-then-confirm UI — nothing feeds the narrator until the GM saves it.

- **Per-character scheduled beats — primitive only.** `addPrivateArmedBeat` ensures a `gm_private` arc tracked under a name and appends one `armed` beat, so a condition defined when an actor is created (a character's awakening condition, per `progression.md`) can enter the beat lifecycle already armed. Wiring this to the character generator is deferred: the `character-generator` change is not yet implemented in this codebase, so there is no generated-character schema or save path to hook. The primitive ships here; the generator wiring is a follow-up.

- **BREAKING (spec-level, within unshipped capabilities):** `world-authoring`'s arc-plan schema gains `visibility` + `beats`; `context-assembly`'s Story Direction section must exclude `gm_private` arcs from player-facing context while still feeding the narrator; `story-premise`'s approval flow gains universe-cast seeding and a background arc-plan draft; `story-lifecycle`/`ai-gateway` gain the preset-on-premise path and the `beat_checker` role. No production data migration — all new fields ride existing jsonb.

## Capabilities

### New Capabilities
- `scheduled-beats`: GM-private and shared arc beats with narrative trigger conditions; the post-publish `beat_checker` call that arms a beat when its condition holds; the propose-then-confirm firing rule; auto-drafting a starter arc plan from an approved premise; and a primitive for scheduling an `armed` beat on a `gm_private` per-name arc at creation time.

### Modified Capabilities
- `story-premise`: intent capture gains a universe picker (data-driven, not a genre list) and a full model-configuration section — a base preset plus a per-role model picker (every configurable text role, plus `premise`) — stored on the draft; premise generation resolves its model from `{ ...basePreset, ...overrides }`; approval kicks off a background starter arc-plan draft. (Universe-seeded cast deferred — see What Changes.)
- `story-lifecycle`: the creation path (blank and premise-assisted) accepts a base preset and per-role overrides and seeds `model_config` from the merge, no longer hardcoded `false`.
- `world-authoring`: arc entries gain `visibility` (`shared` default, `gm_private` owner/GM-only, stripped from player-facing views) and optional ordered `beats` with `trigger`/`status`/`locked`/`revisionNote`; `liveArcs` and the arc-plan editor account for both.
- `context-assembly`: the Story Direction section feeds the narrator from all live arcs including `gm_private` ones and any `armed` beat, but every player-facing context path (summaries, recap, options) excludes `gm_private` arcs and unfired beats.
- `ai-gateway`: the role table gains `beat_checker` (a configurable text role with a hosted default), used only by the post-publish beat check.

## Impact

- **Migration:** none. `visibility` / `beats` ride `turn_config.arc_plan` jsonb; the base preset and per-role `modelConfig` ride the existing `story_premise_drafts.input` jsonb; the awakening beat rides `arc_plan`. `story_premise_drafts` already has no story to gate through and keeps its `owner_id` RLS.
- **Engine:**
  - `apps/web/src/lib/engine/premise-schema.ts` / `premise.ts` / `premise-drafts.ts` — `premiseInputSchema` gains `useLocalModelPreset` + `modelConfig` (a `modelConfigSchema` override map); `premise-schema.ts` also exports `CREATION_MODEL_ROLES` and `readCreationModelConfig` (shared by the grid and the actions); `premiseModelConfig` returns `{ ...basePreset, ...overrides }`; `approvePremise` passes the preset + overrides to `createStory` and enqueues the arc-plan draft.
  - `apps/web/src/lib/engine/stories.ts` — `createStoryInputSchema` gains an optional `modelConfig`; `createStory` seeds `model_config` from `{ ...basePreset, ...modelConfig }`.
  - `apps/web/src/lib/engine/world-authoring.ts` — `arcEntrySchema` gains `visibility`; a new `beatSchema` on `arcEntrySchema.beats`; `liveArcs` unchanged (visibility is a view/context filter, not a live filter); new `gmPrivateArcs(plan)` / `sharedArcs(plan)` helpers; `armBeat` / `fireBeat` / `voidBeat` writers (owner/GM, propose-then-confirm).
  - `apps/web/src/lib/engine/beat-check.ts` (new) — `runBeatCheck(storyId, chapterId)`; `beat_checker` role; Zod-validated; one retry then typed error; `usage_log` per attempt; invoked from the post-publish path in `turns.ts` alongside extraction enqueue, never awaited before publication returns.
  - `apps/web/src/lib/ai/roles.ts` — `beat_checker` added to `MODEL_ROLES`, `CONFIGURABLE_TEXT_ROLES`, `DEFAULT_MODELS` (hosted, haiku-tier), `fastDefaultModelConfig()`, `LOCAL_MODEL_PRESET`, `LOCAL_ROLE_IDENTITIES`, `ROLE_LABELS`.
  - `apps/web/src/lib/engine/context.ts` — Story Direction assembly split so the narrator path includes `gm_private` arcs + `armed` beats and the player-facing paths do not.
  - `apps/web/src/lib/engine/universes.ts` — a `listPinnableUniverses(userId)` for the picker; a `universeSeedEntities(universeId, version)` reader for cast seeding.
  - (deferred) `character-generation` wiring — `awakeningCondition` in the generated-character schema and an `addPrivateArmedBeat` call on save; blocked on the unshipped `character-generator` change.
- **Server actions / UI:**
  - `apps/web/src/app/stories/new/intent-form.tsx` — universe `Select`, a `<ModelSection>` wrapping the new `premise-model-grid.tsx` (base checkbox + per-role `RoleModelPicker` grid, reusing the story-settings component); both submit paths.
  - `apps/web/src/app/stories/new/actions.ts` / `page.tsx` — `page.tsx` fetches `listFreeModels()` / `listLocalModels()`; both actions call `readCreationModelConfig` and pass `modelConfig` through.
  - `apps/web/src/app/stories/new/[draftId]/premise-review.tsx` — universe-seeded cast rendered pre-selected with the existing per-member cut control; a note that these came from the universe.
  - World tab (`.../world/*`) — arc-plan editor gains a per-row visibility toggle and a beats sub-editor (summary / trigger / status / locked); a "beats armed this chapter" panel for GM confirmation; the auto-drafted starter plan lands as the existing unconfirmed-preview state.
- **Docs:** `docs/docs/architecture/story-creation.md` (universe picker, model preset, universe-seeded cast, auto arc plan), `context-assembly.md` (gm-private arcs and armed beats), `schema-system.md` (arc beats, visibility), `model-roles.md` (`beat_checker`), `local-deployment.md` (`beat_checker` in the local preset).
- **Ordering:** stacks on `story-premise-generator`, `character-generator`, `gm-world-authoring`, `arc-plan-structure-and-ai-drafting`, `arc-planner-model-role`, and `import-npc-faction-location-entities`. Apply and archive after all of them. The universe-seeded-cast half is only useful once a universe actually carries seed entities, which `import-npc-faction-location-entities` provides for NarutoLarp.

## Non-goals

- **No genre picker, media-type selector, or universe-shaped branching anywhere.** The universe picker is a data-driven list of universe records; no code path branches on which universe was chosen.
- **No auto-firing of a beat.** The `beat_checker` arms a beat and tells the narrator once; only a GM moves a beat to `fired`. The engine never resolves a scheduled beat on its own.
- **No blocking story creation or publication.** The starter arc-plan draft runs after the story exists; the beat check runs after the chapter publishes. Both are best-effort, retryable, and never on the critical path (constraint #2 / "never block publication on extraction").
- **No beat check inside the turn loop or the validator.** It is a post-publish observation, not a gate on generation.
- **No new table.** If beats or visibility later need their own storage, that is a separate change; this one rides existing jsonb.
- **No editing the premise or the seeded cast after the story starts** through a special path — once approved they are ordinary story state and entities.
- **No player-facing exposure of `gm_private` arcs or unfired beats** in any surface: not summaries, not recap, not options, not export.
- **No multi-candidate arc plans.** One starter draft, refined with the existing `reviseArcPlan`.
- **No change to how `chaptersAway` works** — it stays a GM estimate; beats fire on `trigger`, not on a chapter count.
