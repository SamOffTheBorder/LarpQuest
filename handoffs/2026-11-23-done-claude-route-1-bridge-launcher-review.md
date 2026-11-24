# Done note: Claude bridge and launcher independent review

**By:** Codex Reviewer (GPT-6; implementation attributed to Codex Terra by the dispatch)  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-reviewer-claude-route-1-bridge-launcher.md`

## Result

Done: independent review completed, with blocking implementation findings. **Verdict: CHANGES NEEDED.** Passing tests do not cover several of the failure cases below.

## What was done

- Read the bridge, declaration, tests, design including D3a, relevant requirements, both builder briefs and both rounds of the builder done note, launcher diff and Voice Lab launcher, fixture evidence, gateway request/stream handling and the turn failure path.
- Ran the four required checks and an in-memory pure-function/syntax probe. Did not start a server, Claude, the launcher, a database, a build or a network call.
- Wrote only this review note. No claims location is specified for this project; no claim file was invented. Tasks 1.1/1.2 remain unchecked. The template's optional separate log append was not performed because this handoff explicitly permits only the review note to be written.

## Checks

| Check | Result | Real output/evidence |
|---|---|---|
| `npm test -- --configLoader native --pool threads src/lib/ai/claude-bridge.test.ts` from `apps/web` | pass, exit 0 | `Test Files  1 passed (1)`; `Tests  8 passed (8)`; duration `513ms`; start `00:38:51` |
| `npm test -- --configLoader native --pool threads` from `apps/web` | pass, exit 0 | `Test Files  170 passed (170)`; `Tests  2166 passed (2166)`; duration `5.55s`; start `00:38:51` |
| `npm run typecheck` from `apps/web` | pass, exit 0 | `> tsc --noEmit`; no diagnostics |
| `node --check scripts/claude-bridge.mjs` from `apps/web` | pass, exit 0 | No output |
| Import bridge pure functions; compile launcher token expression using `vm.Script`, without executing it | diagnostic reproduced | `launcher token expression: SyntaxError: missing ) after argument list` |
| Pure model validation | pass | `leading dash model: null` for `--dangerously-skip-permissions` |
| Pure validation of 3 MiB user text, no system message | pass | `input bytes=3145734`; system is exactly `HOST_INSTRUCTION` |
| Pure numeric limit mapping | pass | `{"status":429,"message":"Claude Code limit reached (api_error)."}` |
| Pure fenced-result conversion | pass | `fenced text unchanged: true` |
| Pure unrecognized stream record | fail | `null stream line: TypeError: Cannot read properties of null (reading 'type')` |

The previously reported `cf-safety.test.ts` failure did not occur in this run. Other agents are editing this shared working tree; these totals describe the snapshot tested, not an isolated commit.

## Review

**Reviewer:** Codex Reviewer, separate from the dispatched implementation author. No reviewed code was edited.

### 1. P1 — fix-now: launcher token generation is invalid JavaScript and fails open

**Location:** `storyforge-local.bat:124`; authentication consequence at `apps/web/scripts/claude-bridge.mjs:140`.

The command contains `require(''crypto'')` and `toString(''hex'')`. Cmd does not turn doubled single quotes inside the double-quoted `node -e` argument into single quotes. The exact expression compiled in the diagnostic above throws `SyntaxError: missing ) after argument list`. With no stdout, `for /f` never assigns the token. A fresh environment therefore starts the bridge and web with no token; the bridge accepts unauthenticated local chat calls. An inherited token would instead survive unchanged. There is no generation-success check before starting the windows.

**Root cause:** copying an existing batch-file quoting mistake into JavaScript, combined with optional authentication and no failure check. Existing first-run encryption/worker expressions at lines 103/106 have the same quoting pattern; those are pre-existing, outside this patch, and should be tracked separately by the Manager. Fix the new expression and require successful token generation before launching the bridge. Add a harmless, isolated cmd-level test of the expression; do not test by running the full launcher.

### 2. P1 — fix-now: process lifetime and prompt cleanup are not owned through shutdown

**Locations:** `apps/web/scripts/claude-bridge.mjs:119`, `:176`, `:183`, `:202`, `:214`.

Timeout and disconnect call only `child.kill()`. The request settles and its prompt is removed only when a subsequent `close`/`error` arrives. There is no bounded fallback if termination fails or a descendant retains an inherited pipe. No child registry, shutdown handler or coordinated cleanup exists when the bridge exits; closing the bridge window can bypass the prompt's `finally`, and the implementation establishes no process-tree termination guarantee.

**Root cause:** treating a single kill request as completion and relying exclusively on request-local asynchronous cleanup. On Windows, calling `child.kill()` is not evidence that all descendants of `claude.exe` were ended; there is no explicit tree-management mechanism here. This review did not run real Windows process termination and cannot establish actual Claude descendant behavior. Add bounded termination/settlement and managed shutdown with platform-appropriate tree handling, then verify it on Windows. Abrupt OS termination cannot promise a JavaScript `finally`; define recovery for stale prompt files without silently deleting evidence or violating owner deletion rules.

The timeout test's fake `kill` always schedules `close`, so it cannot expose this problem. A spawn or setup exception after a real process was created also lacks a general kill-in-finally safeguard.

### 3. P2 — fix-now: slow consumers and queued work have no effective memory bound

**Locations:** `apps/web/scripts/claude-bridge.mjs:102`, `:141`, `:145`, `:170`, `:178`, `:179`.

Every streaming write ignores the boolean returned by `res.write`; stdout keeps flowing regardless of socket backpressure. Non-streaming stdout and a stream line without a newline also accumulate without a size cap. The queue has no maximum and each waiter retains validated prompt strings after the full body has already been buffered. Disconnect marks a queued request but does not remove it until it eventually obtains a slot. The timeout starts only after spawn, so it does not bound queue residence.

**Root cause:** limiting active inference processes without limiting accepted work, output buffers or slow-client buffering. Pause/resume stdout around `drain`, bound output/line size, bound pending requests and cancel disconnected waiters. Return a fixed retryable overload response. A 4 MiB per-request body cap does not bound total memory. `GET /health` at line 128 also starts processes outside the semaphore; consider caching/coalescing the version probe rather than letting unauthenticated health traffic bypass the process cap.

### 4. P2 — fix-now: a valid JSON `null` stream line can crash the bridge

**Locations:** `apps/web/scripts/claude-bridge.mjs:69`, `:165`, `:179`.

`convertStreamLine('null')` throws when reading `item.type`. During a stdout data callback, this exception is outside the asynchronous request's try/catch and can terminate the server, interrupt other calls and bypass prompt cleanup. The brief explicitly requires unrecognized lines to be ignored.

**Root cause:** syntax validation without checking the parsed value's shape. Guard object/null values and contain converter exceptions in the event callback. Add null/scalar and malformed-record cases; current fixture tests cover only expected record shapes.

### 5. P2 — fix-now: known billed usage is discarded on failed results

**Locations:** `apps/web/scripts/claude-bridge.mjs:190`, `:192`, `:196`; consumer `apps/web/src/lib/ai/gateway.ts:859`, `:961`.

The error branch executes before converting result/fallback usage. It sends only an error object, including after partial streaming output. If the final failed result includes billed token usage, the gateway receives no usage chunk/body field and records zero counts; bridge logs also report zero. The supplied bad-model fixture happens to have zero usage and does not expose this. The project requires usage recording even for failed billed calls, and the route spec requires counts the bridge reported.

**Root cause:** coupling usage conversion/emission to successful completion. Preserve any available counts on failures (top-level usage with non-stream errors, usage SSE before ending a failed stream), while retaining fixed error text and omitting `[DONE]`. Keep unknown counts distinct from measured zero in any future observability change.

### 6. P2 — owner-decision: explicitly opt into tokenless mode, or require a token

**Locations:** `apps/web/scripts/claude-bridge.mjs:140`, `:214`.

Tokenless mode is permitted by the current design, so its existence is not by itself a contract violation. However, startup prints no warning that any local process can spend the subscription. Recommendation: require a nonempty token by default, with a deliberately named opt-in for unauthenticated local development and a fixed warning that never includes the token. This would also prevent finding 1 from silently exposing inference. The Manager must reconcile the stricter default with D2's optional-token contract before a builder changes that policy.

## Answers to the handoff questions

1. **Command/environment:** both modes contain the exact D3/D3a flags, genuine empty string elements after `--tools` and `--setting-sources`, separate model/effort arguments and `shell: false`. Streaming adds partial messages and verbose. Windows environment keys are matched case-insensitively and only the allow-list is passed. Request fields cannot set environment, binary, directory or arbitrary arguments. The model grammar starts with an alphanumeric; leading-dash flags are rejected, so placement after `--model` cannot turn the example into a switch. Other generation parameters are ignored as designed. The bridge necessarily repeats the grammar in standalone JS; it does not import the application's TypeScript parser.

2. **Prompts:** UUID filenames with `wx`, mode 0600 where supported; system files are siblings of the fixed empty cwd. All system messages are joined, schema instruction follows them, and the host paragraph is last. Without a system message, the paragraph itself replaces the default coding prompt. Ordered user/assistant turns go through stdin with labels. Two simultaneous requests use distinct files and may overlap after ordered spawn. A 3 MiB user prompt validates and goes to stdin, avoiding the Windows argument limit; a 3 MiB system prompt goes to its file, provided the encoded request stays under 4 MiB. Success/failure/ordinary timeout/disconnect cleanup is covered by `finally` and tests. Shutdown, failed termination and callback exceptions have the gaps above. Unlink failure is not retried; because the response may already be sent, it can leave a file with no useful cleanup diagnostic.

3. **Access:** direct-run listener binds `127.0.0.1`. Configured chat tokens are compared as equal-length SHA-256 digests with `timingSafeEqual`, including unequal input lengths; hashing still takes input-dependent time, but there is no byte-prefix comparison. Every request carrying Origin is refused, even health/errors/OPTIONS. No code adds CORS headers. Only exact GET health and POST chat paths exist, others return 404. Body bytes are counted while reading and capped at 4 MiB. Health remains unauthenticated by design. Tokenless startup is silent; see findings 1/6. This is bearer access control, not authentication of which local program holds the token.

4. **Failures/leakage:** validation 400, token 401, Origin 403, body 413, unknown route/method 404, program limit 429, own timeout 504, other inference failure 502. Normal unavailable health returns 503; failure preparing its directory instead falls through the generic catch to 502, a small health-contract discrepancy (`:123`, `:204`). Logs contain only fixed fields, validated model/effort, status/timing/counts. Request system/input and raw stderr are never logged or put in errors. Successful content is intentionally returned to the client. `mapFailure` inspects numeric `api_error_status`, terminal reason and raw result/bounded stderr internally, then emits only fixed text: sanitizing the returned message does not prevent 429 detection. The error fixture has `api_error_status:404`, `terminal_reason:'api_error'` and a missing-model result, so it is correctly distinguishable from numeric 429. No real limit fixture was supplied; synthetic message and numeric 429 probes pass. Limits mentioned only after the first 300 stderr characters can be missed if structured fields do not identify them.

5. **Streaming/turn behavior:** emitted deltas, usage and `[DONE]` match the gateway. `StringDecoder` and a pending-line buffer handle split UTF-8 and line boundaries, including a final line without newline, by inspection; no split-read test exists. A failed stream sends an error object and closes without `[DONE]` or a stop finish reason. The gateway ignores the error object's message but leaves `completed:false`, records a failed usage row, and returns partial prose. `turns.ts:822` rejects that result; its failure path calls `markTurnFailed`, retaining partial prose and submissions for retry. It does not publish the partial chapter. Backpressure fails finding 3; failed-stream usage fails finding 5.

6. **Limits/lifecycle:** active chat slots are limited. The startup lock serializes filesystem work until spawn, fixing the builder's scheduling race without serializing full inference. FIFO is the order validated requests call `acquire`, not TCP arrival order if bodies complete out of order. There is no queue bound or queued-request deadline. A closed queued response eventually consumes/releases a slot without spawning. Real active-process Windows termination, descendant termination and bridge-exit cleanup are not proven; see finding 2. Health processes bypass the chat limit.

7. **Conversion:** prompt usage sums input/cache creation/cache read; output and total arithmetic match the fixtures. Empty/whitespace result, `is_error`, nonzero exit and non-JSON non-stream output are rejected in the handler. Non-stream mode expects exactly one JSON document; concatenated result documents fail parsing. Streaming overwrites `result` with each result line, so the last result wins; an earlier error followed by success would be hidden. No test covers duplicate result records; a single-terminal-result policy would be safer. Fenced JSON text is passed through unchanged; the gateway remains responsible for validation. `convertResult` itself assumes a valid input; its caller performs success validation. Fallback usage is only the last `message_delta` usage, not an accumulated whole-message usage record.

8. **Launcher:** `setlocal enabledelayedexpansion` scopes session variables; corrected token generation would stay in memory and `start` inherits that environment into bridge, Inngest and web windows (no `/i`). Absolute quoted `/d` paths cover spaces; script arguments contain no token. `@echo off` and the status messages do not print a token. As written, the new expression produces a syntax error and never generates one. Missing Ollama/Claude are warnings, and asynchronous bridge-window failure does not stop later starts. Existing unrelated launcher behavior is retained. Voice Lab still launches both existing launchers and needs no Ollama wording change. No runtime launch was performed.

9. **Regression-test names:** dropping `--tools ''` fails `builds exact arguments and an allow-listed environment`; copying the full parent env fails that test's pure-function assertion and can fail `sends fixture responses and removes prompt files on success and failure` for handler env wiring (the handler fixture itself does not contain forbidden credentials). Omitting the host paragraph fails the former and/or latter test. Skipping token validation fails `rejects invalid requests without spawning`. Leaving a timeout prompt fails `kills on timeout and disconnect and removes the prompt`. Switching handler spawn to `shell:true` fails `sends fixture responses and removes prompt files on success and failure`. None tests launcher quoting, startup authentication policy, real child trees, bridge exit, failed kill, backpressure, bounded queue/output, split reads, null records, duplicate results or billed failure counts. The response fake drops headers and always returns true from write, so the tests cannot prove absence of CORS headers or correct slow-client handling. The concurrency test asserts spawn order but does not independently track peak live process count throughout execution.

## Failed or skipped

- Required automated checks all passed. Syntax and null-record diagnostics intentionally exposed failures as reported above.
- Real Claude/bridge/launcher runs, network calls, database commands and builds were prohibited and skipped. Manager smoke evidence was read as supplied, not repeated or independently verified.
- No Windows termination-under-load, actual client/socket backpressure or subscription-limit response was exercised. Pure validation of 3 MiB text is not an end-to-end large-prompt test.
- An `rg` command using a Windows wildcard path failed with `The filename, directory name, or volume label syntax is incorrect. (os error 123)`; subsequent directory-based `rg` and direct fixture reads supplied the needed evidence.
- Graphify skill was consulted; `graphify-out/graph.json` is absent. No graph pipeline was run because it would write additional files outside the handoff's one-note scope.

## Questions for the owner

- Decide whether to require authentication at startup with an explicit tokenless-development opt-in (finding 6). No decision was assumed during this unattended run.
- D3a already records account-email/environment context as unavoidable and subject to model repetition. This review does not treat the appended paragraph as an enforceable secrecy boundary or request a new decision about that accepted design amendment.

## Next

Manager: hand the fix-now findings to the Builder in a scoped follow-up; arrange independent re-review and real Windows launcher/lifecycle checks after fixes. Reconcile the authentication-default recommendation with the owner. Do not mark tasks 1.1/1.2 approved on the strength of this passing suite.

## Re-review 1

**By:** Codex Reviewer  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-reviewer-claude-route-1-rereview.md`  **Standard:** Manager decisions in `handoffs/2026-11-23-builder-claude-route-1-round3.md`.

**Result:** Review completed; **CHANGES NEEDED**. Launcher quoting, authentication policy, malformed records, failure usage and both additional conversion/health points are fixed. Recovery and lifetime handling still have the defects below. Only this section was written; reviewed code and other agents' files were left alone.

### Earlier findings

| Finding | State | Evidence in current files |
|---|---|---|
| 1. Launcher token quoting/failure | Fixed as decided | `storyforge-local.bat:103`, `:106`, `:124`–`:132`: ordinary single quotes, inherited bridge token cleared, explicit not-defined branch skips bridge start and continues. All three JavaScript expressions compile in an in-memory syntax probe. |
| 2. Lifetime/cleanup | Partly fixed | `claude-bridge.mjs:105`–`:134`, `:248`–`:270`, `:340`–`:368`: registries, 5-second escalation plus 5-second settlement, recovery and synchronous shutdown added. Ownership, process identity, console-close coverage and unconfirmed termination remain problematic (R1–R4). |
| 3. Bounds/backpressure | Partly fixed | `claude-bridge.mjs:143`–`:154`, `:216`–`:224`, `:283`–`:309`: bounded validated backlog, cancellable waiters, wait-inclusive deadline, stdout pause/drain and 8 MiB caps. Health coalesced/cached at `:160`–`:196`. Lost termination confirmation can still exceed the actual live-process cap (R3); initial body reading is not interruptible by its deadline. |
| 4. Null records/callback exceptions | Fixed as decided | `claude-bridge.mjs:72`, `:295`–`:313`: null/scalars/untyped objects ignored, data callbacks contain conversion/write exceptions and request stop. |
| 5. Failed usage | Fixed as decided | `claude-bridge.mjs:321`–`:332`: available usage converted before failure selection, supplied beside non-stream errors or as SSE before failed stream closure; no success marker. |
| 6. Authentication default | Fixed as decided | `claude-bridge.mjs:99`–`:103`, `:357`–`:360`; design D2 line 24. Manager explicitly decided this policy in round 3; the earlier owner question is superseded. |
| Answer 4: health preparation failure | Fixed as decided | `claude-bridge.mjs:164`–`:190`, `:209`–`:211`: preparation failure becomes unavailable/503. |
| Answer 7: earlier error result overwritten | Fixed as decided | `claude-bridge.mjs:275`–`:277`, `:321`: retains an error result and prefers it over a later successful result. |

Paths in this section abbreviated as `claude-bridge.mjs` refer to `apps/web/scripts/claude-bridge.mjs`.

### New and remaining ranked findings

**R1 — P1, fix-now: recovery can remove another running bridge's prompts, including before a failed second bind.** `claude-bridge.mjs:106`–`:115`, `:363`, `:369`.

Every instance shares the same `prompts/` directory. `recover()` unconditionally unlinks all matching UUID-v4 filenames before acquiring any single-instance ownership or listening on the port. Starting a second bridge while the first has active files sweeps those files, even if the second subsequently fails to bind the same port. Different ports also share the directory. A queued/read-late Claude process can lose its system prompt. **Root cause:** treating filename shape as evidence that a file is stale, without ownership/liveness evidence. Acquire exclusive ownership before recovery, or give running instances independently owned prompt locations and recover only demonstrably inactive ones. Do not change the fixed neutral cwd contract without a Manager decision.

The sweep's leaf pattern is narrow: case-insensitive UUID version 4 with RFC variant `[89ab]`, ending `.txt`, directly under the configured prompts path. An ordinary leaf symlink is unlinked rather than its target being read/deleted. However, the parent `root` or `prompts` path can itself be a symlink/junction; `mkdirSync`/`readdirSync` do not reject that and `unlinkSync(join(prompts,name))` then resolves through it. Consequently “never following a link out of it” is not established. Validate owned directory boundaries and reparse points before sweeping; the current test covers only ordinary files.

**R2 — P2, fix-now: shutdown does not cover the Windows console-close event.** `claude-bridge.mjs:364`–`:368`.

The registered signals are SIGINT, SIGTERM and SIGBREAK, followed by beforeExit/exit. They match the Manager's explicit list, but do not establish the launcher's promise that closing its console cleans children and prompts: Node's Windows console-close notification is SIGHUP, which is not handled here. beforeExit is not the normal path while an HTTP listener is active, and exit cannot be relied on for forced native termination. **Root cause:** implementing the enumerated signals without covering the actual window-close lifecycle. Add SIGHUP handling and test the real window-close case with the Manager. Signal callbacks are not guaranteed to run on every external termination, and Windows can forcibly end the process roughly ten seconds after console close even with a handler. Per-child synchronous taskkill waits can consume that window. This review did not close a real console or run Claude; exact delivery/timing remains the Manager's Windows check, not a measured result here.

**R3 — P2, fix-now: fallback settlement releases capacity even when the old child may still be alive.** `claude-bridge.mjs:266`–`:268`, `:344` (also health `:179`–`:181`).

If initial kill fails, treeKill fails or does not terminate the process, the second grace timer still calls `finish(-1)`. The handler then releases its slot; the child remains in `lifecycle.children` until close/error. More requests can start, exceeding the configured number of actual live inference processes. Repeated timed-out health probes can likewise leave registered children and create new probes after cache expiry. **Root cause:** equating bounded response settlement with confirmed process termination. Keep bounded response settlement as the Manager requested, but quarantine/retain capacity for an unconfirmed live child or put the bridge in a fixed unavailable state until it is reaped. Do not let it authorize replacement work. No double-decrement is needed to trigger this defect.

**R4 — P2, fix-now: delayed and repeated taskkill uses an unverified PID.** `claude-bridge.mjs:118`–`:133`, `:176`–`:180`, `:266`–`:267`, `:292`–`:293`, `:365`–`:368`.

Only close/error removes a child from the registry. A process can exit before close while inherited stdout/stderr pipes remain open in descendants. In that interval its PID can be reused; the five-second escalation passes the stored PID to taskkill without checking exitCode/signalCode or exit state. The same problem is amplified on shutdown: a signal calls `shutdown()` and then `process.exit()`, whose exit hook calls `shutdown()` again; synchronous killing blocks event-loop delivery of close events, and neither registry is cleared. There is no “still the registered one” check before the escalation, and an object remaining in the Set would not by itself prove OS process identity. **Root cause:** PID-only termination without tracked exit state and non-idempotent shutdown. Track exit separately from pipe closure, avoid PID-based termination after a confirmed parent exit, and make shutdown idempotent. If surviving descendants must still be ended, use a tree ownership mechanism that remains valid after parent exit. Reuse during a short interval is normally unlikely, but the code does not exclude it; this is a static risk, not a reproduced unrelated-process termination.

**R5 — P2, fix-now: the never-closes regression test races its own deadline and failed in the full suite.** `apps/web/src/lib/ai/claude-bridge.test.ts:156`–`:165`.

The child starts with a fake kill that emits close. The test changes that behavior only after polling for spawn; with the deadline already counting body I/O/filesystem work, the 10 ms timeout can call the original fake kill before the override. It then settles normally without treeKill. In the full run the assertion failed with `expected "vi.fn()" to be called at least once` at line 164. Targeted execution passed. **Root cause:** wall-clock scheduling and configuring the fake after the deadline can fire, despite an injectable clock being available. Configure the never-close fake before starting the handler and use the injected clock to control each grace interval. Preserve the full-suite failure in the record; it is not attributable to the unrelated settings edits.

**R6 — P3, fix-later: response completion and cleanup error paths are not strictly once-only.** `claude-bridge.mjs:329`–`:348`.

The response is ended before unlink. If unlink fails with an error other than ENOENT, outer catch calls `res.end()` again because it checks headersSent/disconnected but not writableEnded/writableFinished; the request log then reports 502 even if a 200 body was already sent. The file stays registered for shutdown, which is useful, but this is not exactly-once response completion or an accurate HTTP status log. **Root cause:** cleanup errors share the response-generation catch. Report cleanup failure separately without replaying completion or altering the already-sent status. This is not newly introduced in round 3, but is relevant to the requested lifetime audit.

### Lifetime audit

| End path | Slot, file, child, timers and response |
|---|---|
| Success | One acquired slot released by the inner finally; one ordinary unlink/removal from registry; child already closed; force/settle timers cleared in finish, deadline in outer finally; one response end unless cleanup fails (R6). |
| Error result / nonzero exit / malformed non-stream output | Same cleanup as success, with fixed failure response and any reported usage. No extra stop needed after real close. |
| Spawn throws before returning a child | finish resolves failure, no registered child; startup lock released in finally because startedProcess is false, slot released once, file unlinked, deadline cleared, one 502 response. |
| Setup throws after spawn returned | Catch requests stop and bounded escalation; registry retained until close/error, then normal file/slot cleanup. Termination confirmation has R3. |
| Timeout while queued | Removes waiter and resolves it null; no acquired slot/file/child; one 504 unless disconnected, deadline cleared. |
| Timeout while preparing/writing after slot acquisition | Deadline sets timedOut; checks after write prevent spawning. Acquired slot/startup lock and file cleaned once. Deadline alone does not interrupt a stalled filesystem operation. |
| Timeout while running | Stop schedules force at +5 s and settlement at another +5 s if needed; finish cancels grace timers; response 504, file removed, slot released. Unconfirmed termination and PID identity have R3/R4. |
| Disconnect while queued | Removes waiter immediately; no slot/file/child; no response write/end to the closed connection; clears deadline. |
| Disconnect while running, including paused stdout | Sets disconnected and stops child. No more output is intentionally written; forced settlement/cleanup as above. Stopped stdout is not resumed, so buffered final output is deliberately discarded. close can be delayed by unread pipes; bounded settlement covers the request, not confirmed termination. |
| Output over cap / output callback exception | Contained, calls stop with fixed failure text; bounded cleanup then 502 or failed SSE closure; retains usage already parsed. Bytes arriving after stopped are ignored. |
| Health request | No chat slot/file; shared probe registered and bounded, timers cleared at finish. Disconnected health clients do not cancel the shared probe; no reply is sent to them. Failed/unconfirmed probe termination has R3/R4. |
| Bridge shutdown | Synchronous tree-kill/unlink attempted for all registered entries. Does not settle request promises, end responses or clear request timers individually; process exits instead. Not exactly once because signal plus exit invokes shutdown twice (R4); Windows console close is R2. |

I found no ordinary control-flow path that decrements a chat slot twice. startNext releases the startup lock once after successful spawn, or once in finally if no process started. `finish` and `stop` guard repeated calls. Grace timers are cancelled at settlement, and the request deadline is cancelled after its finally cleanup. These guards do not solve R3, because releasing a slot for a still-live process is a different problem. Nor is every error event proof of process exit: registry deletion and finish currently occur on error as well as close.

The deadline starts before body reading (`:216`) but cancel has no body-reader abort action while no waiter/process exists. A client that stalls the body past the deadline is not answered until iteration completes or fails. Thus the waiting-plus-running deadline is implemented; it is not a hard bound on receiving the request itself. Partial body readers also sit outside the eight-waiter bound.

### Remaining requested answers

**Tree ending:** Windows command is `taskkill`, arguments `['/pid', String(child.pid), '/T', '/F']`, `shell:false`, hidden window, ignored stdio. Synchronous form has timeout 5000 ms; asynchronous form has no own timeout and its helper process is not registered. A missing PID returns immediately. A nonexistent PID or nonzero taskkill result is ignored; spawn errors are swallowed. Consequently the request still settles after the second grace period even on failed termination, without a diagnostic. Ordinary close clears escalation; an exit without pipe closure does not (R4). If the initial kill closes the parent immediately, escalation is cancelled; that does not independently prove that descendants were ended.

**Backpressure:** false writes pause stdout and attach once-drain callbacks. A callback resumes only if neither stopped nor settled. Continuing the already-received chunk can enqueue additional deltas/listeners before pausing takes effect; pause does not break the current line loop. Under real pipes that overshoot is generally bounded by the received chunk, but the implementation does not serialize those lines behind drain. Disconnect while paused intentionally leaves it paused and stops the child; later drain does not revive it. A child that exits while paused can have buffered stdout that delays close; drain normally resumes parsing, otherwise the deadline cancels and drops remaining output. If close is already delivered with a final pending line, finish parses that line on normal completion; cancellation deliberately skips it. Final usage/error/end writes are small and are not drain-gated. The tests do not model native exit/pipe-close ordering or a slow socket, so actual output preservation on those paths is unverified.

**Queue:** after active slots fill, at most eight validated waiters remain, FIFO by enqueue after body validation. During serialized startup, the admission expression also accounts for a free running slot, so nine entries can briefly be queued with only one slot acquired; total accepted work remains ten at the default limit. A disconnected waiter is spliced out immediately. Its removed promise resolves null; running work is cancelled separately. Deadline includes queue residence. Ninth excess waiter receives status 503 and `{"error":{"message":"Claude bridge is busy. Try again."}}`. Gateway `gateway.ts:274`–`:283` maps only 429 to ProviderRateLimitError; this 503 is a generic Error (`Claude bridge request failed (503).`, or streaming variant) with response body as cause, not a typed rate-limit error.

**Health cache:** TTL is 30000 ms from completed probe, checked against clock.now before serving. Concurrent callers share healthPending, including preparation; version failure/null is cached as unavailable, not healthy. After expiry a new request waits for a new probe rather than receiving stale healthy data. Removing Claude does not proactively invalidate the cache, so the last healthy result can remain until its TTL expires; a new failing probe then returns 503. The test proves immediate reuse/coalescing and directory-failure 503, not expiry, removal or failed-probe refresh. Health's separate single probe means up to two inference children plus one version process can coexist under normal operation.

**Authentication and batch parsing:** direct-run startup refuses absent/empty token with exitCode 1 and exactly `Claude bridge requires a session token.` on stderr, or starts with the fixed warning `Warning: any program on this computer can use the subscription through this bridge.` only for `CLAUDE_BRIDGE_ALLOW_NO_TOKEN=1`. Neither string contains token material. Handler factory alone does not enforce startup policy; the direct entry point does. All three batch expressions now use ordinary single quotes inside double-quoted JavaScript. Their parentheses are inside those quotes and do not terminate the surrounding first-run cmd block. The bridge token is cleared before for/f, `if not defined` is evaluated at execution time, failed generation skips start, and later launch steps remain outside that conditional. Successful start inherits the scoped token. No token is echoed or written to disk. This was read and syntax-compiled, not a real cmd/launcher execution.

**Failure usage:** gateway already reads top-level error usage for structured calls (`gateway.ts:565`), non-OK narration (`:848`) and SSE usage (`:884`–`:885`), then records incomplete narration as failed (`:976`). No gateway edit is necessary for the two new usage locations. Selecting an earlier error result may prefer its own usage over a later result's counts; the fixture tests do not establish aggregation semantics for repeated result records.

### Test coverage and real check output

All 14 round-3 test names below are in `apps/web/src/lib/ai/claude-bridge.test.ts`. “Detects removal” describes the current assertions, not a claim that a mutation test was run.

| New test | What removal it detects / limits |
|---|---|
| `clears the launcher token, uses cmd-compatible quoting, and checks generation` | Detects absence of the searched clear/quote/check strings. Does not establish order, branching, first-run runtime parsing, token inheritance, or skipped start on failure. |
| `requires a token unless tokenless use is explicitly allowed` | Detects pure policy returning allowed for missing token, refusing opt-in, or a message for configured token. Does not test exitCode, stderr wiring or token-free exact warning text. |
| `settles and cleans up even if a child never closes` | Intended to detect missing force/settle cleanup, but fails under scheduling load (R5). No registry/capacity or no-late-timer assertion. |
| `pauses the child on backpressure until drain` | Detects missing pause/resume on one delta/drain. Does not cover disconnect/exit while paused, multi-line overshoot or listener cleanup. |
| `ignores null and scalar stream records` | Detects removal of null/scalar guard. |
| `contains exceptions in output callbacks` | Detects uncontained write exception or missing kill in tested stdout path. Does not inject stderr conversion exceptions or assert final fixed error payload. |
| `retains failed result usage` | Detects missing non-stream failure usage. |
| `fails when an earlier stream result is an error` | Detects success overwriting an earlier is_error result in that order. |
| `limits waiters, removes disconnected waiters and preserves FIFO` | Detects missing backlog rejection/fixed 503, persistent cancelled waiter, or changed resulting spawn order. Does not directly count all live children. |
| `includes queue residence in the request deadline` | Detects no queued timeout in its example. Uses real time; does not test a stalled body. |
| `coalesces and caches health probes and reports directory errors as unavailable` | Detects no coalescing/cache and wrong directory-error status. No TTL-expiry, failed-version refresh, removal or probe-kill test. |
| `recovers only its UUID prompt files and synchronously cleans registered resources` | Detects no matching-file recovery or registered-file shutdown unlink. Adds no child to registry, so does not test any shutdown treeKill, signals, duplicate shutdown, simultaneous instances or symlinks/junctions. |
| `bounds a non-stream response and an oversized stream line` | Detects missing respective cap/kill/fixed 502 for one >8 MiB chunk. Does not test a multi-chunk line or exactly-at-cap boundaries. |
| `emits billed usage before the failed stream closes` | Detects missing failed SSE usage or presence of DONE. Does not assert ordering relative to the error payload. |

There is no regression test for R1–R4/R6, peak live-process quarantine, signal registration, default Windows taskkill arguments/error/identity behavior, response-end counts, timer leaks, active health-probe shutdown, spawn throws, or pause/exit races. TreeKill injection is exercised for escalation, not real Windows execution. Shutdown-file tests exercise synchronous deletion only. Tests also do not validate the no-follow boundary requested in this re-review.

| Required check, run from `apps/web` at 00:50:47 | Result | Real output |
|---|---|---|
| Targeted bridge test command | pass, exit 0 | `Test Files  1 passed (1)`; `Tests  22 passed (22)`; duration `1.01s` |
| Full suite command | **fail, exit 1** | `Test Files  3 failed | 170 passed (173)`; `Tests  6 failed | 2215 passed (2221)`; duration `7.95s` |
| Typecheck | **fail, exit 1** | `src/app/stories/[storyId]/role-model-value.test.ts(3,60): error TS2307: Cannot find module './role-model-value' or its corresponding type declarations.` |
| `node --check scripts/claude-bridge.mjs` | pass, exit 0 | No output |
| In-memory probes only | pass, exit 0 | `All three launcher JavaScript expressions compile (not executed).`; missing token policy `{ok:false,message:"Claude bridge requires a session token."}`; opt-in policy allowed with fixed warning; null/scalar conversions `[{}, {}, {}, {}]` |

Full-suite failure detail: bridge `settles and cleans up even if a child never closes`, line 164, `expected "vi.fn()" to be called at least once`; missing `./role-model-value` import in `role-model-value.test.ts:3`; five settings-action failures at `settings-actions.test.ts:96`/`:101` (artist tier undefined for two presets; two invalid presets unexpectedly succeeded; another returned `Invalid Claude subscription model.` rather than `Choose a Claude subscription model and effort.`). The latter suite/import/typecheck failures concern ongoing edits explicitly outside this review and are reported without judgment. The bridge failure is in scope and tracked as R5. No failed run was replaced with a later green claim.

### Skipped, questions and next

Real bridge/Claude/launcher execution, Windows taskkill/window-close checks, network/database calls and builds were prohibited and skipped. Only existing tests and in-memory pure-function/syntax probes ran. No new deletion or implementation was performed by this reviewer. No new owner question is required: the Manager has already decided authentication. Manager should scope fixes for R1–R5, track R6, and reconcile actual process-capacity guarantees with bounded request settlement before approval. The real Windows checks remain independently necessary.

**Verdict: CHANGES NEEDED.**

## Re-review 2

**By:** Codex Reviewer  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-reviewer-claude-route-1-rereview2.md`  **Standard:** Manager decisions in `handoffs/2026-11-23-builder-claude-route-1-round4.md`, including the single-person local-PC scope.

**Result:** Done. **Verdict: APPROVE.** No fix-now findings remain for that scope. This approves the reviewed implementation; it does not claim that the separate real Windows checks were performed by this reviewer or clear any owner promotion gate. Earlier sections remain historical findings, superseded by the states below.

### Earlier findings and stalled-body item

| Item | State | Current evidence |
|---|---|---|
| R1: shared recovery / directory links | Fixed as decided | `apps/web/scripts/claude-bridge.mjs:106`–`:148`, `:414`–`:418`: per-instance UUID folder with PID owner; bind precedes recovery; directory boundaries checked; dead-owner/age-based recovery. Design D3a line 33 names the instance-owned prompt folder. |
| R2: console close | Fixed as decided | `claude-bridge.mjs:105`, `:411`–`:413`: SIGHUP included with SIGINT/SIGTERM/SIGBREAK, plus beforeExit/exit. Synchronous Windows taskkill timeout is 1000 ms per child at `:168`. |
| R3: unconfirmed children release slots | Fixed as decided | `claude-bridge.mjs:265`, `:384`–`:391`: unconfirmed child retains a quarantined slot until exit/close. Health guard at `:202` prevents replacement of an unconfirmed probe. |
| R4: exit identity / repeated shutdown | Fixed as decided | `claude-bridge.mjs:150`–`:159`, `:220`, `:309`: exit tracked separately; tree escalation and shutdown check alive; shutdown is idempotent. |
| R5: flaky never-closes test | Fixed as decided | `apps/web/src/lib/ai/claude-bridge.test.ts:272`–`:282`: fake configured before handler starts; injected controlled clock drives timeout and both grace intervals. Passed all three targeted runs and full suite. |
| R6: cleanup error repeats response / changes log | Fixed as decided | `claude-bridge.mjs:380`–`:382`, `:395`–`:396`: unlink failure retains file registration and emits only a fixed cleanup line; response/status is preserved. |
| Stalled body / auth ordering | Fixed as decided | `claude-bridge.mjs:255`–`:260`, `:394`–`:398`: token check before iteration; deadline destroys a body still being read; bodyExpired suppresses writing to the destroyed connection. |

Unless otherwise stated, abbreviated bridge paths below refer to `apps/web/scripts/claude-bridge.mjs`.

### Ownership and startup

`createLifecycle()` only computes paths and in-memory registries. The direct entry point installs handlers, constructs the HTTP server, and calls listen. Actual filesystem initialization/recovery runs synchronously in the listening callback. Incoming connection/request callbacks cannot interleave with that synchronous initialization; a client may connect or have bytes buffered by the OS, but a request handler cannot run halfway through recovery. `prepare()` also calls the idempotent recovery method before using paths. If bind fails, the error handler prints the fixed bind line and sets exitCode 1: no instance directory has been created and nothing is swept. Exit hooks then see empty registries. If recovery fails after bind, it prints the fixed preparation line, sets exitCode 1 and closes the listener.

Recovery lstat-checks the root, fixed cwd, prompts root and new instance folder for symlinks/junctions or non-directories, creating missing directories one at a time. It creates `prompts/<random UUID>/owner` exclusively, with its own PID, before scanning older entries. Its own newly created folder is skipped.

The exact sweep rule is:

- Only UUID-v4-shaped instance folder names are considered. A folder must be an actual directory, not a symbolic link/junction. Its owner must be a regular non-link file holding a trimmed positive decimal safe integer. `process.kill(pid,0)` returning normally, or failing with anything other than ESRCH, keeps the folder. Only ESRCH proves a valid parsed owner is absent and permits immediate recovery.
- Missing, unreadable, empty, zero, negative or textual owner contents fall back to folder mtime: recovery only after `timeoutMs + 60000`, strictly greater than that age. These values never become a group/negative-PID probe. An out-of-platform-range but positive safe integer whose probe throws a range error is conservatively retained, since that error is not ESRCH.
- A readable owner naming this process is kept. Any live unrelated program whose PID matches an old owner also keeps the stale folder, potentially for that program's remaining lifetime. That conservative retention is acceptable here; PID reuse cannot cause a live folder to be swept through the valid-owner path.
- Inside an eligible folder, only UUID-v4 `.txt` names and `owner` are unlinked, and directories are skipped. Other contents remain. The folder is removed only if empty; ENOTEMPTY/EEXIST is tolerated. No recursive deletion exists.
- Loose UUID-v4 `.txt` entries directly under prompts root use their own mtime and the same age threshold. Other loose filenames survive. A leaf link is itself unlinked rather than its target; candidate instance links are skipped, and owner links are not read as valid owner records.

The UUID patterns, owner PID and paths do not come from HTTP input. A normal second bridge cannot remove a first bridge's valid live-owner folder. Someone able to corrupt that owner's file could make it eligible for the age fallback, but that requires filesystem changes under the same local account, beyond request input and the stated trust model.

There remains a check/use interval between lstat and filesystem operations; parent directories above the bridge root are also trusted. On this single-user PC that is a hardening limit, not a blocker. See H2 below for future coverage and H1 for concurrent recovery behavior.

### Capacity and event order

There is no missed-event window between the real Node spawn returning and synchronous `lifecycle.track(child)`: Node's emitted exit/error events run on the JavaScript event loop, after these listeners are attached. A native process may already have died, but its event is still handled. If exit/close occurs while the outcome is settling or its file is being unlinked, alive becomes false before the final capacity check, so the ordinary release runs. If alive remains true, the alive test and quarantine-listener attachment occur synchronously, with no await between them. A once-only local flag prevents exit plus close from releasing twice.

A failed spawn that throws before returning a child releases the startup lock/slot normally. A returned failed-spawn child without a PID is marked gone by the error listener registered in track before the handler's error listener settles the request; its slot is then released. A child lacking a PID but producing no error, exit or close would remain quarantined; that is a deliberately unconfirmed fake/malformed process, not a normal Node spawn outcome. An error for a child that still has a PID does not falsely declare it dead; it remains registered/quarantined until exit/close.

I found no new path that loses capacity permanently after an observed real exit/close, or releases a slot twice. A genuinely unconfirmed process intentionally holds its slot indefinitely; restart is the recovery if it never reports termination. Actual inference children stay within the configured per-bridge limit, including quarantined children. The separately coalesced version probe adds at most one health process. Two separately configured bridge instances have separate limits, as expected.

When all active slots are quarantined, a newly validated chat request receives the existing fixed busy 503 before prepare/file creation. This is immediate after body validation, not before consuming the authenticated body. With ordinary running work, normal FIFO admission and up to eight waiters remain. Previously admitted waiters can still reach their own deadlines while capacity stays quarantined; new work does not displace them.

### Exit, shutdown and stalled input

Track removes the child from the live registry on either exit or close, while no-PID spawn errors also mark it gone. Health escalation (`:220`), inference escalation for timeout/disconnect/cap/converter errors (`:309`), and shutdown (`:159`) all consult alive. They skip treeKill after an observed exit, even if pipes have not closed. Immediate stop still asks child.kill to stop the child; the delayed PID-based tree step is the one guarded against known exit. This meets the Manager's chosen behavior; it does not guarantee ending detached descendants after their parent has already exited.

Shutdown sets its guard before doing any work, ends registered child trees first, then unlinks registered prompt files. Signal handling followed by the exit hook therefore does not repeat kills/unlinks. With the default two inference children plus one health child, the configured synchronous taskkill waits total about three seconds, plus process-launch and filesystem overhead, against Windows' roughly ten-second console-close allowance. It is not a hard elapsed-time guarantee: blocking OS/filesystem operations or external force termination can still prevent completion. The SIGHUP handler and one-second per-child cap address the local console-close defect as decided. Actual signal delivery is the Manager's separate Windows check.

POST chat is the only body-reading route; its token check precedes the iterator and its deadline. Health reads no body; unsupported paths/methods return without iteration. If a body stalls, deadline marks bodyExpired, destroys the request and cancels any pending work. At that stage no waiter/slot/file/child exists. The iterator unwinds, outer finally clears the deadline, and the catch avoids a response write on the destroyed request. The tests exercise both authorized stalled input and unauthorized input that must never be read.

Cleanup failure after a sent response now logs exactly `Claude bridge could not remove a temporary prompt file.`, leaves the file registered for shutdown, and preserves both response end count and original logged status. No path or content is included in that diagnostic.

### Regression assessment and non-blocking follow-up

The argument list, empty arguments, shell:false, child environment allow-list, host paragraph order, result/stream conversions, malformed-record containment, failure usage and token policy remain intact. The same queue bound/FIFO, per-output/line caps, pause/drain behavior and 30-second health cache remain. The new health-alive guard precedes cache lookup and refuses replacement of an unconfirmed old probe. Failed results still retain usage, failed streams still omit DONE, and no new prompt/token logging was introduced. Prompt paths now add the intended instance directory; the cwd is still fixed and empty. Existing pause/exit edge cases and real Windows behavior have not been newly measured by this reviewer.

No new fix-now finding was identified. The following are **fix-later** hardening, not reasons to block one person using this bridge:

1. **H1 — P3, fix-later: concurrent recovery tolerates disappearance inconsistently.** `claude-bridge.mjs:124`–`:146`. Two successful instances on different ports can scan the same dead folder; one may remove a file/folder between the other's lstat/readdir/unlink operations. Some ENOENT paths are caught, but inner leaf/directory operations can throw and make the second startup fail with the fixed preparation error. Root cause: a check/use recovery scan without consistent benign-disappearance handling. Recovery is conservative about live owners and this does not delete live prompts; future work can tolerate ENOENT throughout a dead-folder sweep. Not reproduced by starting instances in this review.
2. **H2 — P3, fix-later: extend ownership/lifecycle edge-case tests.** `apps/web/src/lib/ai/claude-bridge.test.ts:90`–`:189`. The tests do not exercise invalid/unreadable owner forms, non-ESRCH probe errors, root/cwd junction refusal, failed bind ordering, actual signal registration/wiring, no-PID spawn failure, late exit restoring quarantined capacity followed by new successful work, or backpressure plus native pipe-close ordering. Root cause: targeted regressions cover the main examples rather than the whole platform boundary. Static inspection supports the current decisions; add bounded tests if these areas change again. Filesystem reparse-point replacement by another same-account process remains outside the present trust model.

### Round 4 tests

| Fix | Test that detects removal, with limits |
|---|---|
| Owned prompt recovery | `recovers dead instances without touching a live instance` fails if dead ownership is ignored or live-owner protection removed; `preserves fresh ownerless folders and loose prompt files until the age limit` fails if age eligibility is removed. Neither directly tests the entry-point bind order. |
| Link refusal | `refuses a linked prompts directory` fails if prompts junction validation is removed. Root/cwd checks use the same code but lack separate tests. |
| SIGHUP / single shutdown | `registers SIGHUP and only shuts down once` asserts SIGHUP is in the exported list and treeKill occurs once across two shutdown calls; it does not close a native console. |
| Capacity quarantine | `retains a slot for an unconfirmed child and rejects replacement work` fails on premature release; `refuses a new health probe while a previous probe has not exited` fails on replacement probing. |
| Exit identity | `never tree-kills a child after exit` checks shutdown; `does not escalate an exited child whose output pipes remain open` checks timed escalation. The shared stop path serves caps/callback failures too. |
| Stable timeout regression | `settles and cleans up even if a child never closes` drives controlled time and checks 504, treeKill and removed prompt; no timeout race remains from changing fake kill after spawn. |
| Cleanup failure | `does not end a successful response again when prompt unlink fails` checks one end, status=200 log and retained registry. It does not assert the exact cleanup line, which was inspected. |
| Stalled body / token first | `destroys a body stalled past its deadline after authenticating headers first` checks destroy under fake timers; `rejects an unauthorized request without reading its body` spies on the iterator. |

Other earlier regression tests also passed, including exact flags/environment, host paragraph, fixture conversion, failure usage, earlier error result preservation, output caps, queue/FIFO, authentication and backpressure. No mutation tests were run; “detects removal” is based on their assertions. No claim is made that every round-4 test was independently demonstrated failing before its fix: the builder's done note explicitly records the skipped stalled-body pre-fix demonstration and other limited pre-fix assertion reach.

### Real checks

Commands ran from `apps/web`. Targeted runs were sequential; independent full-suite/typecheck/syntax checks ran concurrently. All returned exit code 0.

| Check | Real output |
|---|---|
| Bridge run 1, 01:01:29 | `Test Files  1 passed (1)`; `Tests  33 passed (33)`; duration `994ms` |
| Bridge run 2, 01:01:32 | `Test Files  1 passed (1)`; `Tests  33 passed (33)`; duration `1.28s` |
| Bridge run 3, 01:01:36 | `Test Files  1 passed (1)`; `Tests  33 passed (33)`; duration `926ms` |
| Full suite, 01:01:29 | `Test Files  178 passed (178)`; `Tests  2277 passed (2277)`; duration `7.87s` |
| `npm run typecheck` | `> tsc --noEmit`; no diagnostics |
| `node --check scripts/claude-bridge.mjs` | No output |

Required test commands used `npm test -- --configLoader native --pool threads`, adding `src/lib/ai/claude-bridge.test.ts` for each targeted run. No failures occurred in these checks. Other agents' import changes were not reviewed.

Real bridge/launcher/Claude execution, network calls, database commands and builds were prohibited and skipped. Manager Windows results in STATUS were not needed or relied on. Only this review-note section was written; no implementation, task checkbox or separate log was edited. No new owner question remains. Manager may close the review after comparing the separate Windows evidence with its acceptance checks and track H1/H2 as future hardening.

**Verdict: APPROVE.**
