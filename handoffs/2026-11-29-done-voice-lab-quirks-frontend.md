# Done note: voice-lab quirk frontend

**By:** Codex (Builder)  **Date:** 2026-11-29  **Handoff:** `handoffs/2026-11-29-codex-builder-voice-lab-quirks-frontend.md`

## Result
Partly done: the scoped frontend implementation and scheduler tests are present, but the standard lint check fails before and after, and live integration has not been verified.

## What was done
- Added typed API clients and an unsupported-generation error in `experiments/voice-lab/web/src/api.ts`.
- Added character generation, audition, keep/reject, status and grouped-clip controls in `experiments/voice-lab/web/src/screens/Roster.tsx`.
- Added scheduler and tests in `experiments/voice-lab/web/src/quirkPlayer.ts` and `experiments/voice-lab/web/src/quirkPlayer.test.ts`; `experiments/voice-lab/web/tsconfig.app.json` excludes Node tests from browser typechecking.
- Added asynchronous plan loading, a shared AudioContext with separate quirk GainNodes, lifecycle integration, persisted controls and plan display in `experiments/voice-lab/web/src/screens/ChapterPlayer.tsx`.
- Marked tasks 3.1-3.2 and 4.1-4.4 implemented in `experiments/voice-lab/openspec/changes/voice-lab-quirk-sounds/tasks.md`; recorded the returned claim in `handoffs/STATUS.md`.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| `npx tsc --noEmit -p tsconfig.app.json` | pass | Exit 0; no output. |
| `npm run lint`, before and after | fail | Exit 1 both times: `No files found to lint. Please check your paths and ignore patterns.` The enclosing `experiments/` directory is ignored by Git. Counts cannot be compared because no files were linted. |
| `npx oxlint --no-ignore src/api.ts src/screens/Roster.tsx src/screens/ChapterPlayer.tsx src/quirkPlayer.ts src/quirkPlayer.test.ts` | pass with warnings | Exit 0; 0 errors, 13 warnings, all in ChapterPlayer. An equivalent pre-change explicit-file baseline was not taken, so no comparison is claimed. |
| `node --test src/quirkPlayer.test.ts` | fail | Exit 1: `Error: spawn EPERM` from Node test runner subprocess creation. |
| `node --test --test-isolation=none src/quirkPlayer.test.ts` | pass | Exit 0: 5 tests, 5 pass, 0 fail. Covers alignment and proportional timing, tail guard, pause/resume, stop and segment switch, live volume, deterministic selection and logged-once failure. |
| Narration independence | code-path inspection | Planning is a non-awaited effect, guarded by enabled/density and caught on failure; the narration loop does not await the plan. No plan clears the overlay without blocking narration. No browser or service test was performed. |
| Encoding scan | pass | `rg -n '�|\?\?\?'` over changed source files returned no matches (exit 1). Question marks used by TypeScript syntax and text are intentional. |
| Dependency/build | pass / skipped | No dependencies or package/lockfile changes. `npm run build` skipped as instructed. |

## Failed or skipped
The normal lint command did not lint files and failed as above. The default Node runner failed due to `spawn EPERM`; the non-isolated invocation passed. Browser playback, backend integration, and owner walkthrough were not run. The backend builder's done note reports its API incomplete; this UI assumes the handoff contract, including a string-array roster, and requires integration after that backend is complete. The current work branch does not track `experiments/` because it is ignored; the Manager should preserve these files before cleanup or promotion. Independent review has not been performed.

## Questions for the owner
- None.

## Review
**Reviewer:** Pending; must be a different agent.

## Next
Manager: arrange completion of the backend, independent review of both implementations, the instructed shared build, and a browser/owner playback check. Investigate the lint ignore behavior and compare warnings with a valid baseline.
