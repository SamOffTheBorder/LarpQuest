# Done note: voice-lab quirks fixes 3 backend

**By:** Codex, Builder lane  **Date:** 2026-11-29  **Handoff:** `handoffs/2026-11-29-codex-builder-voice-lab-quirks-fixes3-backend.md`

## Result
Done for the four scoped backend findings; independent review remains pending.

## What was done
- R1 residual: blend and variant renders bypassed the shared OpenVoice render lock, permitting concurrent Melo/converter use. Both now hold the existing reentrant lock over base synthesis, embeddings, conversion and post-processing. Mocked blend versus preset-short concurrency regression added. (`experiments/voice-lab/tts-service/engines/openvoice_engine.py`, `test_quirks.py`)
- N1: generation requests waited for the generation lock inside the four-worker synthesis pool. A dedicated single-worker generation executor now handles this work, preserving the existing lock and duplicate protection. An actual-handler test submits four overlapping requests and starts unrelated synthesis while blocked. (`main.py`, `test_quirks.py`)
- R3 residual: `create_quirk` committed before a separate readback, so readback errors falsely triggered WAV relocation. The row is now selected and constructed within the insert transaction, so failure rolls back. Regression injects failure into the formerly used post-commit readback and verifies a correctly reported committed row and existing WAV. Partial-write plus failed-move regression verifies retention at the original path. (`db.py`, `test_quirks.py`)
- N2: preset delegation used a plain RuntimeError for an unavailable Kokoro engine; it now uses `require_ready`, with typed missing-delegate handling, and the generation handler maps worker `EngineNotReady` to 503. A ready-wrapper/loading-delegate HTTP test covers this. (`engines/openvoice_engine.py`, `main.py`, `test_quirks.py`)
- Documented lock scope, executor and readiness response in `experiments/voice-lab/openspec/changes/voice-lab-quirk-sounds/design.md`.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| OpenSpec validation | pass | `Change 'voice-lab-quirk-sounds' is valid`. |
| Requested focused pytest | fail | Exit 1: `39 passed, 5 warnings, 18 errors in 3.02s`; setup `PermissionError: [WinError 5]` in Windows pytest temp directory. |
| Focused pytest with documented workaround | pass | Exit 0: `58 passed, 5 warnings in 3.05s`. Fresh absolute `handoffs/logs/pytest-tmp-fixes3-final-<uuid>` basetemp and in-process `os.mkdir` 0700-to-0777 wrapper. |
| Duplicate test mutation | pass | In-process replacement of generation executor with four workers and generation lock with a no-op produced the expected failure: `assert not overlap.wait(.5)`, `1 failed, 2 warnings in 0.33s`. No source mutation. |
| `rg -n 'voice_kind\s*=='` on changed Python files | pass | No matches, exit 1. |

## Failed or skipped
The exact pytest command failed due to temp permissions as above; the workaround passed. Full suite, actual model inference and live service testing were not run, per scope. No service was started or stopped. Tests used mocks and isolated test data; generated test artifacts remain under handoffs/logs. Web, service storage, packages and git state were not intentionally modified.

## Questions for the owner
None.

## Review
**Reviewer:** Pending, different model (Sol).

## Next
Manager: arrange independent re-review of these backend changes alongside the separate web fix before promotion.
