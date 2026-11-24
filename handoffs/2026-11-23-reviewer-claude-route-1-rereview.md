# Handoff: re-review the Claude bridge and launcher after round 3

**From:** Manager  **To:** Reviewer (the same Codex session that wrote the first review)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` tasks 1.1 to 1.3, re-review 1

## Goal
Your review returned six findings. The builder's round 3 claims all six, plus the two points from your answers 4 and 7, are fixed. Check each against the code, and check that the new lifetime, queue and backpressure code did not add a defect of its own. Read only: you append one section to your review note.

## Read first
- `handoffs/2026-11-23-builder-claude-route-1-round3.md` (the Manager's decisions: these are the standard) and the `## Round 3` section of `handoffs/2026-11-23-done-claude-route-1-bridge-launcher.md`
- `apps/web/scripts/claude-bridge.mjs` (now 375 lines), `claude-bridge.d.mts`, `apps/web/src/lib/ai/claude-bridge.test.ts`, `storyforge-local.bat` lines 100 to 132, `openspec/changes/claude-subscription-route/design.md` D2

## Questions to answer
1. For each of your findings 1 to 6 and the two extra points: fixed as decided, partly, or not. File and line.
2. **Lifetime code.** Walk every path a request can end by (success, error result, non-zero exit, spawn throws, timeout while waiting, timeout while running, client disconnect while waiting, while running, output over the cap, converter exception, bridge shutdown): for each, is the slot released exactly once, the prompt file removed exactly once, the child ended, every timer cleared, and the response ended exactly once? Any path that can release a slot twice (letting more than two children run), leave a timer that fires after settlement, or write to a response that has ended?
3. **Tree ending.** The `taskkill` call: arguments, `shell: false`, what happens when `taskkill` itself fails or the pid is already gone, and whether a pid reused by another process within the 5 second window could be ended by mistake (say how likely and whether the code checks the child is still the registered one).
4. **Startup sweep.** Exactly which files it removes: only names matching the bridge's own pattern, only in its own `prompts/` directory, never following a link out of it? What if two bridges run at once (the second one's sweep and the first one's live prompts)?
5. **Shutdown handlers.** Which signals and events; do they run synchronously to completion on Windows when the console window is closed (say what Node delivers in that case and what cannot be guaranteed)?
6. **Backpressure.** Pause and resume are paired on every path, including a client that disconnects while paused and a child that exits while paused (is the final buffered output still handled or correctly dropped)?
7. **Queue.** Limit of 8 waiting plus 2 running; FIFO; a disconnected waiter leaves at once; the deadline covers waiting plus running; the 503 body and its fixed text.
8. **Health cache.** 30 seconds, concurrent probes share one process, a failed probe is not cached as healthy, and a cached "healthy" cannot outlive a bridge whose `claude` program was removed by more than the cache time.
9. **Token policy.** Refusal without a token, the opt-in variable, both fixed lines free of token material; the launcher's three corrected lines and its not-defined branch (read as cmd would parse them, including inside the parenthesised first-run block).
10. **Tests.** For each new behaviour name the test and say whether it would fail if the behaviour were removed; name behaviours with no such test. Run the bridge test file, the full suite and typecheck.

## Scope
- **Do:** read; read-only git; from `apps/web`: `npm test -- --configLoader native --pool threads src/lib/ai/claude-bridge.test.ts`, the full suite the same way, `npm run typecheck`, `node --check scripts/claude-bridge.mjs`; in-memory probes of the exported pure functions. Append `## Re-review 1` to `handoffs/2026-11-23-done-claude-route-1-bridge-launcher-review.md`.
- **Do not:** edit any other file; start the bridge, the launcher or `claude`; run database commands, builds, network calls, git commands that change anything. Other builders are editing `roles.ts`, `api-key.ts`, the preflight badge and the settings screen now: failures there are reported, not judged. The Manager is running the real Windows checks separately.

## Return format
The `## Re-review 1` section: a table of the earlier findings with their state; new findings ranked, with file and line and a root cause, each marked fix-now, fix-later or owner-decision; real check output; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
