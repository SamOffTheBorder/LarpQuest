---
sidebar_position: 4
title: Schema System
---

# Schema System

:::info Implemented in Phase 2
Entity Schema storage, validation, and dynamic form rendering shipped in [Phase 2](/phases/phase-2-universe-system). Universes are hand-authored in this phase — automatic derivation from research is [Phase 3](/phases/build-order#phase-3--research-pipeline).
:::

The schema system is how one engine runs every genre. A universe declares what an entity *is* in its own vocabulary, and the engine renders forms, validates state, and targets extraction from that declaration.

## Entity schema

```json
{
  "entity_types": {
    "character": {
      "label": "Character",
      "fields": [
        {"key": "name", "type": "string", "required": true},
        {"key": "description", "type": "text"},
        {"key": "cursed_technique", "type": "string", "label": "Cursed Technique"},
        {"key": "grade", "type": "enum",
         "values": ["Grade 4", "Grade 3", "Grade 2", "Grade 1", "Special Grade"]},
        {"key": "abilities", "type": "capability_list"},
        {"key": "cursed_energy", "type": "resource", "max": 100},
        {"key": "status", "type": "enum",
         "values": ["healthy", "injured", "critical", "incapacitated", "dead"]},
        {"key": "relationships", "type": "relationship_map"}
      ]
    },
    "faction": { "fields": [] },
    "location": { "fields": [] }
  }
}
```

Note what the engine sees here: `cursed_technique` is just a `string`, and `grade` is just an `enum`. The engine has no idea what a cursed technique is, and that is the point.

:::tip The schema is derived from research, not chosen from a menu
Stage 6 of the [research pipeline](/phases/build-order#phase-3--research-pipeline) proposes the schema based on what the universe actually is. A shonen universe gets `abilities[]`, `power_tier`, `drawbacks`. A mystery gets `knows[]`, `suspicion_level`, `alibi`. A political drama gets `faction_standing{}`, `secrets[]`, `leverage[]`.
:::

## Field types

These primitives are the **entire** engine vocabulary. Universes compose them; the engine never adds a domain-specific type.

| Type | Renders as | Extracted by | Used for |
|---|---|---|---|
| `string`, `text` | input / textarea | free text diff | names, descriptions |
| `enum` | select | value change | status, tier, rank |
| `number` | input | numeric diff | levels, counts, resources |
| `resource` | gauge | current/max diff | mana, stamina, ammo |
| `capability_list` | list editor | add/remove/status-change | powers, skills, spells, techniques |
| `relationship_map` | matrix editor | edge weight diff | trust, rivalry, affection |
| `knowledge_set` | tag list | fact added/removed | who knows what (mystery) |
| `standing_map` | matrix | reputation delta | faction politics |
| `tag_list` | chips | add/remove | traits, conditions, flags |
| `reference` | entity picker | link change | location, allegiance |

Adding a genre-specific type is a design failure. If a universe seems to need one, the correct response is to find which primitive it decomposes into.

Field-value validation dispatches on `field.type` alone (`buildEntityDataValidator` in `apps/web/src/lib/engine/schema.ts`) — an object of the eleven primitives above, compiled into a Zod validator at request time. The same function validates every universe; nothing in it, or anywhere it's called from, checks which universe it's validating.

`tag_list` renders as a real add/remove chip editor in the entity form (`field-renderer.tsx`); every other structured primitive (`capability_list`, `relationship_map`, `knowledge_set`, `standing_map`) still renders as a JSON textarea, a documented shortcut pending its own richer editor.

### Rolling a field: `rollPool` and the GM-only Roll control

`capability_list` and `tag_list` accept an optional `rollPool: string[]` a universe author declares the same way they'd declare `enum.values` — through the existing universe-schema JSON surface, no separate authoring UI. A field's roll bound is resolved by one function, `resolveRollBound(field)` in `schema.ts`, shared by the UI and (in principle) any future server-side check:

- `enum` rolls from its own `values` — no `rollPool` needed.
- `number` rolls from its declared `min`/`max` — only when at least one is set; a bound-less `number` isn't rollable.
- `resource` always rolls from `[0, max]`.
- `capability_list` / `tag_list` roll from `rollPool` when declared, otherwise they're not rollable.
- Every other primitive (`string`, `text`, `reference`, `relationship_map`, `knowledge_set`, `standing_map`) is never rollable.

This is how "easy button" presets for a universe's physical or personality traits work in general — a universe declares height, ethnicity, hair color, or gender as `enum` fields (a closed picklist), age as a `number` with a `min`/`max`, and personality traits as a `tag_list` with a `rollPool`. None of this is engine vocabulary; the engine only knows the eleven primitives above, and every one of these is just a field of one of them.

A field with a resolvable bound gets a small "Roll" button next to it that fills the input with a uniform-random pick — mechanical, free, no model call, no `usage_log` row. The control is rendered only for a story member with role `owner` or `gm`, computed once per page (not per field) and threaded down as a `canRoll` prop; a `player` never sees it, even on a character they control. This is enforced by simply not rendering the control — there is no separate roll server action, and a rolled value is written through the same field-edit path (and the same `buildEntityDataValidator` check) any other edit already goes through.

## The capability object

The most important composite type, used by any universe with progression. Phase 2 implements the lifecycle status; `cost`, `limits`, `unlocked_at_chapter`, and `gatekeeper_ruling` are future fields the [Gatekeeper](/architecture/validation-gatekeeping) will populate in Phase 6.

```json
{
  "id": "uuid",
  "name": "Hollow Purple",
  "status": "proposed|developing|available|mastered|lost|sealed"
}
```

The `status` field is what will make [capability gating](/architecture/validation-gatekeeping) possible in Phase 6: a character using a capability marked `proposed` or `developing` will be a blocking violation. In Phase 2, the `ability_unlock` progression model already enforces the lifecycle's legal transitions (see below) — the Gatekeeper adds a second, semantic layer of enforcement on top later.

## Progression models

Shipped as plugins, resolved through a dispatch table (`apps/web/src/lib/engine/progression-models.ts`) that mirrors the [turn-mode dispatch table](/architecture/turn-loop) exactly: callers resolve a model once by its slug and use what comes back, with no branch on which one they got.

Phase 2 registers exactly two, per the [build order](/phases/build-order#phase-2--universe-system):

| Model | Tracks | Status |
|---|---|---|
| `none` | Nothing — entities change only by direct edit or extraction | Implemented, Phase 2 |
| `ability_unlock` | `capability_list` items through `proposed → developing → available → mastered\|lost\|sealed`; other field types pass through unchecked | Implemented, Phase 2 |

Future models (not yet implemented) that Part 4 of the build plan anticipates, added the same way — a new dispatch-table entry, no change to any caller:

| Model | Tracks | Gatekeeper asks (Phase 6+) |
|---|---|---|
| `numeric_scaling` | Single power value | "Is this jump proportionate to what happened?" |
| `skill_tree` | Levels, stats, branches | "Do they have the prerequisites and the points?" |
| `resource_cost` | Consumable pools | "Can they afford this? What is depleted?" |
| `knowledge_state` | Facts known per entity | "Could they know this? Who told them?" |
| `relationship_web` | Weighted edges | "Is this shift earned by what has happened between them?" |
| `reputation` | Standing per faction | "Does this action plausibly move standing this much?" |

A third model, `gated_capability_ladder`, is registered for campaign import (`theoretical → developing → mastered|lost`, and every transition must cite a narrative-cause tag drawn from the universe version's `progression_config.causeTags`).

:::danger Design constraint
Adding a new progression model must require **zero** changes to the turn loop or to any caller of `resolveProgressionModel`. A model registers only what its own hooks need — Phase 2's two need just a transition-validation function.
:::

### Campaign import publishes canon and rules

The real campaign-import CLI recursively reads every Markdown file under the campaign's `rules/` directory, including NarutoLarp's `chakra-tracking.md`. The checked NarutoLarp inventory is four files: `chakra-tracking.md`, `house-rules.md`, `progression.md`, and `universe.md`. It preserves every relative path and original source in the new universe version's canon-bible input, which goes through the existing two `summarizer`-role compression calls at universe publication. Each source file also becomes one deterministic user-authored blocking validation rule (four for that inventory), so neither narrator context nor validation silently loses a campaign rule. The imported story uses the `campaign` chapter format and pins the resulting version's canonical summary and rules-only canon variants.

The chapter and character-sheet parsers remain deterministic and AI-free. Canon compression is the only model-backed import step, and it is the same Zod-validated universe-publication path used outside campaign import. An unreadable or absent rules corpus stops import before any write, rather than creating a partial universe. The imported story is set to the `campaign` chapter format for future turns.

### Compact entity creation

The entities page starts with one **New entity** type dropdown. Selecting a schema-defined type reveals only that type's existing schema-driven form; unselected types do not consume page space. An unpinned story uses the same control to reveal its freeform form.

### The Rules tab

Every story has a read-only `/stories/[storyId]/rules` page, in the story nav, visible to every member. It answers "what are the rules of this story?" in three sections:

1. **Hard rules** — the story's *effective* validation rule set: `applicableRules(researchRules, progressionModel)`, the exact set the validator loop evaluates (the engine's Standard Rule Pack plus the pinned universe version's research-derived `validation_rules`, filtered by `applies_when`). Each rule shows its id, source (`engine`/`research`/`user`), severity, and natural-language check. A rule disabled by a story-wide `canon_exceptions` row (both scopes null) is listed, marked disabled — not hidden. The universe version's `canon_bible_rules_only` content renders below as reference. No pinned universe → just the Standard Pack.
2. **Progression** — the active progression model's status ladder (each status and the statuses it may move to, terminal states marked) and its cause tags. It renders whatever `ProgressionModel.describe(progressionConfig)` returns — one code path, no branch on the model's name; a model with no ladder (`none`) shows an "unconstrained" message. `describe()` derives from the same transition table `validateTransition` enforces, so the page and the engine cannot disagree.
3. **Canon exceptions** — a read-only list of the story's ratified `canon_exceptions` rows (rule id, scope, note, who, when). Creating an exception stays on the [Consistency](/architecture/validation-gatekeeping) tab's override action; the Rules tab only displays the result.

Every section is read-only. No control on this page edits a rule, the progression model, the universe version, entity state, or a canon exception.

### The World tab

`/stories/[storyId]/world` is where the GM authors story state directly, with no model in the loop. Two owner/GM-only sections sit alongside the [World Advisor](/architecture/context-assembly) ask flow:

- **Set a canon fact** — a `set` or `remove` on one top-level `stories.world_ledger` key, with a value and a required note. Applied atomically by the `apply_gm_canon_edit` RPC, which also records the change as an `applied` row in the World request history (before/after ledger, the note as the question) and as a [`gm_canon_edit` canon exception](/architecture/validation-gatekeeping#gm_canon_edit--a-direct-gm-canon-edit) on the Rules tab. Operations follow the same shape and limits as an approved advisor patch (≤ 10 unique keys). No chapter is created; the pinned universe version is untouched.
- **Story direction — arc plan** — an ordered list of arcs stored in `turn_config.arc_plan`: whole-story plot arcs and per-character arcs together. Each entry has a name, a one-paragraph summary, its main characters (free text — the characters the arc centers on), a `downtime` / `plot` kind, and a GM estimate of `~N chapters` until it starts. A per-entry **Active now** checkbox marks the arcs that are running right now; any number can be active, and every active arc feeds the narrator. Two optional labels: **`track`** (a free-text grouping — a character name, a region, a campaign phase; purely organisational) and **`startsAfter`** (names an earlier arc this one is meant to follow — an advisory hint, not a gate). A `startsAfter` that names a missing/later arc, or the arc itself, is rejected on save. Every member reads the plan (read-only for players); only owner/GM edit it. Every arc marked active feeds the narrator as a [Story Direction section](/architecture/context-assembly#story-direction-gm-authored) — context, never a script. Nothing decrements the chapter estimate or flips `active`; the GM edits both as the story moves.
- **Arc visibility and scheduled beats.** Each arc also carries **`visibility`** — `shared` (default) or `gm_private`. A `gm_private` arc still drives the narrator when active, but is stripped from every player-facing surface and from the plan a non-GM member reads. An arc may carry an ordered list of **`beats`**, each a `summary`, a free-text **`trigger`** (the narrative condition that fires it — e.g. "a cell NPC dies in a fight the PC could not reach"), a **`status`** (`pending` → `armed` → `fired`, or `void`), a **`locked`** flag, and an append-only **`revisionNote`** trail. Nothing branches on a trigger's content. The lifecycle is propose-then-confirm: only the [post-publish beat check](/architecture/context-assembly#story-direction-gm-authored) moves a beat `pending` → `armed` (its trigger judged met by the chapter that just published, off the critical path, never blocking publication), and only an explicit owner/GM confirmation moves it `armed` → `fired`. A GM may `void` a beat to supersede it — the text is kept, not deleted, mirroring the campaigns' struck-through / dead-canon convention. A `locked` fired beat survives any later AI revision of the plan verbatim (prompt instruction plus an unconditional merge-back, the same double mechanism the premise pin uses). A malformed `beats` list degrades to that arc having no beats, never a broken plan.
- **Draft / edit the plan with AI** — "Draft with AI" (optional seed) and "Edit with AI" (a free-text instruction) call the model on the dedicated **`arc_planner` role** — a configurable text role that defaults to a hosted model (a full arc-plan generation is a single large JSON call, so it is not sent to the local strict-schema model), and a GM can repoint it per story in Model Settings. The call is Zod-validated against the arc-plan schema, one retry then a typed error, a `usage_log` row per attempt; the result loads into the editor rows **unsaved**. The GM reviews and presses **Save arc plan** to keep it — the AI never persists a plan. This is the same manual/AI split the [chapter lifecycle](/architecture/chapter-lifecycle) uses. A starter plan is also drafted automatically in the background when a [premise](/architecture/story-creation) is approved, from that premise's hooks; it lands on `turn_config.arc_plan_draft` (distinct from the live `arc_plan`, so it drives nothing) and the World tab pre-loads the editor from it with a *not live until you Save* banner.
- **Beats armed by the last chapter** — an owner/GM panel above the editor listing every `armed` scheduled beat across the plan. For each, the GM can *Confirm fired* (optionally locking it), or *Void* it if it did not actually land. The narrator is already treating an armed beat as imminent; this panel is where the GM makes the call.
- **A cast member's private trigger schedules its own beat.** When a [premise](/architecture/story-creation) proposes a kept cast member with a private trigger (a condition, never shown to players, under which something changes for that character), approval calls `addPrivateArmedBeat` directly — the same primitive a character-generator would use — which ensures a `gm_private` arc named for that character exists and appends one `armed` beat to it. A cut cast member's trigger is never scheduled.

## Reference images

Any story member can attach one or more reference images to any entity — story membership, the same permission that already governs editing that entity's other fields (there is no stricter "controlling player only" rule anywhere in entity editing today). Images are stored in Supabase Storage (private bucket `entity-reference-images`, path `story_id/entity_id/<uuid>.<ext>`) with a row in `entity_reference_images` recording the entity, story, storage path, and uploader; `apps/web/src/lib/engine/entity-images.ts` handles upload/list/delete. Any member may view an entity's reference images; delete is restricted to the uploader or a member holding role `owner`/`gm` — the one place this capability is stricter than ordinary field edits, since delete had no existing precedent to match.

Reference images are display-only in this capability: uploading one never invokes a model, writes no `usage_log` row, and is never fed into `illustrator` or a vision-capable role call. A later change can wire them into image generation as reference input; this one only stores and shows them.

## Universe versioning

Universes are versioned; forking arrives with the marketplace in Phase 8. Editing a universe inserts a new immutable `universe_versions` row rather than mutating the published one; a story pins to a specific `(universe_id, universe_version)` and upgrades only through an explicit owner action.

This exists so that a canon correction in chapter 41 cannot retroactively invalidate chapters 1–40. It shipped in Phase 2 — retrofitting it later would mean every existing story breaks the first time someone edits a universe. See [Universe Versioning](/architecture/universe-versioning).

## The proof

Phase 2's exit criterion is exactly this: two structurally incompatible universes run through the identical engine code, with no genre-specific branch anywhere in it.

The two fixtures (`apps/web/src/lib/engine/test-universes.ts`) prove it mechanically:

1. **Ashfall Legion** — power-scaling superhero, `ability_unlock`, `capability_list` + `resource` + `number` fields
2. **Wovenmere** — cozy social mystery, `none`, `knowledge_set` + `relationship_map` fields, zero combat vocabulary

Both validate through the same `buildEntityDataValidator` call and resolve their progression model through the same `resolveProgressionModel` call — see `genre-agnosticism.test.ts`, which scans engine source for any reference to a specific universe or genre-keyed branch and fails the build if one appears.

The three [launch templates](/phases/build-order#phase-3--research-pipeline) (Shonen Action, Locked-Room Mystery, Court Intrigue) are the same proof at full scale, once research-derived schemas exist in Phase 3.
