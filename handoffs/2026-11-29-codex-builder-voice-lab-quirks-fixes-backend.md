# Handoff: fix review findings F2, F3, F4, F6 plus safe clip writes (backend)

**From:** Manager (Claude)  **To:** Builder (Codex Terra)  **Date:** 2026-11-29
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** voice-lab-quirk-sounds review fixes (backend)

**Vault node:** none

## Goal
Fix the backend findings from the independent review `handoffs/2026-11-29-done-voice-lab-quirks-review.md` (read the F2, F3, F4, F6 rows, questions 3, 5, 6 and the "spec scenarios without a real test" list first). The preset-voice extension is already merged (`handoffs/2026-11-29-done-voice-lab-quirks-presets.md`); build on the current files.

## Read first
- The review done note above; the preset done note.
- `experiments/voice-lab/tts-service/`: `quirk_audio.py`, `quirk_plan.py`, `llm_attribute.py` (`_ollama`, `_SYSTEM`), `main.py` (executor at ~line 58 and ~837, `generate_quirks` file writing ~2251, `chapter_quirk_plan` ~2288-2320), `test_quirks.py`, `test_quirk_audio.py`
- `experiments/voice-lab/openspec/changes/voice-lab-quirk-sounds/specs/quirk-sounds/spec.md`

## Scope
- **F2 (`quirk_audio.py`):** check silence/RMS on the final capped, faded signal (and reject a zero peak) before normalising; keep the raw-level floor so normalisation cannot rescue near-silence. Regression test: 48,000 samples at 24 kHz, zeros except sample 0 = 0.02 and samples 40,000 onward = 0.5 must be rejected (`too_quiet`), not accepted.
- **F3 (`llm_attribute._ollama` and `quirk_plan.py`):** let `_ollama` take an optional `system` argument that defaults to the existing attribution `_SYSTEM` (attribution behaviour must not change), and pass a quirk-specific system prompt from the planner whose output schema matches the strict `ModelCue` fields. Test the actual request payload (mock `urllib.request.urlopen`, assert the system message and the schema text) and a two-attempt schema-invalid case using valid-JSON arrays with bad objects.
- **F4 (`main.py`):** run quirk planning (and its model waits) off the shared synthesis executor, on its own small bounded executor (suggest `max_workers=2`), so slow or superseded planner requests cannot starve narration jobs. Test: with the planner executor saturated by blocked jobs, a synthesis-executor submission still starts.
- **F6 (`quirk_plan.py`):** normalise/validate segment inputs at the public planner boundary (non-string or missing `text` becomes empty text, non-dict segments skipped) and wrap the whole public planner so any deterministic-stage error returns the safe empty/fallback result with a warning. Keep the endpoint's catch. Test `{'kind':'narration','text':None}` directly.
- **Safe clip writes (`main.py` `generate_quirks`):** resolve the destination and assert it is inside `QUIRKS_DIR`; create the file with exclusive creation (open mode `xb` or equivalent) so an existing file is never overwritten; on collision pick a new clip id once, else report a typed discard. Test both.
- **Test gaps worth closing while here (from the review list; keep each small):** a test that the density `off` path touches neither cache read nor cache write (spy), and independent assertions for the chapter cap and high density. Skip any that would need a large rewrite and say so.
- **Do not touch:** `web/` (a second builder is editing `quirkPlayer.ts` and `ChapterPlayer.tsx`), `storage/` contents including `voicelab.db`, git state, package files, the planner's Stage D limits values, spec decisions. No Docker, F5, Kokoro or Ollama runs; mock all.

## Acceptance checks
- [ ] `openspec validate voice-lab-quirk-sounds` passes (from `experiments/voice-lab`).
- [ ] From `experiments/voice-lab/tts-service`: `PYTHONIOENCODING=utf-8 .venv/Scripts/python.exe -m pytest -q -p no:cacheprovider test_quirks.py test_quirk_audio.py test_chapter_parse.py test_voice_default.py` passes. If the sandbox blocks the temp dir, use the workaround in `handoffs/2026-11-29-done-voice-lab-quirks-backend.md` and say so.
- [ ] Existing attribution tests (`test_llm_attribute*` or equivalent) still pass; run them and report.
- [ ] No new `voice_kind ==` in changed files (grep).

## Return format
Done note `handoffs/2026-11-29-done-voice-lab-quirks-fixes-backend.md` (template `~/.agents/templates/done-note.md`): per finding the root cause and fix, files, real check output, skipped items.

## If blocked
Write the question in the done note and stop.

## Gate
None. A different model reviews after (Sol).
