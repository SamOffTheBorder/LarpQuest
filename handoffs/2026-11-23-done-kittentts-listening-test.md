# Done: KittenTTS 2 listening test in Voice Lab

**Task id:** `kittentts-listening-test`  **Date:** 2026-11-23  **Builder:** Claude Sonnet
**Status:** done, with one step skipped (no-transcript cloning, see Skipped) and two pre-existing test failures. Review gate open.

## What was done
- Verified the package: `kittenml` 0.9.8 on PyPI, author KittenML, matches the GitHub README install. Code Apache 2.0; weights under the Stellon Labs Community License. No difference from the README to record.
- Installed it into the existing `tts-service` `.venv` (Python 3.11, torch 2.11.0+cu128, numpy 2.2.6). Pip freezes before and after saved.
- Added `engines/kitten_engine.py` (`KittenEngine`, name `kitten`) and registered it in `main.py`'s engine dict. Lazy load, CPU default, device is a setting (`VOICELAB_KITTEN_DEVICE` or constructor argument). It is NOT in `registry._TABLE` and NOT in `_load_all`, so no character can reach it and startup/VRAM are unchanged.
- Wrote `listening_test.py` and ran both engines over the three scenes with the same reference clip.

## Files changed or created
- `experiments/voice-lab/tts-service/engines/kitten_engine.py` (new)
- `experiments/voice-lab/tts-service/main.py` (3 lines: import line 47, `kitten = KittenEngine()` line 102, `kitten=kitten` in `_engines.update` line 112)
- `experiments/voice-lab/tts-service/requirements.kitten.txt` (new requirements note; `requirements.freeze.txt` untouched)
- `experiments/voice-lab/tts-service/listening_test.py` (new runner)
- `experiments/voice-lab/listening-test-2026-11-23/` (audio, timings JSON, logs)
- `handoffs/logs/kittentts-pip-freeze-before.txt`, `...-after.txt`
- Note: `experiments/` is not under git, so there is no git diff for these.

## Checks

**Registry listing.** `main.py` parses; engines in the `_engines` dict (what `/health` lists):
- Before: preset, variant, clone, blend, kokoro, image
- After: preset, variant, clone, blend, kokoro, image, kitten
I did not start the live service, so this is from the code (grep lines above), not a `/health` call.

**Freeze diff.** 233 lines before, 252 after. 0 lines changed or removed, 19 packages added, none of them previously pinned: cfgv, diffusers, distlib, identify, importlib_metadata, kitten-text-processing, kittenml, lazy-importer, ml_dtypes, nodeenv, onnx, phonemizer, pre_commit, pyloudnorm, python-discovery, resemble-perth, s3tokenizer, virtualenv, zipp. torch, torchaudio, numpy and all existing pins unchanged. `pip check` still shows the myshell-openvoice pin warnings that existed before the install.

**Existing tests.** `pytest` in `tts-service`: 175 passed, 2 failed (177 total). Failures:
- `test_chapter_detect.py::test_ogfile_splits_into_35_chapters` (46 != 35)
- `test_chapter_detect.py::test_gm_testing_file_two_senju_is_its_own_chapter_not_a_shared_section` (3 != 2)
Both read external story files that have grown. I believe they are pre-existing and unrelated, but I did not prove it by reverting my change. I did not fix them. Full output was in a temp file (`/tmp/pytest_out.txt`, may be cleared).

## Timing table
Reference: Sammy sample `tts-service/storage/samples/f0e5acc31445417791eb102703fe0bcb.wav` (13.2 s) with its transcript, same clip and same transcript for both engines. Each scene is generated paragraph by paragraph (or line by line for scene1-lines) and joined with 0.45 s gaps. Voice name in file names is `sammy`.

| Engine | Device | Scene | Audio length | Generate time | File size |
|---|---|---|---|---|---|
| F5-TTS | GPU (cuda) | scene1-lines | 48.2 s | 34.4 s | 2.3 MB |
| F5-TTS | GPU | scene1-chapter | 90.8 s | 43.8 s | 4.4 MB |
| F5-TTS | GPU | scene2-dialogue | 89.9 s | 42.4 s | 4.3 MB |
| F5-TTS | GPU | scene3-images | 114.2 s | 59.2 s | 5.5 MB |
| KittenTTS 2 | CPU | scene1-lines | 82.9 s | 245.8 s | 4.0 MB |
| KittenTTS 2 | CPU | scene1-chapter | 159.1 s | 483.2 s | 7.6 MB |
| KittenTTS 2 | CPU | scene2-dialogue | 152.5 s | 447.4 s | 7.3 MB |
| KittenTTS 2 | CPU | scene3-images | 192.0 s | 578.1 s | 9.2 MB |

Load and memory:
- F5-TTS: load 12.0 s; peak process memory 2753 MB; peak GPU allocation 1990 MB.
- KittenTTS 2: load 40.6 s (weights already downloaded by then); peak process memory 7509 MB; no GPU used.
- Kitten on CPU is roughly 3 times slower than real time (generate time about 3x audio length) and about 7 to 10 times slower than F5 on the GPU for the same text. Its audio is also about 1.7x longer for the same text, so it reads slower or leaves longer pauses; you will hear this.
- Kitten on the GPU was not run.

## Cut-off and repeated text
Automatic check: I transcribed each scene wav with openai-whisper `base` (the cached `~/.cache/whisper/base.pt`, no download) and compared with the source text. The faster-whisper models in the HF cache are empty shells and could not be used. A base model is weak, so treat this as a rough screen only, not proof.

| File | Source words | Heard words | Word similarity | Repeated 4-grams |
|---|---|---|---|---|
| f5 scene1-lines | 206 | 222 | 0.682 | 1 |
| f5 scene1-chapter | 399 | 441 | 0.776 | 1 |
| f5 scene2-dialogue | 382 | 414 | 0.822 | 1 |
| f5 scene3-images | 490 | 552 | 0.750 | 1 |
| kitten scene1-lines | 206 | 206 | 0.942 | 0 |
| kitten scene1-chapter | 399 | 400 | 0.964 | 0 |
| kitten scene2-dialogue | 382 | 383 | 0.978 | 0 |
| kitten scene3-images | 490 | 491 | 0.960 | 0 |

Reading: Kitten matched the text almost word for word, with no cut-off or repeat detected. F5 produced 8 to 13 percent more words than the text, which could be F5 adding or repeating words or just Whisper base hallucinating on fast speech; I did not find out which. Listen to F5 for extra or garbled words. Raw results: `check_whisper.json` in the output folder.

F5 note: it clipped the 13.2 s reference to 12 s ("Audio is over 12s, clipping short") while still using the full transcript. That is existing F5 behaviour, unchanged.

## Failed or skipped
- **Skipped: Kitten with no transcript** (the feature the assessment cared about). Kitten then runs `openai/whisper-large-v3` (about 2.9 GiB; large-v3-turbo on CPU), which is a download outside the handoff's allowed list. The Kitten run above passed the transcript, same as F5. Needs owner approval to test.
- **Not tested:** Kitten on the GPU; Kitten and the picture engine loaded together; multiple characters (Sammy is the only character with real cloned samples, so only one voice was compared).
- Two pre-existing test failures (above).

## What to listen to
Compare each pair, F5 first:
- `C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest\experiments\voice-lab\listening-test-2026-11-23\f5_scene1-lines_sammy.wav` and `...\kitten_scene1-lines_sammy.wav`
- `...\f5_scene1-chapter_sammy.wav` and `...\kitten_scene1-chapter_sammy.wav`
- `...\f5_scene2-dialogue_sammy.wav` and `...\kitten_scene2-dialogue_sammy.wav`
- `...\f5_scene3-images_sammy.wav` and `...\kitten_scene3-images_sammy.wav`
(all in the folder above). Listen for: likeness to the reference clip, pace (Kitten is much slower), extra or garbled words in F5, and how Kitten handles the long paragraphs (scene2 #9 and #17 are about 300 characters). Reference clip for comparison: `C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest\experiments\voice-lab\tts-service\storage\samples\f0e5acc31445417791eb102703fe0bcb.wav`.

## Open questions for the owner
1. Approve the roughly 2.9 GiB Whisper download to test cloning without a transcript?
2. If Kitten sounds better, is CPU speed (about 3x slower than real time, 7.5 GB memory) acceptable, or should it be tried on the GPU?
3. Licence: the Stellon Labs Community License applies to the weights; only matters if StoryForge is distributed.

## Review gate
A different model should review `engines/kitten_engine.py` and the freeze diff. Adoption is the owner's call.
