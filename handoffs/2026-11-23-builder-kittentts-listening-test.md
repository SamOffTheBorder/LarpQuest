# Handoff: KittenTTS 2 listening test in Voice Lab

**From:** Manager  **To:** Builder (Claude Sonnet)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `kittentts-listening-test`

## Goal
The owner approved decision 22 on 2026-11-23 ("I also want to go forward with kitten voice"). Add KittenTTS 2 (the large model) to Voice Lab as one more engine, for a side-by-side listening test against F5-TTS. This is a test, not an adoption: nothing existing is replaced.

## Read first
- `C:\Users\blaze\Vaults\Obsidian Vault\Storyforge\Voice Lab and KittenTTS.md` (the assessment and the test plan).
- `experiments/voice-lab/tts-service/README.md`, `engines/base.py`, `engines/registry.py`, one existing engine file (the F5-TTS one), and `requirements.freeze.txt`.
- The KittenTTS README at https://github.com/KittenML/KittenTTS and the model page https://huggingface.co/KittenML/kitten-tts-2 for the real install command and API. Do not guess the API.

## What to do
1. **Verify the package before installing.** Confirm from the GitHub README what the install command is and that the package it names is published by that project. If the README's package name or source differs from `kittenml`, follow the README and record the difference. If you cannot confirm the package belongs to the project, stop and write that in the done note.
2. Install it into Voice Lab's own Python environment only (the one `tts-service` already uses). Before installing, save the current `pip freeze` to `handoffs/logs/kittentts-pip-freeze-before.txt`. After installing, save it again as `...-after.txt` and list in the done note every package whose version changed. If the install would downgrade or replace torch, torchaudio, numpy or any package an existing engine pins, do not proceed: stop and report.
3. Add one engine file beside the existing ones and register it the way the others are registered. Reference-clip cloning without a transcript is the feature under test. Default it to the processor (CPU) so the graphics card stays free; make the device a setting.
4. Run the three test scenes (`TestScene.md`, `TestScene2-Dialogue.md`, `TestScene3-Images.md`; find them under `experiments/voice-lab`) through F5-TTS and KittenTTS 2 with the same reference clips that F5-TTS already uses. Write the audio to a new folder `experiments/voice-lab/listening-test-2026-11-23/` with file names that say engine, scene and voice.
5. Record for each run: seconds to generate, audio length, device, and peak memory if you can measure it. Note any cut-off or repeated text.

## Scope
- **Do:** files under `experiments/voice-lab/` (the new engine file, the registry entry, a requirements note, the new output folder), the two freeze logs, your done note.
- **Do not touch:** `apps/web`, `supabase`, the vaults, `HunterXHunterLarp/`, `NarutoLarp/`, `BlackCloverLarp/`, `.env*` (do not read these), any existing engine's behaviour, existing audio or reference clips (read only).
- The only downloads allowed are that one package with its dependencies and the KittenTTS 2 model weights (about 0.5 to 1 GB). No other downloads, no paid service, no API keys.
- No deletes, no git commands that change anything, no database commands, never `supabase db reset`.
- If the existing F5-TTS engine cannot run (for example the voice service fails to start), still produce the KittenTTS files and report the F5 failure with its real output.

## Acceptance checks
- [ ] The existing engines still load: show the registry listing before and after.
- [ ] Any existing tests in `tts-service` pass; paste the real output. If there are none, say so.
- [ ] The freeze diff is in the done note, and no pinned package of an existing engine changed.
- [ ] Audio files exist for each scene and engine, listed with sizes and timings.
- [ ] The done note says plainly what the owner should listen to, as full paths.

## Return format
Write `handoffs/2026-11-23-done-kittentts-listening-test.md`: what was done, files changed, checks with real output, the timing table, what failed or was skipped, and open questions for the owner.

## If blocked
Stop and write what stopped you in the done note. Do not work around a dependency conflict.

## Gate
REVIEW GATE: a different model reviews the engine code and the freeze diff. Adoption stays the owner's decision after listening.
