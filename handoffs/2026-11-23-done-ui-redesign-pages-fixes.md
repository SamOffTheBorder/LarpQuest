# Done: UI redesign pages fix round

Builder: Claude Sonnet. Follows `handoffs/2026-11-23-done-ui-redesign-pages-review.md`. Paths under `apps/web/src/app/stories/[storyId]/` unless stated.

## Part 1: beat privacy leak

**Root cause.** `getArcPlan` (`src/lib/engine/world-authoring.ts`) used `stripPrivateArcs` for non-GMs. That only drops `gm_private` arcs, so shared arcs kept their armed and pending beats (summaries, triggers, ordering, `revisionNote`). The result went into the `'use client'` `ArcPlanView` and was serialized to the browser. `stripPrivateArcDirection` existed but nothing called it. A second leak: `getArcPlanDraft` returned the draft (unfired beats) to any member.

**Fix.**
- `stripPrivateArcDirection` (line ~447) rewritten: shared arcs only, beats filtered to `fired`, `revisionNote` removed, `beats` key omitted when none fired.
- `getArcPlan` (lines 222-239) returns `privileged ? plan : stripPrivateArcDirection(plan)`, server-side, before any client component.
- `getArcPlanDraft` (line ~348-351) returns null for non-owner/GM.
- Tests in `src/lib/engine/world-authoring.test.ts`, `describe('getArcPlan role views')`: player sees only fired beats and no leaked text in the JSON; no `beats` key when nothing fired; GM sees all arcs and fired/armed/pending beats; gm_private arc hidden from players; player gets null draft, GM gets it.

**Places checked.**
- `world/page.tsx` (passes `getArcPlan` output; Author section already gated by `isGM`; no change needed).
- World server actions (all `requireRole`-gated).
- `buildArcPlannerContext` (reached only via GM-gated functions).
- Engine paths `beat-check.ts`, `turns.ts`, `context.ts`, `premise.ts` (engine reads, feed the narrator, not the browser).
- `stories.ts` (`Story` omits `turn_config`).
- grep of `src/app` for beat / arc_plan / world-authoring: only world files, `model-settings`, `premise-model-grid`, `play-rules` (unrelated model roles and play rules).
- No API route, search page, export page or viewer reads arcs.

## Part 2

- **Finding 2** `entities/entity-creation-picker.tsx`: controlled Dialog; a MutationObserver on the form region closes it when the submit button goes disabled then enabled with no `.text-destructive`; a submit-capture guard blocks a second submit while one is in flight (reset on error or close). Server actions and form files untouched.
- **Finding 3** `rules/page.tsx` (lines 107, 149, 266) and `settings/page.tsx` (lines 47, 61, 73, 80): real `h2` inside each `summary`. New client helper `open-details-on-hash.tsx` opens the `<details>` a hash points at, on load and on `hashchange`; mounted in both pages.
- **Finding 4** `settings/page.tsx`: removed the Card's `CardTitle` (and its import); the summary h2 is the single "Danger zone" title.
- **Finding 8** `entities/entity-filter.ts`: new `mergeTypeOptions(schemaOptions, entities)`; used for `typeOptions` in `entities/page.tsx`. Two tests added in `entities/entity-filter.test.ts`.

## Checks (from `apps/web`)

`npx vitest run` tail:
```
 Test Files  194 passed (194)
      Tests  2510 passed (2510)
   Duration  9.42s
```
`npm run typecheck`: `tsc --noEmit`, no errors, exit 0.

## Not verified

- No browser walkthrough: the picker auto-close (DOM observation), the double-submit guard, and the hash-opens-details helper are untested in a real browser. The picker approach depends on the forms' submit button being `type="submit"` and errors using `.text-destructive`.
- No build, DB or git commands run.
- Findings 5, 6, 7 left alone as instructed.
