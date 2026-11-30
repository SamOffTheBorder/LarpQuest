# Handoff: fix review findings F1 and F5 (quirk player timing), web only

**From:** Manager (Claude)  **To:** Builder (Codex Terra)  **Date:** 2026-11-29
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** voice-lab-quirk-sounds review fixes (web)

**Vault node:** none

## Goal
Fix two web findings from the independent review `handoffs/2026-11-29-done-voice-lab-quirks-review.md` (read the F1 and F5 rows and per-question 8 first). Nothing else changes.

## Read first
- `handoffs/2026-11-29-done-voice-lab-quirks-review.md` (F1, F5, question 8)
- `experiments/voice-lab/openspec/changes/voice-lab-quirk-sounds/design.md` D5 and `specs/quirk-sounds/spec.md` (player scenarios)
- `experiments/voice-lab/web/src/quirkPlayer.ts`, `quirkPlayer.test.ts`, `src/screens/ChapterPlayer.tsx` (quirk wiring only, around lines 740-780 and 1930-1970)

## Scope
- **F1:** the first `playing` handler in `ChapterPlayer.tsx` refuses to schedule when `el.currentTime > 0`, and the listener is `once: true`, so a first event at 0.001 s drops the segment's overlay. Remove the exact-zero guard. Start scheduling once per live session/run, and subtract media time already elapsed from each cue's offset.
- **F5:** scheduling and the 300 ms tail check use wall time, not the narration clock. Required behaviour: (a) cue timing follows the narration position (`el.currentTime` via an injected clock function), so a stalled/buffering narration does not fire pending cues early; (b) after a clip finishes loading and just before it would start, re-check that at least 300 ms of narration remains and that the session is still live; otherwise skip silently. Keep `QuirkPlayer` testable without React: inject the narration clock and remaining-time function through its existing adapter/options.
- **Tests (node --test, existing style):** a first `playing` event with positive `currentTime` still schedules; stalled narration holds a pending cue; a clip whose load finishes with under 300 ms left is skipped; all five existing tests still pass. Extract the `playing`-handler decision into a small pure exported function if needed so it can be tested without the DOM.
- **Do not touch:** any backend file, `api.ts`, `Roster.tsx`, git state, package files, `storage/`. Another builder is editing backend files and `api.ts`/`Roster.tsx` right now; stay out of them.

## Acceptance checks
- [ ] `cd experiments/voice-lab/web && node --test --test-isolation=none src/quirkPlayer.test.ts` passes (real output).
- [ ] `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.app.json` exits 0.
- [ ] No `npm run build` (Manager runs it).

## Return format
Done note `handoffs/2026-11-29-done-voice-lab-quirks-fixes-web.md` (template `~/.agents/templates/done-note.md`): what changed per finding with root cause, files, real check output, anything skipped.

## If blocked
Write the question in the done note and stop.

## Gate
None. A different model reviews after.
