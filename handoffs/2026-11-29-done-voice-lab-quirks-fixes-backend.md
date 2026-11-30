# Done note: voice-lab quirks backend review fixes

**By:** Codex (Builder)  **Date:** 2026-11-29  **Handoff:** `handoffs/2026-11-29-codex-builder-voice-lab-quirks-fixes-backend.md`

## Result
Done for the scoped backend fixes and regression coverage; independent review remains pending.

## What was done
- F2 root cause: the RMS check ran before the cap and fades, allowing discarded tail audio to mask a silent final clip. `experiments/voice-lab/tts-service/quirk_audio.py` retains the raw floor and checks final RMS and nonzero peak before normalization. Added the specified sparse waveform regression in `test_quirk_audio.py`.
- F3 root cause: `_ollama` hardcoded dialogue attribution instructions for all callers. `llm_attribute.py` now accepts a system argument defaulting to the original, and `quirk_plan.py` supplies a strict cue-schema prompt. Tests inspect the actual mocked request, two schema-invalid JSON responses and deterministic fallback, and attribution's default prompt and result.
- F4 root cause: planner model waits used the synthesis executor. `main.py` uses a separate two-worker planner pool; a test saturates it and confirms a synthesis submission starts.
- F6 root cause: malformed segments and deterministic exceptions could escape the public planner. `quirk_plan.py` skips non-dict segments, normalizes non-string text to empty, and logs a warning and returns an empty plan on errors. The endpoint catch remains. Tests exercise null text and a deterministic exception.
- Clip safety root cause: file destinations were not checked and ordinary writes could overwrite an existing file. `main.py` resolves and checks containment before creating directories/files, exclusively creates WAV files, retries one ID collision, and reports `invalid_path` or `clip_id_collision`. Tests check traversal, collision retry, second collision and unchanged existing bytes.
- Added off-density cache spies, chapter-cap and high-density assertions in `test_quirks.py`. Adjusted existing model mocks for the new keyword argument.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| OpenSpec validate | pass | Exit 0: `Change 'voice-lab-quirk-sounds' is valid`. |
| Exact focused pytest | fail | Exit 1: `38 passed, 5 warnings, 11 errors in 2.15s`; temp fixture setup: `PermissionError: [WinError 5] Access is denied: 'C:\Users\blaze\AppData\Local\Temp\pytest-of-blaze'`. |
| Focused pytest with handoff workaround | pass | Exit 0: `50 passed, 5 warnings in 1.50s`. Fresh workspace `handoffs/logs/pytest-tmp-fixes-*` base and in-process `Path.mkdir` 0700-to-0777 wrapper; no cache provider. One earlier workaround run failed `1 failed, 48 passed, 5 warnings in 1.68s` because the traversal test's mock character lacked engine data; corrected its engine mock and reran. |
| Existing attribution tests | no dedicated tests found | `Get-ChildItem -Name test*.py` found no `test_llm_attribute*`; search for attribution helper references found no existing dedicated coverage. The new mocked transport/default attribution result test passed within the focused suite. `test_chapter_parse.py` also passed in that suite. |
| Voice-kind comparison grep | pass | `rg -n 'voice_kind\s*==' quirk_audio.py quirk_plan.py llm_attribute.py main.py test_quirks.py test_quirk_audio.py` exited 1 with no matches. |

## Failed or skipped
The exact focused pytest command remains blocked by system temp permissions; the workspace workaround passed. No Docker, F5, Kokoro, Ollama, real model calls, web work, live storage writes, or full suite were run, as scoped. Tests use mocks and do not demonstrate real audio/model quality. Temporary test directories were retained under `handoffs/logs/` in accordance with the no-delete rule. No other review-list scenarios outside the small backend gaps named in the handoff were added.

## Questions for the owner
- None.

## Review
**Reviewer:** Pending different-model independent review (Sol).

## Next
Manager: arrange independent review of these fixes and the parallel web fixes, then run any remaining integration and owner walkthrough checks before promotion.
