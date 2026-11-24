# Handoff: second re-review of the Claude bridge, after round 4

**From:** Manager  **To:** Reviewer (the same Codex session as the first two reviews)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` tasks 1.1 to 1.3, re-review 2

## Goal
Your re-review returned R1 to R6 on the bridge's lifetime code. The builder's round 4 claims all six, plus the stalled-body point, are fixed. Check each against the code and check the new ownership and capacity code for defects of its own. Read only: you append one section to your review note.

## Read first
- `handoffs/2026-11-23-builder-claude-route-1-round4.md` (the Manager's decisions: these are the standard) and the `## Round 4` section of `handoffs/2026-11-23-done-claude-route-1-bridge-launcher.md`
- `apps/web/scripts/claude-bridge.mjs`, `claude-bridge.d.mts`, `apps/web/src/lib/ai/claude-bridge.test.ts`, design D3a (the sentence about where prompts live)

## Questions to answer
1. R1 to R6 and the stalled-body point: fixed as decided, partly, or not. File and line.
2. **Ownership.** Startup order (bind, then instance folder, then recovery): what happens between `listen` and the `listening` callback if a request arrives; what happens when the bind fails (is anything created or removed)? Recovery: the exact rule for removing an instance folder and for loose files; what it does with a folder whose owner file is unreadable, empty, holds a process id of 0 or a negative number or text, or names this process; whether a live process id that belongs to another program keeps a stale folder forever (acceptable: say so) and whether any input can make it remove a live bridge's folder. Link checks: which paths are checked with `lstat`, and is there a window between the check and the use that matters on a single-user PC?
3. **Capacity.** With the slot kept until `exit` or `close`: can a slot now be lost for good when the child did exit (for example `exit` seen before the listener was attached, a spawn error with no `exit`, a child with no pid)? Is the count of running children ever above the limit? When every slot is held, is the 503 immediate and the request's prompt file never written?
4. **Exit tracking.** Is the tree-ending step skipped after `exit` on every path (timeout escalation, shutdown, output cap, callback exception)? Is shutdown once-only across signal handlers and exit hooks, and bounded (the builder set one second per child: with two children plus a health probe, how long can shutdown take against the roughly ten seconds Windows allows after a console close)?
5. **Stalled body.** The token check precedes the body read on every route that reads a body; a destroyed request leaves no waiter, slot, file or timer behind.
6. **Regressions.** Anything from rounds 1 to 3 that round 4 changed for the worse: argument list, environment allow-list, host paragraph, conversion, queue limit and FIFO, caps, backpressure pairing, usage on failure, token policy, health cache.
7. **Tests.** For each round 4 fix name the test that fails if it were removed. Run the bridge test file three times, the full suite and typecheck, and `node --check`.

## What the Manager is doing in parallel
Real Windows checks of the round 4 code: a second instance while the first serves a call, a failed second bind, closing a real console window during a call, and recovery of a dead instance's folder. Their results will be in `handoffs/STATUS.md`; you do not need them.

## Scope
- **Do:** read; read-only git; from `apps/web`: `npm test -- --configLoader native --pool threads src/lib/ai/claude-bridge.test.ts` (three times), the full suite the same way, `npm run typecheck`, `node --check scripts/claude-bridge.mjs`; in-memory probes of exported pure functions. Append `## Re-review 2` to `handoffs/2026-11-23-done-claude-route-1-bridge-launcher-review.md`.
- **Do not:** edit any other file; start the bridge, the launcher or `claude`; run database commands, builds, network calls, git commands that change anything. Other builders are editing files under `apps/web/src/lib/import/` now: failures there are reported, not judged.

## Return format
The `## Re-review 2` section: the earlier findings with their state; new findings ranked, with file and line and a root cause, each marked fix-now, fix-later or owner-decision; real check output; a one-line verdict: APPROVE or CHANGES NEEDED. Mark fix-now only what makes the bridge unsafe or unreliable for one person running it on their own PC; put hardening beyond that under fix-later.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
