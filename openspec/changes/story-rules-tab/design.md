## Context

The `progression-view-and-gm-notes` change (not yet archived) added `/stories/[storyId]/progression` — a read-only, all-members tab rendering `resolveProgressionModel(slug).describe(config)`. This change renames it "Rules", moves the route to `/rules`, and adds two sections around the existing progression one.

The data all exists:

- **Hard rules.** `rule-engine.ts` exports `applicableRules(researchRules, progressionModel)` → `[...STANDARD_RULE_PACK, ...researchRules].filter(applies)`. That is exactly the effective set the validator loop evaluates. `getUniverseVersion` returns `validationRules: Rule[]` and `canonBibleRulesOnly: Record<string,unknown> | null`. A `Rule` is `{id, source: 'engine'|'research'|'user', check: string, severity: 'block'|'warn'|'log', applies_when?}`.
- **Canon exceptions.** `canon_exceptions` rows (`rule_id`, nullable `entity_id`, nullable `capability_id`, `exception_note`, `created_by`, `created_at`) with RLS `is_story_member(story_id)` for select. `canon-exceptions.ts` has `CanonExceptionRecord` + `toCanonException` but no list function — `consistency-report.ts`'s `getStoryProposalHistory` is the pattern to copy.
- **Progression.** Unchanged from what already ships.

Constraints: no engine branch on genre/universe/media type (the rule filter is on `applies_when.progression_model_in` only, already generic); no new persisted state, so no migration and no new RLS; no model call.

## Goals / Non-Goals

**Goals:**
- One read-only tab that answers "what are the rules of this story?": the effective validation rule set, the progression ladder, and the ratified canon exceptions.
- The hard-rules section shows the *same* set the validator uses — no second rule assembly that could drift.
- A rule turned off by a story-wide canon exception reads as disabled, not vanished.
- Zero schema change; the Consistency override workflow is untouched.

**Non-Goals:**
- Editing rules, the progression model, or canon exceptions from this tab.
- Moving the override buttons off Consistency.
- Rendering the full `canon_bible_summary` narrative (only the rules extract).
- Any change to turn-time rule evaluation or suppression.

## Decisions

### D1. Rename the route by moving the directory; keep one page, three sections

`app/stories/[storyId]/progression/` → `app/stories/[storyId]/rules/`. `page.tsx` keeps its shape (server component, `requireUser` + `getStory` → `notFound()` for non-members) and grows two sections above/around the existing progression one. Section order on the page: **Hard rules**, **Progression**, **Canon exceptions** — rules first because that is the "what does the world allow" backdrop; progression is a subset of the rules story; exceptions are the deltas to both.

The story-page nav `<Link>`: label `Progression` → `Rules`, href `/stories/${storyId}/progression` → `/stories/${storyId}/rules`. Grep for any other `/progression` reference (there is one — the nav link — plus the doc).

*Alternative considered:* keep `/progression` and add `/rules` as a superset, redirecting. Rejected — the tab is new enough (shipped in the same batch) that there is no bookmarked-URL cost, and two routes for one page is clutter.

### D2. Hard-rules section calls `applicableRules` directly — the same function the validator uses

The page resolves the universe version (if pinned) for `validationRules` + `canonBibleRulesOnly` + `progressionModel`, then:

```ts
const rules = applicableRules(universeVersion?.validationRules ?? [], progressionModelSlug);
```

`applicableRules` already prepends the Standard Rule Pack and filters by `applies_when`, so an unpinned story (`progressionModelSlug = 'none'`, `validationRules = []`) correctly gets just the always-on Standard Pack. No new "assemble rules for display" helper — the spec's "read from the same source as evaluation" scenario is satisfied structurally.

`validationRules` from `getUniverseVersion` is typed `Record<string, unknown>[]`, not `Rule[]` — the same loose typing `turns.ts` already casts through (`context.validationRules` is used as `Rule[]`). The page casts it the same way (or parses each through `ruleSchema` from `rules/types.ts` for safety — decided in tasks; parsing is cheap and gives a typed render).

**Disabled state:** a rule is disabled when the canon-exceptions list (D3) contains a row with `rule_id === rule.id && entity_id === null && capability_id === null`. Computed on the page from data it already fetches; no engine change. Rendered as a "disabled" badge on the rule row, rule still shown.

`canonBibleRulesOnly` is opaque jsonb (`Record<string, unknown> | null`). Render it as a definition list of its top-level keys → values (stringifying non-string values), or — if it is consistently a `{ text: string }` or markdown string in practice — render that. Tasks: inspect the real NarutoLarp value first, then pick the renderer; fall back to a `<pre>` JSON block for an unrecognized shape so nothing is lost.

### D3. `listCanonExceptions(storyId, userId)` in `canon-exceptions.ts`

New export mirroring `getStoryProposalHistory`:

```ts
export async function listCanonExceptions(storyId: string, userId: string): Promise<CanonExceptionRecord[]> {
  await assertMember(storyId, userId);
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('canon_exceptions')
    .select('id, story_id, rule_id, entity_id, capability_id, exception_note, created_by, created_at')
    .eq('story_id', storyId)
    .order('created_at', { ascending: true });
  if (error !== null) throw new Error(`Failed to list canon exceptions: ${error.message}`);
  return data.map(toCanonException);
}
```

RLS on `canon_exceptions` already gates select through `story_members`; `assertMember` is the belt-and-braces check every other engine read does. The page also resolves entity names for scoped exceptions (join or a second `entities` select keyed by the distinct `entity_id`s) so the scope reads "Sammy Uchiha / <capability>" not a UUID — a display nicety, not a spec requirement; tasks may keep it to the raw id if the entity is gone.

### D4. Failure behavior

| Path | Behavior |
|---|---|
| Rules page, non-member | `getStory` throws `StoryNotFoundError` → `notFound()` (unchanged) |
| Rules page, unknown `progression_model` slug | `resolveProgressionModel` throws `UnknownProgressionModelError` → route error boundary (unchanged; unreachable for a validly-created story) |
| `validationRules` row that fails `ruleSchema` parse | Skip that row and render the rest; a malformed research rule should not blank the page. Log it. (If tasks choose the plain cast over parsing, this case cannot arise — the row renders with whatever fields it has.) |
| `canonBibleRulesOnly` of an unexpected shape | Fall back to a `<pre>` JSON dump — nothing hidden |
| `listCanonExceptions` DB error | Throws; route error boundary. A member with a live story should not hit this. |
| Empty canon-exceptions list | Section renders its empty state |

No new persisted state → no RLS section. No model call → no timeout / invalid-output / retry semantics.

## Risks / Trade-offs

- **[The hard-rules section shows `check` strings written for a validator model, which can be verbose]** → They are the actual rules; showing them verbatim is the point (a GM needs to see exactly what is enforced). The section is scannable by id + severity badge; the `check` is the detail. Acceptable.
- **[`canonBibleRulesOnly` shape is universe-dependent]** → Handled by D2's inspect-then-render-with-JSON-fallback. The one real universe (NarutoLarp) is inspected in tasks; the fallback covers anything else without loss.
- **[Renaming the route breaks a bookmarked `/progression` URL]** → The route shipped days ago in the same batch; negligible. No redirect added (D1).
- **[Disabled-rule detection duplicates a scrap of `rules/exceptions.ts` matching logic]** → Only the story-wide case (both scopes null), which is trivial and stable; the full entity/capability scope matching stays in `rules/exceptions.ts` untouched. If it ever grows, extract a shared `isRuleDisabledStoryWide(exceptions, ruleId)` helper — not now.

## Migration Plan

1. No database migration. No `database.types.ts` change.
2. Move `app/stories/[storyId]/progression/` → `app/stories/[storyId]/rules/` (git mv). Update `page.tsx`: title "Rules", add the hard-rules and canon-exceptions sections around the existing `LadderView`.
3. `canon-exceptions.ts`: add `listCanonExceptions`.
4. `page.tsx` (story): nav link label + href.
5. Grep `/progression` across `apps/web/src` and `docs/` — update the nav link and the `schema-system.md` note.
6. Docs: `schema-system.md` "Progression tab" → "Rules tab" with the three sections; cross-link from `validation-gatekeeping.md` and `campaign-import.md`. `docs/` build stays clean.
7. **Rollback:** move the directory back and revert the nav link + doc. No persisted state changed; `listCanonExceptions` is additive and harmless if unused.
8. Verify: `apps/web` `npm test` / `typecheck` / `build`; docs build; a manual pass on the live NarutoLarp story confirming the Rules tab shows the Standard Pack + NarutoLarp's research rules, the `gated_capability_ladder` progression, and NarutoLarp's canon exceptions (#1 timeline anchor, #2 five genin, etc.), with any story-wide rule disable marked.

## Open Questions

- **Should the hard-rules section group rules by source (engine / research) or by severity?** Design leaves it a flat list ordered as `applicableRules` returns them (Standard Pack first, then research), with source and severity as badges. If it gets long, grouping is a cheap follow-up.
- **Entity-name resolution for a scoped exception whose entity was deleted** — falls back to the raw `entity_id`. Fine; revisit if it looks bad in practice.
