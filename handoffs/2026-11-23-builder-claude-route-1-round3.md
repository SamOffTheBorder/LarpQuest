# Handoff: Claude bridge and launcher, round 3 (review findings)

**From:** Manager  **To:** Builder (the same Codex session that built the bridge)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` tasks 1.1 to 1.3, round 3

## Goal
The independent review of the bridge and launcher returned CHANGES NEEDED with six findings. Fix all six as decided below, with a test for each that fails before the fix. Nothing else changes.

## Read first
- `handoffs/2026-11-23-done-claude-route-1-bridge-launcher-review.md` (findings 1 to 6 and the answers to questions 4, 6, 7)
- `apps/web/scripts/claude-bridge.mjs`, `claude-bridge.d.mts`, `apps/web/src/lib/ai/claude-bridge.test.ts`, `storyforge-local.bat` lines 95 to 130
- `openspec/changes/claude-subscription-route/design.md` D2, D3, D3a, D7

## Manager decisions (binding)
1. **Finding 1, launcher token.** The Manager reproduced it in a scratch batch file: the doubled single quotes reach Node unchanged and Node prints `SyntaxError: missing ) after argument list`, so the token is never set. The same line with ordinary single quotes works inside `for /f ... in ('node -e "..."')`: `for /f "delims=" %%b in ('node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"') do set "CLAUDE_BRIDGE_TOKEN=%%b"`. Use that form. Clear the variable first (`set "CLAUDE_BRIDGE_TOKEN="`) so an inherited value is never reused, and after the line: if the variable is not defined, print one plain line saying the Claude bridge could not be started because no session token could be made, and do not start the bridge window (the rest of the launcher continues: the app still works on other model routes). The two older lines with the same mistake (`ENCRYPTION_MASTER_KEY`, `WORKER_SECRET`, first-run block) get the same quoting fix and nothing else: record the root cause in the done note (a quoting form copied from PowerShell that cmd does not translate).
2. **Finding 6, token is required.** The Manager decides this, not the owner: the bridge refuses to start (exit code 1, one fixed line on stderr) when `CLAUDE_BRIDGE_TOKEN` is empty, unless `CLAUDE_BRIDGE_ALLOW_NO_TOKEN=1`, in which case it starts and prints one fixed warning that any program on this computer can use the subscription through it. Neither line contains a token. Update design D2 with one sentence saying so, and `.d.mts` if a signature changes.
3. **Finding 2, process lifetime.** Keep a registry of live children and of prompt files in use. On timeout or client disconnect: ask the child to stop; if it has not closed within 5 seconds, end its process tree (on Windows `taskkill /pid <pid> /T /F` started with `shell: false`; elsewhere `SIGKILL`); 5 seconds after that the request settles and its prompt file is removed whether or not `close` arrived. On `SIGINT`, `SIGTERM`, `SIGBREAK` and `beforeExit`/`exit`: end every registered child tree and remove every registered prompt file synchronously, then exit. At startup, before listening: remove files in the bridge's own `prompts/` directory whose name matches the bridge's own UUID file pattern (they are this program's temporary prompt copies left by a window that was closed; nothing else in that directory is touched). A spawn that throws after a file was written still removes the file. The tree-ending and the clock are injectable so tests do not need real processes.
4. **Finding 3, bounds.** Streaming: when `res.write` returns false, pause the child's stdout and resume on `drain`. Non-stream stdout and any single stream line are capped at 8 MiB: over that, end the child as in decision 3 and answer 502 with a fixed message. At most 8 requests wait for a slot: a ninth is answered at once with 503 and the fixed message `Claude bridge is busy. Try again.` (read `gateway.ts` to report how a 503 from this route is classified, but do not edit `gateway.ts`). A waiting request whose client disconnects is removed from the queue at once. The 600000 ms limit covers waiting plus running. `GET /health`: the version probe result is cached for 30 seconds and concurrent probes share one process.
5. **Finding 4, bad stream lines.** A line that parses to anything other than a non-null object is ignored, as is an object without a string `type`. Every stdout/stderr event callback is wrapped so that a converter exception ends that request with 502 and cannot take the server down.
6. **Finding 5, usage on failure.** When a failed result carries token counts, the non-stream error body includes a top-level `usage` object beside `error`, and a failed stream sends its usage chunk before closing (still no `[DONE]`, still the fixed error text). Read `gateway.ts` to report whether it reads usage from those two places today; do not edit it. If it does not, say exactly which lines would have to change: the Manager will decide.
7. **Also from the review's answers:** a stream with more than one `result` record fails the request if any of them is an error (question 7); a failure preparing the health check's directory answers 503 like any other unavailable state (question 4).

## Scope
- **Do:** the three bridge files, `storyforge-local.bat` (the three quoting lines and the token check only), design D2 (one sentence), a `## Round 3` section appended to `handoffs/2026-11-23-done-claude-route-1-bridge-launcher.md`.
- **Do not touch:** `gateway.ts`, `roles.ts`, `turns.ts`, anything under `apps/web/src/app/`, docs, migrations, `package.json`, any `.env*` file, `storyforge-voice-lab.bat`. No new dependency. Do not tick tasks.
- Checks from `apps/web`: `npm test -- --configLoader native --pool threads src/lib/ai/claude-bridge.test.ts`, the full suite the same way, `npm run typecheck`, `node --check scripts/claude-bridge.mjs`. Do not start the bridge, the launcher or `claude`; no network, database, build or git steps. The Manager runs the real Windows checks afterwards.

## Acceptance checks
- [ ] One new test per decision 2 to 7, each shown failing before its fix (paste the failing line), including: a fake child that never emits `close` still lets the request settle and its prompt file go; a `res.write` that returns false pauses stdout until `drain`; the ninth waiting request gets 503; `null`, `42` and `"x"` stream lines are ignored; a failed result with counts returns them.
- [ ] The token line in the launcher is the single-quote form, preceded by clearing the variable and followed by the not-defined check; `node --check` exit 0.
- [ ] Bridge test file, full suite and typecheck pass (paste totals).

## Return format
The `## Round 3` section: each finding, the root cause in one line, what changed (file and line), the test name, real check output, anything not done as decided.

## If blocked
Stop on that item, finish the others, and write the question in the done note.

## Gate
None.
