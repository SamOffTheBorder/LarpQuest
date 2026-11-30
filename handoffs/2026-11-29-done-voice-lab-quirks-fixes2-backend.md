# Done note: voice-lab quirks second-review backend fixes

**By:** Codex (Builder lane)  **Date:** 2026-11-29  **Handoff:** `handoffs/2026-11-29-codex-builder-voice-lab-quirks-fixes2-backend.md`

## Result
Done: implemented the scoped backend fixes and tests; independent review remains outstanding.

## What was done
- R1 root cause: preset and Kokoro inference and the subsequent short WAV read had no common render lock, and short renders reused narration filenames. Added backend-owned reentrant locks, held through the short WAV read, and SHA-256 `renders/quirk_<digest>.wav` intermediates, which are retained (`engines/openvoice_engine.py`, `engines/kokoro_engine.py`).
- R2 root cause: concurrent unseeded requests could check the same stale duplicate snapshot before inserting. Serialized the generation operation, including check and insert, with one local-app lock (`main.py`); added a two-request duplicate regression (`test_quirks.py`).
- R3 root cause: a failed insert or partial write left a file without a database row and aborted the response. Failed takes now report `store_failed`, retain any file in `storage/quirks/_orphaned/`, and continue other takes; if the move itself fails the original file is retained and the exception logged (`main.py`, `test_quirks.py`).
- Corrected no-voice wording, strengthened cache/off and malformed-segment assertions, tested actual planner endpoint dispatch under a blocked planner pool, and documented the locking and recovery behavior (`main.py`, `test_quirks.py`, `openspec/changes/voice-lab-quirk-sounds/design.md`).
- Manager must add `store_failed` to the web `src/api.ts` discard-reason union; web was outside this handoff.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| OpenSpec validate | pass | Exit 0: `Change 'voice-lab-quirk-sounds' is valid` |
| Focused pytest with documented temp workaround | pass | Exit 0: `53 passed, 5 warnings in 1.98s`; workspace temporary directory, mkdir mode 0777 wrapper, Engine.load stub, `--ignore=.pytest_cache` and `-p no:cacheprovider`. |
| Exact pytest command | fail | Exit 1: `1 failed, 38 passed, 5 warnings, 14 errors in 3.40s`; temp fixtures hit `PermissionError: [WinError 5] Access is denied` on `C:\Users\blaze\AppData\Local\Temp\pytest-of-blaze`. The one assertion failure was a new test's incorrect expected normalized index, corrected before the passing rerun. |
| `voice_kind ==` grep in changed Python files | pass | No matches. Initial PowerShell brace-expansion attempt had `ParserError: Missing argument in parameter list`; corrected command passed. |

## Failed or skipped
Exact unmodified test command failed as above; the passing run used the documented workaround and mocked engine loading. Real inference, service launch, Docker, F5, Kokoro and Ollama runs were skipped per handoff. Render concurrency is implemented with locks but real-model behavior was not tested. Independent review was not performed by the author.

## Questions for the owner
- None.

## Review
**Reviewer:** pending independent reviewer.

## Next
Manager: arrange independent review and update the web discard-reason union for `store_failed`.
