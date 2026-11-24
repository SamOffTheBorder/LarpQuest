# Done note: Claude route bridge and launcher

**By:** Codex (Builder)  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-builder-claude-route-1-bridge-launcher.md`

## Result
Partly done: launcher warnings are in place, but the bridge is blocked on an unresolved conflict between the required isolation and the supplied evidence.

## What was done
- `storyforge-local.bat`: Ollama being unavailable now warns that local Ollama roles will fail and continues; after dependency checks, a missing `claude` on PATH emits a warning and continues.
- `storyforge-voice-lab.bat` does not state that Ollama is required; no wording change was needed.
- No bridge functions or argument list were implemented. The launcher does not yet generate a bridge token, start a bridge, set its URL, or list it in the closing message.
- Tasks 1.1 and 1.2 remain unchecked. Independent review is pending.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `npx --no-install openspec validate claude-subscription-route` | pass | `Change 'claude-subscription-route' is valid` (exit 0) |
| Targeted tests, full suite, typecheck, `node --check` | skipped | Bridge and tests were not implemented. |
| Real Claude and launcher runs | skipped | Explicitly prohibited by the handoff. |
| Launcher diff | checked | `git diff -- storyforge-local.bat` shows the two warning changes; Git reported `LF will be replaced by CRLF the next time Git touches it`. Runtime behavior was not tested. |

## Failed or skipped
The supplied `handoffs/evidence/claude-cli-samples/stream-json-sample.jsonl` first `system` event reports a populated `plugins` list, `additional_directories` beyond the working directory, and `startup_timing` with `settings_load_ms`. The stated command uses the required safety flags, yet this evidence does not establish that Claude runs with no settings or instruction files, as required by the spec and D3. It shows user configuration and plugins being loaded; it does not establish which instruction files were read. The bridge's security contract cannot be verified from the fixtures, and changing the prescribed arguments or environment to attempt isolation would require a Manager decision and real-program verification. No real program, network, database, build, or launcher was run.

## Questions for the owner
- Can the Manager establish and approve a Claude Code invocation that demonstrably excludes user settings, plugins, additional directories, and instruction files while retaining subscription authentication and the required tool restrictions? If the exact prescribed flags cannot provide this, should the design and safety requirement be changed?

## Review
**Reviewer:** Pending (different agent required).
- No review performed by the author.

## Next
Manager: resolve the isolation conflict and update the handoff with an evidenced invocation; then assign bridge implementation and the remaining launcher work. Afterward, test real non-streaming and streaming requests, including authentication, working-directory isolation, loaded plugins/settings, tool availability, and cleanup. Windows `.cmd` shim handling is also untested; the handoff requires `shell: false`.

## Round 2

**Result:** Implementation and targeted checks completed; full-suite verification failed on a documentation check outside this handoff's scope, so tasks 1.1 and 1.2 remain unchecked and independent review is pending. The earlier isolation question is resolved by Manager decision D3a; its measured residual context, including the owner's email address in model context, remains a risk.

- Added `apps/web/scripts/claude-bridge.mjs`, its declaration `apps/web/scripts/claude-bridge.d.mts`, and fixture-driven fake-process tests in `apps/web/src/lib/ai/claude-bridge.test.ts`. Exported names: `HOST_INSTRUCTION`, `parseModel`, `validateRequest`, `buildArguments`, `buildChildEnvironment`, `convertUsage`, `convertResult`, `convertStreamLine`, `mapFailure`, `createRequestHandler`.
- For model `opus@high` and prompt path `<prompt>`, non-streaming arguments are `['-p','--model','opus','--effort','high','--system-prompt-file','<prompt>','--output-format','json','--no-session-persistence','--safe-mode','--strict-mcp-config','--tools','','--permission-prompts','none','--disable-slash-commands','--setting-sources','','--restricted']`. Streaming arguments are `['-p','--model','opus','--effort','high','--system-prompt-file','<prompt>','--output-format','stream-json','--include-partial-messages','--verbose','--no-session-persistence','--safe-mode','--strict-mcp-config','--tools','','--permission-prompts','none','--disable-slash-commands','--setting-sources','','--restricted']`. The child receives the D3a environment allow-list and `shell: false`. Only safe fixed terminal reason codes are returned in error messages; raw stderr and free-form program result text are not returned, because either could echo prompts.
- Launcher: checks Docker, warns about missing Ollama, checks Node and installs dependencies as before, warns if Claude is absent, starts Supabase and performs existing setup, generates an in-memory random token, sets the bridge URL, starts the bridge window with the inherited token, then starts Inngest and web with the same environment and opens the browser. Closing text lists the bridge. Voice Lab launcher did not need wording changes. Launcher runtime remains untested.
- The gateway's current stream reader ignores error payloads; on a midstream failure the bridge sends an error event and closes without `[DONE]`, so the reader records an incomplete stream. HTTP status cannot change after stream headers have been sent.
- During testing an ordering race was found: asynchronous directory and prompt creation could start the second queued child first. Serializing startup until each process is spawned fixes the ordering while retaining the two-process limit.

| Round 2 check | Result | Real output |
|---|---|---|
| Targeted test | pass | `Test Files  1 passed (1)`; `Tests  8 passed (8)` |
| Full suite | **fail** | `Test Files  1 failed | 168 passed (169)`; `Tests  1 failed | 2157 passed (2158)`. `src/cf-safety.test.ts:96` expected no missing keys but found `CLAUDE_BRIDGE_URL` and `CLAUDE_BRIDGE_TOKEN` absent from Cloudflare documentation. That documentation is out of scope for this builder. |
| `npm run typecheck` | pass | `tsc --noEmit`, exit 0 |
| `node --check scripts/claude-bridge.mjs` | pass | exit 0, no output |
| `npx --no-install openspec validate claude-subscription-route` | pass | `Change 'claude-subscription-route' is valid` |
| Real Claude, network, database, build, launcher | skipped | Prohibited by the handoff. Tests use fake processes and in-memory request/response objects. |

**Manager next:** Have the documentation owner resolve the two missing environment keys and rerun the full suite; arrange independent review. Run the actual launcher and both real bridge request modes on this PC, checking token inheritance, response and usage, Windows program resolution (`claude.exe` versus a `.cmd` shim with `shell: false`), tools and plugin state, isolation, and prompt cleanup. No owner decision is newly requested by this builder.

## Round 3

**Result:** The six review findings and the two additional review answers were addressed; required final automated checks pass. Tasks remain unchecked as directed; independent re-review and real Windows checks remain with the Manager.

1. **Launcher token (finding 1).** Root cause: a quoting form copied from PowerShell was not translated by `cmd`, leaving invalid doubled quotes in Node's JavaScript. `storyforge-local.bat:103` and `:106` correct the two pre-existing first-run expressions; `:124` clears the inherited token, uses single quotes and starts the bridge only if generation succeeded. Test: `clears the launcher token, uses cmd-compatible quoting, and checks generation` (static; Manager's brief supplies the pre-fix real `SyntaxError: missing ) after argument list` reproduction). No actual launcher was run.
2. **Child lifetime (finding 2).** Root cause: a single kill request and asynchronous `finally` depended on `close` arriving and had no shutdown ownership. `apps/web/scripts/claude-bridge.mjs:105` registers children and prompts, recovers only UUID-named stale prompts, and synchronously kills trees and removes registered prompts on shutdown; `:262` gives a stopping child five seconds, tree-kills, then settles after another five seconds. Windows uses `taskkill /pid <pid> /T /F` without a shell; tree-kill and clock are injectable. Test: `settles and cleans up even if a child never closes` initially failed `expected false to be true`; recovery test also verifies unmatched files survive. Actual Windows process-tree behavior remains for the Manager.
3. **Bounds and backpressure (finding 3).** Root cause: limiting active children alone left pending requests, output buffers, health probes and slow consumers unbounded. `claude-bridge.mjs:143`, `:160`, `:201`, `:223`, `:273`, `:300` add bounded FIFO waiters, disconnect removal, a wait-inclusive deadline, 30-second coalesced health probes, 8 MiB output/line caps, and stdout pause/resume on drain. Tests: `pauses the child on backpressure until drain` initially failed `expected "Mock" to be called at least once`; `limits waiters, removes disconnected waiters and preserves FIFO`, `includes queue residence in the request deadline`, `bounds a non-stream response and an oversized stream line`, and `coalesces and caches health probes and reports directory errors as unavailable`. The ninth waiter receives the specified 503. Gateway `apps/web/src/lib/ai/gateway.ts:250`–`:281` classifies 503 as a generic Claude bridge request error, not a typed rate-limit error; the response body remains its cause.
4. **Bad stream values (finding 4).** Root cause: JSON syntax was checked without validating the decoded value, and callback exceptions escaped the handler. `claude-bridge.mjs:69` ignores null, scalars and missing/non-string types; `:296` and `:312` contain stdout/stderr callback exceptions and stop the child. Tests: `ignores null and scalar stream records` initially failed `TypeError: Cannot read properties of null (reading 'type')`; `contains exceptions in output callbacks` exercises termination.
5. **Usage on failure (finding 5).** Root cause: usage was converted only after the success branch. `claude-bridge.mjs:322` converts available usage before deciding success, includes it alongside a non-stream error, and sends a usage event before a failed stream ends without `[DONE]`. Tests: `retains failed result usage` initially failed `expected undefined to deeply equal { prompt_tokens: 7, ... }`; `emits billed usage before the failed stream closes`. The gateway already reads top-level non-stream error usage at `gateway.ts:565`, HTTP-error usage for narration at `:848`, and stream usage at `:884`–`:885`; incomplete streams are recorded as failed at `:976`. No gateway change is needed for these usage locations.
6. **Token required (finding 6).** Root cause: tokenless mode was implicitly allowed with no startup warning. `claude-bridge.mjs:99` and `:357` refuse startup with a fixed stderr line and exit code 1 without a token, except explicit `CLAUDE_BRIDGE_ALLOW_NO_TOKEN=1`, which emits a fixed warning. `design.md:24` records the new policy; declarations are updated. Test: `requires a token unless tokenless use is explicitly allowed` initially failed `TypeError: startupPolicy is not a function`.
7. **Additional review answers.** Root cause: streaming overwrote earlier result records and health setup errors used the generic failure path. `claude-bridge.mjs:160` returns 503 for health setup failures; `:273` preserves any error result. Test `fails when an earlier stream result is an error` initially failed `expected 200 to be 502`; the health test covers the unavailable directory.

| Check | Result | Real output |
|---|---|---|
| Before fixes: targeted regression run | expected failure | `Test Files 1 failed (1)`; `Tests 6 failed | 8 passed (14)`; the six failure lines are listed above. |
| Targeted tests after fixes | pass | `Test Files 1 passed (1)`; `Tests 22 passed (22)` |
| Full suite, final run | pass | `Test Files 172 passed (172)`; `Tests 2213 passed (2213)` |
| Typecheck | pass | `tsc --noEmit`, exit 0 |
| `node --check scripts/claude-bridge.mjs` | pass | exit 0, no output |
| Earlier full-suite run during this round | fail, did not recur | `Test Files 1 failed | 171 passed (172)`; `Tests 1 failed | 2211 passed (2212)`: `src/lib/ai/roles.test.ts:14`, `expected true to be false`. Other work was ongoing in this shared workspace; this builder did not edit that file. |
| Real bridge, Claude, launcher, process trees, network, database and builds | skipped | Prohibited by the handoff; tests use injected fake children and in-memory request/response objects. |

**Next:** Manager to arrange independent re-review and verify real Windows token generation, launcher inheritance, authentication, timeout/disconnect process-tree termination, window shutdown, stale-file recovery, and both Claude response modes. No new owner question was identified.

## Round 4

**Result:** R1–R6 and the stalled-body audit item were addressed; all requested final checks passed. Tasks remain unchecked as directed. Real console-close and Windows process-tree checks remain for the Manager, followed by independent re-review.

1. **R1, recovery ownership.** Root cause: a shared prompt folder and pre-bind sweep treated every matching filename as stale. `apps/web/scripts/claude-bridge.mjs:106`–`:148` creates an instance UUID folder and PID owner file, rejects linked/non-directory root, cwd and prompts boundaries, and sweeps only dead-owned or sufficiently old ownerless instance folders plus old loose UUID files; live-owner folders are retained. `:416` binds first and initializes/recoveries in the listening callback. D3a now describes the instance folder. Tests: `recovers dead instances without touching a live instance`, `refuses a linked prompts directory`, and `preserves fresh ownerless folders and loose prompt files until the age limit`. Before the fix the first two failed `expected [ 'dead', 'live' ] to not include 'dead'` and `expected [Function] to throw an error` respectively; the UUID test names now use actual UUID-shaped folder names. Recovery uses an injected process check in the ownership test; actual Windows junction and liveness behavior remains untested.
2. **R2, console close.** Root cause: the shutdown signal list omitted Windows console-close `SIGHUP`. `claude-bridge.mjs:105` and `:411` register it with the existing handlers; shutdown ends registered child trees before prompt cleanup. Windows synchronous taskkill is bounded to one second per child. Test: `registers SIGHUP and only shuts down once`; its before-fix run stopped at `expected "vi.fn()" to be called 1 times, but got 2 times`, so it did not independently reach the SIGHUP assertion before the fix. The Manager must close a real console to verify Windows delivery.
3. **R3, capacity after bounded settlement.** Root cause: request settlement was treated as proof a child had ended. `claude-bridge.mjs:201`, `:265`, and `:385` retain the chat slot until `exit` or `close`, reject new requests with the existing busy 503 when all slots are quarantined, and prevent replacement health probes while an old one remains unconfirmed. Tests: `retains a slot for an unconfirmed child and rejects replacement work` failed before the fix with `expected +0 to be 503`; `refuses a new health probe while a previous probe has not exited` covers the probe case. Request settlement and prompt cleanup remain bounded even if the child never exits.
4. **R4, identity and idempotent shutdown.** Root cause: delayed taskkill relied on a PID after parent exit, and signal plus exit hooks repeated shutdown. `claude-bridge.mjs:150` tracks `exit` separately from `close`, tree-ending checks that state, and `:157` makes shutdown once-only. Tests: `never tree-kills a child after exit` initially failed `TypeError: lifecycle.track is not a function`; `does not escalate an exited child whose output pipes remain open` checks delayed escalation; `registers SIGHUP and only shuts down once` checks repeat shutdown.
5. **R5, flaky test.** Root cause: the fake's automatic-close behavior was changed after the real timeout could already fire. The test `settles and cleans up even if a child never closes` now configures the fake before the handler starts and advances an injected clock through the deadline and both grace intervals. The re-review's pre-fix full-suite failure was `expected "vi.fn()" to be called at least once`; all three requested targeted runs below passed.
6. **R6, cleanup errors.** Root cause: unlink failures fell into the response-generation catch after the response was already complete. `claude-bridge.mjs:381` logs a fixed cleanup line, leaves the file registered and keeps the original response status; `:395` avoids a second end. Test: `does not end a successful response again when prompt unlink fails` initially failed `expected +0 to be 1` for the expected retained registry entry because the old lifecycle did not support injected unlink failures. The final test asserts one end, status 200 in the log, and retained registration.
7. **Stalled request body and authentication.** Root cause: the deadline cancelled a waiter or child but did not interrupt a body reader. `claude-bridge.mjs:255` checks the token before reading; `:256` destroys a body still being read at its deadline. Tests: `destroys a body stalled past its deadline after authenticating headers first` and `rejects an unauthorized request without reading its body`. The stalled-body test was added before the fix but was not run against the old handler because it would wait indefinitely; this is a skipped pre-fix demonstration, not a claimed failing run.

| Check | Result | Real output |
|---|---|---|
| Pre-fix selected regressions | expected failure | `5 failed | 23 skipped (28)`; failure lines are recorded above. Separate capacity run: `1 failed | 28 skipped (29)`, `expected +0 to be 503`. |
| Targeted run 1 | pass | `Test Files 1 passed (1)`; `Tests 33 passed (33)` |
| Targeted run 2 | pass | `Test Files 1 passed (1)`; `Tests 33 passed (33)` |
| Targeted run 3 | pass | `Test Files 1 passed (1)`; `Tests 33 passed (33)` |
| Full suite | pass | `Test Files 178 passed (178)`; `Tests 2277 passed (2277)` |
| Typecheck | pass | `tsc --noEmit`, exit 0 |
| `node --check scripts/claude-bridge.mjs` | pass | exit 0, no output |
| Real bridge, Claude, launcher, network, database and build | skipped | Prohibited by the handoff. No real console was closed; tests use fake children, an injected clock and temporary test directories. |

**Next:** Manager to verify a real console close, concurrent instances and failed second bind, owned-folder recovery, PID/tree termination and quarantine on Windows, and to arrange independent re-review. No new owner question was identified.

## Round 5

**Result:** Done. The bridge test file no longer polls or waits on wall-clock timers. Only `apps/web/src/lib/ai/claude-bridge.test.ts` and this note were edited in this round; the bridge implementation was not changed.

- The original `eventually` helper at approximately line 34 used repeated 5 ms `setTimeout` polling; its spawn waits throughout the file now await the fake's `waitForCall` promise (`claude-bridge.test.ts:23`–`:36`). The original `until` helper at approximately line 58 used a bounded `setImmediate` polling loop; its spawn waits, including the reported never-closes test, use the same fake notification (`:131`–`:168`, `:270`–`:275`). The capacity test waits for either the handler result or a second fake spawn (`:159`), so an unexpected spawn still fails its assertion.
- The former 15 ms queue wait was removed: the test now awaits handler completion and verifies the extra request succeeded in FIFO order (`:312`–`:325`). The timeout/disconnect and queue-deadline tests use the injected controlled clock (`:240`–`:243`, `:327`–`:338`); the latter fills the wait queue and awaits its 503 sentinel before advancing time. The stalled-body case also uses that clock (`:172`–`:176`). The file-age tests now derive injected time from file metadata rather than `Date.now()` (`:112`–`:115`, `:354`–`:358`).
- The only remaining `setTimeout` spelling is the injected clock's in-memory timer registration (`:53`); it does not wait on real time. Filesystem and stream operations are awaited on their actual completions, and Vitest still imposes its normal external test timeout if an expected event never occurs. No bridge hook was needed.

| Check | Result | Real output |
|---|---|---|
| Targeted runs 1–10, sequential | pass | Each run: `Test Files 1 passed (1)`; `Tests 33 passed (33)`; exit 0. |
| Full suite, run 1 | pass | `Test Files 183 passed (183)`; `Tests 2329 passed (2329)`; exit 0. |
| Full suite, run 2 | pass | `Test Files 183 passed (183)`; `Tests 2329 passed (2329)`; exit 0. |
| Full suite, run 3 | pass | `Test Files 183 passed (183)`; `Tests 2329 passed (2329)`; exit 0. |
| `npm run typecheck` | pass | `tsc --noEmit`, exit 0. |

The Manager's intermittent pre-fix `Condition not reached` failure is the supplied evidence; it was not reproduced on demand here. An initial attempt to collect three full-suite results exceeded the command's initial wait and did not capture their final statuses; the three completed sequential runs above were then run and captured separately. Real bridge, Claude, network, database and build runs were skipped as instructed. No owner question remains.
