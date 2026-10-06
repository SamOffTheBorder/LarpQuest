## Context

This change touches two surfaces that share a data path.

**Story creation.** `story-premise-generator` shipped the intent form → premise draft → review → `approvePremise` → `createStory` flow. Three rough edges remain: the universe pin is a raw UUID `Input`; `approvePremise` calls `createStory(..., { useLocalModelPreset: false })` unconditionally (`premise.ts:337`) and `callPremiseModel` always uses `fastDefaultModelConfig()` (`premise.ts:100`); and a pinned universe's canonical entities have to be re-typed into the `cast` section by hand.

**Story planning.** `gm-world-authoring` shipped `stories.turn_config.arc_plan` as `ArcPlan` — a flat `arcEntrySchema[]` with `name`, `summary`, `characters`, `kind`, `chaptersAway`, `active`, `track`, `startsAfter`. `arc-plan-structure-and-ai-drafting` added `draftArcPlan` / `reviseArcPlan` (propose-then-confirm) and `liveArcs`. Every arc is member-readable and fires on the GM's `chaptersAway` estimate. The reference campaigns (`NarutoLarp/GM.md`, `GMTestingOGFile.md`, `BlackCloverLarp/`) run almost entirely on a different device the current model cannot express: the **GM-private scheduled beat** — an authorial commitment (SA-1 step 3, TS-1, AW-2, AW-3) with a *narrative trigger condition* ("genuine near-lethal blood loss in a real fight, never self-inflicted, trained, or requested"), a lock state (`⚠ PROVISIONAL` vs `🔒 LOCKED`), and a revision trail (owner rulings at ch. 26/31/36/38/41 rewrote beats repeatedly). These fire "in the moment when the story genuinely produces the gate," never pre-announced.

**Hard constraints.** CLAUDE.md #1: no branching on genre/universe/media type in engine code — ever. #2: never block publication on extraction; a failed post-publish job queues a retry, it never delays publication. #6: every model call declares a role and resolves its model from config. #7: every structured output through a Zod schema, one retry, then a typed error. #8: every model call writes a `usage_log` row. Spec rule: any new persisted state specifies RLS and `story_members` gating.

Everything here is Phase 8 and rides existing jsonb — no migration.

## Goals / Non-Goals

**Goals:**
- Replace the universe UUID box with a data-driven picker; add a model-preset selector to the premise path; thread the preset through both premise generation and the created story.
- Seed a pinned universe's canonical entities into the premise cast as pre-selected, per-member-cuttable entries, through one universe-agnostic code path.
- Add `visibility` (`shared` / `gm_private`) and ordered `beats` (with `trigger` / `status` / `locked` / `revisionNote`) to arc entries.
- Add a `beat_checker` role and a post-publish, non-blocking beat check that *arms* a beat when its trigger condition holds and tells the narrator once — GM confirms firing.
- Auto-draft a starter arc plan from an approved premise's hooks, as the existing unconfirmed preview.
- Let the character generator emit an optional GM-private awakening beat.

**Non-Goals:**
- No conditional on which universe/genre/media type anywhere.
- No auto-firing a beat; no beat check inside the turn loop or validator.
- No blocking story creation or chapter publication on any new work.
- No new table; no player-facing exposure of `gm_private` arcs or unfired beats.
- No change to `chaptersAway` semantics.

## Decisions

### D1 — Universe picker is a data list, not a taxonomy

`listPinnableUniverses(userId)` returns `{ id, name }[]` for universes the user owns plus any already reachable through the marketplace/publish path (reuse whatever `universe-marketplace` already exposes; do not widen access here). The form renders a `Select` with a "Freeform — no universe" option mapping to `null`. Stored value and every downstream consumer are unchanged — still a `uuid | null` on `premiseInputSchema.universeId` and `createStoryInputSchema.universeId`.

**Why not keep the UUID box:** it is unusable without copy-paste and offers nothing the picker doesn't. **Why this isn't a genre picker:** the options are rows in `universes`, keyed by id; no code branches on the choice. The engine still only ever asks "is a universe pinned, and what schema/canon does that version carry?" — resolved by lookup.

**Alternative considered:** a typeahead search over all published universes. Deferred — the owned + already-reachable set is small and the marketplace is the place to discover new ones.

### D2 — Model preset rides `premiseInputSchema.input`, resolves to a `ModelConfig` once

`premiseInputSchema` gains `useLocalModelPreset: z.boolean().default(false)` (and, optionally, a `profile` enum if `performance-profiles.ts` exposes named profiles worth surfacing — otherwise just the boolean, matching the skip path). The intent form's premise branch submits it exactly as the skip branch already does.

- `callPremiseModel` takes a `modelConfig: ModelConfig` argument. `generatePremise` / `regeneratePremise` resolve it once from the draft's stored preset: `draft.input.useLocalModelPreset ? localModelConfig() : fastDefaultModelConfig()`. The call still declares `role: 'premise'` and resolves the model string through the role table from that config — **no hardcoded model string moves to the call site** (constraint #6). `usage_log` still written per attempt (#8).
- `approvePremise` passes `useLocalModelPreset: draft.input.useLocalModelPreset` to `createStory` instead of the literal `false`.

**Why store on the draft rather than re-collect at approval:** the draft is the single record of GM intent; the review page already re-runs generation (regenerate), which must use the same preset the GM picked.

**Alternative considered:** a full per-role model config editor on the intent form. Too heavy for creation; Model Settings already does that per story after creation. The preset is the 90% case.

### D3 — Universe-seeded cast: merge at generation, mark provenance, reuse the cut control

When `draft.input.universeId` is set, `generatePremise` fetches `universeSeedEntities(universeId, version)` — the universe version's canonical characters/NPCs (and optionally factions) as `{ name, type, role, description }`. These are merged into the `cast` section the model returns:

- Seed entries are appended (or, on a name match, prefer the seed entry's canon description), each carrying `kept: true` and a new optional `source: 'universe'` marker on `premiseCastMemberSchema`.
- The review UI (`premise-review.tsx` `CastList`) already renders per-member cut/restore; seed members render identically with a small "from <universe>" label. A GM cuts the ones they don't want exactly as they cut a model-proposed one.
- On approval, `keptCast` already filters `kept`; seeded-and-kept members go through `createEntity` like any other, writing their `entity_history` row (#3) and validating against the pinned schema.

**Why merge at generation, not at approval:** the model should write the opening situation and hooks *around* the canonical cast, same reason pinned premise sections are fed back into the regenerate prompt. The seed list also goes into the premise prompt as "canonical cast this story includes."

**Why `source` is just a marker:** it is provenance for the UI label and nothing branches on it. It is not a genre/universe conditional — it is "did this row come from the model or the universe," the same distinction `editedContent` already draws for GM edits.

**Alternative considered:** auto-create the entities at approval without showing them in review. Rejected — the GM must be able to cut a canonical character they don't want, and silent entity creation hides that.

### D4 — Beats live on the arc entry; `void` is the compensating state

`arcEntrySchema.beats?: Beat[]`, where:

```
beatSchema = z.object({
  summary: z.string().trim().min(1).max(2_000),
  trigger: z.string().trim().min(1).max(1_000),     // the narrative condition, free text
  status: z.enum(['pending', 'armed', 'fired', 'void']).default('pending'),
  locked: z.boolean().default(false),               // fired on real play -> survives regeneration verbatim
  revisionNote: z.string().trim().max(1_000).optional(),  // audit line for GM rulings that rewrote it
});
```

State machine: `pending → armed` (beat_checker, D6) `→ fired` (GM confirm only). `void` is set by a GM superseding a beat — the beat text stays (NarutoLarp's `~~struck~~` / `dead-canon.md` pattern: compensating state, not deletion), consistent with constraint #3's append-only spirit. A `locked` fired beat is copied through verbatim by `reviseArcPlan` (the model is instructed not to alter locked beats; the merge restores them regardless, same double mechanism the premise pin uses).

**Why on the arc entry, not a sibling list:** beats are always "part of arc X"; SA-1 *is* an arc with eight beats. Keeps `liveArcs` and the editor working on one structure.

**Why no migration:** `arc_plan` is already opaque jsonb parsed with `safeParse` that falls back to `[]`; adding optional fields is backward-compatible and a bad write still can't break the World tab.

### D5 — Visibility is a *view/context* filter, not a *live* filter

`arcEntrySchema.visibility: z.enum(['shared', 'gm_private']).default('shared')`. `liveArcs(plan)` is unchanged — an arc is live iff `active === true`, private or not, because a private arc must still drive the narrator. New pure helpers:

- `gmPrivateArcs(plan)` / `sharedArcs(plan)` — partition by visibility.
- Context assembly (`context.ts`): the **narrator** Story Direction section gets `liveArcs(plan)` (all of them) plus any `armed` beat from those arcs. Every **player-facing** path — recap, summaries, options text, export — gets `sharedArcs(liveArcs(plan))` and no unfired beats.
- `getArcPlan` (member-readable) returns the full plan only to owner/GM; for other roles it strips `gm_private` entries before returning. `setArcPlan` / `armBeat` / `fireBeat` / `voidBeat` are owner/GM only (`requireRole`), matching the rest of `world-authoring.ts`.

**RLS:** no new table, so no new policy. `turn_config` is on `stories`, already gated by `story_members`; the private/shared split is enforced in the engine layer at read time exactly as `stripGmNotes` enforces the prose split. This is the documented pattern for GM-private material that rides an existing story column.

**Risk that this is engine-side, not DB-side:** acceptable and consistent — `stripGmNotes` set the precedent in `import-markdown-campaign`, and every arc-plan read already goes through `getArcPlan` / `readArcPlan`.

### D6 — `beat_checker`: post-publish, non-blocking, arms-not-fires

New role `beat_checker` in the role table: `CONFIGURABLE_TEXT_ROLES`, hosted haiku-tier default in `DEFAULT_MODELS` / `fastDefaultModelConfig()`, hosted in `LOCAL_MODEL_PRESET` (a JSON-classification call the 8B local model can do, but keeping it hosted matches `arc_planner`'s reasoning; a GM can override). `LOCAL_ROLE_IDENTITIES` + `ROLE_LABELS` entries.

`runBeatCheck(storyId, chapterId)` in a new `beat-check.ts`:
1. Load `armed` + `pending` beats from `liveArcs(getArcPlanForEngine(storyId))` and the just-published chapter prose (GM notes stripped).
2. One `callStructured` with `role: 'beat_checker'`, story `modelConfig`, story API key, Zod schema `{ fired: { arcName, beatIndex, why }[] }`, one retry then typed error, `usage_log` per attempt (#6/#7/#8).
3. For each returned beat still `pending`: set `status: 'armed'`, append a `revisionNote` timestamped "armed by beat check at ch N". Persist via `setArcPlan` (service-role).
4. Surface a GM-visible "beats armed this chapter" item (World tab panel + optional notification).

**Invocation:** from the same post-`publish_chapter` point in `turns.ts` that enqueues extraction — fire-and-forget, wrapped so a failure logs and is retryable, **never awaited before `publishTurn` returns** (#2). If it throws, publication already happened; a retry is a button, exactly like extraction's stale-claim recovery.

**Why arm, not fire:** the reference campaigns are explicit that the GM owns the beat — "commitments to fulfill on schedule, not options to reconsider," but *the GM* decides the moment lands. Arming tells the narrator "this may fire next chapter"; the GM moves it to `fired` (or `void`) after seeing the chapter. Same propose-then-confirm rule as the World Advisor and arc drafting.

**Why post-publish, not pre-generation:** a beat fires *from* what happened in a chapter, which doesn't exist until the chapter is written. Checking before generation would be checking last chapter's state, one turn stale, and would put a model call on the critical path.

**Alternative considered:** deterministic trigger matching (keyword rules on the chapter). Rejected — triggers are prose like "a cell NPC dies in a fight the PC couldn't reach"; judging whether that happened is exactly a model's job, and a false arm is cheap (GM ignores it) while a missed one is just next chapter's check.

### D7 — Auto-drafted starter arc plan: background, unconfirmed, from hooks

`approvePremise`, after the story + ledger + cast exist and `markPremiseDraftApproved` is done, enqueues `draftArcPlan(storyId, ownerId, seed)` where `seed` is built from the resolved premise's `hooks` + `openingSituation` + kept cast names. The result is written as the story's **unconfirmed** arc-plan preview (the state `arc-plan-structure-and-ai-drafting` already defines for "AI drafted, awaiting GM confirm") — it does **not** call `setArcPlan`, so nothing feeds the narrator until the GM opens the World tab and saves it.

**Why background, not inline in the approval action:** constraint #2's spirit — story creation must not wait on or fail from an arc-plan model call. If the draft fails, the GM just gets an empty plan and can hit "Draft with AI" themselves. Uses `arc_planner` role (already hosted per `arc-planner-model-role`).

**Why hooks specifically:** `story-premise-generator` already frames `hooks` as "unresolved threads the story can pull on later" — that is the arc planner's input by definition. This wires two things that were built for each other.

### D8 — Character-generator awakening beat

`character-generation`'s generated-character schema gains `awakeningCondition?: string` (GM-private, prose). It is offered only when the story's progression model is one that supports gated escalation — resolved through the **progression-model dispatch table** (`progression-models.ts`), not a genre check: a model entry either declares "supports awakenings" or it doesn't. On character save, if present, `armBeat`-equivalent writes a single beat (`status: 'armed'`, `trigger` = the condition, `summary` = "<name>'s awakening") into a `gm_private` arc with `track` = the character's name, `active: true`, created if absent.

**Why `armed` not `pending`:** an awakening condition defined at creation is already "waiting to fire on its trigger" — that is the `armed` semantics. The beat_checker picks it up from then on.

## Risks / Trade-offs

- **[Visibility enforced in the engine layer, not RLS]** → A future direct-DB reader (an export job, a new endpoint) could leak `gm_private` arcs if it reads `turn_config` raw. Mitigation: all arc-plan access already funnels through `getArcPlan` / `readArcPlan`; add a lint note and a `getArcPlanForEngine` (full) vs `getArcPlanForMember` (stripped) split so the stripping point is a single named function, mirrored on `stripGmNotes`. A spec scenario asserts the player-facing paths exclude private arcs.
- **[beat_checker false positives / negatives]** → GM sees a wrong "armed" and ignores it (cheap), or a missed condition is re-checked every subsequent chapter until it holds (self-healing). Mitigation: arming is advisory and reversible; the GM confirms firing. No state is corrupted by a bad check.
- **[beat_checker cost per published chapter]** → one haiku-tier classification call per publish. Mitigation: skip the call entirely when the story has zero `pending`/`armed` beats in live arcs (the common case for a story with no scheduled beats). Cost shows in the existing per-story cost view (#8).
- **[Post-publish job that isn't extraction]** → adds a second fire-and-forget path off `publish_chapter`. Mitigation: model it on the extraction-queue pattern exactly — same non-blocking invocation, same "failure is a retryable button," no new orchestration (Phase 1 rule: `extraction_queue` with stale-claim recovery, not Inngest).
- **[Universe-seeded cast for a universe with a large roster]** → dumping 40 canonical characters into a premise cast is noise. Mitigation: `universeSeedEntities` returns only entities the universe version marks as starting/principal (or caps at `castSize` + a small margin, GM cuts the rest); a universe with no such marking contributes none rather than all.
- **[Auto arc-plan draft surprises the GM]** → they approve a premise and a plan appears. Mitigation: it lands as an *unconfirmed preview* only, never live, with a one-line "we drafted a starter plan from your hooks — review it in the World tab" on the post-approval screen.
- **[Two unshipped-capability BREAKINGs stacked on five in-flight changes]** → merge-order fragility. Mitigation: the proposal states the apply/archive order explicitly; `openspec validate` gates each; deltas here target the post-those-changes spec text.

## Migration Plan

No data migration. Deploy order:
1. Land the five dependency changes first (`story-premise-generator`, `character-generator`, `gm-world-authoring`, `arc-plan-structure-and-ai-drafting`, `arc-planner-model-role`); `import-npc-faction-location-entities` before the universe-seeded-cast half is exercised.
2. Ship `roles.ts` `beat_checker` additions (inert until called).
3. Ship `world-authoring.ts` schema additions — old `arc_plan` jsonb parses unchanged (new fields optional, `safeParse` fallback intact).
4. Ship `beat-check.ts` + the `turns.ts` post-publish hook (guarded: no-op when no beats).
5. Ship the premise-schema / `premise.ts` / `approvePremise` changes and the intent-form UI.
6. Ship the World-tab arc-plan editor changes (visibility toggle, beats sub-editor, armed-beats panel) and the character-generator `awakeningCondition`.

Rollback: each step is independent and additive. Reverting `turns.ts`'s hook stops beat checks with no data impact (arc plans keep their beats, just unarmed). Reverting the premise-schema field falls back to `useLocalModelPreset: false` and no seeded cast. No column to drop.

## Open Questions

- **Profile vs. boolean on the intent form:** ship just `useLocalModelPreset` (matches the skip path, minimal), or surface named performance profiles if `performance-profiles.ts` has ones worth choosing at creation? Leaning: boolean now, profile as a fast-follow if asked.
- **Factions as seed cast:** seed only characters/NPCs, or also factions (as non-PC entities)? Leaning: characters + NPCs only for `cast`; factions are world-ledger seeding, out of scope here.
- **beat_checker notification channel:** World-tab panel only, or also a push/realtime nudge to the GM? Leaning: panel + the existing story-activity surface; no new notification type in this change.
- **Where the unconfirmed auto-draft is stored** before the GM confirms — reuse whatever transient store `arc-plan-structure-and-ai-drafting` defined for an AI draft awaiting confirm, or a dedicated `turn_config.arc_plan_draft` key? Resolve against that change's final shape at apply time.
