# Done note: voice-lab quirks backend

**By:** Codex (Builder)  **Date:** 2026-11-29  **Handoff:** `handoffs/2026-11-29-codex-builder-voice-lab-quirks-backend.md`

## Result
Done for backend tasks 1.1-1.6 and 2.1-2.6; the full suite has five failures described below and independent review remains pending.

## What was done
- Added starter texts, clip-processing and planner limits in `experiments/voice-lab/tts-service/config.py`, plus synthetic clip processing in `quirk_audio.py`.
- Added additive quirk, cache and status-revision tables and helpers in `experiments/voice-lab/tts-service/db.py`. Status revisions ensure a keep or reject recomputes even if the kept set matches an older cached plan.
- Added engine capability flags and seeded, fixed-duration F5 short synthesis in `experiments/voice-lab/tts-service/engines/base.py` and `engines/f5_engine.py`. Normal and short F5 calls share the engine lock.
- Added kinds, library, generation, audition, status and chapter-plan endpoints in `experiments/voice-lab/tts-service/main.py`. Generation uses unique seeds, stores 24 kHz mono WAVs and leaves rejected files intact.
- Added presence, explicit and implied candidates, optional schema-validated model selection with retry/fallback, limits and cache integration in `experiments/voice-lab/tts-service/quirk_plan.py`.
- Added scene-break markers in `experiments/voice-lab/tts-service/chapter_parse.py`; test added to `test_chapter_parse.py`.
- Added 12 tests in `experiments/voice-lab/tts-service/test_quirks.py`, two in `test_quirk_audio.py`, and one parser test: 15 new tests total. Endpoint tests use a temporary SQLite DB, temporary clip directory, mocked engine and mocked Ollama; no real DB or storage files were intentionally written.
- Checked off tasks 1.1-1.6 and 2.1-2.6 in `experiments/voice-lab/openspec/changes/voice-lab-quirk-sounds/tasks.md`.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| Baseline requested pytest | fail | Exit 1: `.pytest_cache` access denied; `7 warnings, 1 error in 1.18s`. Excluding cache before changes: `2 failed, 159 passed, 5 warnings, 51 errors in 7.52s`; temp directory access denied. |
| Focused parser, audio and backend tests | pass | Exit 0: `30 passed, 5 warnings in 1.04s`. |
| Full suite after changes | fail | Exit 1: `5 failed, 222 passed, 81 warnings in 23.62s`. Two pre-existing chapter-detection assertions: 46 vs 35 and 3 vs 2. Three `test_kitten_engine.py` worker-liveness assertions (`alive(pid)` false) also failed in this sandbox; root cause not established. |
| OpenSpec validate | pass | Exit 0: `Change 'voice-lab-quirk-sounds' is valid`. |
| New-module voice-kind comparisons | pass | `rg` found no `voice_kind ==` comparisons in `quirk_audio.py`, `quirk_plan.py` or `test_quirks.py`; capability test checks the flags. |

## Failed or skipped
The exact suggested pytest command could not create a relative temp path from the service directory; a project-root path then failed because pytest created its directory with mode 0700 and Windows denied access. The passing focused run and final full run used fresh project `handoffs/logs/pytest-tmp-quirks*` directories, `--ignore=.pytest_cache`, `-p no:cacheprovider`, and an in-process wrapper replacing mkdir mode 0700 with 0777. The full run also stubbed `Engine.load` and redirected Python's temporary directory to the workspace. Therefore it does not validate real engine loading. The first full-suite attempt unexpectedly started existing test startup engine-loading threads and attempted a network lookup for an OpenVoice dependency; it was interrupted while that was happening. No intentional F5 inference, Ollama, Docker or npm run was performed. The three worker-liveness failures require investigation outside this change; their cause is not proven. The exact unmodified pytest command and full clean pass remain unmet. Independent review is required.

API contract deviations: none intended; the endpoints have not been integrated with the separate web builder. F5 and Ollama behavior is mocked rather than tested against running models.

## Questions for the owner
- None.

## Review
**Reviewer:** Pending (different agent).

## Next
Manager: arrange independent review and web integration; investigate the three worker-liveness failures and rerun the suite in an environment with normal temp permissions.
