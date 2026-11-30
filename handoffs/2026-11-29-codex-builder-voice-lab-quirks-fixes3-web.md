# Handoff: fix re-review finding R4 residual (web, error-before-ready)

**From:** Manager (Claude)  **To:** Builder (Codex Terra)  **Date:** 2026-11-29
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** voice-lab-quirk-sounds third-round fixes (web)

**Vault node:** none

## Goal
Fix the R4 residual in `handoffs/2026-11-29-done-voice-lab-quirks-rereview.md` (read the R4 residual row, verdict 4 and the adapter bullet under "Test strength and remaining gaps").

## Read first
- The re-review done note above
- `experiments/voice-lab/web/src/quirkPlayer.ts` (~31, ~90, ~92), `quirkPlayer.test.ts`, `src/screens/ChapterPlayer.tsx` (adapter use and the `playing` handler)

## Scope
- **Root cause:** when a clip load errors, the player's `el.onerror` property handler runs before the `error` listener `ready()` registers. `fail()` then cleans up, removes the listener and resolves readiness; `start()` sees the same generation and live state and calls `play()` on the cleaned element, so a failed clip is not terminal.
- **Fix:** give each clip a terminal/cleaned state that `start()` and `fail()` both check, so no `play()` happens after cleanup and cleanup never runs twice with an error. Or make readiness distinguish cancellation/failure from success. Keep pause/resume of a merely paused clip working and keep the existing stop, end, stale-readiness and tail-rejection behaviour.
- **Tests:** extend `quirkPlayer.test.ts` with fake audio objects that dispatch the property `onerror` handler BEFORE the registered `error` listeners (browser order). Cover: error before ready gives zero `play()` calls after cleanup; repeated cleanup disconnects each node once and raises nothing; play() rejection leads to cleanup; stale-readiness and tail-rejection tests use the real adapter with cleanup, not a cleanup-less stub.
- **Do not touch:** `tts-service/` (a second builder is editing it), `storage/`, git state, package files. Add no dependencies; keep `node --test`.

## Acceptance checks
- [ ] `node --test --test-isolation=none src/quirkPlayer.test.ts` passes (from `experiments/voice-lab/web`); report counts.
- [ ] `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.app.json` exits 0.
- [ ] Do not run `npm run build` (the Manager runs it).

## Return format
Done note `handoffs/2026-11-29-done-voice-lab-quirks-fixes3-web.md` (template `~/.agents/templates/done-note.md`): root cause, fix, files, real check output, skipped items.

## If blocked
Write the question in the done note and stop.

## Gate
None. A different model reviews after (Sol).
