# Done: KittenTTS isolation, round 2 (review fixes 1 to 12)

Work area: `experiments/voice-lab/tts-service` (not under git). Nothing downloaded, nothing deleted, `apps/web` untouched. The running sidecar (pid 17736, stub 7020) still runs the OLD code until the owner restarts it; I did not touch it.

## Root cause and fix per item

1. **Idle watchdog killed live generations.** Both the client timer and the worker watchdog measured time since the last request started, not since it ended. Now a `busy` flag (client `_busy`, worker `state["busy"]`) is set around every request. The timer calls `stop(only_if_idle=True)`, which is a no-op while busy, and idle time is re-armed from the end of the request. Test: `test_idle_stop_does_not_fire_during_long_request` (3 s synth, 1 s idle) and `test_idle_timer_is_noop_while_busy`.
2. **A hung worker could not be killed.** The reply read had no timeout and ran while holding the single engine lock that `stop()`, the idle timer and the shutdown hook also took. Now a reader thread feeds a queue, every wait has a monotonic deadline (ready 180 s; request 120 s + 0.5 s per char), and `stop()` takes only a short state lock, never the request lock. Tests: `test_request_timeout_kills_hung_worker`, `test_hung_worker_is_killable_while_request_waits`, `test_ready_timeout_kills_worker`.
3. **Native output could corrupt the reply channel.** Replies shared fd 1 with libraries. The worker now does `os.dup(1)` then `os.dup2(2, 1)` before any import, replies on the private duplicate, and sets `sys.stdout = sys.stderr`. The client also discards non-JSON lines and replies with a stale or missing `id` (kept in `stray_lines`). Test: `test_stray_output_is_discarded`.
4. **Emergency kill missed the real worker.** The venv `python.exe` is a launcher stub, so `Popen.pid` is not the interpreter. The worker reports its real pid in the ready reply; the kill is `taskkill /PID stub /T /F` plus the real pid, then pipes are closed. `main.py` shutdown now calls `stop(force=True)`. Parent death: worker thread polls `--parent-pid` every 2 s and exits; it also exits on stdin EOF. Tests: `test_ok_and_real_pid_killed_by_stop`, `test_hung_worker_is_killable_while_request_waits` (both assert the real pid is gone).
5. **Failed start left state and swallowed errors.** Any start failure now detaches and kills the process, and the exception carries the worker log tail (stderr goes to `storage/kitten_worker.log`). The worker also sends a `start_failed` reply with the reason. Test: `test_failed_start_leaves_nothing_and_surfaces_stderr`.
6. **No backoff.** Failures now set a cooldown 15, 60, 240, 900 s (`min(15*4^(n-1), 900)`). Calls during cooldown raise `EngineUnavailable` immediately without spawning. After 4 failures the engine is `gave_up` until `reset()`. A success clears the count. Worker-level request errors (`ok:false`) do not count. `health()` reports state, failures, retry_in_s, gave_up. Tests: `test_backoff_then_give_up_then_reset`, `test_success_clears_failures`.
7. **Temp and output names.** Temp files are `_kitten_tmp_<uuid>.wav`, removed in `finally`. Output is `{character_id}_{sha1(text)[:10]}_kitten.wav`, written to a temp file then `os.replace`d. Test: `test_generate_unique_tmp_and_stable_names`. Note (out of scope, not changed): `kokoro_engine.py` still names output with `abs(hash(...))`, which differs per process.
10. **Shared-torch coupling.** `kitten_pins.txt` pins `torch==2.11.0+cu128`, `numpy==2.2.6`. The worker exits with code 3 and a clear message on mismatch (override path via `VOICELAB_KITTEN_PINS`, used by the test). Test: `test_worker_refuses_version_mismatch` runs the real worker with wrong pins.

## Item 12: test output

New files: `test_kitten_engine.py`, `test_fixtures/fake_kitten_worker.py` (modes ok, stray, crash, hang, hangready, failstart).

```
.venv/Scripts/python.exe -m pytest test_kitten_engine.py -x -q
..............                                                           [100%]
14 passed in 13.26s
```

## Item 9: GPU measurement (`kitten_gpu_measure.py`, own worker only)

Worker pid 35292 (real interpreter), device cpu, torch 2.11.0+cu128, numpy 2.2.6, load 9.2 s.
- Worker's own flags: `cuda_visible=False` at ready; `torch.cuda.is_initialized()` = **False** at ready and after both synths.
- Counter `\GPU Process Memory(pid_35292*)\Dedicated Usage`, sampled by `Get-Counter` once a second for 40 samples through two synths (3.64 s audio in 13.2 s, 4.92 s audio in 21.6 s). An instance did exist (`pid_35292_luid_0x00000000_0x0000cd82_phys_0`) and every sample was 0. Excerpt:
```
19:24:20 ...pid_35292_luid_0x00000000_0x0000cd82_phys_0)\dedicated usage = 0
19:24:30 ...                                                         = 0
19:24:40 ...                                                         = 0
19:24:50 ...                                                         = 0
19:25:07 ...                                                         = 0
```
  All 40 samples, 19:24:20 to 19:25:07, read 0 (full list was printed by the script).
- Total GPU `memory.used`: 5756 MiB before start, 5756 MiB through load and synth, 5752 MiB at the end (another process's change; no rise). Worker pid never appeared in `nvidia-smi --query-compute-apps` (40 checks, all False).
- Side finding: the CPU worker uses about 5.5 GB RSS at ready and 6.3 to 6.4 GB after synth (system RAM, not VRAM), and CPU synth is slow (roughly 3 to 4x slower than real time). Worth knowing before enabling it on demand.
- After `stop()`, pid 35292 was gone.

## Item 8: one real Kokoro synth (separate process, main venv)

`kokoro_synth_probe.py` ran `_KokoroShared.load()` then a real `synth("am_michael", 1.0, "The seal held for exactly as long as it needed to.")`.
- Output: `experiments/voice-lab/tts-service/storage/_kokoro_probe_am_michael.wav` (kept; delete is owner's call).
- 24000 Hz, 3.85 s, RMS 0.0386, peak 0.342, load 10.0 s, synth 0.10 s (GPU, as Kokoro normally runs; `cuda_initialized` True in that process, which is expected and unrelated to Kitten).

## Open owner decisions (item 11, none done)

1. Register Kitten in the engine registry: add an entry to `registry._TABLE` for `KittenEngine` (not done on instruction).
2. Remove `kittenml` from the main venv: `tts-service/.venv/Scripts/python.exe -m pip uninstall -y kittenml` (the worker needs it only in `.venv-kitten`; check nothing in the main venv imports it first).
3. Standalone CPU-only torch for the Kitten venv (removes the shared-torch coupling; about 200 to 300 MB download, unapproved): `tts-service/.venv-kitten/Scripts/python.exe -m pip install torch numpy --index-url https://download.pytorch.org/whl/cpu`, then remove `zz_main_fallback.pth` from `.venv-kitten/Lib/site-packages` and update `kitten_pins.txt`.
4. Stray `test/` folders (`.venv/Lib/site-packages/test`, `.venv-kitten/Lib/site-packages/test`): retire by moving, for example `Move-Item .venv-kitten\Lib\site-packages\test ..\retired\kitten-site-test`.
5. Restart the sidecar so it loads the new `kitten_engine.py` and `main.py` (shutdown hook with `stop(force=True)`).
6. Kokoro file names use `hash()` (unstable across restarts); switch to sha1 if wanted.

## Skipped or not verified

- The sidecar-integrated path (`main.py` startup with the new engine) was not run; only the engine class, fake worker and the real worker were exercised.
- No end-to-end test of parent-death exit on the real worker (covered by the stdin EOF path in the engine tests via forced kills, and by code review of `parent_watch`).
- The cuda-device path of the worker (`VOICELAB_KITTEN_DEVICE=cuda`) was not run.

## Process cleanup

Every process I started (fake workers, real Kitten worker 35292, PowerShell sampler, Kokoro probe, pytest runs) has exited. A final process listing shows only pre-existing ones: sidecar 17736 and stub 7020, and the Blender and REAPER MCP bridges (29852, 29864, 29904, 30596). No `kitten_worker`, fake worker or probe process remains.
