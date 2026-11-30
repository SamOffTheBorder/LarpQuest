# Done note: voice-lab quirk presets

**By:** Codex (Builder)  **Date:** 2026-11-29  **Handoff:** `handoffs/2026-11-29-codex-builder-voice-lab-quirks-presets.md`

## Result
Done for the scoped preset extension; independent review remains pending.

## What was done
- Updated the proposal, design, spec and task wording in `experiments/voice-lab/openspec/changes/voice-lab-quirk-sounds/` for supported preset voices and deterministic duplicate handling.
- Root cause: `_quirk_engine` treated every voice reference as a clone reference file, and preset engines had no quirk capability. Added engine-owned source validation and capability/seed flags in `tts-service/engines/base.py`, `f5_engine.py`, and `openvoice_engine.py`; preset short synthesis reads the existing render as mono float32.
- In `tts-service/main.py`, unseeded engines cycle distinct texts once and report existing non-rejected same-kind texts as duplicates. Clone generation stays seeded. `web/src/api.ts` includes duplicate in the reason union; the existing Roster discarded message already displays it.
- Added mocked preset generation, duplicate, rejection, missing-voice, conversion and capability checks in `tts-service/test_quirks.py`. No existing test asserting preset characters were unsupported was found; the existing capability assertion was extended to cover presets.
- Follow-up: per-character preset pitch/speed shaping is not applied to quirks in this change, as directed.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| OpenSpec validate | pass | Exit 0: `Change 'voice-lab-quirk-sounds' is valid`. |
| Focused pytest, exact command | fail | Exit 1: `33 passed, 5 warnings, 9 errors in 2.03s`; `PermissionError: [WinError 5] Access is denied: 'C:\Users\blaze\AppData\Local\Temp\pytest-of-blaze'`. |
| Focused pytest with documented temp workaround | pass | Exit 0: `42 passed, 5 warnings in 1.37s`; fresh project temp directory and in-process 0700-to-0777 mkdir wrapper, no cache provider. |
| `npx tsc -b --noEmit` | pass | Exit 0, no output. |
| `rg 'voice_kind\s*=='` in changed code files | pass | Exit 1, no matches. |

## Failed or skipped
Exact pytest invocation failed due to system temp access as above; the scoped suite passed using the handoff's workaround. An attempted optional test-assertion edit initially used a path relative to the wrong working directory and failed with `FileNotFoundError`; it was corrected and the suite rerun successfully. Full suite, npm build, model inference and manual audition were not run as directed. Roster needed no edit because its existing discarded display already includes the reason.

## Questions for the owner
- None.

## Review
**Reviewer:** Pending independent Codex Sol review.

## Next
Manager: arrange independent review, run the full suite and web build outside the sandbox, and arrange the owner audition.
