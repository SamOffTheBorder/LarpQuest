# Handoff: review the Claude subscription route in the web app (model strings, gateway, preflight)

**From:** Manager  **To:** Reviewer (a different model than the author, Codex Terra)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` tasks 2.1 to 2.3, review 1

## Goal
The gateway carries every model call of every story. This job added a third route (a local bridge to the owner's Claude subscription) at its routing point. Decide that OpenRouter and Ollama calls are exactly what they were, that the new route does what the design says, and that the new model string cannot be used to reach anything it should not. Read only: you write one review note and leave every other file as you found it.

## Read first
- `openspec/changes/claude-subscription-route/design.md` (D1, D2, D4, D5, D6) and `specs/claude-subscription-route/spec.md`
- `handoffs/2026-11-23-builder-claude-route-2-gateway.md` and `handoffs/2026-11-23-done-claude-route-2-gateway.md`
- `apps/web/src/lib/ai/roles.ts`, `roles.test.ts`, `gateway.ts`, `gateway.test.ts`, the new `apps/web/src/lib/ai/__snapshots__/gateway.test.ts.snap`, `apps/web/src/lib/env.ts`, `api-key.ts`, `deployment-preflight.ts` and its test, `apps/web/src/app/stories/[storyId]/deployment-preflight-badge.tsx`; `git diff` of each (HEAD predates earlier accepted work on `gateway.ts` and `roles.ts`: the brief's decisions say what this job was allowed to change)
- Every use of `isOllamaModel`, `localRouteFor`, `needsNoOpenRouterKey`, `isClaudeCodeModel` under `apps/web/src`
- `CLAUDE.md` constraints 1, 6, 7, 8

## What the Manager already ran for real (12:37 AM)
With the bridge running, the real gateway made a structured Gatekeeper call (first answer failed schema validation, the single retry succeeded: 7.9 seconds in all) and a streamed narration (4.3 seconds, 55 chunks) on `claude-code/haiku@low`; three usage rows were recorded with that model string, zero cost, the failed first attempt marked not succeeded.

## Questions to answer
1. **Other routes unchanged.** The builder pinned request URL, method, headers and body for one structured call and one stream on OpenRouter and on Ollama "before the gateway edits". Check the snapshot was taken from the old behaviour and not regenerated after (read the done note's order of work; compare the snapshot with what the old code would send, by reading). Then read the diff: any change to error mapping, retries, timeouts, fallbacks, usage recording or the embedding call for OpenRouter and Ollama models?
2. **Parser.** State the grammar from the code. Table: `claude-code/sonnet`, `claude-code/opus@high`, a full id with dots and brackets, `claude-code/`, `claude-code/@high`, `claude-code/sonnet@`, `claude-code/sonnet@turbo`, `claude-code/a@b@c`, leading dash (`claude-code/--tools`), spaces, quotes, `&`, `|`, `%`, unicode look-alikes, 65 characters, upper-case effort, a trailing newline. Each: accepted as what, or the typed error? Is a value starting with `-` rejected (the bridge passes the model as a program argument)? Does `formatClaudeCodeModel` round-trip, and can it be made to emit an invalid string?
3. **Where validation happens.** Before any request; also when a `model_config` is saved (schema refinement) so a bad string cannot be stored; refusal for `embedder`, `illustrator`, `videographer`: where, and can it be bypassed through a tier setting, a preset merge, story creation or an import?
4. **Routing table.** One table; `resolveEndpoint` uses it; the Claude entry's base URL, token and wire model per design D4. Is the bridge token ever sent to OpenRouter or Ollama, or the OpenRouter key ever sent to the bridge? Can a story-supplied value influence the bridge URL (it must come only from the server environment)? A hosted deployment with the default URL: what happens to a story holding a `claude-code/` string (a request to the server's own loopback: say whether that is a risk on the hosting platform and what error the user sees)?
5. **Errors.** 429, connection refused, timeout, 401 from the bridge (wrong token), 400, 502: which error class and message for each, which are retryable, and is any provider fallback attempted for this route (it must not silently switch to a paid model: check `usedFallbackModel` and any fallback logic near the rate-limit and model-unavailable handling)?
6. **Keys and budget.** A story with only subscription roles and no OpenRouter key: every text call path works (`resolveStoryApiKey` callers); budget guard and spend caps behave as for any zero-cost call; the story's own stored OpenRouter key, if any, is not sent to the bridge.
7. **Usage rows.** One per attempt after submission, model string in full, zero cost, tokens from the bridge; a failed attempt recorded as failed.
8. **Preset.** `claudeSubscriptionModelConfig`: every configurable text role and `premise`; tiers taken from `MODEL_TIER_ROLES`; media roles and embedder absent; passes the schema; a test fails when a new configurable text role is added without being covered.
9. **Preflight.** Health call only when a role uses the route; short timeout; no model call; the token is not exposed to the browser in the badge's props or markup; unavailable message is the fixed text.
10. **Constraint 1 and literals.** No model name outside the two lists; no branch on genre or universe.
11. **Tests.** Name the test that fails if: a malformed string were sent; the token were sent to OpenRouter; a 429 were treated as a credit error; the embedder accepted the route; the preset missed a role. Name any that would not. Run the changed test files and the full suite (one unrelated failure is known: `cf-safety.test.ts` expects the two new variables in a docs page another builder is editing).

## Scope
- **Do:** read; read-only git; from `apps/web`: the changed test files and the full suite with `npm test -- --configLoader native --pool threads`, `npm run typecheck`. Throwaway probe scripts outside the repository are fine. Write only the review note.
- **Do not:** edit any project file (no snapshot update flag); run database commands, builds, model or network calls, git commands that change anything. Other agents are editing the settings screens, docs and `turns.ts`.

## Return format
Write `handoffs/2026-11-23-done-claude-route-2-gateway-review.md`: the parser table; ranked findings with file and line and a root cause, each marked fix-now, fix-later or owner-decision; real check output; what was run versus read; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
