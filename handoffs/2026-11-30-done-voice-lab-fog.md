# Done note: Voice Lab fog and scene line

**By:** Codex (Builder)  **Date:** 2026-11-30  **Handoff:** `handoffs/2026-11-30-builder-voice-lab-fog.md`

## Result
Partly done: tasks 5.1–5.4 are implemented and their tests pass, but the required Vite build failed in this environment and browser verification remains for the Manager.

## What was done
- 5.1–5.2: `experiments/voice-lab/web/src/screens/ChapterPlayer.tsx`, `src/shouldFog.ts`, and `src/App.css` use one position rule for list and cinematic headings and prose; active rendering remains unchanged. Root cause: headings lacked a fog selector, and cinematic prose fog did not compare segment indices.
- 5.3: `experiments/voice-lab/tts-service/chapter_parse.py` recognizes the first scene line as non-spoken metadata, retaining adjacent prose and its source line. Root cause: the parser treated the scene line as narration.
- 5.4: `web/src/shouldFog.test.ts` exercises both kinds in all four views across playback states; `tts-service/test_chapter_parse.py` covers scene metadata, phase headings, and narration POV. Checked tasks 5.1–5.4 in `openspec/changes/fight-chapter-structure/tasks.md`.

## Checks
| Check (working directory) | Result | Real trailing output |
|---|---|---|
| `.venv/Scripts/python -m pytest -q -p no:cacheprovider test_chapter_parse.py` (`tts-service`) | pass | `61 passed in 0.24s` |
| `node --test --test-isolation=none src/quirkPlayer.test.ts src/shouldFog.test.ts` (`web`) | pass | `tests 20`, `pass 20`, `fail 0`, `skipped 0` |
| `npm run build` (`web`) | fail | `tsc -b` completed; Vite: `[plugin externalize-deps] Error: spawn EPERM` while loading `vite.config.ts`; exit 1. |
| `npm run build -- --configLoader runner` (`web`, diagnostic retry) | fail | `ReferenceError: require is not defined` in `node_modules/picomatch/index.js` while loading config; exit 1. |

## Manual browser check for Manager
Load a chapter starting with `*Old Quarry | Sparring Trial | First Light*`, followed by narration and several `## 1. The Rooftop Opening`-style phase headings and prose. In list, focus, teleprompter, and reader views, enable hide ahead and inspect before starting and while playing across a heading: visible upcoming headings and prose should be blurred, played lines clear, and active prose progressively revealed. Focus shows its idle message before playback. Disable hide ahead and verify all displayed lines are clear. Confirm the scene line is not spoken and playback continues through the phase heading into narration. Repeat with a scene line immediately followed by prose without a blank line.

## Failed or skipped
The required Vite build failed as above; the alternate config loader also failed. Browser check was not run. Independent review is pending. No build under `apps/web` was run.

## Questions for the owner
None.

## Review
**Reviewer:** Pending a different agent.

## Next
Manager: rerun the required web build in an environment permitting Vite's subprocess, perform the browser check, and hand the change to a different agent for review.
