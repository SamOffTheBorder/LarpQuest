## Context

A premise generates prose that reads well and plays badly: a cast member is a name plus two sentences with no operable state, a hook is a mood with no condition attached, and a pinned universe's own schema is never consulted until a kept cast member is created after the story already exists.

Three primitives already exist that this change is a *caller* of, not a builder of:

- `beats` on an arc (`world-authoring.ts`): `{ summary, trigger, status, locked, revisionNote }`, lifecycle `pending → armed → fired`/`void`.
- `addPrivateArmedBeat(storyId, userId, arcName, { summary, trigger, note? })`: ensures a `gm_private` track arc named for `arcName` exists and appends one `armed` beat to it. Built specifically so a character-creation-time trigger condition has somewhere to go.
- `buildEntityDataValidator(entitySchema, entityType)` (`schema.ts`): compiles a universe version's entity schema into a Zod validator, dispatching only on the engine's eleven bounded field-type primitives (`resource`, `capability_list`, `number`, …). Already called by `createEntity` at approval time.

The premise review UI (`premise-review.tsx`) already special-cases one section — `cast` — with its own list component (`CastList`) instead of forcing it through the generic single-textarea-per-section editor (`SectionBody`/`toEditableText`) that every other section uses. That precedent is what this design reuses for hooks.

## Goals / Non-Goals

**Goals:**
- A generated cast member arrives with fields an engine or a GM can act on: bounded capabilities, a refusal, a tell, and (optionally) a private trigger condition — without hardcoding any universe's vocabulary for what those things are called.
- A generated hook carries a checkable condition (`gate`), not just a description, so it can become a real `beats` entry instead of arc-plan prose.
- A GM sees, at premise-review time, whether their pinned universe's schema would reject a proposed cast member — before approving, not after a silent per-member creation failure.
- Ask the model an explicit structure question (how many independently-acting threads, and what they converge toward) that applies to any story, not a genre-specific menu.

**Non-Goals:**
- Building the `character-generator` change's fuller post-creation character sheets. This only touches what the premise proposes at creation time.
- Making the schema check block approval. `createEntity`'s existing hard validation at approval remains the actual gate; this adds an earlier, informational pass only.
- Any new arc/beat primitive. `addPrivateArmedBeat` and `beats` already do everything this needs.
- Enum-ifying capabilities, refusals, tells, or gates. All new fields stay free text, exactly like `description` and `toneGuidance` today — CLAUDE.md constraint #1 forbids introducing a fixed vocabulary here.

## Decisions

### D1: Cast operable fields are free text, structured only by count/shape — never a controlled vocabulary
`capabilities` is `{ name: string; limit: string }[]` (bounded, e.g. max 6), `refusal` and `tell` are single optional strings, `privateTrigger` is an optional `{ summary: string; trigger: string }` (matching `beats`' own two-field shape exactly, so no translation layer is needed at approval). None of these fields have an enum, a fixed list, or a per-genre branch — a "capability" can be anything the model chooses to write, exactly like `premiseCastMemberSchema.type` already is. This keeps genre-agnosticism intact by construction rather than by convention.

**Alternative considered:** typed capability objects mirroring `schema.ts`'s field primitives (`resource`, `capability_list`, …) directly. Rejected: the premise exists *before* a universe's schema is guaranteed to exist (freeform stories have none), so cast fields cannot depend on a schema being present. Free text degrades gracefully to "no schema, just flavor," while a schema-typed field would have nothing to conform to in the freeform case.

### D2: Hooks become `{ description, gate }`, rendered by a dedicated `HookList` component
Mirrors the existing precedent: `cast` already gets `CastList` instead of the generic `SectionBody`/`toEditableText` string-array path, specifically because a cast member is structured data, not a line of prose. A hook-with-a-gate is now the same kind of thing. `HookList` renders each hook's description and gate, and (like `CastList`) is exempted from the generic single-textarea "Edit" button — editing a hook's two fields gets its own small inline form, not a shared free-text edit.

**Alternative considered:** keep `hooks` as `string[]` and ask the model to embed the gate in the same string ("Hook — fires when: ..."). Rejected: this is exactly the "mood, not a trigger" problem restated — nothing then reliably extracts the gate for `seedStarterArcPlan` to use as a `beats` trigger, so the fix would be cosmetic rather than structural.

**Alternative considered:** two parallel arrays (`hooks: string[]`, `hookGates: string[]`, same length, joined by index). Rejected: two same-length arrays that must stay in sync is exactly the kind of implicit coupling Zod object arrays exist to avoid, and it would not survive a partial edit or reorder.

### D3: A cast member's private trigger becomes an armed beat at approval, via `addPrivateArmedBeat` — not at generation time
The model proposes a `privateTrigger` as part of the generated document (still just data, reviewable/cuttable like any other cast field). Only on `approvePremise`, for cast members that end up **kept**, does the engine call `addPrivateArmedBeat(story.id, userId, member.name, { summary, trigger, note: 'Scheduled at character creation.' })` — one call per kept member with a private trigger, right where `createEntity` already runs in the same loop. A cut cast member's trigger is simply never wired through, same as the rest of a cut member's data.

**Alternative considered:** wire the beat at generation time, before the GM has reviewed anything. Rejected: the beats system's whole design is propose-then-confirm (arc-plan drafts stash to `arc_plan_draft`, not live `arc_plan`, until the GM saves); firing a live `armed` beat for a character the GM might cut moments later would violate that discipline and could arm a beat with no corresponding character.

### D4: The pre-review schema check is informational, attached to the draft, never a validation gate
After generation (and after regeneration), if the input has a pinned `universeId`, each generated cast member's `{ role, description }`-shaped free text is *not* what gets checked — only fields that map onto the universe's own schema are meaningful to check, and a premise cast member has no schema-shaped `data` yet (that's synthesized at `createEntity` time from `role`/`description`). So the check here is narrower than `createEntity`'s: it validates the proposed `type` against `entitySchema.entity_types` (does this universe even define this entity type?) and, for any capability the model attached, whether the universe schema's `capability_list`/`resource` fields exist at all for that type — a coarse "would this even fit" pass, not a full field-by-field validation (which needs the real `data` shape `createEntity` builds, not the premise's flatter cast shape). Results are stored as a `warnings: string[]` list per cast member on the draft (empty array = no concern), read-only, never blocking Keep/Cut/Edit.

**Alternative considered:** build the full `data` object at premise-generation time and run the exact same `buildEntityDataValidator` check `createEntity` runs. Rejected: that requires deciding the entity's full field mapping (which prompt field goes to which schema key) before the GM has even reviewed the section — a decision that belongs to `createEntity`'s existing mapping logic, not a duplicate one built here. The coarse type-existence check catches the concrete failure mode observed (a cast member's proposed type/capability doesn't exist in the pinned universe at all) without needing to solve full field mapping twice.

### D5: The structure question is asked in the prompt only, not captured as a new `PremiseInput` field
The GM does not pick a party count from a control — that would be one step from a genre/format picker. Instead the system prompt asks the model to decide, from the GM's own pitch, whether the story runs one thread or several, and if several, what they converge toward — the same way `toneGuidance` and `openingSituation` are already model-decided outputs, not GM-set inputs. The result is folded into the existing `setting`/`openingSituation` prose rather than becoming a new top-level section — introducing a seventh reviewable section (`structure`) for what is really one or two sentences would add review-UI surface for a marginal gain, whereas the *existing* opening-situation prose becoming structurally aware makes every downstream read of it (the starter arc plan, the GM) better for free.

**Alternative considered:** a new `structure` premise section, reviewable like the other six. Rejected: it's the single largest UI/schema-surface item for the smallest of the four changes in this proposal; folding the question into the prompt for `setting`/`openingSituation` gets most of the benefit (the model actually reasons about party count and convergence) without adding a seventh section, a seventh accept/cut button, and a seventh merge-on-regenerate path.

## Risks / Trade-offs

- **[Risk] Free-text `capabilities`/`refusal`/`tell` could still come back as vague as today's `description`.** → Mitigation: the prompt gives one worked shape per field (a capability names its limit explicitly; a refusal states a concrete circumstance) the same way `openingSituation`'s "something is already happening" instruction already steers away from vagueness. This is a prompt-quality risk that no schema change can fully close, and is explicitly bounded scope — see Non-Goals.
- **[Risk] The coarse pre-review schema check (D4) gives a false sense of completeness** — it doesn't catch everything `createEntity`'s full check would. → Mitigation: labeled explicitly in the UI as "may not create cleanly" rather than "will fail" / "is valid", and `createEntity`'s existing hard check and failure-reporting path (`FailedCastMember`) are unchanged and remain authoritative.
- **[Risk] `HookList` is a second special-cased section component (after `CastList`), growing `premise-review.tsx`'s bespoke surface.** → Mitigation: the two share enough shape (an array of small objects, each independently editable) that a shared generic "structured list section" abstraction is a reasonable follow-up refactor once a third such section exists — not worth generalizing for two.
- **[Trade-off] `privateTrigger` on a cast member duplicates the *shape* of `beats.trigger`/`summary` but is a separate schema, not a shared type.** Accepted: `premiseCastMemberSchema` living in `premise-schema.ts` importing a type from `world-authoring.ts` (a `server-only` module with DB calls) would pull a server-only dependency into a schema file explicitly documented as having none. Duplicating the two-field shape is cheaper than restructuring `world-authoring.ts`'s exports to separate its pure types from its server code.

## Migration Plan

No database migration. All new fields ride existing jsonb (`story_premise_drafts.input`/`.premise`; `stories.turn_config.arc_plan` for the beats `addPrivateArmedBeat` writes). Every new schema field is optional with a safe default, so a draft written before this change still parses under the new schema (`capabilities: []`, `refusal`/`tell`/`privateTrigger` absent, hooks lacking a `gate` treated as `gate: ''` — see Open Questions).

Rollback is deleting the change's code; no stored data becomes invalid, since nothing here is required.

## Open Questions

- Existing stored drafts have `hooks.content` as `string[]`; this change makes it `{ description, gate }[]`. Resolve at implementation time: either (a) a lenient union in `premiseDocumentSchema` that upgrades a bare string to `{ description: <string>, gate: '' }` on read, or (b) accept that pre-existing drafts (there are none in production yet — this ships before general availability) simply don't need backward compatibility. Leaning (a) since it's cheap and removes any doubt.
- Whether `capabilities` should cap at a fixed count (proposed: 6) or scale with `castSize`/story complexity — default to a fixed small cap consistent with `beats`' own `.max(50)` and `characters`' `.max(30)` precedent; revisit only if real use shows it's wrong.
