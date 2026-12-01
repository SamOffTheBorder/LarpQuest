---
sidebar_position: 12
title: Turn Modes
---

# Turn Modes

Same loop, different prompt template and extraction targets. See [The Turn Loop](/architecture/turn-loop) for the eleven-step loop every mode shares — nothing here changes step 1 (open), 2 (submit), 3 (assemble), 5 (validate), 7 (publish), or 8 (extract). Only step 4 (generate)'s system prompt and step 8's extraction targets vary.

## The dispatch table

```ts
export interface TurnMode {
  name: string;
  systemPrompt: (story: TurnModeStoryContext) => string;
  extractionTargets: readonly string[];
}

const TURN_MODES: Record<string, TurnMode> = {
  freeform: FREEFORM,
  action: ACTION,
  scene: SCENE,
  investigation: INVESTIGATION,
  dialogue: DIALOGUE,
  montage: MONTAGE,
};
```

`resolveTurnMode(mode)` looks the name up and returns what's there. The turn loop calls it and uses the result — it contains no branch on which mode it got, and none on genre, universe, or media type, because those are not inputs to the engine at all. Phase 1 registered exactly one entry, `freeform`; Phase 7 added the other five from build plan Part 9. Adding a later mode is a new entry in this table and **no change to the turn loop**.

## The six modes

| Mode | Player submits | Narrator produces | Extractor targets |
|---|---|---|---|
| `action` | Intended action | Resolution with consequences | Capabilities, injuries, resources, deaths |
| `scene` | Intent/emotional goal | A scene, unresolved | Relationships, emotional state, revelations |
| `investigation` | Line of inquiry | Information gated by tracked knowledge state | Knowledge state, evidence, suspicion |
| `dialogue` | What they say/attempt | Conversation turn | What was revealed, standing shifts |
| `montage` | Focus area | Time skip, development summary | Progression across a span |
| `freeform` | Anything | Anything | Generic diff |

Every mode's prompt shares one tail: content-rating and conflict-policy instructions (Phase 1/5), and, when the turn had any Gatekeeper-evaluated proposals, a section reflecting each verdict in the prose (Phase 6). Modes differ only in the lines that precede that shared tail — what the mode asks the model to treat a submission as, and what it asks the model to produce.

## Chapter format is separate from turn mode

`stories.turn_config.chapter_format` controls the shape of the narrator's output. It is `standard` by default; an owner or GM can select `campaign` at story creation or from the story page. The setting affects only later generations and never rewrites existing chapters.

For `campaign`, the shared prompt tail requires the same structure for all six modes:

- the submitted player choices at the top;
- a Reality Check for each action, using any Gatekeeper verdict as the answer, explaining it through the world's rules or a known precedent and naming any catch in one line without revealing the outcome;
- one titled section per participating PC;
- a `## STATUS` table whose resource column comes from the first `resource` field on the universe's `character` schema, followed by **What moved** and **Open threads**;
- a `## Options` block with 2–4 concrete actions per participating PC, each grounded in that character's current state and the open threads, differing in approach, target or risk, and carrying no risk labels; and
- a complete 1,500–3,000-word chapter.

This is one config-gated tail appended by `policyAndRulingLines`; it is not a seventh mode and contains no branch on genre, universe, or media type. An absent or malformed value reads as `standard`, whose system prompt remains unchanged.

## Investigation mode's gating is a prompt instruction, not an engine mechanism

"Information gated by clue graph" (Part 9) is the one mode with behavior beyond prompt text. Rather than inventing a new schema concept for clue graphs, `investigation` mode's system prompt instructs the narrator to reveal only information the acting entity's own tracked knowledge-state field supports — phrased generically, with no reference to what that field is actually called in any given universe:

> Only reveal information the entity's own tracked knowledge state qualifies it for. Do not let a character learn something their prior investigation has not earned, regardless of what would be dramatically convenient.

A universe wanting this mode defines its own knowledge-state field the same way it defines any other [Entity Schema](/architecture/schema-system) field — no new engine mechanism. A universe with no such field simply makes the instruction inert: generation proceeds normally, degrading gracefully to ordinary reveal behavior rather than erroring. The engine does not validate that a universe's schema supports a mode it's running in, matching how the engine doesn't validate schema fit anywhere else either.

## Mode switching

A story's active mode lives in `stories.turn_config.active_mode`, a jsonb key rather than a dedicated column — `turn_config` already existed as a loose bag for turn-level policy (Phase 5's `absent_policy`), and mode is only ever read at turn-creation time, never filtered or joined on.

```ts
export async function switchTurnMode(
  storyId: string,
  userId: string,
  newMode: string,
): Promise<ModeChangeRecord>
```

`switchTurnMode` is owner/GM only (`requireRole(['owner', 'gm'])`), rejects an unregistered mode name before writing anything, and does two things: updates `turn_config.active_mode` (jsonb-merged, so `absent_policy` and any other existing key survives), and inserts a row into `turn_mode_changes` recording the previous mode, the new mode, and who changed it.

### Effective from the next turn, not retroactive

`openTurn` resolves a turn's mode as `options.mode ?? readActiveMode(story.turn_config) ?? 'freeform'`, read fresh at the moment the turn is created. That's the entire mechanism for "takes effect starting with the next turn": there is no separate pending-mode state, no flag, nothing to reconcile. A turn already `open`, `locked`, `generating`, `validating`, or `published` when a switch happens is unaffected, because its `mode` column was already written at its own creation and nothing after that point ever touches it.

```
Turn 1 (scene) ──published
Turn 2 (scene) ──published
        │
        ▼
  [GM switches active_mode: scene → investigation]
        │
        ▼
Turn 3 (investigation) ──published    ← reads the new active_mode at creation
Turn 4 (investigation) ──published
        │
        ▼
  [GM switches active_mode: investigation → action]
        │
        ▼
Turn 5 (action) ──published
```

Turns 1–2 stay `scene` forever; turns 3–4 stay `investigation` forever. The switch only ever affects turns that don't exist yet.

### Why a new table instead of `entity_history`

`entity_history.entity_id` is `not null references entities(id)` — a mode switch is a story-level event with no entity to attach to. Rather than loosening a column that's load-bearing for rollback everywhere else, `turn_mode_changes` mirrors `entity_history`'s exact shape and RLS pattern (append-only: select for any member, insert for owner/GM, no update or delete policy for any non-service-role caller) without the entity requirement it doesn't need.

## Extraction already varied by mode — this phase proved it

The extraction worker (`extraction-worker.ts`) reads a chapter's own stored `turn_mode` and resolves its `extractionTargets` the same way the turn loop resolves a mode's system prompt — this was already true before Phase 7, since `TurnMode.extractionTargets` existed from Phase 1 as "opaque strings the engine passes through and never interprets." What Phase 7 added is the first test proving it: two chapters in different modes produce extractor prompts carrying different target lists, something Phases 1–6 had no way to exercise with only one mode registered.
# Fight pacing and chapter structure

Combat pause values are `never`, `turning_point`, `before_first_blow`, and `opening_call`. Serious fights take at most five player stops; `before_first_blow` targets two to five and `opening_call` one to five, including the opening stop, while a player's own choice can end a fight early. `opening_call` has no first-chapter minimum line; `before_first_blow` retains it after the first stop. Trivial fights resolve in one chapter. `never` resolves fights without player stops.

The previous campaign chapter carries its stop count in the STATUS fight line. Only the parsed integer is passed to the system prompt. Automatic turning-point continuation is allowed for `never` and `turning_point`, including unknown values which fall back to `turning_point`; it is disabled for `before_first_blow` and `opening_call`.

All formats receive fight craft instructions based on established capabilities and the story's own resource or condition bands. Campaign fight chapters add a pre-fight block, ordered phases, fight standings and a fight line. Their closing call follows any coda in the final phase. Campaign chapters also start with a scene line and keep scaffolding to about a fifth of the chapter.


Resource regeneration follows the story's system. With a tracked resource label, slow, standard and fast restore roughly 5%, 10% and 25% of the maximum per non-fighting turn. Without one, they move each character one tiredness band toward fresh after every third, every second or each non-fighting turn, respectively. No recovery occurs during a fight, and the status block shows the result. `none` adds no recovery instruction.
