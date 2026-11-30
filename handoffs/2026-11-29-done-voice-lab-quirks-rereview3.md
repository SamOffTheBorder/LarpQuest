# Done note: voice-lab quirks re-review round 3

**By:** Codex (Sol), Reviewer lane  **Date:** 2026-11-29  **Handoff:** `handoffs/2026-11-29-codex-reviewer-voice-lab-quirks-rereview3.md`

## Result

Done: all five scoped findings (R1 residual, N1, R3 residual, N2 and R4 residual) are closed; no new blocking defect found in these fixes. This review does not approve promotion or replace manual audition/full verification.

## What was done

- Independently read the prior findings, both round-3 builder notes, scoped source/tests/design, engine dispatch and lifecycle callers.
- Ran all three acceptance checks, including the authorized Python temp-directory workaround after the exact command failed.
- Ran additional mocked/in-memory probes of transaction rollback, worker exception propagation, variant/preset locking, nested Kokoro locking and queued/running cancellation. No model inference, service requests or service storage access was used.
- Authored only this done note. Pytest retained isolated test artifacts under `handoffs/logs/pytest-tmp-rereview3-5df7b9f9693f4133b138921f85623139/`. Bytecode writes were disabled. No existing Graphify graph was present; graph creation, claims, task checkboxes and history-log writes were omitted under the handoff's only-done-note write restriction. Manager should record completion.

## Checks

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Exact focused Python command, UTF-8 environment and `-p no:cacheprovider` | fail | Exit 1: `39 passed, 5 warnings, 19 errors in 2.82s`. Setup errors: `PermissionError: [WinError 5] Access is denied: 'C:\\Users\\blaze\\AppData\\Local\\Temp\\pytest-of-blaze'`. |
| Same four test files with authorized temp workaround | pass | Exit 0: `58 passed, 5 warnings in 2.90s`. Fresh absolute workspace basetemp; in-process `os.mkdir` wrapper changes mode 0700 to 0777. |
| `node --test --test-isolation=none src/quirkPlayer.test.ts` | pass | Exit 0: `tests 12`, `pass 12`, `fail 0`, `cancelled 0`, `skipped 0`, `todo 0`. |
| `openspec validate voice-lab-quirk-sounds` | pass | Exit 0: `Change 'voice-lab-quirk-sounds' is valid`. |
| Additional independent backend probes | pass | Exit 0; output reproduced below. Used actual handlers/render methods/DB helper, with in-memory SQLite and mocked model/audio operations. |

```text
in-transaction SELECT failure: insert rolled back (0 rows)
unrelated worker RuntimeError: propagates (not mapped to 503)
variant render versus preset short: serialized; nested reentrant call completed
Kokoro delegated short: nested RLock completes
cancellation: queued job skipped; running job completes after awaiter cancellation; executor drains
```

## Review

**Reviewer:** Codex (Sol), independent of Terra's round-3 fixes. No reviewed source was authored in this run. Assumed load: the existing single-process local voice-lab application.

### Ranked findings

| Rank / severity | File:line | Finding | Disposition |
|---|---|---|---|
| None | — | No confirmed new defect or remaining instance of the five scoped findings. | No fix-now or owner-decision item. |

Paths below are relative to `experiments/voice-lab/`.

### One-line verdicts for questions 1–6

1. **R1 closed:** preset, blend and variant rendering share `_OpenVoiceShared.render_lock` (`tts-service/engines/openvoice_engine.py:176`, `:213`, `:242`); preset short rendering holds the selected backend lock through write/read, and Kokoro normal rendering uses the same Kokoro RLock; no production render bypass, non-reentrant double acquire or lock-order cycle found.
2. **N1 closed:** generation submits to its dedicated single-worker executor (`tts-service/main.py:60`, `:2304`), leaving the synthesis pool free; duplicate snapshot through insertion stays serialized; queued cancellation skips work, while already-running inference continues as before.
3. **R3 closed:** row selection and `dict(row)` now occur inside the INSERT transaction (`tts-service/db.py:685`); read/conversion failure rolls back before recovery moves the WAV, and successful commit has no later readback that could trigger relocation; partial-write/failed-move handling retains the original and reports `store_failed`.
4. **N2 closed:** preset delegation validates Kokoro readiness and uses typed missing-delegate failure (`tts-service/engines/openvoice_engine.py:172`); the worker await catches only `EngineNotReady` for 503 (`tts-service/main.py:2305`); unrelated RuntimeErrors propagate to the normal 500 handling, with no engine-name or voice-kind branch added to this route.
5. **R4 closed:** `start` and `fail` require the same active clip identity (`web/src/quirkPlayer.ts:90`); cleanup removes that identity before settling readiness, so error-before-ready cannot play or fail/clean again; listener/node release and pause/readiness/resume remain covered and passing.
6. **Tests meaningfully strengthened:** duplicate requests now prove both submissions precede release; starvation exercises four actual handler requests; the cross-engine test blocks a real blend render against preset short rendering; the readback regression breaks the previous implementation; adapter tests reproduce property-handler-first error dispatch and assert zero plays plus exactly two node disconnects.

### Limits and test strength

- The dedicated executor still uses an unbounded queue. Each caller waits at most `SYNTH_TIMEOUT_S` (300 seconds); cancellation marks queued futures cancelled, but queued entries are drained when the worker advances. Running inference cannot be interrupted by cancelling its awaiter. Process exit can wait on that running thread under Python's existing executor shutdown behavior. There is no new cancellation guarantee or bounded-admission mechanism. At the stated local single-process load, these retained limitations do not reopen N1; sustained bulk submission or hung inference would need separate admission/cancellation work.
- The committed lock regression covers blend versus OpenVoice preset short, not every engine pairing. Independent probes additionally exercised variant versus preset short and Kokoro's nested lock. Code inspection confirms the normal/short Kokoro lock is shared. Real GPU/model contention was not exercised.
- The post-commit regression correctly detects the old `get_quirk` dependency, but would not itself detect a newly introduced transaction rollback defect. The separate in-memory SELECT-failure probe verifies actual rollback. The committed test suite likewise lacks a dedicated unrelated-generation-RuntimeError assertion; the independent handler probe confirms that error is not converted to 503.
- Concurrency tests use bounded event waits, so pathological host scheduling can still cause false failures. The new duplicate submission handshake eliminates the previous immediate-release false-pass weakness. Serialization currently has two protections (one worker and the generation lock); removing only one need not break behavior.
- `preview_se_equals` remains an unlocked test hook, with no production callers found. Production blend/variant preview and synthesis all enter the locked `_render` methods. Reentrant acquisition occurs on the same worker; delegation selects one backend rather than holding both backend locks.

## Failed or skipped

The exact Python acceptance command failed due to Windows temp-directory permissions as recorded above; its authorized workaround passed. The five warnings concern FastAPI lifecycle/TestClient deprecations.

Full suite, the handoff's two known chapter-detection failures, web build/typecheck, real browser playback, manual audition, real model inference and service shutdown were not run. The cancellation probe drained an isolated executor; it did not stop the service. No Docker, F5, Kokoro, Ollama, paid calls, source edits, deletes, live-place writes, or service/storage changes were performed. Test artifacts were retained.

## Questions for the owner

None. No gate was cleared and no promotion was performed.

## Next

Manager: record R1 residual, N1, R3 residual, N2 and R4 residual as closed; record this task complete and proceed with the reserved build/full verification and owner audition before any promotion. No additional scoped fix handoff is required by this review.
