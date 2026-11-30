# Handoff: fix second-review findings R1, R2, R3 (backend) plus test strengthening

**From:** Manager (Claude)  **To:** Builder (Codex Terra)  **Date:** 2026-11-29
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** voice-lab-quirk-sounds second-review fixes (backend)

**Vault node:** none

## Goal
Fix R1, R2, R3 from `handoffs/2026-11-29-done-voice-lab-quirks-review2.md` (read the findings table, the per-question 2/3/4/6 verdicts and the test-quality list first). Build on the current files.

## Read first
- `handoffs/2026-11-29-done-voice-lab-quirks-review2.md`
- `experiments/voice-lab/tts-service/`: `engines/openvoice_engine.py` (`PresetEngine`, `synthesize_short`, ~138/160), `engines/kokoro_engine.py` (~73), `engines/base.py`, `main.py` (`generate_quirks` ~2190-2300, planner pool ~2340), `test_quirks.py`
- `experiments/voice-lab/openspec/changes/voice-lab-quirk-sounds/design.md` (D2 serialisation)

## Scope
- **R1 (render lock + short-render isolation):** serialise inference for the preset backends (OpenVoice-fronted presets and Kokoro) so a normal render and a short quirk render never run the same model concurrently, and so a short render's intermediate WAV cannot be rewritten or read mid-write by another call. Use one lock owned by the engine/backend (not module-level magic), avoid acquiring a non-reentrant lock twice when `synthesize_short` delegates to `synthesize` (use an RLock or an internal unlocked helper). Give short renders their own intermediate path namespace (for example a `quirk_` prefix and a full-length digest of `(character, preset, text)` instead of the reduced hash) so quirk text cannot collide with narration files. Keep intermediates (no deletes; mention where they land). No new `voice_kind`/engine-name conditionals.
- **R2 (duplicate race):** serialise the duplicate check through the DB insert per `(character_id, kind)` (a lock map or one lock in `generate_quirks` is fine for a single-owner local app; keep it simple), so two overlapping generate calls for the same character/kind cannot both insert the same non-rejected text. Add a two-request regression using threads or an explicit barrier inside a mocked synth, asserting exactly one `hehe`.
- **R3 (orphan file on DB failure):** if `db.create_quirk` (or the file write) raises, do not leave an unreferenced clip silently: move or keep the file under `QUIRKS_DIR/_orphaned/` (create it; never delete), report that take in `discarded` with reason `store_failed`, and keep earlier successful takes in the same request in the normal response (a failure in one take must not 500 the whole request). A partial file from a failed write also goes to `_orphaned/` (or is skipped if nothing was written). Regression test with an injected insert failure: asserts file location, discard reason, other takes preserved.
- **Stale wording:** `main.py` ~2197 says "No supported clone voice is assigned" even though presets are supported; reword neutrally ("No voice is assigned to this character"). Update any test asserting the old text.
- **Test strengthening (from review item 7):**
  - `test_off_bypasses_cache`: assert the cache spies' call counts are zero independently and that the response has no `warning` and `cached` is as specified, so a swallowed assertion fails.
  - Add one planner-endpoint test that blocks the planner pool and shows the real handler dispatches planning to the planner pool, not the synthesis pool (or state clearly if that needs a large rewrite and skip).
  - `test_planner_normalizes_and_guards`: add a valid later cue after a malformed segment and assert it is still planned.
- **Do not touch:** `web/`, `storage/` contents including `voicelab.db`, git state, package files, Stage D limits, spec decisions. No Docker, F5, Kokoro or Ollama runs; mock all. Do not run the service.

## Acceptance checks
- [ ] `openspec validate voice-lab-quirk-sounds` passes (from `experiments/voice-lab`); update spec/design/tasks wording only where behaviour you add (`store_failed`, `_orphaned/`, lock) needs a line.
- [ ] From `experiments/voice-lab/tts-service`: `PYTHONIOENCODING=utf-8 .venv/Scripts/python.exe -m pytest -q -p no:cacheprovider test_quirks.py test_quirk_audio.py test_chapter_parse.py test_voice_default.py` passes. If the sandbox blocks the temp dir, use the workaround from `handoffs/2026-11-29-done-voice-lab-quirks-backend.md` and say so.
- [ ] No new `voice_kind ==` in changed files (grep).
- [ ] Web `src/api.ts` discard-reason union: if you add `store_failed`, note it in the done note (the web builder is not touching it; Manager will add it).

## Return format
Done note `handoffs/2026-11-29-done-voice-lab-quirks-fixes2-backend.md` (template `~/.agents/templates/done-note.md`): per finding the root cause and fix, files, real check output, skipped items.

## If blocked
Write the question in the done note and stop.

## Gate
None. A different model reviews after (Sol).
