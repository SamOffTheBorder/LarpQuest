## Why

A campaign like NarutoLarp keeps its hard rules — the fixed backdrop every chapter must respect (`rules/universe.md`), the progression ladder (`rules/progression.md`), and the ratified departures from canon (`canon-exceptions.md`) — as a coherent set a GM and players can read. StoryForge holds the equivalent data (`universe_versions.canon_bible_rules_only`, `.validation_rules`, the `canon_exceptions` table, and the progression model) but scatters it: the progression ladder is on a fresh Progression tab, canon exceptions are only visible piecemeal inside the Consistency workflow, and the canon rule set is nowhere in the UI at all. There is no single place to answer "what are the rules of this story?".

## What Changes

- **The per-story Progression tab is renamed "Rules"** and its route moves from `/stories/[storyId]/progression` to `/stories/[storyId]/rules`. It stays read-only and visible to every member.
- **The Rules tab gains three sections:**
  1. **Hard rules** — the story's *effective* validation rule set for its active progression model (the engine's Standard Rule Pack plus the pinned universe version's research-derived `validation_rules`, filtered by `applies_when`, exactly as the turn loop assembles them), each shown with its id, source (engine / research / user), severity, and natural-language check; plus the universe version's `canon_bible_rules_only` prose rendered as reference. A rule disabled by a story-wide `canon_exceptions` row is marked disabled, not hidden. When the story has no pinned universe, this section states there is no canon rule set and shows only the always-on Standard Rule Pack.
  2. **Progression** — the status-ladder-and-cause-tags view unchanged from what `progression-view` already renders, moved under this tab.
  3. **Canon exceptions** — a read-only list of the story's `canon_exceptions` rows: rule id, the entity and/or capability the exception is scoped to (or "story-wide"), the exception note, who created it, and when.
- **The Consistency tab is unchanged.** It remains the place a GM *creates* an override from a validation flag or a Gatekeeper verdict; the Rules tab only *displays* the ratified `canon_exceptions` that result.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `progression-view`: Broadened from a Progression-only tab to a "Rules" tab at `/stories/[storyId]/rules` that also renders the story's effective validation rule set (with canon-exception disable state) and its list of ratified canon exceptions. Still read-only, still every-member, still resolving the progression model through the dispatch table with no per-model branch. The route rename and the two added sections are the requirement change.

## Impact

- **`apps/web/src/app/stories/[storyId]/progression/`** → renamed to **`apps/web/src/app/stories/[storyId]/rules/`**; `page.tsx` heading, nav link label, and any internal `/progression` links updated to `/rules`.
- **`apps/web/src/app/stories/[storyId]/page.tsx`**: the nav `<Link>` label "Progression" → "Rules", href → `/stories/[storyId]/rules`.
- **`apps/web/src/lib/engine/canon-exceptions.ts`**: add a `listCanonExceptions(storyId, userId)` read (RLS on `canon_exceptions` already restricts to story members via `story_members`; this is a plain member-gated select, same pattern as `getStoryProposalHistory` in `consistency-report.ts`).
- **`apps/web/src/lib/engine/rule-engine.ts`**: no change — `applicableRules(researchRules, progressionModel)` already returns the effective set; the Rules page calls it. Whether a rule is disabled by a story-wide exception is derived on the page from the `canon_exceptions` list (a row with null `entity_id` and null `capability_id` whose `rule_id` matches).
- **`apps/web/src/lib/engine/universes.ts`**: no change — `getUniverseVersion` already returns `canonBibleRulesOnly` and `validationRules`.
- **Docs**: `docs/docs/architecture/schema-system.md` — update the "Progression tab" note to the "Rules tab" and its three sections; cross-reference from `validation-gatekeeping.md` (canon exceptions) and `campaign-import.md`.
- **No migration. No schema change. No new AI role.** No engine conditional on genre, universe, or media type — the rule list is filtered only on the bounded `applies_when.progression_model_in` vocabulary that already exists, and the progression model still resolves through the dispatch table.

## Non-goals

- **No editing from the Rules tab.** Every section is read-only. Rules are a universe-version property; canon exceptions are created only through the existing Consistency override action.
- **No moving the override workflow.** The "Override this flag / verdict" buttons and their reason prompt stay on the Consistency tab. The Rules tab does not gain a create/delete affordance for exceptions.
- **No new rule authoring.** This surfaces the effective rule set; it does not let a user add, edit, or reorder a rule.
- **No full canon-bible rendering.** Only `canon_bible_rules_only` (the rules extract) is shown, not the full `canon_bible_summary` narrative. A future change could add a separate Canon reference view.
- **No change to how rules are evaluated at turn time.** The Rules tab reads the same `applicableRules` output the validator loop uses; it does not alter evaluation, suppression, or the turn loop.
- Phase: **Phase 8 (Polish)** — a transparency surface over the Phase 2 universe rule set, the Phase 2 progression system, and the Phase 6 canon-exception mechanism. No new phase mechanics.
