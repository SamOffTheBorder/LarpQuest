# Handoff: review "a turn must not fail because no embedding provider is configured"

**From:** Manager  **To:** Reviewer (a different model than the author, Codex Terra)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` task 2.6, review 1

## Goal
A small change in the turn's context building: memory retrieval is skipped when the story's embedder needs an OpenRouter key and none is configured, instead of failing the turn. Decide that the skip happens in exactly that case and no other, and that a turn with a key behaves as before. Read only: you write one review note.

## Read first
- `handoffs/2026-11-23-builder-claude-route-4-retrieval-without-key.md` (six binding decisions) and `handoffs/2026-11-23-done-claude-route-4-retrieval-without-key.md`
- The last requirement of `openspec/changes/claude-subscription-route/specs/claude-subscription-route/spec.md`
- `apps/web/src/lib/memory/retrieval-policy.ts` and its test, `apps/web/src/lib/engine/turns.ts` (the retrieval call site near line 1436; `git diff -- apps/web/src/lib/engine/turns.ts` also contains earlier accepted work: only the retrieval call site belongs to this job), the new cases in `turns.test.ts`, `apps/web/src/lib/memory/retrieval.ts`, `apps/web/src/lib/ai/api-key.ts` (`resolveStoryApiKey`), `apps/web/src/lib/ai/roles.ts` (`needsNoOpenRouterKey`, `resolveModel`), `apps/web/src/lib/memory/generate.ts` lines 85 to 105

## Questions to answer
1. State the exact condition for the skip from the code. Is the key lookup the same one the embedding call itself would use (story key, then platform key, including a story whose stored key cannot be decrypted)? Can a key that exists but is empty or whitespace, or a lookup that throws, be read as "no key" and hide a real configuration error?
2. With a key present: is the call, its arguments, its error propagation and its usage recording identical to before? Does any failure other than "no key" now get skipped?
3. Is the embedder model resolved the same way the embedding call resolves it (same config, same fallback)? What happens for an embedder that needs no OpenRouter key (a local route): is retrieval attempted, and does that path exist at all today?
4. The skip is reported only as a server log line (the builder found no existing owner-visible channel). Is the line emitted once per turn, without prompt or key material? Name the smallest existing place an owner or GM could be shown it in a follow-up (file and line), without a migration.
5. Is anything else in `turns.ts` changed by this job? Does the extra key lookup add a database call to every turn, and is that acceptable where it sits?
6. Tests: name the test that fails if the skip also swallowed a provider error with a key present; if the skip were applied when the policy asks for zero chapters; if the log line were emitted twice. Name any that would not. Run the two changed test files and the full suite.
7. Task 2.6 was ticked although its text includes a docs note that another builder is writing: say whether the tick should stand.

## Scope
- **Do:** read; read-only git; from `apps/web`: `npm test -- --configLoader native --pool threads src/lib/memory/retrieval-policy.test.ts src/lib/engine/turns.test.ts`, the full suite the same way, `npm run typecheck`. Write only the review note.
- **Do not:** edit any project file; run database commands, builds, model or network calls, git commands that change anything. Other agents are editing the settings and creation screens and docs; failures in their files are reported, not judged.

## Return format
Write `handoffs/2026-11-23-done-claude-route-4-retrieval-without-key-review.md`: ranked findings with file and line and a root cause, each marked fix-now, fix-later or owner-decision; real check output; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
