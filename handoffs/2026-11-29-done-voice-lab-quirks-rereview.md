# Done note: voice-lab quirks re-review

**By:** Codex, Reviewer lane  **Date:** 2026-11-29  **Handoff:** `handoffs/2026-11-29-codex-reviewer-voice-lab-quirks-rereview.md`

## Result
Done: independent re-review completed; R2's duplicate race is closed, but R1, R3 and R4 are not fully closed, and two additional backend issues require fixes before promotion.

## What was done
- Read the previous findings, both builder reports, scoped source/tests, proposal/design/spec/tasks, and supporting dispatch/database code.
- Ran the three requested checks and mocked, in-memory probes of concurrency, executor starvation, readiness, adapter failure and post-commit readback failure.
- Changed no source. This note is the only authored artifact. The explicitly authorized pytest workaround also created isolated temporary test DB/WAV artifacts under `handoffs/logs/pytest-tmp-rereview-*`; no service storage was used.
- No existing Graphify graph was present. Graph creation was skipped because the handoff authorizes only the done note, plus test execution/workaround. Claim, task and history-log edits were likewise omitted; Manager should record completion.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| Exact focused pytest command | fail | Exit 1: `13 passed, 5 warnings, 14 errors`; setup errors: `PermissionError: [WinError 5] Access is denied: 'C:\\Users\\blaze\\AppData\\Local\\Temp\\pytest-of-blaze'`. |
| Focused pytest with authorized temp workaround | pass | Exit 0: `27 passed, 5 warnings in 1.83s`. Used a fresh absolute `handoffs/logs/pytest-tmp-rereview-<uuid>` basetemp, `-p no:cacheprovider`, and in-process `os.mkdir` wrapper changing 0700 to 0777. |
| `node --test --test-isolation=none src/quirkPlayer.test.ts` | pass | Exit 0: `tests 10`, `pass 10`, `fail 0`, `skipped 0`. |
| `openspec validate voice-lab-quirk-sounds` | pass | Exit 0: `Change 'voice-lab-quirk-sounds' is valid`. |
| Shared OpenVoice inference probe | defect confirmed | `OpenVoice blend normal + preset short peak concurrent model calls= 2`. Actual BlendEngine/PresetEngine methods; fake base synthesis/read and downstream abort; no model/file access. |
| Four overlapping generation calls + unrelated synthesis marker | defect confirmed | `other synthesis during four generation calls=BLOCKED (all four workers occupied)`; after release: `other synth endpoint started`. Actual handler with mocked character/quirk reads and zero-output synthesis; no DB/files. |
| Ready preset wrapper + loading Kokoro | defect confirmed | `loading Kokoro= RuntimeError kokoro engine not ready`. Actual short synthesis method with fake loading backend; no inference. |
| Adapter loading error | defect confirmed | `load error: plays=1 listeners=0 nodes=0 logs=1`. Actual adapter/player, fake DOM/context, property error handler dispatched before subsequently registered error listener. |
| Database post-commit failure | defect confirmed | `create_quirk raised after commit= True error= readback failed`. Actual helper with fake transaction and failing readback; no DB/files. |

## Review
**Reviewer:** Codex Reviewer; independent of the builders of these fixes. No reviewed source was authored in this run.

Paths below are relative to `experiments/voice-lab/`.

| ID / severity | File:line | Finding and root cause | Corrective direction | Disposition |
|---|---|---|---|---|
| R1 residual / P2 | `tts-service/engines/openvoice_engine.py:210`, `:237` | BlendEngine and VariantEngine still call `_synth_base` and the shared OpenVoice converter without `render_lock`. A blend/variant chapter render or preview can overlap a preset quirk on the same Melo model. The probe measured two simultaneous entries. Preset-to-preset locking is fixed, but backend-wide serialization is incomplete. | Hold the same OpenVoice RLock across each blend/variant render, including shared embedding/converter operations. Add cross-engine normal/short concurrency coverage. | fix-now |
| N1 / P2 | `tts-service/main.py:2298`, `:2301` | Every generation request enters the four-worker synthesis pool before waiting on the global generation lock. One request synthesizes while three others consume workers waiting; a fifth unrelated narration/align job cannot start. Slow generation can exceed its request timeout; cancelling the awaiting coroutine does not stop the running threads. | Put generation's serialized work on its own single-worker executor, or await generation admission before submitting to the synthesis pool. Preserve duplicate protection and backend model locks. Verify actual handler overlap plus an unrelated synthesis job. | fix-now |
| R3 residual / P2 | `tts-service/db.py:685`, `:689`; `tts-service/main.py:2290` | `create_quirk` commits its INSERT, then calls `get_quirk` through a separate connection. If that readback fails, the handler treats the exception as an insert failure and moves the WAV to `_orphaned`, leaving the committed candidate row pointing at the old, now-missing WAV. The helper probe confirms an exception can follow a committed insert. The current test raises before commit and misses this case. | Make persistence success unambiguous: construct/read the return row within the insert transaction so a readback failure rolls back, or reconcile whether the row committed before relocating its file. Add a post-commit/readback-failure regression. | fix-now |
| R4 residual / P2 | `web/src/quirkPlayer.ts:31`, `:90`, `:92` | Loading error cleanup resolves the readiness promise. The player installs `el.onerror` before `ready()` registers its error listener; when that property handler runs first, `fail()` cleans up, removes the error listener, and resolves readiness. `start()` then sees the same generation/live state and calls `play()` on the cleaned element. Probe: one play after load failure. Nodes/listeners are released, but the failed clip is not terminal. | Guard each clip with a terminal/cleaned state checked by `start()` and `fail()`, or distinguish cancellation/failure from successful readiness. Exercise browser-order error dispatch and assert no post-cleanup play or duplicate cleanup. | fix-now |
| N2 / P2 | `tts-service/engines/openvoice_engine.py:171`; `tts-service/main.py:2239` | Readiness checks only the PresetEngine wrapper. An attached Kokoro backend may still be loading/failed; delegation raises plain RuntimeError inside the worker, escaping the preflight EngineNotReady-to-503 mapping and producing HTTP 500. | Inside the preset backend, validate the selected delegate with its `require_ready()` and raise EngineNotReady for a missing delegate. Catch EngineNotReady around the awaited generation call as well. Keep backend selection inside the engine, rather than adding voice-kind branches to the route. Add ready-wrapper/loading-delegate HTTP-503 coverage. | fix-now |

### One-line verdicts for questions 1–6

1. **R1 partly fixed, not closed:** preset/Kokoro normal and short calls share reentrant backend locks and quirk intermediates use a separate SHA-256 namespace, but blend/variant calls bypass the OpenVoice lock; no lock-order cycle found because delegation takes only the selected backend lock and re-enters it on the same worker.
2. **R2 duplicate race closed for this single-process app:** snapshot through insertion is serialized; however, four overlapping requests can starve all other synthesis-pool work (N1); sync read-only endpoints and the separate planner pool are not blocked by that lock itself.
3. **R3 partly fixed, not closed:** ordinary write/insert failures report `store_failed`, preserve earlier takes and retain files; failed recovery moves deliberately retain the original and log, so `_orphaned` is not unconditional; post-commit readback failure can strand a committed row; the web union includes `store_failed`.
4. **R4 partly fixed, not closed:** cleanup is idempotent and releases listeners/nodes on ordinary stop/end/failure/stale/tail paths, and pause/readiness/resume tests pass; error-before-ready can still run `play()` after cleanup (R4 residual).
5. **Loading Kokoro is in scope:** this is temporary unavailability on the newly supported preset generation route; return 503 via delegate EngineNotReady and route-level handling around awaited work (N2), without hiding unrelated RuntimeErrors as readiness failures.
6. **Passing tests are insufficient:** missing cross-engine lock, pool starvation, post-commit failure and real error-order tests permit the confirmed defects; details below.

### Test strength and remaining gaps

- `test_parallel_duplicate_requests` (`test_quirks.py:352`) submits the second request and immediately releases the first at line 371. It does not prove the second request reached the duplicate snapshot while the first was still synthesizing. Scheduling can make it pass even if serialization is removed. Strengthen overlap synchronization and assert the second request cannot pass admission/check-insert while the first is blocked.
- `test_preset_short_reads_mono_float32` (`:229`) replaces `synthesize`, so it checks conversion rather than shared backend serialization. There is no blend/variant-versus-short or short-versus-normal backend-lock regression.
- `test_insert_failure_retains_orphan_and_other_takes` (`:378`) is useful for pre-commit insertion failure and continuation; it does not cover partial WAV writes, recovery-move failure, or an insertion committed before readback throws.
- The new adapter lifecycle test (`quirkPlayer.test.ts:58`) checks stop/end/pause, but never emits an error, rejects play, counts disconnect calls after repeated cleanup, or couples actual adapter cleanup to tail/stale readiness. The separate tail test uses an adapter without cleanup. Its emitter calls event listeners only, omitting the earlier property handler that triggers R4.
- Off/cache and malformed-segment tests are stronger now; actual planner-endpoint dispatch coverage is present. Those prior specific assertion weaknesses are addressed.

## Failed or skipped

- The exact Python command failed with Windows temp-directory permission errors; the explicitly authorized workaround passed. Tests used synthetic/mock engines and isolated test storage. No model was loaded and no request was sent to the running service.
- Full suite, web build/typecheck, browser playback/audition and real model concurrency were not run; they were outside these acceptance checks. The handoff's two known chapter-test failures were not independently rechecked.
- No Docker, F5, Kokoro, Ollama, paid calls, source edits, deletes, live DB writes or service changes. Retained pytest artifacts were not deleted.

## Questions for the owner
None. These findings require scoped fixes rather than a new product decision; no gate or promotion approval was cleared.

## Next
Manager: hand off R1/R3/R4 residuals and N1/N2 with the missing regressions, then request independent re-review. Keep manual audition/full verification tasks open. Mark only R2's duplicate race closed; do not promote this result yet.
