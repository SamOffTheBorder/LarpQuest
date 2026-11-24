# Done: UI redesign step 3 (turn panel), task 3.1

**Builder:** Claude Sonnet  **Date:** 2026-11-23  **Review:** pending (different model, REVIEW GATE)

## What was done
Only `apps/web/src/app/stories/[storyId]/turn-panel.tsx` changed (plus `[x] 3.1` in `openspec/changes/ui-redesign/tasks.md`). No server action, prop, state, handler or exported helper changed.

- A `panelState` value (`writing | waiting | failed`) now picks exactly one body. Streaming always counts as waiting (including a retry from failed); `open` is writing; `failed` is failed; locked/generating/validating are waiting.
- Header shows a one-line state hint (`STATE_HINT`) under "Turn N".
- Writing: GM box titled "Story action · GM"; each character box keeps its heading and gets a "<Character> · you" badge; submission count and the single primary button ("Lock and generate") sit under a divider.
- Waiting: one block for local streaming (progress, elapsed, remaining, streamed prose) or another-session generation; adds "N submissions saved" so saved work stays visible. GM Recover button unchanged, shown only for locked/generating.
- Failed: top box "Your submissions are saved." plus the unchanged "Generation failed: <reason>" text; then model-unavailable fallback, partial draft, the editable submissions, and Retry (primary) and Delete (GM).

## Before/after
| Item | Before | After | Roles |
|---|---|---|---|
| GM story action form | open | open (writing state) | GM |
| Character action forms, take-as-fact | open | same | owner of character / GM for take-as-fact |
| Lock and generate, submission count, waiting-on count | open | same | all with submissions |
| Streaming progress, prose, ETA | shown (also beside forms) | shown in waiting state only | all |
| Another-session notice, Recover stalled | locked/generating | same (validating also shows notice, no Recover) | Recover GM |
| Failed: error text, submissions edit, model fallback, partial draft, Retry, Delete | all | all (error text moved to top, edit form moved below it) | Delete and fallback button GM-only |
| Error line, dice panel, scene setup, online badge, status badge | shown | shown | all |

## GM-only confirmation
Every `isGM` condition is untouched: story-action form, `canTakeAsFact`, recover button (now `isGM && canRecover`), fallback button vs player message, DeleteFailedTurnButton, GM-sorted vs `mine` submissions list in failed state. Confirmed by reading the diff; no new content added that is GM-only.

## Checks
- `npx vitest run`: `Test Files 194 passed (194)`, `Tests 2502 passed (2502)`.
- `npm run typecheck`: `tsc --noEmit` exit clean, no output. No failures outside my file.
- Not run: `npm run build` (forbidden), browser walk-through (not done; layout unverified visually).

## Design issues, listed not changed
1. Label "<Character> · <player>": the panel is only given the viewer's own characters and no member names (`page.tsx` not mine), so the badge reads "<Character> · you". Other members' names in the failed-state list are not available; a name map prop from page.tsx would be needed.
2. "One state at a time": while streaming, the write forms are hidden (before, they stayed visible beside progress). Saved submissions are still counted on screen, and the failed view returns on error.
3. Status `validating` previously rendered no body; it now shows the waiting state (without Recover).

## Open questions
Should page.tsx pass a userId-to-display-name map so boxes can read "<Character> · <player>" for the GM view?
