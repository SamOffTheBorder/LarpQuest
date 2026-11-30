# Handoff: fix second-review finding R4 (web audio cleanup)

**From:** Manager (Claude)  **To:** Builder (Codex Terra)  **Date:** 2026-11-29
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** voice-lab-quirk-sounds second-review fixes (web)

**Vault node:** none

## Goal
Fix R4 from `handoffs/2026-11-29-done-voice-lab-quirks-review2.md` (read the R4 row, per-question 5, and the test-quality bullets about the positive-first-event test and the audio adapter).

## Read first
- The review done note above
- `experiments/voice-lab/web/src/quirkPlayer.ts` (~53-68), `quirkPlayer.test.ts`, `src/screens/ChapterPlayer.tsx` (adapter ~734-740, first `playing` handler ~1954)

## Scope
- Give the quirk audio adapter an explicit cleanup operation that: removes both `canplay` and `error` readiness listeners, settles/cancels the pending readiness promise (no unhandled rejection), clears handlers, pauses and drops the media source (`removeAttribute('src')` + `load()` or equivalent), and disconnects both the source and gain nodes. Call it on stop, on natural end, on failure, on stale readiness (late-ready after stop) and on tail rejection. A clip must never be cleaned up twice with an error, and cleanup must not break pause/resume of a clip that is merely paused.
- Add an adapter lifecycle test: extract the adapter to a small exported factory in `quirkPlayer.ts` (or a sibling module) if that is what it takes to test it with fake audio/context objects, without changing observable behaviour. Cover: stop mid-load leaves zero listeners and zero connected nodes; natural end disconnects; late-ready after stop plays nothing; pause then ready then resume starts exactly once.
- Strengthen the positive-first-event test: exercise the real session/start decision (extract the decision from the `playing` handler into a tiny pure function used by both the handler and the test) rather than a literal `true`.
- **Do not touch:** `tts-service/` (a second builder is editing it), `storage/`, git state, package files. Add no dependencies (no test runner; keep `node --test`).

## Acceptance checks
- [ ] `node --test --test-isolation=none src/quirkPlayer.test.ts` passes (from `experiments/voice-lab/web`); report counts.
- [ ] `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.app.json` exits 0.
- [ ] Do not run `npm run build` (the Manager runs it).

## Return format
Done note `handoffs/2026-11-29-done-voice-lab-quirks-fixes2-web.md` (template `~/.agents/templates/done-note.md`): root cause, fix, files, real check output, skipped items.

## If blocked
Write the question in the done note and stop.

## Gate
None. A different model reviews after (Sol).
