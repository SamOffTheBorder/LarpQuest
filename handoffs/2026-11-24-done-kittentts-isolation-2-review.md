# Review: KittenTTS isolation, round 2

Reviewer: Claude Opus (subagent), read-only. Reviewed the done note `handoffs/2026-11-24-done-kittentts-isolation-2.md` against the code in `experiments/voice-lab/tts-service`: `kitten_worker.py`, `engines/kitten_engine.py`, the `main.py` shutdown hook and `/health`, `kitten_pins.txt`, `test_kitten_engine.py` and `test_fixtures/fake_kitten_worker.py`. I started nothing, killed nothing, downloaded nothing and edited nothing except this note. I did not re-run the tests, so the "14 passed" result is the builder's, which I have not reproduced.

## Verdict: APPROVE

All round-1 fix-now items (1 to 7 and 9) and the version guard are fixed in the code, and tests cover each one. The five properties the coordinator asked about hold when I read the code. The remaining points are minor and can be fixed later; none of them blocks the owner's listening test.

## Per-item re-check

| # | Round-1 finding | Status | Evidence |
|---|---|---|---|
| 1 | Idle watchdog could kill a live generation | Fixed | Worker: `watchdog` exits only when `not state["busy"]`, and `last` is set in the `finally` after each request (`kitten_worker.py` 165-170, 234-236). Client: the timer calls `stop(only_if_idle=True)`, which returns while `_busy` (`kitten_engine.py` 299-301), and the timer is re-armed after the request ends. Tests: `test_idle_stop_does_not_fire_during_long_request`, `test_idle_timer_is_noop_while_busy`. |
| 2 | Hung worker could not be killed; deadlock | Fixed | A reader thread fills a queue; every wait has a monotonic deadline; `stop()` takes only the short `_state` lock and never the request lock. Tests: request timeout, ready timeout, and a force stop while a request waits (finishes in under 10 s). |
| 3 | Native output could corrupt replies | Fixed | `os.dup(1)` then `os.dup2(2, 1)` run before any non-stdlib import (lines 32-35). The client also discards non-JSON lines and replies whose id is stale. Test: `test_stray_output_is_discarded`. |
| 4 | Emergency kill missed the real interpreter | Fixed | `taskkill /PID <stub> /T /F` plus the real pid, then the pipes are closed. `main.py` 116-121 calls `stop(force=True)` on shutdown. The worker exits on `--parent-pid` death and on stdin EOF. Tests assert that the real pid is gone. |
| 5 | Failed start leaked state and hid errors | Fixed | The process is detached and killed, the exception carries the tail of `storage/kitten_worker.log`, and the worker sends a `start_failed` reply. Test: `test_failed_start_leaves_nothing_and_surfaces_stderr`. |
| 6 | No backoff | Fixed | Cooldowns of 15/60/240/900 s, `gave_up` after 4 failures, and a success clears the count. Test: `test_backoff_then_give_up_then_reset`. |
| 7 | Temp and output names | Fixed | Temp files use `_kitten_tmp_<uuid>`; outputs use `sha1(text)[:10]` and are written with `os.replace`. Test checks that names are stable across processes. |
| 9 | Kokoro was not synthesized | Fixed | A real synth ran in a separate process: 24 kHz, 3.85 s, RMS 0.0386. The probe wav `storage/_kokoro_probe_am_michael.wav` was kept and disclosed; deleting it is the owner's call. |
| 10 | Version guard | Present | `kitten_pins.txt` pins `torch==2.11.0+cu128` and `numpy==2.2.6`, matching the versions the worker reported. On a mismatch the worker exits with code 3 before the model loads. `test_worker_refuses_version_mismatch` runs the real worker with wrong pins. |

## The five judgments

**1. Is the private reply channel immune to native-library output on Windows? Yes, for every realistic source.** Only `os` and `sys` are imported before the swap. On Windows the CRT `_dup2` onto fd 0-2 also calls `SetStdHandle`. So these writers all land on stderr (the log file), not on the reply pipe:
- C or C++ code writing through CRT fd 1 or `printf`;
- code calling `GetStdHandle(STD_OUTPUT_HANDLE)`, such as espeak or a DLL with its own CRT that loads later and initialises from the process std handle;
- Python `print`.

The duplicate handle is non-inheritable, so child processes cannot write to it either. The one theoretical gap: a library that deliberately opens `CONOUT$`. That handle goes to a console, not to our pipe, so even that case cannot corrupt the protocol. The client filters non-JSON lines as a second layer.

Minor fix-later: `_wait_reply` accepts a reply with no `id` (`id` None). Only an `ok`-bearing JSON dict with no id could slip through, which noise will not produce. Tightening it to require `id == rid` costs nothing.

**2. Are the process-tree kill and the parent-death exit correct for a venv launcher stub? Yes, by reading.**
- **The kill.** `taskkill /T` walks the stub's child tree, so it reaches the real interpreter even if the ready reply never arrived and `real_pid` is unknown. The extra `os.kill(real_pid, 9)` (TerminateProcess on Windows) covers the case where the stub is already gone and the child has been orphaned out of the tree.
- **Parent death.** `--parent-pid` is `os.getpid()` inside the sidecar, which is the real sidecar interpreter (17736), not its stub (7020). That is the right process to watch. There are two independent exits:
  - `parent_watch` polls every 2 s using `OpenProcess(SYNCHRONIZE)` and `WaitForSingleObject(h, 0) == WAIT_TIMEOUT`.
  - stdin EOF. The sidecar holds the only write end of the worker's stdin pipe, and the stub does not hold a copy that keeps it open. So when the sidecar dies the pipe closes and `stdin_reader` calls `os._exit(0)`, even mid-generation.
- **Small caveats (fix-later):**
  - `OpenProcess` and `CloseHandle` have no `restype`/`argtypes`, so the HANDLE is returned as a C int. This works in practice because handle values are small, but it should be declared (`restype = wintypes.HANDLE`).
  - If the sidecar pid were reused within the 2 s window, `parent_watch` would miss the death. The stdin EOF path still catches it.
  - If `OpenProcess` fails for a reason other than "process gone", the worker exits. That is the safe direction.

**A safe test of parent death on the real worker** (owner approval needed because it starts a model, about 6 GB of RAM):
1. Start a throwaway parent process, for example `python -c "import time; time.sleep(600)"`, and note its pid P.
2. From a separate disposable script (not the sidecar), start the real worker with `.venv-kitten\Scripts\python.exe kitten_worker.py --device cpu --parent-pid P`. Keep the worker's stdin pipe open in that script so the EOF path does not fire, and read the ready reply to get the real pid W.
3. Kill only P, the throwaway (`Stop-Process -Id P`).
4. Poll `Get-Process -Id W`. It should disappear within about 5 s.
5. Second case: kill the disposable launcher script instead, with no `--parent-pid`. W should vanish at once through stdin EOF.

Run both cases with the fake worker first. Never target the sidecar or any pre-existing process.

**3. Can `stop()` deadlock with a request in flight? No.**
- `stop()` takes only `_state`, holds it just long enough to detach, and never touches `_lock`.
- A busy stop skips the graceful stop message and goes straight to `_kill`.
- The request thread's wait runs outside both locks. It wakes on the reader's EOF sentinel when the pipe closes, or on its deadline, whichever is first.
- `test_hung_worker_is_killable_while_request_waits` exercises this case directly.

Minor fix-later: a deliberate force stop or shutdown during a request is recorded as a backoff failure. That is harmless at shutdown, but a user-initiated stop should not count toward `gave_up`.

**4. Can backoff wedge the engine permanently without a visible reason? Not silently.** `gave_up` is permanent until `reset()`, but it is visible in two places:
- `/health` (`main.py` 138-143) includes Kitten's `health()`: `state: unavailable`, `gave_up: true`, `failures` and `reason`, the first 300 characters of the last error.
- Every refused call raises `EngineUnavailable` with the reason and "call reset() after fixing".

Two things keep the reason from being lost:
- `stop()` returns before overwriting `reason` when there is no process.
- Worker-level `ok:false` errors, such as bad input, do not count as failures.

The gap is that nothing outside the tests calls `reset()`. No endpoint exists, so recovering from `gave_up` means restarting the sidecar. That is visible and recoverable, so it is acceptable for a listening test. Fix-later: add a `POST /engines/kitten/reset` route, or let `gave_up` expire after a long period such as an hour.

**5. Can the idle watchdog fire mid-generation? No.** Both watchdogs are gated on a busy flag that is set for the whole request:
- **Worker:** `busy` is set before parsing and cleared in `finally`.
- **Client:** `_busy` is set and the timer cancelled before the worker starts; `_busy` is cleared and the timer re-armed in `finally`.

The one leftover window is a few microseconds between `inbox.get()` returning and `busy = True`. For it to matter, the worker's `idle_s + 30` grace would have to expire at exactly that instant. That is negligible.

## GPU evidence: is it now adequate? Yes, for the default CPU path.

The owner's requirement is "I don't want it sucking up Vram from me". Three independent signals show it does not:
1. **Per-process VRAM counter.** On WDDM, nvidia-smi cannot report per-process memory (it shows `[N/A]`, as my query confirmed again today). The Windows counter `\GPU Process Memory(pid_*)\Dedicated Usage` is the right per-process measurement. Here the counter instance existed for the real worker pid 35292, so this is a true zero, not a missing reading. All 40 one-second samples, taken through load and two synths, read 0 bytes.
2. **Inside torch.** `torch.cuda.is_initialized()` stayed False at ready and after each synth. With `CUDA_VISIBLE_DEVICES=-1` set before torch is imported, no CUDA context exists. A context alone costs a few hundred MB of VRAM, so its absence is the strongest signal.
3. **System-wide.** Total GPU memory used stayed flat at 5756 MiB, then 5752 MiB, and the worker pid never appeared among the compute apps.

The worker also refuses to load if a GPU is still visible on the CPU path. The evidence that matters is the dedicated counter, the absent context and the flat total; shared usage is system RAM, not graphics memory.

Remaining limits:
- **The cuda opt-in.** `VOICELAB_KITTEN_DEVICE=cuda` would use VRAM by design. It is off unless that environment variable is set; keep it unset.
- **The integrated path is unmeasured.** The run was short and used `kitten_gpu_measure.py`, not the sidecar. The same worker code runs either way, so I expect the same result. Re-check `/health` `cuda_initialized: false` on the first use after the sidecar restart.
- **The real cost is system RAM and CPU.** The worker uses about 5.5 to 6.4 GB of RAM, and synthesis runs at roughly 3 to 4 times real time. That cost is not VRAM, but the owner should know it.

## Leftover processes

I checked read-only today (`Win32_Process` for python.exe, plus `nvidia-smi --query-compute-apps`). The only Python processes running are the ones that were there before:
- the sidecar (stub 7020, interpreter 17736), still on the old code;
- the Blender MCP bridges (30596, 29852);
- the REAPER MCP bridges (29904, 29864).

There is no `kitten_worker.py`, fake worker, probe or pytest process. Worker pid 35292 is gone. Total GPU memory used is 5754 MiB.

## Fix-later list (not blocking)

1. Require `id == rid` in `_wait_reply`; do not accept replies with no id.
2. Do not count deliberate `stop(force=True)` or shutdown as backoff failures.
3. Declare `restype` and `argtypes` for `OpenProcess`, `WaitForSingleObject` and `CloseHandle`.
4. Expose `reset()` through an endpoint, or let `gave_up` expire.
5. Kokoro output names still use `hash()` (outside this change, already noted by the builder).

## Owner decisions (carried from round 1, unchanged)

- Remove `kittenml` from the main venv.
- Retire the stray `site-packages/test` folders.
- Choose between a standalone CPU-only torch for `.venv-kitten` (a free download of about 200 to 300 MB, still needs the owner's approval; it would remove the version-pin coupling) and keeping the `.pth` fallback with the pin guard.
- Delete the Kokoro probe wav or keep it.

## Wire-in recommendation

Wire it in only as an opt-in, offline or pre-render voice. Never make it the default voice kind, and never put it on a live per-turn path:
1. The owner restarts the sidecar, so the new `kitten_engine.py` and the shutdown hook load.
2. The owner listens to the Kitten samples and decides whether the quality is worth about 6 GB of RAM and slower-than-real-time synthesis.
3. If yes, add the `registry._TABLE` entry and keep the default device on CPU.
4. Check `/health` after the first real use: `cuda_initialized` should be false, and the worker should vanish after the idle period.
5. Optionally, have a different agent from the builder run the safe parent-death test above first.

Kokoro stays the default narrator voice.
