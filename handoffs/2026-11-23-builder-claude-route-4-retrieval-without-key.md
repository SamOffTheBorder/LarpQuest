# Handoff: Claude subscription route, part 4: a turn must not fail because no embedding provider is configured

**From:** Manager  **To:** Builder  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` task 2.6

## Goal
The owner wants to play using only the Claude subscription. Claude offers no embedding model, and embeddings always go to OpenRouter (`gateway.ts`, `embedText`). Part 2's builder traced what happens with no OpenRouter key: memory retrieval is called while the turn's context is built (`apps/web/src/lib/engine/turns.ts` about lines 1436 to 1446), the request fails, nothing catches it, and the turn is marked failed. So a Claude-only story cannot play a turn. Make retrieval skip cleanly in exactly that case, visibly, and change nothing else.

## Read first
- `openspec/changes/claude-subscription-route/specs/claude-subscription-route/spec.md`, the last requirement ("Turns run without an embedding provider")
- `apps/web/src/lib/engine/turns.ts` (`buildTurnContext` around lines 1400 to 1500, how `retrievedSummaries` is used after), `apps/web/src/lib/memory/retrieval.ts`, `apps/web/src/lib/ai/api-key.ts` (`resolveStoryApiKey`: what it returns when neither the story nor the platform has a key), `apps/web/src/lib/ai/roles.ts` (`resolveModel`, `needsNoOpenRouterKey`), `apps/web/src/lib/ai/gateway.ts` (`embedText`)
- How a turn already reports something to the owner and GM without failing (search `turns.ts` and the consistency report for an existing notice, warning or log channel that reaches the Consistency page or the turn record); `apps/web/src/lib/engine/turns.test.ts` (how context building is tested)
- `CLAUDE.md` constraints 1, 2, 4, 8

## Manager decisions (binding)
1. **The one condition.** Retrieval is skipped when all of these hold: there is query text and the policy asks for retrieved chapters (as today), the story's resolved embedder model is one that needs an OpenRouter key (use `needsNoOpenRouterKey`; do not test for a model name), and `resolveStoryApiKey` yields no key for the story. Then no embedding request is sent and the context is assembled with an empty retrieved list.
2. **Nothing else is softened.** With a key present, retrieval runs as today and any embedding failure fails the turn as today. A network error, a provider error or a budget refusal is never turned into a skip.
3. **Visible, once per turn.** Record the skip where the owner and GM can see it, using a channel that already exists; fixed text: "Memory search of older chapters was skipped: no embedding provider is configured for this story." If no existing channel fits without a migration or a new table, write a server log line with the story and turn ids and say in the done note that a visible notice needs a follow-up: do not add a migration.
4. **No usage row for a call that was never made** (constraint 8 is about calls made).
5. **Post-publication memory generation** already tolerates an embedding failure (`memory/generate.ts`); confirm it in the done note with file and line and leave it unchanged.
6. The decision is made in one small pure helper (inputs: resolved embedder model, whether a key exists) with its own test, called from the turn code.

## Scope
- **Do:** `apps/web/src/lib/engine/turns.ts` (only the retrieval call site), a small helper beside `retrieval.ts` or in it, their tests; tick task 2.6 when the checks pass; the done note.
- **Do not touch:** `gateway.ts`, `roles.ts`, `api-key.ts`, `context.ts`, `gatekeeper.ts`, the settings and creation screens (another builder is editing them now), anything dice, migrations, docs, `package.json`, any `.env*` file. No new dependency.
- Checks from `apps/web`: the changed test files, the full suite (`npm test -- --configLoader native --pool threads`), `npm run typecheck`; from the repository root `npx --no-install openspec validate claude-subscription-route`. No network or model call, no database commands, no build, no dev server, no git branch or commit steps. Other agents' work in progress may make one or two unrelated tests fail (a docs key check in `cf-safety.test.ts`, the bridge test): report them, do not fix them.

## Acceptance checks
- [ ] No key and an OpenRouter embedder: no embedding request, empty retrieved list, generation proceeds, the notice or log line is produced once; shown failing before the change.
- [ ] Key present: identical to before, including a failing embedding call failing the turn.
- [ ] Policy asks for zero retrieved chapters, or no query text: identical to before (no call, no notice).
- [ ] Helper table test.
- [ ] Full suite result, typecheck exit 0, spec valid (paste totals; list any unrelated failures with their message).

## Return format
Write `handoffs/2026-11-23-done-claude-route-4-retrieval-without-key.md` from `~/.agents/templates/done-note.md`.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None.
