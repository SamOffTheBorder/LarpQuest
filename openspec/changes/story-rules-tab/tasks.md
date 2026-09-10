## 1. Engine — canon-exceptions read

- [x] 1.1 In `apps/web/src/lib/engine/canon-exceptions.ts`: add `listCanonExceptions(storyId, userId): Promise<CanonExceptionRecord[]>` — `assertMember`, select all `canon_exceptions` rows for the story ordered by `created_at` asc, map through the existing `toCanonException`. Mirror `getStoryProposalHistory` in `consistency-report.ts`.
- [x] 1.2 Colocated test: `listCanonExceptions` returns the story's rows in order and rejects a non-member (fake supabase, same style as other `*.test.ts` in that dir).

## 2. Route rename

- [x] 2.1 `git mv apps/web/src/app/stories/[storyId]/progression apps/web/src/app/stories/[storyId]/rules`.
- [x] 2.2 `apps/web/src/app/stories/[storyId]/page.tsx`: the nav `<Link>` — label `Progression` → `Rules`, href `/stories/${storyId}/progression` → `/stories/${storyId}/rules`.
- [x] 2.3 Grep `apps/web/src` and `docs/` for any other `/progression` reference; update. Confirm nothing else links the old path.

## 3. Rules page — hard-rules section

- [x] 3.1 In the moved `rules/page.tsx`: resolve the pinned universe version (if any) once — need `validationRules`, `canonBibleRulesOnly`, `progressionModel`. Reuse the existing progression resolution.
- [x] 3.2 Compute the effective rule set: `applicableRules(universeVersion?.validationRules ?? [], progressionModelSlug)` (import from `@/lib/engine/rule-engine`). Parse each row through `ruleSchema` (`@/lib/engine/rules/types`); skip + log a row that fails to parse.
- [x] 3.3 Fetch the story's canon exceptions via `listCanonExceptions`. A rule is disabled-story-wide when an exception has `ruleId === rule.id && entityId === null && capabilityId === null`.
- [x] 3.4 Render a "Hard rules" `Card`: for each rule a row with its `id`, a `source` badge (`engine`/`research`/`user`), a `severity` badge (`block`/`warn`/`log`), the `check` text, and a "disabled" badge when it is disabled story-wide (rule still shown).
- [x] 3.5 Render `canonBibleRulesOnly` below the rule list — inspect the real NarutoLarp value first (`docker exec … psql` on `universe_versions.canon_bible_rules_only`), then render: a `{text}`/markdown string via the existing narrative renderer, an object as a definition list of top-level keys, else a `<pre>` JSON block. Fallback must never drop content.
- [x] 3.6 No pinned universe → the section states there is no universe canon rule set and shows only the Standard Rule Pack (which `applicableRules([], 'none')` already returns).

## 4. Rules page — canon-exceptions section

- [x] 4.1 Render a "Canon exceptions" `Card` listing each `CanonExceptionRecord`: `ruleId`, scope, `exceptionNote`, `createdBy` (resolve to a display name if easy; raw id otherwise), `createdAt` (localized date).
- [x] 4.2 Scope rendering: both `entityId` and `capabilityId` null → "story-wide"; otherwise show the entity name (resolve from a `entities` select keyed by the distinct `entityId`s; fall back to the raw id) and/or the `capabilityId`.
- [x] 4.3 Empty list → an empty-state line, no controls.
- [x] 4.4 No create/edit/delete control anywhere in this section.

## 5. Rules page — layout & progression section

- [x] 5.1 Page section order: Hard rules, Progression, Canon exceptions. Keep the existing `LadderView` / unconstrained-copy exactly as-is for the progression section; just place it between the two new sections.
- [x] 5.2 Page heading "Rules"; keep the "Back to story" link. Model slug still shown near the top.

## 6. Docs & verification

- [x] 6.1 `docs/docs/architecture/schema-system.md`: change the "Progression tab" subsection to "The Rules tab" describing the three sections (hard rules = effective validation set + canon-bible rules extract; progression = the ladder; canon exceptions = read-only ratified list), route `/stories/[storyId]/rules`, read-only, all members. Cross-link canon exceptions from `validation-gatekeeping.md` and mention the tab in `campaign-import.md`. `npm run build` in `docs/` clean.
- [x] 6.2 From `apps/web`: `npm test`, `npm run typecheck`, `npm run build` all pass. Confirm the `/stories/[storyId]/rules` route is listed in the build output and `/progression` is gone.
- [x] 6.3 Manual check on the live local NarutoLarp story: `/stories/[id]/rules` shows (a) the Standard Rule Pack plus NarutoLarp's research-derived rules with source/severity, plus the canon-bible rules extract; (b) the `gated_capability_ladder` progression with its cause tags; (c) NarutoLarp's canon exceptions (#1 timeline anchor, #2 five age-12 genin, the bloodline entries) with scope and note; any story-wide rule disable shows as "disabled". Consistency tab still has its override buttons and is otherwise unchanged.
- [x] 6.4 `openspec validate story-rules-tab` passes; run `openspec archive story-rules-tab` after merge.
