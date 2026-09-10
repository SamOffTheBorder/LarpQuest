## Why

The World tab today only lets a GM *ask* the AI World Advisor a question and then approve whatever ledger patch it proposes. A GM who already knows the fact they want to establish — "Tamarii has no siblings," "the Chūnin Exams are suspended after the border incident" — has no way to just write it. Worse, on a fully-local deployment the advisor's structured call frequently fails and returns "could not produce a valid answer," so the *only* canon-editing path is unreliable. And there is nowhere in StoryForge for a GM to record where the story is heading — the campaign's `chapters/index.md` "building to" notes, upcoming arcs, who's in them, whether it's downtime — so the narrator has no sense of trajectory beyond the last few chapters.

## What Changes

- **Direct canon edit on the World tab (owner/GM).** A GM sets or removes a top-level `stories.world_ledger` key with a value and a short note, applied immediately with no model call. It is recorded exactly as an approved advisor edit is — an `applied` `world_advisor_requests` row with the before/after ledger snapshot, `requester_id` = the acting GM, and the note stored as the request's `question` — so the World tab's history shows it alongside AI-assisted edits. It is **also** mirrored to a `canon_exceptions` row (`rule_id = 'gm_canon_edit'`, the note as `exception_note`, `created_by` = the GM), so it appears in the Rules tab's canon-exceptions list as part of the one "what has the GM changed?" view.
- **Story trajectory / arc plan on the World tab.** A GM authors a structured plan: an ordered list of upcoming arcs, each with a name, a one-paragraph summary of where the story is building, the characters involved, an `downtime` / `plot` kind, and an approximate chapter count until it starts (a GM estimate, not computed). Stored on the story (`turn_config.arc_plan`). Every member can read it on the World tab; only owner/GM can edit it.
- **The arc plan feeds the narrator.** The current/next arc's name, summary, character list, kind, and "~N chapters away" are rendered into the assembled turn context so the narrator knows the direction. In the `campaign` chapter format this sits with the open-threads / direction material; in `standard` format it is still supplied as a "story direction" section. It never overrides player actions or the Gatekeeper — it is context, like tone directives.
- **The World Advisor's AI ask is unchanged.** Direct authoring is added beside it; the ask-a-question flow, its schema, and its approve step are untouched.

## Capabilities

### New Capabilities
- `world-authoring`: The World tab's GM-direct authoring surface — setting/removing a world-ledger fact with a note and no model call (recorded as an applied edit and mirrored to canon exceptions), and authoring a structured story-trajectory arc plan that every member can read and that feeds the narrator's context.

### Modified Capabilities
- `canon-exceptions`: A `canon_exceptions` row MAY be written by a direct GM canon edit (`rule_id = 'gm_canon_edit'`), not only by an override of a validation flag or a Gatekeeper verdict. The append-only, owner/GM-only, reason-required shape is preserved — the GM's edit note is the reason.
- `context-assembly`: The assembled turn context adds a story-direction section derived from the current/next entry of the story's arc plan (name, summary, characters, kind, approximate distance) when a plan exists, so the narrator has the GM's stated trajectory.

## Impact

- **Migration**: extend `apply_world_advisor_edit` — or add a sibling `apply_gm_canon_edit(p_story_id, p_user_id, p_operations jsonb, p_note text)` — that creates the `world_advisor_requests` row in `applied` state, applies the operations to `stories.world_ledger`, snapshots before/after, and inserts the `canon_exceptions` mirror row, all in one transaction, with the owner/GM check inside the function. `world_advisor_requests` already has every column needed; no new column there. `turn_config` is opaque jsonb — `arc_plan` rides it, no migration for the plan.
- **`apps/web/src/lib/engine/world-advisor.ts`** (or a new `world-authoring.ts`): `applyGmCanonEdit(storyId, userId, operations, note)` and `getArcPlan(storyId, userId)` / `setArcPlan(storyId, userId, plan)` with an `arcPlanSchema` (Zod). The operations reuse `worldLedgerOperationSchema`.
- **`apps/web/src/app/stories/[storyId]/world/`**: `page.tsx` also loads the arc plan; `world-advisor-panel.tsx` (or new sibling panels) gains a "Set a canon fact" form and an "Upcoming arcs" editor, both owner/GM-gated; the arc plan renders read-only for players.
- **`apps/web/src/lib/engine/context.ts`** + **`turns.ts`**: `buildTurnContext` reads `turn_config.arc_plan`; `assembleContext` renders the story-direction section from the first not-yet-started arc (or the marked-current one).
- **`apps/web/src/lib/engine/turn-modes.ts`**: the `campaign` structural tail's open-threads guidance references the story direction when present (still one shared tail, no mode branch).
- **Docs**: `docs/docs/architecture/` — the World tab now has GM-direct canon authoring and an arc plan; cross-reference from `validation-gatekeeping.md` (the `gm_canon_edit` exception) and `context-assembly.md` (the direction section).
- **No new AI role. No model call in either new path.** No engine conditional on genre, universe, or media type — the direction section is rendered from plain plan data, gated only on "a plan exists".

## Non-goals

- **No AI-generated arc plan.** The GM writes it. There is no "suggest arcs" button; that would be a separate feature.
- **No automatic arc advancement or chapter counting.** The "~N chapters away" is a GM estimate stored as text/number; nothing decrements it or promotes the next arc when a chapter publishes.
- **No change to the World Advisor's AI ask flow**, its `worldAdvisorResponseSchema`, or its approve step. This adds a parallel direct path.
- **No per-character or per-arc permissions.** Owner/GM edit the whole plan and any ledger key; players read.
- **No structured entity linkage for arc characters.** The "characters involved" list is free text (names), not entity-id references — a GM plans in names, and an arc may include characters not yet created as entities.
- **No new world-ledger value validation.** A direct canon edit writes whatever JSON value the GM supplies under the key, same as the advisor's approved patch does today.
- Phase: **Phase 8 (Polish)** — GM authoring tools over the Phase 8 World Advisor and the Phase 1 world ledger; no new phase mechanics.
