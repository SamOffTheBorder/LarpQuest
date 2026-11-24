# Handoff: re-review the Claude route's gateway side after rounds 2 and 3

**From:** Manager  **To:** Reviewer (the same Codex session that wrote the gateway review)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` tasks 2.1 to 2.3 and 2.6, re-review 1

## Goal
Your review asked for save-time validation of `claude-code/` strings and a credential isolation test. A second review (of the retrieval skip) asked that a failed key lookup stop being read as "no key" and that the owner or GM be told when memory search is off. The builder did all four in round 2, then in round 3 fixed a consequence it found itself (a thrown key lookup marking a saved chapter memory failed). Check each against the code. Read only: you append one section to your review note.

## Read first
- `handoffs/2026-11-23-builder-claude-route-2-round2.md` and `handoffs/2026-11-23-builder-claude-route-2-round3.md` (the Manager's decisions: these are the standard)
- The `## Round 2` and `## Round 3` sections of `handoffs/2026-11-23-done-claude-route-2-gateway.md`
- `handoffs/2026-11-23-done-claude-route-4-retrieval-without-key-review.md` (findings 1 and 3)
- `apps/web/src/lib/ai/roles.ts` (lines 185 to 230), `roles.test.ts`, `roles-story-boundary.test.ts`, `gateway.test.ts` (the isolation test), `apps/web/src/lib/ai/api-key.ts` and its test, `apps/web/src/lib/memory/arc-compaction.ts`, `generate.ts`, `memory-worker.ts` and their tests, `apps/web/src/app/stories/[storyId]/deployment-preflight-badge.tsx` and its test, `page.tsx` near line 220

## Questions to answer
1. **Save validation.** Every role and tier value with the reserved prefix is parsed in the refinement; the issue is at the field path; other unverified ids still pass; the raw tier check happens before the trim. Can any save path still store a malformed string (story creation, model-config update, the settings actions, the creation preset, an import)? Does the stricter schema now refuse any config that is already stored and valid, or break reading a story whose stored config holds a malformed string from before (does reading parse with this schema, or only writing)?
2. **Isolation test.** Would it fail if the bridge token were sent to OpenRouter, or the OpenRouter key to the bridge, on the structured path and on the stream path?
3. **Key lookup.** Which two lookups now throw, with what fixed messages; is "no row" still not an error; does any message carry row data or key material? Walk the callers the builder listed: for each, what the user or the queue sees when the lookup throws, and whether anything is left in a state worse than a failed, retryable call. Is the builder's claim true that with round 3 a thrown arc-compaction lookup leaves the saved chapter memory and its queue row succeeded, and that publication is never touched?
4. **Was anything that used to work made to fail?** Before round 2 a transient lookup error fell through to the platform key and the call went ahead. Now it throws. Name the places where that turns a call that would have succeeded into a failed turn or job, and say whether each is retryable without loss (submissions kept, no chapter published twice, no queue row stuck).
5. **Memory notice.** Shown only when the same rule as the turn's skip says retrieval would be skipped; computed on the server; nothing about the key in props or markup; shown only inside the owner or GM gate; a lookup that throws leaves the page working. Does the badge add a database read to every story page load for owners and GMs, and is that acceptable?
6. **Tests.** For each fix name the test that fails if it were removed; name fixes with no such test. Run the changed test files, the full suite and typecheck.

## Scope
- **Do:** read; read-only git; from `apps/web`: the changed test files and the full suite with `npm test -- --configLoader native --pool threads`, `npm run typecheck`; in-memory probes. Append `## Re-review 1` to `handoffs/2026-11-23-done-claude-route-2-gateway-review.md`.
- **Do not:** edit any other file; run database commands, builds, model or network calls, git commands that change anything.

## Return format
The `## Re-review 1` section: the earlier findings with their state; new findings ranked, with file and line and a root cause, each marked fix-now, fix-later or owner-decision; real check output; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
