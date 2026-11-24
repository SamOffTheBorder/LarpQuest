# Handoff: Claude bridge, round 4 (re-review findings R1 to R6)

**From:** Manager  **To:** Builder (the same Codex session that built the bridge)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` tasks 1.1 to 1.3, round 4

## Goal
The re-review confirmed six of the eight earlier points fixed and returned CHANGES NEEDED for the lifetime code: R1 to R5 fix-now, R6 fix-later (done now as well). Fix them as decided below. The launcher is accepted as it is: do not edit it.

## What the Manager already ran for real (12:51 AM, round 3 code, Windows, test port)
Start without a token: exit 1 with the fixed line. With a token: health 200, no token 401, an `Origin` header 403, a model of `--tools` 400, a real non-stream call 200 in 1.7 seconds with usage, a real stream. Client dropped mid-stream: logged `disconnected`, the child gone and the prompt file removed within 2 seconds. Bridge force-killed mid-call: one prompt file left; on restart the sweep removed it and left a file with another name alone. So the ordinary paths work; what follows are the paths that cannot be seen that way.

## Read first
- The `## Re-review 1` section of `handoffs/2026-11-23-done-claude-route-1-bridge-launcher-review.md` (R1 to R6, the lifetime audit table, "Remaining requested answers")
- `apps/web/scripts/claude-bridge.mjs`, `claude-bridge.d.mts`, `apps/web/src/lib/ai/claude-bridge.test.ts`, design D3 and D3a

## Manager decisions (binding)
1. **R1, each bridge owns its own prompt folder.** The working directory for `claude` stays the one fixed neutral folder (`storyforge-claude-bridge/cwd`). Prompt files move to `storyforge-claude-bridge/prompts/<instance>/`, where `<instance>` is a new random id per process, holding a small owner file with the process id. Order at startup: bind the port first; only after `listening` create the instance folder and run recovery. Recovery removes an instance folder only when its owner file names a process id that is not running (`process.kill(pid, 0)` failing with `ESRCH`), or when it has no readable owner file and is older than the request limit plus one minute; inside it, only the bridge's own UUID-named `.txt` files and the owner file are removed, then the empty folder. A folder whose process id is alive is never touched. Loose UUID files left directly in `prompts/` by the earlier layout are removed by the same age rule. Before any of this, `lstat` the root, `cwd` and `prompts` folders: if any is a link or junction, refuse to start with one fixed line and exit code 1. Update the one sentence in design D3a that says where prompts live.
2. **R2, console close.** Handle `SIGHUP` the same as the other signals. Keep the shutdown work short: ending child trees first, then removing registered files.
3. **R3, a slot is given back only when its child is known to be gone.** The request still settles on the bounded schedule (decision 3 of round 3), but if the child's `exit` has not been seen, its slot stays taken until `exit` or `close` arrives. While every slot is taken this way, new requests get the existing 503 busy answer. The same for the health probe: no new probe while an old one is not known to be gone; health answers 503.
4. **R4, process identity and one shutdown.** Record `exit` separately from `close`. Never run the tree-ending step for a child whose `exit` has been seen. `shutdown` runs once however many signals and exit hooks call it.
5. **R5, the test.** The never-closes test configures its fake child before the handler starts and drives every interval through the injected clock: no wall-clock waits. Apply the same to any other new test that waits on real time.
6. **R6, one response end and honest logs.** A failure removing the prompt file after the response was sent does not end the response again or change the logged status: it is logged as its own fixed line (no path contents) and the file stays registered for shutdown.
7. **Also from the audit:** the token is checked before the request body is read (say whether it already is); a client that stalls the body past the limit gets the request destroyed at the deadline.
8. Nothing else changes: argument list, environment allow-list, host paragraph, conversion, queue limit, caps, token policy.

## Scope
- **Do:** the three bridge files, design D3a (one sentence), a `## Round 4` section appended to `handoffs/2026-11-23-done-claude-route-1-bridge-launcher.md`.
- **Do not touch:** `storyforge-local.bat`, `gateway.ts`, `roles.ts`, anything under `apps/web/src/app/`, `apps/web/src/lib/import/`, docs, migrations, `package.json`, any `.env*` file. No new dependency. Do not tick tasks.
- Checks from `apps/web`: `npm test -- --configLoader native --pool threads src/lib/ai/claude-bridge.test.ts` three times in a row (paste all three totals: the earlier flaky test must not recur), the full suite, `npm run typecheck`, `node --check scripts/claude-bridge.mjs`. Do not start the bridge, the launcher or `claude`; no network, database, build or git steps. The Manager runs the real Windows checks, including closing a real console window.

## Acceptance checks
- [ ] A test per decision 1 to 7, each shown failing before its fix where there is a before (paste the line), including: a second instance's recovery leaves a live instance's folder alone and removes a dead one's; a linked `prompts` folder refuses startup; a child that never exits keeps its slot and the next request gets 503; no tree-ending call after `exit`; two shutdown calls end each child once.
- [ ] Bridge test file green three times in a row; full suite and typecheck totals pasted as they are; `node --check` exit 0.

## Return format
The `## Round 4` section: per finding, root cause in one line, file and line changed, test names, real check output, anything not done as decided.

## If blocked
Stop on that item, finish the others, and write the question in the done note.

## Gate
None.
