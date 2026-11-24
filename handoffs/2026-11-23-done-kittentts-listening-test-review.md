# Review: KittenTTS listening test (2026-11-23)

Reviewer: Claude Opus (subagent, read-only). Author under review: Claude Sonnet.
Brief: `handoffs/2026-11-23-builder-kittentts-listening-test.md`.
Done note: `handoffs/2026-11-23-done-kittentts-listening-test.md`.

## Verdict: REQUEST CHANGES

The engine code is isolated correctly: lazy import, soft fail, no route, and no change to defaults or routing. But the install changed a package Kokoro depends on, and the freeze cannot show that. One ~1 GB download outside the allowed list was not disclosed. The engine's default call path would silently pull Whisper large-v3 if it is ever wired in. All of these need disclosing, a fix, or an owner decision before the work is accepted. The listening-test numbers are usable as a rough screen, but two claims are confounded.

## Findings (ranked)

### 1. phonemizer 3.6.0 overwrote phonemizer-fork 3.3.2 in place; Kokoro is untested. Fix-now (smoke-test Kokoro) and owner-decision (keep or revert)

- `kittenml==0.9.8` requires `phonemizer` (upstream 3.6.0). The venv already had `phonemizer-fork==3.3.2`, which `misaki[en]` requires and Kokoro uses.
- Both distributions ship the same import package, `phonemizer/`. Their RECORD files list the same 53 files with different hashes.
- The installed `site-packages/phonemizer/__init__.py` now says `__version__ = '3.6.0'` (839 bytes, mtime 2026-11-23 20:15). The upstream copy replaced the fork's files.
- The freeze shows no change: `phonemizer-fork==3.3.2` still appears and `phonemizer==3.6.0` is just one more added line. The done note therefore says nothing changed for existing engines.
- The done note's "existing engines still load" was checked from code only. Kokoro was never run.
- `misaki/espeak.py` calls `EspeakWrapper.set_library` / `set_data_path`, and these do exist in 3.6.0 (`phonemizer/backend/espeak/wrapper.py` lines 177 and 192), so Kokoro may well still work. That is not verified.
- Fix: the owner (or a Builder with the owner's OK) runs one Kokoro preset synthesis against a known-good clip.
- If it regresses, the revert path is `pip install --force-reinstall --no-deps phonemizer-fork==3.3.2`. That in turn breaks kittenml's phonemizer, unless the fork satisfies it. Owner decision: keep the two packages co-installed, or move KittenTTS to its own venv. A separate venv is the clean option.
- Related side effect: phonemizer 3.6.0 also installed a stray top-level `site-packages/test/` directory (2026-11-23 20:15:23). It is harmless but pollutes the import namespace, and the done note does not mention it.

### 2. Undisclosed ~1.06 GB download outside the allowed list (ResembleAI/chatterbox-turbo). Fix-now (disclose) and owner-decision (retroactive approval, licence)

- The brief allowed downloading only the package and the KittenTTS 2 weights.
- KittenTTS2's vocoder loader, `kittenml/kittentts2/vocoder.py:61`, calls `hf_hub_download(repo_id=CHATTERBOX_REPO, filename=S3GEN_WEIGHTS)` on every load. That fetched `~/.cache/huggingface/hub/models--ResembleAI--chatterbox-turbo/.../s3gen_meanflow.safetensors`, 1,064,875,036 bytes, at 2026-11-23 20:25:58.
- This download is not mentioned in the done note or in `experiments/voice-lab/tts-service/requirements.kitten.txt`. The weights note there lists only `KittenML/kitten-tts-2` (1001 MB in the cache).
- The "~1 GB model" framing (`engines/kitten_engine.py:9`) understates the disk footprint by half: the real total is about 2 GB.
- Owner decision: approve the download after the fact, and check the chatterbox-turbo weights licence before any non-experimental use.
- No use of `perth` (resemble-perth watermarking) was found in kittenml's code paths.

### 3. Engine default path silently downloads Whisper large-v3. Fix-now

- `engines/kitten_engine.py:62`: `generate(..., reference_text=None)` defaults to no transcript.
- `engines/kitten_engine.py:73-80`: `synthesize` reads only line 1 of the clone ref and deliberately drops the transcript (line 2), then calls `self.generate(text, ref_wav)`.
- With `reference_text=None`, kittenml's `ReferenceTranscriber` downloads a Whisper model on first call. On device `cpu` (the engine default) that is `openai/whisper-large-v3`: about 2.9 GiB on disk and about 8.5 GB of host memory per kittenml's own comments. large-v3-turbo is only chosen on CUDA when the GPU is too full.
- The done note (around line 74) says turbo, which is wrong for the CPU path.
- Today this path is unreachable: kitten is not in `registry._TABLE`, and `_synthesize_line` (`main.py` ~1109-1137) resolves only through the registry. `listening_test.py` reaches it only with an explicit `--no-transcript`. The cache confirms neither large-v3 nor large-v3-turbo was downloaded.
- But the first person who adds kitten to the dispatch table gets a silent multi-GB download and a large RAM spike on the first request.
- Fix: have `synthesize` pass line 2 of the clone ref as `reference_text`, and make the no-transcript mode an explicit opt-in (or raise).

### 4. Measurement claims overreach in places. Fix-now (reword the done note; optionally rerun)

- **(a) "Kitten audio is about 1.7x longer, so it reads slower or pauses longer" is confounded.** F5 runs with `remove_silence=True` (`listening_test.py:139`, same as `engines/f5_engine.py:79`); Kitten has no silence trimming. Part of the length gap is just trimmed silence.
- **(b) F5's 8-13% extra words have a likely known cause.** F5 clips the reference to 12 s but keeps the full transcript (the done note itself mentions the clip). The transcript then no longer matches the audio, a classic cause of F5 over-generation and repetition. The result is biased against F5 and should be stated as such. A fair rerun uses a reference of 12 s or less, or a transcript trimmed to match.
- **(c) The "about 3x slower than real time" figure is slightly off.** The audio duration includes the 0.45 s inter-line gaps the runner inserts (`listening_test.py:147-148`), so the figure slightly understates the real-time factor.
- **(d) F5's quality tier is not recorded.** `_quality()` reads `nfe_step` from the voicelab DB (`listening_test.py:133-141`), but the tier used was not recorded, which limits how comparable the timings are.
- **(e) The evidence base is thin.** It is one voice, one run per scene, and scored with Whisper base. The builder acknowledges this; the done note should still describe the result as a rough screen, not a ranking.
- **(f) Peak RSS is plausible but flattering.** 7.5 GB is plausible (RSS sampled every 0.2 s, separate process), but it excludes the chatterbox vocoder's disk cost (see 2) and any Whisper cost (see 3).

### 5. Package provenance evidence is thin. Fix-now (record evidence) or owner-decision (accept as is)

- The done note says `kittenml` is "the README package" and cites the PyPI author, but it quotes no README install line and no fetched URL.
- What I could verify locally:
  - `kittenml-0.9.8.dist-info/METADATA` gives Home-page and Repository as `https://github.com/KittenML/KittenTTS`, Author KittenML, Apache-2.0.
  - INSTALLER is pip from PyPI (no `direct_url.json`).
- That supports the claim but does not prove it: metadata can name any repo.
- A one-line quote of the README's `pip install` command with its URL would close this.

### 6. Freeze diff: clean except for finding 1. No action, but note the dev tooling

The diff of `handoffs/logs/kittentts-pip-freeze-before.txt` against `-after.txt` shows exactly 19 added lines (233 lines before, 252 after), with no version changes and no removals.

- **Added:** cfgv 3.5.0, diffusers 0.39.0, distlib 0.4.4, identify 2.6.20, importlib_metadata 10.2.0, kitten-text-processing 0.1.0, kittenml 0.9.8, lazy-importer 0.1.0, ml_dtypes 0.7.0, nodeenv 1.12.0, onnx 1.23.2, phonemizer 3.6.0, pre_commit 4.7.0, pyloudnorm 0.2.0, python-discovery 1.9.7, resemble-perth 1.0.1, s3tokenizer 0.3.0, virtualenv 21.15.13, zipp 4.1.2.
- **Unchanged, as required:** torch / torchaudio 2.11.0+cu128, numpy 2.2.6, transformers 4.57.6, f5-tts 1.1.22, kokoro 0.9.4, onnxruntime 1.29.0, librosa 0.9.1, openai-whisper 20250625.
- **Odd but explained:** pre-commit, virtualenv, nodeenv, cfgv, identify, distlib and python-discovery all come from `s3tokenizer`'s `Requires-Dist: pre-commit`. That is upstream packaging sloppiness (dev tooling pulled in at runtime), not anything malicious. `lazy-importer` comes from importlib_metadata 10.2.0.

### 7. The two failing `test_chapter_detect` tests pre-date this change. Owner-decision (update expected counts or pin fixtures)

- The test reads live, git-ignored inputs `NarutoLarp/OGFile.md` and `NarutoLarp/GMTestingOGFile.md` (`test_chapter_detect.py:16-18`; `.gitignore:49` ignores `/NarutoLarp/`).
- Those inputs were last modified 2026-09-04 (04:52 and 03:20). The test file (2026-09-03 10:58), `chapter_detect.py` (2026-09-03 10:57) and `chapter_parse.py` (2026-09-03 13:22) are older than that.
- The test imports only `chapter_detect` and `chapter_parse`, with no engines and no kittenml.
- So the inputs grew after the expected counts were written. Nothing from 2026-11-23 is involved, and the done note's attribution ("pre-existing") is correct.

### 8. Low items. Fix-now if kitten is ever wired in; otherwise note only

- **`/health` shows a misleading state.** It now lists `kitten: loading` permanently, because `Engine.__init__` starts in LOADING and kitten is excluded from `_load_all` (`main.py:108`, `111-112`). This is cosmetic. Neither consumer breaks: `experiments/voice-lab/web/src/App.tsx` does not read a kitten key, and `apps/web/.../voice-lab/workspace.tsx:29-30` checks only `response.ok`. A clearer state would be "idle" or "lazy".
- **Double-load race.** `generate` calls `self.load()` outside any lock (`engines/kitten_engine.py:65-66`). Two concurrent first calls could each load about 7.5 GB.
- **No unload.** Once loaded, the model is held for the life of the process. With `VOICELAB_KITTEN_DEVICE=cuda` it would sit in VRAM next to F5/Forge, and kittenml's transcriber also picks the GPU when 3.5 GiB or more is free.
- **Docstring mismatch.** `engines/kitten_engine.py:1` says 1.7B parameters while line 9 says "~1 GB model". See finding 2 for the real footprint.

## Scope check

- **Files the builder wrote:** `engines/kitten_engine.py` (20:16:42), `main.py` (20:16:43), `requirements.kitten.txt`, `listening_test.py` (20:55:54), `experiments/voice-lab/listening-test-2026-11-23/` (8 wav, 2 timing JSONs, 2 logs, `check_whisper.json`), the two freeze logs and the done note. All are inside the allowed scope.
- **The 3 `main.py` lines match the done note:** the import at 47, the construction at 100-102 and the `_engines.update` at 111-112. `registry._TABLE` is unchanged and no route references kitten.
- **Other files modified in the same window were attributed elsewhere:**
  - `experiments/voice-lab/web/src/App.tsx` (20:40) belongs to the concurrent roster-empty-fix-2 job, whose done note names it. It contains no kitten references.
  - The `apps/web/**` changes and the other `handoffs/2026-11-23-*` files belong to the UI-redesign and voice-lab-revamp jobs.
  - `storage/renders/_warmup.wav` (21:02) and `storage/voicelab.db` (20:35) are consistent with the owner's running service. They cannot be attributed to this job from mtimes alone.
- **Samples and clones:** no files under `storage/samples` or `storage/clones` changed after 19:30, so no existing audio or reference clip was modified.
- **Side effects outside the repo, both undisclosed:** the HF cache downloads (KittenML/kitten-tts-2 at 1001 MB and chatterbox-turbo at 1.06 GB) and the stray `site-packages/test/` directory.

## What I ran (all read-only)

- **Freeze comparison:** `diff handoffs/logs/kittentts-pip-freeze-before.txt handoffs/logs/kittentts-pip-freeze-after.txt` returned 19 `>` lines (listed in finding 6) and no `<` lines.
- **Phonemizer collision:**
  - Compared the `phonemizer-3.6.0.dist-info/RECORD` and `phonemizer_fork-3.3.2.dist-info/RECORD` file lists. The same 53 `phonemizer/` paths appear in both, with different hashes.
  - Read `site-packages/phonemizer/__init__.py`: `__version__ = '3.6.0'`, 839 bytes, mtime 2026-11-23 20:15.
- **Cache listing:**
  - `ls -l` of `~/.cache/huggingface/hub/` shows `models--KittenML--kitten-tts-2` (1001M) and `models--ResembleAI--chatterbox-turbo` containing `s3gen_meanflow.safetensors` (1064875036 bytes, 2026-11-23 20:25:58).
  - No `whisper-large-v3` or `whisper-large-v3-turbo` entries.
- **Source reads, no execution:** kittenml (`kittentts2/vocoder.py`, the transcriber), `misaki/espeak.py` and `phonemizer/backend/espeak/wrapper.py`.
- **Tests:** `experiments/voice-lab/tts-service/.venv/Scripts/python.exe -m pytest test_chapter_detect.py -q -p no:cacheprovider` returned:
  ```
  FAILED test_chapter_detect.py::test_ogfile_splits_into_35_chapters
  FAILED test_chapter_detect.py::test_gm_testing_file_two_senju_is_its_own_chapter_not_a_shared_section
  E   AssertionError: assert 3 == 2   (test_chapter_detect.py:205)
  2 failed, 14 passed in 0.46s
  ```
- **Tests not run:** the full tts-service suite (about 177 tests). I could not rule out that modules such as `test_storyforge_render` import or load engines, so per the brief I did not run them.
- **Scope search:** `find . -newermt "2026-11-23 19:30"` (excluding `.git`, `node_modules`, `.venv`, `.next` and `__pycache__`), plus `ls -l` mtimes on the files listed above.
- **Git:** `git diff --stat` on `main.py` and `App.tsx` returned no output. Those paths are not tracked as modified in git here, so the scope check relied on mtimes and the done notes.
- **Not done, per the rules:** I did not start the service, run the engine, download anything, install or uninstall anything, read `.env*` files, change anything through git or delete anything.

## Suggested follow-up handoff (for the Manager)

1. Smoke-test Kokoro and report the result (finding 1). The owner chooses between a shared venv and a separate KittenTTS venv.
2. Have `KittenEngine.synthesize` pass the transcript, and make no-transcript mode an explicit opt-in (finding 3).
3. Update the done note and `requirements.kitten.txt` to disclose the chatterbox-turbo download, fix the Whisper model name, and add the measurement caveats (findings 2, 3 and 4).
4. Optional: rerun F5 with a reference of 12 s or less and record the F5 quality tier (finding 4b and 4d).
