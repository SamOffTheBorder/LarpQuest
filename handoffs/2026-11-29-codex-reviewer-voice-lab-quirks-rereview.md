# Handoff: independent re-review of voice-lab quirk-sounds fixes R1-R4

**From:** Manager (Claude)  **To:** Reviewer (Codex Sol)  **Date:** 2026-11-29
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** voice-lab-quirk-sounds re-review

**Vault node:** none

## Goal
Independently verify that second-review findings R1-R4 are actually fixed and that the fixes introduced no new defect. You did not write these fixes. Judge the code, not the done notes.

## Read first
- `handoffs/2026-11-29-done-voice-lab-quirks-review2.md` (the original R1-R4 findings, your own prior standard)
- `handoffs/2026-11-29-done-voice-lab-quirks-fixes2-backend.md` and `...-fixes2-web.md` (what the builders claim)
- `experiments/voice-lab/tts-service/`: `engines/openvoice_engine.py`, `engines/kokoro_engine.py`, `main.py` (`generate_quirks`, planner pool), `test_quirks.py`
- `experiments/voice-lab/web/src/quirkPlayer.ts`, `quirkPlayer.test.ts`, `src/screens/ChapterPlayer.tsx`, `src/api.ts`
- `experiments/voice-lab/openspec/changes/voice-lab-quirk-sounds/` (spec, design, tasks)

## Questions to answer
1. R1: can a normal render and a short quirk render still run the same model concurrently, or share/rewrite an intermediate WAV? Any deadlock risk from the RLocks (lock ordering between the two backends, `synthesize_short` delegating to `synthesize`)?
2. R2: can two overlapping generate calls for the same character and kind still insert the same non-rejected text? Does the single generation lock starve the other endpoints (it holds through synthesis)?
3. R3: on insert or write failure, is the file always preserved under `storage/quirks/_orphaned/`, the take reported as `store_failed`, and earlier takes kept? Is the web discard-reason union consistent with the backend (`store_failed` was added to `web/src/api.ts` by the Manager)?
4. R4: does the adapter cleanup leave zero listeners and zero connected nodes on stop, end, failure, stale readiness and tail rejection, and never double-clean with an error? Does pause/resume still work?
5. Observed in a live run: a generate request made while the Kokoro engine was still loading returned HTTP 500 (`RuntimeError: kokoro engine not ready` from `synthesize`) instead of a 503. Is that in scope of this change's behaviour, and what is the smallest correct fix?
6. Anything in the tests that would pass while the behaviour is broken.

## Scope
Read-only review. Do not change source files. You may run the checks below. The only file you write is the done note.
Do not run Docker, F5, Kokoro, Ollama or the service. The voice service is already running on :8000; do not touch it or `storage/`.

## Acceptance checks
- [ ] From `experiments/voice-lab/tts-service`: `PYTHONIOENCODING=utf-8 .venv/Scripts/python.exe -m pytest -q -p no:cacheprovider test_quirks.py test_quirk_audio.py` (if the sandbox blocks the temp dir, use the workaround in `handoffs/2026-11-29-done-voice-lab-quirks-backend.md` and say so). Baseline: the full suite has exactly 2 known failures in `test_chapter_detect.py`, unrelated.
- [ ] From `experiments/voice-lab/web`: `node --test --test-isolation=none src/quirkPlayer.test.ts` passes.
- [ ] `openspec validate voice-lab-quirk-sounds` from `experiments/voice-lab`.

## Return format
Done note `handoffs/2026-11-29-done-voice-lab-quirks-rereview.md` (template `~/.agents/templates/done-note.md`). Ranked findings table with file and line, each marked fix-now or owner-decision, and a one-line verdict per question 1-6. State plainly if R1-R4 are closed.

## If blocked
Write the question in the done note and stop.

## Gate
None.
