# Handoff: fix re-review findings R1 residual, N1, R3 residual, N2 (backend)

**From:** Manager (Claude)  **To:** Builder (Codex Terra)  **Date:** 2026-11-29
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** voice-lab-quirk-sounds third-round fixes (backend)

**Vault node:** none

## Goal
Close the four backend findings in `handoffs/2026-11-29-done-voice-lab-quirks-rereview.md` (read its findings table, per-question verdicts and the "Test strength and remaining gaps" list first). Build on the current files. Paths are relative to `experiments/voice-lab/`.

## Read first
- `handoffs/2026-11-29-done-voice-lab-quirks-rereview.md`
- `tts-service/engines/openvoice_engine.py` (PresetEngine, BlendEngine ~210, VariantEngine ~237, `render_lock`), `engines/kokoro_engine.py`, `engines/base.py` (`require_ready`, `EngineNotReady`)
- `tts-service/main.py` (`generate_quirks` ~2190-2310, `_run`/`_pool` ~838, planner pool), `tts-service/db.py` (`create_quirk` ~685), `tts-service/test_quirks.py`
- `openspec/changes/voice-lab-quirk-sounds/design.md`

## Scope
- **R1 residual:** BlendEngine and VariantEngine call the shared OpenVoice base synthesis and tone-colour converter without `render_lock`. Hold the same OpenVoice RLock across each blend/variant render, including shared embedding/converter operations, so a blend/variant render and a preset short render never run the Melo model concurrently. Reuse the one lock the preset path already uses; no new module-level lock; avoid double-acquiring a non-reentrant lock. Add a regression that runs a blend or variant render concurrently with a preset short render using mocked inference and asserts they never overlap.
- **N1 (pool starvation):** every generate request enters the 4-worker synthesis pool and then waits on the generation lock, so four overlapping requests starve unrelated narration/align jobs. Run the serialized generation work on its own single-worker executor (or await generation admission before submitting to the synthesis pool). Keep duplicate protection and the backend model locks. Add a test using the real handler: four overlapping generation calls plus one unrelated synthesis job; the unrelated job must start while generation is blocked.
- **R3 residual:** `db.create_quirk` commits then reads back through a second connection; a readback failure is currently treated as an insert failure and the WAV is moved to `_orphaned/` while the committed row points at the missing file. Make success unambiguous: build the returned row inside the insert transaction (so a failure rolls back), or reconcile whether the row committed before relocating the file. Add a regression where the readback raises after the insert commits; assert no committed row points at a moved or missing file and that the take is reported correctly.
- **N2 (loading delegate gives 500):** `PresetEngine.synthesize_short` (and the normal synthesize) delegate to Kokoro without checking it is ready, so a request during Kokoro load escapes as a plain `RuntimeError` and returns 500. Validate the selected delegate with its `require_ready()` inside the preset backend, raising `EngineNotReady` for a missing or loading delegate; catch `EngineNotReady` around the awaited generation call in `main.py` and return 503 like the existing preflight does. Keep delegate selection inside the engine. No `voice_kind ==`/engine-name conditionals in the route. Do not turn unrelated `RuntimeError`s into 503. Add a test: ready preset wrapper, loading Kokoro delegate gives HTTP 503.
- **Test strengthening (from the review):** make `test_parallel_duplicate_requests` prove the second request reached admission while the first was still blocked in synthesis (use an event inside the mocked synth, remove the immediate release), and show it fails if the serialization is removed (state how you checked). Add a partial-WAV-write and a recovery-move-failure case for R3 if cheap.
- **Do not touch:** `web/` (another builder is editing it), `storage/` contents including `voicelab.db`, git state, package files, Stage D limits, spec decisions. No Docker, F5, Kokoro or Ollama runs; mock all. Do not start or stop the service (it is running on :8000, leave it).

## Acceptance checks
- [ ] `openspec validate voice-lab-quirk-sounds` passes (from `experiments/voice-lab`); touch design/spec wording only where behaviour you add (lock scope, own executor, 503 mapping) needs a line.
- [ ] From `experiments/voice-lab/tts-service`: `PYTHONIOENCODING=utf-8 .venv/Scripts/python.exe -m pytest -q -p no:cacheprovider test_quirks.py test_quirk_audio.py test_chapter_parse.py test_voice_default.py` passes. If the sandbox blocks the temp dir, use the workaround from `handoffs/2026-11-29-done-voice-lab-quirks-backend.md` and say so.
- [ ] No new `voice_kind ==` in changed Python files (grep).

## Return format
Done note `handoffs/2026-11-29-done-voice-lab-quirks-fixes3-backend.md` (template `~/.agents/templates/done-note.md`): per finding the root cause and fix, files, real check output, skipped items.

## If blocked
Write the question in the done note and stop.

## Gate
None. A different model reviews after (Sol).
