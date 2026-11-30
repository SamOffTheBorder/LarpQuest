# Done: KittenTTS isolation, CPU-only proof, fair re-test (2026-11-24)

Builder: Claude subagent. Work area: `experiments/voice-lab` only (not under git). Nothing in `apps/web` touched.

## What changed

All paths under `experiments/voice-lab/`.

- `tts-service/kitten_worker.py` (new). Worker run by `.venv-kitten`. JSON lines over stdin/stdout; real stdout kept for replies, other prints go to stderr. `resolve_device` refuses cuda unless `VOICELAB_KITTEN_DEVICE=cuda`. On the CPU path it sets `CUDA_VISIBLE_DEVICES=-1` before importing torch and exits if CUDA is still visible. Loads `KittenML/kitten-tts-2`. Ops: `ping`, `stop`, `generate` (requires `reference_text`). A watchdog exits at `idle_s + 30`; EOF on stdin also ends it.
- `tts-service/engines/kitten_engine.py` (rewritten as a thin client). Never imports kittenml. Starts the worker lazily (`.venv-kitten/Scripts/python.exe kitten_worker.py`), env forces `HF_HUB_OFFLINE=1`, `CUDA_VISIBLE_DEVICES=-1`, `VOICELAB_KITTEN_DEVICE=cpu` unless cuda is explicitly requested. A `threading.Timer` stops the worker after `VOICELAB_KITTEN_IDLE_S` (default 300 s). `stop()` is idempotent. `generate_file` raises ValueError without a transcript and loads under `_lock` (this also fixes the old double-load race). Still not in `registry._TABLE`.
- `tts-service/main.py`: added `@app.on_event("shutdown")` hook `_shutdown` (just above `_vram_gb`) that calls `stop()` on the kitten engine. Import (line 47) and `kitten = KittenEngine()` in `_startup` unchanged. The running sidecar on port 8000 was not restarted, so it still runs the old code until the owner restarts it.
- `tts-service/kitten_gpu_measure.py` (new): four-point GPU probe, run from the main venv, starts only its own worker.
- `tts-service/listening_test_fair.py` (new): modes `prep`, `f5`, `kitten`, `kitten-peak`, `build`. Reuses `scenes()` from the old `listening_test.py` (unchanged).
- `tts-service/requirements.kitten.txt`: rewritten for the isolated venv.
- `tts-service/.venv-kitten/` (new, 46 MB). `Lib/site-packages/zz_main_fallback.pth` appends the main venv's site-packages so torch is shared (no second 2.5 GB download); venv-local packages shadow main's.
- `listening-test-2026-11-24/` (new): README.md, ref_clip.wav/.txt, summary.json, logs, `raw/`, 8 final wavs. Old `listening-test-2026-11-23/` untouched.

## Root causes

1. Import collision: `phonemizer` 3.6.0 (needed by kittenml) and `phonemizer-fork` 3.3.2 (needed by Kokoro) both ship the `phonemizer/` package. Installing kittenml in the main venv overwrote the fork. Fix: kittenml and phonemizer 3.6.0 live only in `.venv-kitten`; main venv restored to `phonemizer-fork==3.3.2`.
2. `CUDA_VISIBLE_DEVICES=""` does not hide the GPU on torch 2.11.0+cu128: `torch.cuda.is_available()` stays True (device_count 0). The brief asked for `""`; I used `-1`, which works, and the worker verifies and refuses otherwise. Deviation stated here.
3. Windows venv `python.exe` is a launcher stub, so `Popen.pid` is not the worker's pid. The first full run sampled that stub and recorded a 4 MB Kitten peak, which is wrong. The worker now reports its own pid, and `kitten-peak` re-measured on it.
4. 11-23 comparison bias: F5-TTS clips the reference to 12 s but kept the full transcript, so it was mis-aligned. The fair run uses a 9.6 s clip with its matching transcript, identical for both engines.

## Packages installed or removed

Kokoro health check: Kokoro imports and loads in a separate process in the main venv after the fork restore (the review's "Kokoro broken" claim was not reproducible). Sidecar on port 8000 (pid 17736) not touched.

Main venv (`tts-service/.venv`):
- Removed: `phonemizer` 3.6.0 (small, pure Python, under 1 MB).
- Restored: `phonemizer-fork` 3.3.2 (exact pin).
- `kittenml` 0.9.8 left in the main venv: not needed for Kokoro, kept only because removing it was optional; see open questions. `pip check` reports "kittenml requires phonemizer" there; expected and harmless. Other pip-check warnings (melotts, myshell-openvoice, gradio) pre-existed.

`.venv-kitten` (46 MB total on disk, under the 200 MB limit): kittenml 0.9.8, phonemizer 3.6.0, kitten-text-processing, plus their small pure-Python dependencies. torch and the rest come from the main venv via the `.pth`. No model weights downloaded.

## Graphics-memory measurements (nvidia-smi memory.used, whole GPU)

| Moment | memory.used |
|---|---|
| Before start | 5318 MiB |
| After model load | 5318 MiB |
| After one synth | 5328 MiB |
| After idle shutdown | 5353 MiB |

The drift (+10, +25) comes from other programs on the desktop; the worker does not use the GPU. Judged by the per-process list: the worker pid (2680 in the probe run; 34956 in the full run) was not in `--query-compute-apps` at load or after synth. WDDM reports `[N/A]` per-process memory, so the check is by pid presence only. The worker reported `cuda_visible: false`.

## Re-test (79 units, same text, same 9.6 s reference clip and transcript, silence trimmed identically at -40 dBFS, speech RMS matched to -23 dBFS, 24 kHz)

| | F5-TTS (GPU) | KittenTTS 2 (CPU only) |
|---|---|---|
| Model load | 12 s | 19.5 s |
| Time to first audio, median | 2.2 s | 19.5 s |
| Time to first audio, worst | 5.1 s | 72.1 s |
| Real-time factor | 0.47 | 3.05 |
| Peak process RAM | 2,868 MB | 7,265 MB (5,469 MB just after load) |
| Total audio produced | 398 s | 555 s |

Kitten peak RAM was re-measured on the three longest units only, not across the whole run, so it is a lower bound for the full run. F5 used about 1,990 MB of GPU; Kitten none.

Audio: `experiments/voice-lab/listening-test-2026-11-24/{f5,kitten}_{scene1-lines,scene1-chapter,scene2-dialogue,scene3-images}_sammy.wav`, with `README.md` beside them. Quality judgement is the owner's.

## Chatterbox weights from yesterday

Still on disk, not deleted: `C:\Users\blaze\.cache\huggingface\hub\models--ResembleAI--chatterbox-turbo\snapshots\749d1c1a...\s3gen_meanflow.safetensors`, 1,064,875,036 bytes (1016 MB). It is the vocoder kittenml reuses. The snapshot contains no licence file, so its terms are unconfirmed.

## Failed or skipped

- No speech-to-text accuracy check on the new files (needs Whisper; not on disk).
- Whisper large-v3 not on disk and not downloaded. Without a reference transcript Kitten cannot run (it would fetch Whisper), so the worker requires one.
- Kitten not wired into the registry; the live sidecar not restarted.
- Full-run Kitten peak RAM not measured across all units (see above).
- Temp file `storage/_kitten_gpu_probe.wav` was deleted by my own measure script (my file, not user data).

## Open questions for the owner

1. Kitten on CPU is slow and heavy: RTF 3.05, median 19.5 s to first audio, 5.5 to 7.3 GB system RAM. Still worth wiring in, or keep F5 for live play and Kitten only for offline passes?
2. Keep the shared-torch `.pth` trick (46 MB venv, but depends on the main venv), or accept a standalone venv with its own roughly 2.5 GB torch?
3. Remove `kittenml` from the main venv? It is unused there now.
4. Wire Kitten into `registry._TABLE` and restart the sidecar to pick up the new code?
5. Chatterbox vocoder has no licence file in the cache; check upstream terms before relying on it.
6. Approve downloading Whisper large-v3 (size not checked) for transcripts and an accuracy check?
7. Listen to the 8 files and judge quality.
