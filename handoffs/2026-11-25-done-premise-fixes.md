# Done: premise and plan visibility fixes (2026-11-25)

Builder: Claude Sonnet subagent. Brief: `handoffs/2026-11-25-builder-premise-fixes.md`. Needs review by Claude Opus.

## What was done

- **F1:** `TurnPanel` now receives `turnPanelStory(story)`, which returns only `{ status, currentTurn }` (the two fields it reads). Its prop type is `TurnPanelStory = Pick<Story, 'status' | 'currentTurn'>`, so a full `Story` no longer type-checks. Other client components checked: grep of `.tsx` for `worldLedger` and `Story` type imports found only `turn-panel.tsx` (client) plus the two server pages. `ChapterCard` gets only `story.illustrationEnabled`; `PremiseEditor` gets only the four prose strings (GM only). Nothing else needed narrowing.
- **F3:** `premise-edit.ts` selects `world_ledger, updated_at` and updates with `.eq('updated_at', read).select('id')`. 0 rows throws `PremiseEditConflictError` (subclass of `PremiseEditError`), message "The story changed while you were editing; reload and try again." The existing action shows `error.message`, so the editor displays it. No migration.
- **F4:** new pure `lib/engine/premise-sections.ts` (`rawPremiseSections`), used to prefill the editor on the world page (GM branch only). It keeps stored strings with no length filter. Save now compares each submitted section (CRLF normalised, trimmed) with the stored one; unchanged sections are skipped (kept exactly, including over-cap and non-string ones) and only changed sections are checked against the 8,000 cap.
- **F6:** cast keys are `${index}-${name}`.

## Files changed

- `apps/web/src/app/stories/[storyId]/page.tsx`, `turn-panel.tsx`, `world/page.tsx`, `world/premise-card.tsx`
- New: `apps/web/src/app/stories/[storyId]/turn-panel-story.ts`, `turn-panel-story.test.ts`
- `apps/web/src/lib/engine/premise-edit.ts`, `premise-edit.test.ts` (rewritten mock for the new chain)
- New: `apps/web/src/lib/engine/premise-sections.ts`, `premise-sections.test.ts`

## Tests added

- turn-panel-story: props contain no `worldLedger`, `privateTrigger` or gate text; page source passes `turnPanelStory(story)` and never `story={story}`.
- premise-edit: conflict path (typed error, exact message, nothing written), `updated_at` guard value, untouched over-cap section kept while another section saves, over-cap changed section rejected, non-string stored section not deleted by an empty box.
- premise-sections: no length filter, malformed ledgers.

## Checks (PowerShell, `apps/web`)

```
npx vitest run premise-edit premise-sections premise-visibility public-premise turn-panel-story src/app/stories
 Test Files  46 passed (46)
      Tests  301 passed (301)
npm run typecheck
 tsc --noEmit  (exit 0, no errors)
```

## Skipped / notes

- F2 and F5 left for the owner. No build, database, git, model calls or restarts.
- The conflict check relies on the `stories.updated_at` trigger; the mock-based test does not exercise the real database.
- A GM who changes a section to text containing only CRLF-vs-LF differences is treated as unchanged (intended).
