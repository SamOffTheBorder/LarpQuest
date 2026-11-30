# Handoff: round-3 independent review of voice-lab quirk-sounds fixes (backend R1/N1/R3/N2, web R4)

**From:** Manager (Claude)  **To:** Reviewer (Codex Sol)  **Date:** 2026-11-29
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** voice-lab-quirk-sounds re-review round 3

**Vault node:** none

## Goal
Independently verify that the five findings in `handoffs/2026-11-29-done-voice-lab-quirks-rereview.md` (R1 residual, N1, R3 residual, N2, R4 residual) are actually fixed and that the fixes introduced no new defect. You did not write the fixes (Terra did). Judge the code, not the done notes.

## Read first
- `handoffs/2026-11-29-done-voice-lab-quirks-rereview.md` (your own findings and the "Test strength" list)
- `handoffs/2026-11-29-done-voice-lab-quirks-fixes3-backend.md` and `...-fixes3-web.md`
- Paths under `experiments/voice-lab/`: `tts-service/engines/openvoice_engine.py`, `engines/base.py`, `main.py` (`generate_quirks`, `_quirk_generate_pool`), `db.py` (`create_quirk`), `test_quirks.py`, `web/src/quirkPlayer.ts`, `web/src/quirkPlayer.test.ts`, `openspec/changes/voice-lab-quirk-sounds/design.md`

## Questions to answer
1. R1: do blend, variant, preset and Kokoro paths now all serialise on the right lock? Any deadlock or lock-order risk, a non-reentrant double acquire, or a render path still outside the lock?
2. N1: does the single-worker generation executor really free the synthesis pool? Any new starvation, unbounded queue consequence, lost cancellation or shutdown problem? Is duplicate protection intact?
3. R3: can a committed row ever point at a moved or missing file now? Is the in-transaction return row correct, and does failure roll back? Check the partial-write and failed-move paths.
4. N2: is 503 returned only for EngineNotReady, and do unrelated RuntimeErrors still surface as 500? No voice_kind or engine-name conditionals in the route?
5. R4: after the web fix, can a failed or cleaned clip ever call play(), double-clean with an error, or leak listeners/nodes? Does pause/resume still work?
6. Tests: anything that would still pass while the behaviour is broken? Were the strengthened tests (duplicate overlap, cross-engine lock, starvation, post-commit readback) meaningful?

## Scope
Read-only. The only file you write is the done note. Do not run Docker, F5, Kokoro, Ollama or the service (it is on :8000; do not touch it or `storage/`).

## Acceptance checks
- [ ] From `experiments/voice-lab/tts-service`: `PYTHONIOENCODING=utf-8 .venv/Scripts/python.exe -m pytest -q -p no:cacheprovider test_quirks.py test_quirk_audio.py test_chapter_parse.py test_voice_default.py` (if the sandbox blocks the temp dir use the workaround in `handoffs/2026-11-29-done-voice-lab-quirks-backend.md` and say so). Manager's full run: 243 passed, 2 known failures in `test_chapter_detect.py`.
- [ ] From `experiments/voice-lab/web`: `node --test --test-isolation=none src/quirkPlayer.test.ts`.
- [ ] `openspec validate voice-lab-quirk-sounds` from `experiments/voice-lab`.

## Return format
Done note `handoffs/2026-11-29-done-voice-lab-quirks-rereview3.md` (template `~/.agents/templates/done-note.md`): ranked findings table with file and line, each fix-now or owner-decision, a one-line verdict per question 1-6, and a plain statement of whether all five are closed.

## If blocked
Write the question in the done note and stop.

## Gate
None.
