# Handoff: review the quirk-sounds fixes and the preset-voice extension

**From:** Manager (Claude)  **To:** Reviewer (Codex Sol)  **Date:** 2026-11-29
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** voice-lab-quirk-sounds second review

**Vault node:** none

## Goal
Independently review three builder changes (all Codex Terra; you wrote none of them) made after your first review. Findings only: do NOT edit source. The only file you write is the done note.

## Read first
- Your first review: `handoffs/2026-11-29-done-voice-lab-quirks-review.md` (F1-F6 and the safety limits in question 5)
- Builder done notes: `handoffs/2026-11-29-done-voice-lab-quirks-presets.md`, `handoffs/2026-11-29-done-voice-lab-quirks-fixes-backend.md`, `handoffs/2026-11-29-done-voice-lab-quirks-fixes-web.md`
- Spec: `experiments/voice-lab/openspec/changes/voice-lab-quirk-sounds/` (proposal, design, spec, tasks; updated for presets)

## Files (`experiments/voice-lab/`, git-ignored, read the files)
`tts-service/`: `quirk_audio.py`, `quirk_plan.py`, `llm_attribute.py`, `engines/base.py`, `engines/f5_engine.py`, `engines/openvoice_engine.py` (`PresetEngine`), `main.py` (quirk endpoints, planner executor, clip writing), `test_quirks.py`, `test_quirk_audio.py`. Web: `src/quirkPlayer.ts`, `src/quirkPlayer.test.ts`, `src/screens/ChapterPlayer.tsx` (quirk wiring), `src/api.ts`.

## Questions (rank findings; each fix-now or owner-decision, with file and line)
1. Is each of F1-F6 actually fixed, including the failure scenario you probed (the 0.02/0.5 waveform, positive-currentTime first event, text=None, planner prompt payload, shared executor)? Any regression or new defect introduced?
2. Preset extension: does `PresetEngine.synthesize_short` work for Kokoro and non-Kokoro presets without branching on `voice_kind` or engine name? Does `quirk_source_problem` give correct reasons for no voice / empty ref / missing clone file? Does the duplicate logic (unseeded engines) behave for `takes`, custom `text`, rejected rows (rejected text may be regenerated?), and race of two generate calls?
3. Clip-write safety: containment check, exclusive create, collision retry. Any path or ordering hole, any orphan file left when the DB insert fails?
4. Planner executor: bounded, no deadlock, superseded requests; does `PresetEngine` render share a lock with normal renders so a short render cannot corrupt a long one?
5. Web: narration-clock polling, pause/resume/stop with a clip mid-load, timer and listener cleanup, stale-session guard. Any leak or double-start?
6. Clip output used by preset: preset renders are written under renders/ by `synthesize`; does `synthesize_short` leave stray files, or reuse a cache key that could collide between quirk text and chapter text?
7. Test quality: which new tests only smoke-pass?

## Rules
- Read-only on source. Do not run npm builds, Docker, F5, Kokoro, Ollama. You may run read-only checks. If pytest hits the sandbox temp denial, say so and use the documented workaround in `handoffs/2026-11-29-done-voice-lab-quirks-backend.md` for a read-only run, or review by reading. The Manager runs the full suite outside the sandbox.
- No git operations.

## Return format
`handoffs/2026-11-29-done-voice-lab-quirks-review2.md` (template `~/.agents/templates/done-note.md`): ranked findings table (severity, file:line, issue, concrete failure scenario, fix-now or owner-decision), per-question verdict, anything not checked.

## If blocked
Write the blocker in the done note and stop.

## Gate
None.
