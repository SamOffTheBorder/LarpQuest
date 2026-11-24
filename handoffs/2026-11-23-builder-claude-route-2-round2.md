# Handoff: Claude subscription route, gateway side, round 2 (two reviews' findings)

**From:** Manager  **To:** Builder (the same Codex session that built part 2)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` tasks 2.1 to 2.3 and 2.6, round 2

## Goal
Two independent reviews returned CHANGES NEEDED. Fix the four items below, each with a test that fails first. Nothing else changes.

## Read first
- `handoffs/2026-11-23-done-claude-route-2-gateway-review.md` (findings 1 and 2)
- `handoffs/2026-11-23-done-claude-route-4-retrieval-without-key-review.md` (findings 1 and 3)
- `apps/web/src/lib/ai/roles.ts` (schema refinement near line 209), `roles.test.ts`, `gateway.test.ts`, `apps/web/src/lib/ai/api-key.ts` and its test, `apps/web/src/lib/memory/retrieval-policy.ts`, `apps/web/src/app/stories/[storyId]/deployment-preflight-badge.tsx` and its test, `apps/web/src/app/stories/[storyId]/page.tsx` lines 95 to 105 and 215 to 225

## Manager decisions (binding)
1. **A malformed Claude string cannot be saved.** In the existing `modelConfigSchema` refinement: every role value and every tier value that starts with the reserved prefix must pass `parseClaudeCodeModel`; a failure adds a Zod issue at that field's path with the parser's message. Other unverified model ids stay allowed. Tests: `{ narrator: 'claude-code/' }` and `{ tiers: { writer: 'claude-code/sonnet@turbo' } }` are refused; a valid one is accepted; a story creation input and a model-config update carrying a bad value are refused at their own boundary (`createStoryInputSchema` and the update path in `stories.ts`: test through the schema or function they use, do not edit `stories.ts` unless the schema is not applied there, and say so).
2. **Credential isolation test.** One fixture with three distinct non-empty values (OpenRouter key, Ollama, bridge token) and one call per route, structured and streamed, asserting each `Authorization` header. Invented values only.
3. **A failed key lookup is an error, not "no key".** In `resolveStoryApiKey` (`api-key.ts` near lines 141 to 150): when either initial query returns an error object, throw an `Error` with a fixed message naming the lookup that failed (no key material, no row data). "No row" stays what it is today. Tests: owner has a stored key, the story lookup returns an error, no platform key: the function throws (today it returns an empty key); every existing precedence test still passes. Read the callers listed in the gateway review's answer 6 and report any that would now turn a thrown lookup error into something worse than a failed, retryable call (do not edit them: report).
4. **The owner or GM is told when memory search is off for lack of a key.** In `deployment-preflight-badge.tsx`, beside the existing embedding line: when the story's embedder needs an OpenRouter key and none resolves (the same rule as `shouldSkipRetrieval`, called, not re-implemented), show one plain sentence: "Memory search is off for this story: no OpenRouter key is saved, and the memory search model needs one. Turns still run." Nothing about the key itself reaches the browser. The badge is already shown only to the owner and GMs. A lookup that throws shows nothing extra and does not break the page. Tests for shown, not shown with a key, not shown for a local embedder route.

## Scope
- **Do:** the files named in "Read first" and their tests; a `## Round 2` section appended to `handoffs/2026-11-23-done-claude-route-2-gateway.md`.
- **Do not touch:** `gateway.ts` (tests only), `turns.ts`, `apps/web/scripts/`, `storyforge-local.bat`, `apps/web/src/app/stories/new/`, `apps/web/src/lib/research/`, the settings screen files, docs, migrations, `package.json`, any `.env*` file. Other builders are editing the bridge and the creation tests now. No new dependency. Do not tick tasks.
- Checks from `apps/web`: the changed test files, the full suite (`npm test -- --configLoader native --pool threads`), `npm run typecheck`. Failures in files other agents are editing are reported, not fixed. No network, model, database, build, dev server or git steps.

## Acceptance checks
- [ ] Each of the four items has a test shown failing before its fix (paste the failing line) and passing after.
- [ ] Full suite and typecheck pass (paste totals).

## Return format
The `## Round 2` section: per item, root cause in one line, file and line changed, test names, real check output, the caller report from decision 3, anything not done as decided.

## If blocked
Stop on that item, finish the others, and write the question in the done note.

## Gate
None.
