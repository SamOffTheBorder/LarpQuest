## Why

A generated premise reads well and plays badly. Its cast is two sentences of description with no operable state, its hooks are moods ("tension simmers between them") rather than anything that can actually fire, and nothing checks a pinned universe's own schema until a kept cast member is created after the story already exists — by which point a schema violation is a failure to report, not a chance to fix. The `beats` primitive (scheduled-beat arcs with narrative trigger conditions, `armed`/`fired`/`void` lifecycle) already exists in `world-authoring.ts` and a background starter arc plan is already drafted from a premise's hooks at approval — but the premise itself never produces hooks or cast state shaped to feed either one well. This is universe-agnostic: every universe with an entity schema wants its cast members to arrive with the schema's own fields filled in, not prose, and every campaign wants its hooks to be conditions that can be checked, not themes.

## What Changes

- **Structure question in the premise prompt.** Ask how many independently-acting threads/parties the story runs and, if more than one, what they converge toward. Genre-neutral — a party count and a convergence point apply to any story, not a specific universe's vocabulary of "cells" or "teams."
- **Gate-shaped hooks.** Each hook gains a `gate` (what must genuinely happen on-page before it fires) alongside its existing free-text description, matching the shape `beats` already uses (`summary` + `trigger`). `seedStarterArcPlan` threads a hook's `gate` into the drafted arc's beat `trigger` instead of losing the condition into arc prose.
- **Operable cast fields.** `premiseCastMemberSchema` gains: a short list of capabilities-with-limits (free text, no universe vocabulary hardcoded), one hard refusal, one behavioral tell, and one GM-private trigger condition. The private trigger is never shown to players; on approval, a kept cast member with one gets wired through the existing `addPrivateArmedBeat` primitive as an `armed` beat on a `gm_private` arc named for that character — no new primitive needed, just a caller.
- **Pre-review schema check against a pinned universe.** When a universe is pinned, generated cast entries are validated against that version's `entity_schema` via the existing `buildEntityDataValidator` immediately after generation, and any entry that doesn't fit is flagged inline on the review page before the GM ever approves it — not discovered as a silent per-member creation failure after the story already exists. This does not replace the existing approval-time validation in `createEntity`; it adds an earlier, informational pass.
- **BREAKING (schema-level, within an unshipped/reviewable surface):** `premiseCastMemberSchema` and the hooks section gain new fields. Existing stored drafts still parse — every new field is optional with a safe default — so no migration is required, but the review UI's rendering of cast/hooks changes shape.

## Capabilities

### New Capabilities
(none — this extends existing capabilities rather than introducing a new domain)

### Modified Capabilities
- `story-premise`: the premise prompt asks for story structure and gate-shaped hooks; `premiseCastMemberSchema` gains operable fields (capabilities-with-limits, a refusal, a tell, a private trigger); approval wires a cast member's private trigger into a `gm_private` armed beat; a pinned universe's schema is checked against generated cast before review, informationally.

## Impact

- **Code:**
  - `apps/web/src/lib/engine/premise-schema.ts` — `premiseCastMemberSchema` gains `capabilities`, `refusal`, `tell`, `privateTrigger` (all optional, free text); hooks move from `string[]` to a small object (`description` + `gate`) or gain a parallel gate field; `PremiseInput` gains no new fields (structure is asked in the prompt, not captured as GM intent).
  - `apps/web/src/lib/ai/premise-prompt.ts` — system prompt asks for structure (thread/party count + convergence) and gate-shaped hooks; per-cast-member instructions ask for capabilities-with-limits, a refusal, a tell, and a private trigger condition.
  - `apps/web/src/lib/engine/premise.ts` — `approvePremise` wires each kept cast member's `privateTrigger` (if present) through `addPrivateArmedBeat`; `seedStarterArcPlan`'s seed text includes hook gates; a new pre-review schema-check step runs `buildEntityDataValidator` per generated cast member when a universe is pinned and attaches non-fatal warnings to the draft.
  - `apps/web/src/lib/engine/premise-drafts.ts` — draft gains a field (or reuses an existing warnings slot) to carry the schema-check results to the review page.
  - Review UI (`apps/web/src/app/stories/new/[draftId]/*`) — renders the new cast fields, hook gates, and any schema-check warning per cast member.
- **No migration.** All new fields ride the existing `story_premise_drafts.input`/`.premise` jsonb; `arc_plan`'s `beats`/`visibility` already exist from the prior change.
- **Ordering:** builds on `story-creation-universe-cast-and-scheduled-beats` (the `beats` primitive, `addPrivateArmedBeat`, `seedStarterArcPlan`) — apply after that change, or alongside it if still unarchived.

## Non-goals

- No character-generator work. This only changes what the *premise* proposes at story creation; the (separately blocked) `character-generator` change that produces fuller sheets post-creation is untouched.
- No new engine primitive for beats or private arcs — `addPrivateArmedBeat` and `arc_plan`'s `beats`/`visibility` already exist; this change is a caller of them, not a builder.
- No enforcement that a schema-check warning blocks approval. The check is informational at premise-review time; `createEntity`'s existing hard validation at approval time is unchanged and remains the actual gate.
- No changes to the arc-planner's own AI drafting logic (`draftArcPlan`/`reviseArcPlan`) beyond the seed text it receives.
