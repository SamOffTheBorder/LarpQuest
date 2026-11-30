# Review: KittenTTS isolation and fair re-test (2026-11-24)

Reviewer: Claude Opus subagent. I did not write the code under review. I worked read-only, apart from this note. I did not start the sidecar, the worker or any model. I killed nothing, downloaded nothing, installed nothing, deleted nothing and edited nothing. I did not read any `.env*` file. My only GPU commands were read-only `nvidia-smi` queries.

Reviewed:
- the Builder's done note `handoffs/2026-11-24-done-kittentts-isolation-and-retest.md`;
- under `experiments/voice-lab/tts-service/`: `kitten_worker.py`, `engines/kitten_engine.py`, `engines/base.py`, `main.py`, `registry.py`, `kitten_gpu_measure.py`, `listening_test_fair.py` and `requirements.kitten.txt`;
- the `.venv-kitten` layout and its `.pth`;
- main-venv state: phonemizer, kittenml, onnxruntime and the freeze file;
- the kittenml source in `.venv-kitten`;
- in `listening-test-2026-11-24/`: README, `summary.json` and the timing files;
- yesterday's review, `2026-11-23-done-kittentts-listening-test-review.md`.

## Verdict: REQUEST CHANGES

The VRAM isolation itself is sound, and the re-test is now fair. The process client is not yet safe to put behind the live sidecar. It has no read timeouts. Its watchdog can kill a long generation partway through. A stray stdout line breaks the protocol. Its kill can miss the real worker process. None of this matters while Kitten stays out of the engine list. All of it must be fixed before Kitten is wired in.

## Can KittenTTS take graphics memory as built?

No, not on the default path.

Code checks:
- **Worker.** `kitten_worker.py:59-60` sets `CUDA_VISIBLE_DEVICES=-1` before `torch` is imported at line 66. Only stdlib modules are imported before that. Line 69 then refuses to start if CUDA is still visible.
- **kittenml.** The worker passes `device="cpu"` at line 72, and kittenml carries it all the way down. The codec, the speaker encoder and the transcriber all receive cpu. `speaker.py _choose_device` returns cpu before it ever calls `torch.cuda.mem_get_info`. The KittenTTS 2 model type never auto-selects vllm.
- **Other GPU routes.**
  - The main venv's onnxruntime 1.29.0 is the CPU-only build: its `capi` folder holds no CUDA or DirectML provider DLL.
  - onnxruntime is only used by the older Kitten models anyway.
  - torch_directml and onnxruntime-gpu are not installed.
  - The `zz_main_fallback.pth` line only extends `sys.path`. It does not run the main venv's own `.pth` hooks.

With CUDA hidden, torch still loads its CUDA DLLs into host RAM. It creates no CUDA context, so it uses no VRAM.

The one way onto the GPU is deliberate. The worker uses CUDA only if the sidecar process inherits `VOICELAB_KITTEN_DEVICE=cuda` (`engines/kitten_engine.py:73-74`, `kitten_worker.py:40-41`). That variable is not set in the User or Machine environment or in `run-service.bat`, and I found no dotenv loading. I did not read `.env` itself, so the owner should confirm it does not set this variable.

Evidence quality is fair but not strong. The Builder took four whole-GPU `memory.used` points (5318/5318/5328/5353 MiB) and checked that the worker pids were absent from `--query-compute-apps`. Under WDDM the pid list is still reported even though per-process memory shows `[N/A]`, so the absence means something. Still, four points can miss a short spike. A stronger measurement would combine three checks:
1. Sample `\GPU Process Memory(pid_<worker pid>*)\Dedicated Usage` and `\GPU Engine(pid_<worker pid>*)\Utilization Percentage` (with `Get-Counter` or `typeperf`, every 1 s) for the whole synth, using the worker's real pid from its ready message, not the launcher stub's. Task Manager's "Dedicated GPU memory" column shows the same counter.
2. Have the worker add `torch.cuda.is_initialized()` to every generate reply. It must stay False.
3. Keep the compute-apps pid check.

Current state: the RTX 5070 shows 5747 of 12227 MiB used. No kitten worker is in compute-apps. The only python processes are the sidecar (stub 7020 and its child 17736, started 6:12 PM, untouched) and the Blender and REAPER MCP bridges. The Builder left no processes behind.

## Findings

Ranked by severity. All paths are under `experiments/voice-lab/tts-service/`.

1. **fix-now. The watchdog kills long generations.** In `kitten_worker.py:80-85`, `last[0]` is refreshed only when a request starts (line 91) and when it finishes (line 127). A single generate that runs longer than `idle_s + 30` (330 s by default) gets `os._exit(0)` partway through. At RTF 3, that is any text over about 110 s of audio, so a whole chapter sent as one request always dies. Fix: track a "busy" flag, or refresh `last` per streamed chunk, and have the watchdog skip while busy.

2. **fix-now. No read timeout, which leads to deadlock.**
   - `engines/kitten_engine.py:89` (`_load`) and `:102` (`_call`) call `stdout.readline()` with no timeout.
   - `_call` runs while holding `_lock` (lines 144-153).
   - `stop()` (line 117) also takes `_lock`.

   So a hung worker blocks the request thread forever, and the idle timer and the shutdown hook in `main.py:116-121` then block too. Fix: read on a helper thread or queue with a deadline sized to the text (for example 60 s plus 5x the expected audio length). On timeout, kill the worker and release the lock. Have `stop()` kill without waiting for the lock when it is already held.

3. **fix-now. Stray stdout corrupts the channel.**
   - `kitten_worker.py:24-25` swaps only Python's `sys.stdout`. Native writes to file descriptor 1 still reach the pipe: espeak loaded through ctypes, OpenMP or MKL warnings, C++ `std::cout`.
   - On the client side, `json.loads` at `kitten_engine.py:94` and `:106` has no error handling. One stray line raises `JSONDecodeError`, leaves `_proc` set, and every reply after that is off by one.

   Fix:
   - In the worker, before any import beyond stdlib, run `proto_fd = os.dup(1); os.dup2(2, 1)` and write replies to `os.fdopen(proto_fd, "w")`.
   - In the client, skip lines that do not parse as JSON (or prefix replies with a marker). Treat a decode failure as a dead worker: kill it and set `_proc = None`.

4. **fix-now. Kill may miss the real worker.**
   - The venv's `python.exe` is a launcher stub, so `Popen.pid` is the stub's pid. The real interpreter is its child. The done note's root cause 3 confirms this.
   - `stop()`'s fallback `p.kill()` at `kitten_engine.py:129` terminates the stub.
   - Whether the child dies with it depends on the job object the stub creates. That is plausible but not verified here.

   Fix: kill the pid the worker reports (`last_info["pid"]`) as well as the stub, or start the base interpreter directly with `PYTHONHOME`/`sys.path` set up. Add a test that stops the worker and then checks that its real pid is gone.

5. **fix-now. Start-failure paths leak a process and hide the cause.**
   - In `kitten_engine.py:89-94`, on EOF `_proc` is set to None with no `wait()` or `kill()`.
   - If the ready line is not valid JSON, the process keeps running and `_proc` stays set.
   - `stderr=subprocess.DEVNULL` (line 87) throws away the only diagnostics. That is why the error message tells the user to "run kitten_worker.py by hand".

   Fix: send stderr to a rotating log file under `storage/` or `logs/`, kill and reap the process on every failure path, and include the log tail in the raised error.

6. **fix-now. No restart backoff.** `generate_file` (lines 145-147) reloads after every failure. Each attempt costs about 19 s and about 5.5 GB of RAM. A broken model or venv turns every request into a 19 s RAM spike. Fix: after N failed starts, mark the engine `failed`, with a cooldown period and the reason surfaced in `health()`.

7. **fix-now (minor). The temp file is shared across threads.** `generate()` (lines 161-164) writes `_kitten_tmp_<sidecar pid>.wav`, and reads and unlinks it after `_lock` has been released. Two concurrent calls overwrite each other's file. Fix: use a uuid in the name, or read the file inside the lock. Also, `synthesize` at line 174 names files with `hash(text)`, which changes between process runs because Python randomises string hashes. Use a sha1 of the text instead if stable names matter.

8. **owner-decision. kittenml is still in the main venv.**
   - `kittenml` 0.9.8 and its dist-info are still in `.venv/Lib/site-packages`.
   - `pip check` there reports "kittenml requires phonemizer".
   - Any later `pip install --upgrade`, resolver run or "fix broken requirements" step can pull `phonemizer` 3.6.0 back in and overwrite `phonemizer-fork`. That breaks Kokoro again.

   It is also a sys.path trap. `.venv-kitten` only works because its local copy shadows the main venv's. Recommend uninstalling kittenml from the main venv. A related item the done note does not mention: phonemizer 3.6.0 left a stray `site-packages/test/` folder in the main venv, and the same folder exists in `.venv-kitten`. Retire both, since a top-level `test` package can shadow imports.

9. **fix-now. The Kokoro health check did not run a synth.** The done note says only that Kokoro "imports and loads in a separate process" (done note, line 27). No synth output was quoted. The fork is restored: `phonemizer/__init__.py` reads its version from `phonemizer-fork`, and `requirements.freeze.txt:135` pins 3.3.2. But load-only does not prove that espeak phonemization works. Fix: run one short Kokoro synth in a separate process, then quote the duration, sample rate and RMS of the output.

10. **owner-decision. Shared-torch `.pth` or standalone venv.**
    - The `.pth` approach is small (46 MB), and the ABI matches because both venvs use uv CPython 3.11.15.
    - Its cost is coupling. Upgrading torch or numpy in the main venv silently changes Kitten's runtime, and kittenml 0.9.8 was never tested against whatever comes next.

    Recommendation: keep the `.pth`, but make the worker check the versions at startup. It should compare `torch.__version__` and `numpy.__version__` against the values pinned in `requirements.kitten.txt` and refuse to load on a mismatch, with a clear error. Move to a standalone CPU-only torch venv (the CPU wheel is about 200-300 MB, not 2.5 GB) only if the main venv starts changing often. If the owner wants complete isolation, the CPU-only standalone venv is the better option: it also removes the CUDA DLLs from the worker entirely, which makes the GPU risk zero by construction.

11. **owner-decision. Usability for reading chapters aloud.** The numbers are honest, but they rule Kitten out for live play:
    - RTF 3.05.
    - Time to first audio: median 19.5 s, worst 72.1 s.
    - Load time: 19.5 s.
    - RAM: 5.5 GB after load, 7.3 GB at peak. The peak was measured on only the three longest units, so it is a lower bound.

    Compared on the same text, Kitten took 1694.7 s against F5's 186.6 s, about 9x slower. RTF actually flatters Kitten, because it produced 39% more audio for the same text (555 s against 398 s; slower pace, not silence, since the trimmed totals differ by the same ratio). A 10-minute chapter would take about 30 minutes to render on CPU. At most, Kitten is an offline pre-render option, and only if the owner prefers its quality after listening.

## Fairness of the re-test against yesterday's points

| 11-23 point | Status | Evidence |
|---|---|---|
| 4a silence-trim confound | Fixed | `listening_test_fair.py:186-198`: the same trim (-40 dBFS, 80 ms margin) is applied to both engines in `build()`. F5 runs with `remove_silence=False` (line 97). |
| 4b F5 12 s clip with full transcript | Fixed | One 9.6 s clip with its matching transcript (lines 44-45, 75-77), used by both engines. |
| 4c RTF includes the gaps | Fixed | RTF uses each unit's raw `audio_s` and `gen_s` (lines 246-254). The 0.45 s gaps are added only to the listening files. |
| 4d F5 quality tier not recorded | Fixed | `nfe_step` and `cfg_strength` are written to `timings_f5.json` (line 115). |
| 4e thin evidence | Mostly fixed | Same 79 units, timings JSON, logs and README. Still missing: a speech-to-text accuracy check (Whisper is not on disk; disclosed). |
| 4f RSS | Fixed with caveat | The first Kitten run sampled the stub pid (4 MB). `kitten_peak` re-measured on the worker pid, over the three longest units only. Disclosed as a lower bound. |
| Finding 8: health, double load, no unload | Fixed | Load happens under `_lock`, the idle timer stops the worker, and `health()` reports running or idle. |

Remaining small asymmetries, all disclosed or harmless:
- F5's time to first audio is its full generation time, because F5 does not stream. Kitten's is time to the first chunk, which favours Kitten.
- Kitten's `gen_s` is the client's wall time, including the JSON round trip and the file write. That cost is negligible.
- `timings_f5.json` writes `device="cuda"` as a fixed string (line 113). It was true for this run.

Loudness matches as the README claims: speech RMS after gain is -22.4 to -22.6 dB for both engines, against a -23 target, with peaks limited.

## Scope check

- All changes are inside `experiments/voice-lab/`.
- `apps/web` was not touched.
- No model weights were downloaded. The Chatterbox vocoder was already cached; the licence question is the owner's.
- The sidecar (pid 17736) is untouched and still runs the old code.
- No processes were left over.
- The one delete was the Builder's own probe wav (`kitten_gpu_measure.py`). It was disclosed.
- `.venv-kitten` is 46 MB, within the 200 MB limit.

## Wire into the engine list?

No, not now. Keep Kitten out of `registry._TABLE` until:
1. findings 1 to 7 are fixed, and finding 9 is run;
2. the stronger GPU measurement above has been taken once on the new code;
3. the owner has listened to the eight files and decided Kitten's quality is worth roughly 9x F5's render time and 5.5-7.3 GB of RAM.

If the owner says yes after that, wire Kitten in only for offline or pre-render use. It should not be a live-play voice, and it should never be a default for any `voice_kind`.

## Open questions for the owner

1. Uninstall `kittenml` from the main venv, and retire the stray `test/` folders (finding 8)?
2. Keep the shared-torch `.pth` with a version guard, or switch to a standalone CPU-only torch venv (finding 10)?
3. After listening: is Kitten worth keeping as an offline-only engine, given RTF 3 and up to 7.3 GB of RAM?
4. Confirm that the sidecar's `.env` does not set `VOICELAB_KITTEN_DEVICE=cuda`. I did not read it.
