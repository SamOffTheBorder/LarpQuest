# Done note: Claude subscription route, part 2

**By:** Codex, Builder lane  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-builder-claude-route-2-gateway.md`

## Result
Partly done: the model configuration, gateway route, and bridge health report are implemented and focused checks pass; the full suite is failing, so tasks 2.1–2.3 remain unchecked and this work needs independent review.

## What was done
- Added parser, formatter, route lookup, model/effort lists, text-role preset and media-role refusal in `apps/web/src/lib/ai/roles.ts` and tests in `roles.test.ts`. Root cause: Claude subscription strings previously had no reserved route and were treated as ordinary OpenRouter models; media overrides had no specific refusal for them.
- Added bridge environment variables in `apps/web/src/lib/env.ts`; routed structured and streamed calls via the bridge, mapped errors, and refused Claude embedding calls in `apps/web/src/lib/ai/gateway.ts`. No `api-key.ts` change was needed: key resolution already returns an empty string if no key exists, and the local endpoint uses its own bearer token. Added gateway tests and `apps/web/src/lib/ai/__snapshots__/gateway.test.ts.snap` to pin existing requests. Root cause: the gateway previously selected only Ollama or OpenRouter, so subscription strings were sent to OpenRouter.
- Added bridge locality and a short health check in `apps/web/src/lib/ai/deployment-preflight.ts`, displayed by the server-rendered badge, and updated their tests. Root cause: the preflight classified every non-Ollama route as remote and had no bridge reachability check.

### Exports for the next job
All from `apps/web/src/lib/ai/roles.ts`:
- `CLAUDE_CODE_PREFIX: 'claude-code/'`; `CLAUDE_CODE_MODELS` readonly `{ id, label }[]`; `CLAUDE_CODE_EFFORTS` readonly tuple; `ClaudeCodeEffort` union type.
- `isClaudeCodeModel(model: string): boolean`; `parseClaudeCodeModel(value: string): { model: string; effort: ClaudeCodeEffort | undefined }`; `ClaudeCodeModelError extends Error`; `formatClaudeCodeModel(choice: { model: string; effort?: ClaudeCodeEffort | undefined }): string`.
- `claudeSubscriptionModelConfig(choice?: { model: string; effort?: ClaudeCodeEffort }): ModelConfig`.
- `LOCAL_ROUTES` readonly entries with `prefix`, `label`, `strip`; `localRouteFor(model: string)` returns an entry or `undefined`; `needsNoOpenRouterKey(model: string): boolean`.

### Ollama call-site inventory
- `roles.ts`: preset literals, prefix helpers and `contextualizeSystemPrompt` are specific to Ollama; retained. `knownModelModality` keeps its Ollama exclusion and recognizes validated Claude strings. Added the shared route table.
- `gateway.ts`: endpoint lookup and provider labels use the local route table; the credit check uses `needsNoOpenRouterKey`; 429 keeps its Ollama-specific behavior and adds the Claude-specific rate-limit message. Ollama keep-alive remains Ollama-only. Existing comments mentioning Ollama were retained.
- `deployment-preflight.ts`: locality uses `localRouteFor`, with each provider's configured base URL; bridge health checks only roles using Claude.
- `ollama-models.ts` is the Ollama catalog and its `OLLAMA_PREFIX` stays Ollama-specific. `performance-profiles.ts` counts Ollama choices for the fast-free Ollama profile and stays Ollama-specific. `env.ts` and `api-key.ts` matches are explanatory comments; key resolution already permits an empty key.
- `role-model-picker.tsx` uses `isOllamaModel` for a display label and has an Ollama placeholder. It was not changed because the handoff forbids editing settings screens; currently a Claude model falls through to the OpenRouter label. The screen job needs to address this.
- Tests with existing references: `deployment-preflight.test.ts`, `gateway.test.ts`, `roles.test.ts`, `performance-profiles.test.ts`, `research/model-preset.test.ts`, `settings-actions.test.ts`, `engine/premise.test.ts`, and `engine/stories.test.ts`. Existing Ollama-specific cases were retained; route-focused tests added where in scope. The new gateway snapshot also includes the Ollama id.

### Existing embedding behavior without an OpenRouter key
`api-key.ts:177` returns an empty platform key when none is configured; `gateway.ts:681` sends that key as a bearer to OpenRouter embeddings, and a non-OK response becomes `EmbeddingError` (the actual status depends on OpenRouter). In turn context assembly, `memory/retrieval.ts:46` does not catch this error; `engine/turns.ts:772` calls context assembly before narration and `turns.ts:969` marks the turn failed, so a turn requiring retrieval does not complete. If retrieval is disabled or has an empty query, that call is skipped. After publication, `memory/generate.ts:91` catches an embedding failure and returns failed memory; `engine/memory-worker.ts:110` persists that outcome, so a chapter already published is not reversed.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| Pre-change roles tests | fail as expected | 7 failed, 56 passed: missing parser/preset and media refusal; invalid-input assertions were not a meaningful red test because the error class did not yet exist. |
| Pre-change gateway pins and bridge structured test | fail as expected | 84 passed, 1 failed: expected `http://bridge:8791/v1/chat/completions`, received `https://openrouter.ai/api/v1/chat/completions`; two snapshots written before gateway edits, covering structured and stream request URL, method, headers and body for both providers. |
| Pre-change preflight health | fail as expected | 1 failed, 8 passed: `checkClaudeBridgeHealth is not a function`. An initial run first failed because the test omitted `vi`; that import was fixed before this red run. |
| Changed tests | pass | 4 files passed, 164 tests passed (`npx vitest run ... --configLoader native --pool threads`). |
| Full suite | fail | Exit 1: 2 test files failed, 167 passed; 2 tests failed, 2155 passed (2157 total). `cf-safety.test.ts:96`: missing docs keys `CLAUDE_BRIDGE_URL`, `CLAUDE_BRIDGE_TOKEN`. Concurrent bridge builder's `claude-bridge.test.ts:119` concurrency-order test: expected `model0`, received `model1`. Earlier full run before that test appeared had 1 failed / 167 passed files and 1 failed / 2149 passed tests after later test additions. |
| `npm run typecheck` | pass | Exit 0, `tsc --noEmit`. An intermediate run failed on types in the new tests and parser; corrected before the final pass. |
| `npx --no-install openspec validate claude-subscription-route` | pass | Exit 0: `Change 'claude-subscription-route' is valid`. |

## Failed or skipped
- Full suite is not green. The Cloudflare documentation file is expressly outside this handoff; no docs change was made. The bridge concurrency test belongs to the other builder's scope; I did not edit it. Neither issue has been independently diagnosed beyond the failure output above.
- Did not tick OpenSpec tasks 2.1–2.3 because the handoff says to tick them when checks pass.
- Not every new behavior test was demonstrated failing before implementation: the additional streaming, error mapping and malformed-input tests were added after the initial red tests. Badge health rendering is covered indirectly by the health helper and existing badge test, not by a dedicated rendered healthy/down badge test.
- No network/model calls, database commands, build, dev server, branch or commit steps were performed, as instructed. No independent review has been performed by this author.

## Questions for the owner
- None. Manager action is needed to assign the out-of-scope documentation update and investigate the bridge test failure before claiming the full suite is green.

## Review
**Reviewer:** pending, a different agent than the author.

## Next
Manager: assign the Cloudflare environment-variable documentation change and bridge concurrency failure to the appropriate owners, complete the settings label/preset work, rerun the suite, then request independent review. Preserve the current uncommitted work from concurrent jobs.

## Round 2

Result: the four requested changes/tests are in place; focused checks, the final full-suite run, and typecheck pass. Independent review remains pending. No tasks were ticked.

1. **Save validation.** Root cause: `modelConfigSchema` classified malformed Claude IDs as unverified and accepted them; tier string trimming could also erase invalid trailing whitespace before the parser saw it. `apps/web/src/lib/ai/roles.ts:190` validates reserved raw tier strings before the existing trim, and `:218` parses reserved role and tier values in the existing refinement, placing parser-message issues at the field path. Other model IDs retain the existing tier trim and acceptance behavior. Tests: `roles.test.ts` / `rejects malformed reserved role and tier values at their field paths` checks every role and tier, malformed direct/tier examples, valid IDs, unverified IDs, and whitespace; `roles-story-boundary.test.ts` / `rejects malformed Claude values at creation and model update schemas` exercises `createStoryInputSchema` and `modelConfigSchema`, which `stories.ts:249` already parses in `updateStoryModelConfig`; no `stories.ts` edit was needed. Before the fix, the role and creation-boundary tests failed with `AssertionError: expected true to be false`; the raw-tier whitespace test separately failed with the same assertion before its fix. They pass now.

2. **Credential isolation.** Root cause: existing compatibility tests did not supply both the OpenRouter and bridge credentials simultaneously, leaving route separation without a persistent regression test. `apps/web/src/lib/ai/gateway.test.ts` / `isolates all route credentials for structured and streamed calls` invokes each of OpenRouter, Ollama and Claude using a single fixture with distinct invented nonempty credentials and asserts all six Authorization headers. This test passed before any implementation change, because the reviewed gateway already routes credentials correctly; there was no genuine pre-fix failing line to report. No gateway implementation was changed. The request that each item show a failing pre-fix test is therefore not met for this test-only coverage finding.

3. **Failed key lookup.** Root cause: `resolveStoryApiKey` discarded both initial query errors and could confuse a failed lookup with a confirmed missing key. `apps/web/src/lib/ai/api-key.ts:141` captures both error results and `:152` throws fixed owner/GM lookup messages without database details. `api-key.test.ts` / `throws a fixed error when stories lookup fails` and `... story_members lookup fails` use no platform key and a stored owner key. Before the fix the story case failed with `promise resolved "{ key: '', source: 'platform' }" instead of rejecting`, and the GM case with `promise resolved "{ key: 'owner-secret', source: 'owner' }" instead of rejecting`; both pass now, along with the existing key precedence tests.

   Caller report, based on source inspection: turn retrieval and generation propagate errors into the turn failure path (`turns.ts:772`, `:969`, `:1441`); moderation clears/marks its claim and returns a retry instruction (`turns.ts:675`–`:692`); extraction and chapter-memory workers mark their respective jobs failed (`extraction-worker.ts:70`, `memory-worker.ts:61`). Validator, gatekeeper, beat check, baseline, retrieval, world advisor and world authoring propagate or wrap failures; entity and schema actions return error states; chapter revision wraps the error. A notable worse-than-an-arc-only failure exists in `memory/arc-compaction.ts:72`: its key lookup occurs before its error-to-outcome catches. When it throws after chapter memory was already saved, `memory-worker.ts:155` propagates to the outer catch at `:61`, which marks the chapter memory and queue failed despite the successful persisted summary and embedding, contrary to the comment at `:162`. Chapter-memory generation likewise performs its lookup before its local outcome catches (`memory/generate.ts:61`), but the worker's outer catch marks the job failed and leaves publication intact. No caller was edited, and no database behavior was executed.

4. **Owner/GM memory notice.** Root cause: the existing preflight disclosed the embedding provider but had no owner-visible missing-key notice. `deployment-preflight-badge.tsx:20` resolves the story key server-side, calls `shouldSkipRetrieval` with the resolved embedder and key presence, catches lookup failures without an extra notice, and renders the requested sentence. `page.tsx:220` passes the story ID within the existing owner/GM gate; no key is sent as a component prop or rendered. `deployment-preflight-badge.test.ts` / `shows missing-key memory notice only for a remote embedder with no key` checks missing key, present key, local route and thrown lookup, including that the invented key is absent from markup. Before the fix it failed with `expected '<div ...' to contain 'Memory search is off for this story: ...'`; it passes now.

### Round 2 checks

| Check | Result | Output |
|---|---|---|
| Initial five focused files, before fixes | expected fail | `Test Files 4 failed | 1 passed (5)`; `Tests 5 failed | 163 passed (168)`. Failures are detailed per item above; the credential isolation test passed before changes. |
| Final focused files (`roles.test.ts`, `roles-story-boundary.test.ts`, `api-key.test.ts`, `gateway.test.ts`, `deployment-preflight-badge.test.ts`) | pass, exit 0 | `Test Files 5 passed (5)`; `Tests 168 passed (168)`. |
| Full suite, first run | fail, exit 1 | `Test Files 1 failed | 171 passed (172)`; `Tests 1 failed | 2211 passed (2212)`. Concurrent bridge test `claude-bridge.test.ts:164`, `settles and cleans up even if a child never closes`: `AssertionError: expected "vi.fn()" to be called at least once` for `treeKill`. Outside scope; no bridge edits. |
| Full suite, rerun | pass, exit 0 | `Test Files 172 passed (172)`; `Tests 2213 passed (2213)`. Test count changed while other work was concurrent; the earlier failure remains reported and this pass does not establish why it failed. |
| `npm run typecheck` | pass, exit 0 | `> tsc --noEmit`, no diagnostics. A simultaneous invocation initially returned a running session without an observed exit; the separate final run exited 0. |

No real network/model/database calls, build, dev server, or git steps were run. No owner question; Manager should route the arc-compaction failure behavior and the intermittent/concurrent bridge-test failure for separate investigation. Review by a different agent is pending.

## Round 3

Result: done; key-lookup failures now return the existing failed outcomes in both memory functions, and a failed arc lookup does not mark successfully saved chapter memory or its queue row failed. No task ticks or other callers were changed; independent review is pending.

Root cause: both functions resolved the story key before entering their existing `try`/failure-outcome handling, so a lookup error escaped to the worker's catch. Moved each lookup into its existing summarizer `try`: `apps/web/src/lib/memory/generate.ts:60` and `apps/web/src/lib/memory/arc-compaction.ts:71`. No worker catch was added. No model call or usage row is generated when lookup fails before submission.

Tests: `memory-worker.test.ts:227` / `keeps chapter memory and queue complete when arc key lookup fails` saves chapter memory, throws on the second lookup, and asserts completed chapter memory and queue, preserved publication, `arcCompacted: false`, and no arc insertion. `arc-compaction.test.ts:118` / `returns a failed arc outcome without inserting when the key lookup throws` checks the actual failed arc outcome. `generate.test.ts:98` / `returns a failed outcome when the key lookup throws` verifies the failed chapter-memory outcome and no usage call.

| Check | Result | Output |
|---|---|---|
| Three changed test files before the fix | expected fail, exit 1 | `Test Files 3 failed (3)`; `Tests 3 failed | 18 passed (21)`. Worker regression: `Error: key lookup failed`, stack at `generateArcSummary src/lib/memory/arc-compaction.ts:72:20` and `runOneMemoryJob`. Both direct outcome tests: `AssertionError: promise rejected "Error: key lookup failed" instead of resolving`. |
| Three changed test files after the fix | pass, exit 0 | `Test Files 3 passed (3)`; `Tests 21 passed (21)`. |
| `npm test -- --configLoader native --pool threads` | pass, exit 0 | `Test Files 173 passed (173)`; `Tests 2237 passed (2237)`. |
| `npm run typecheck` | pass, exit 0 | `> tsc --noEmit`, no diagnostics. |

No network, model, database, build, or git steps were performed. No owner questions.
