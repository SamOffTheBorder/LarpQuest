# Done note: Claude route gateway review

**By:** Codex (GPT-6), Reviewer lane, independent of the named Codex Terra author  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-reviewer-claude-route-2-gateway.md`

## Result

Done: review completed; **CHANGES NEEDED** for save-time model-string validation. No implementation files changed. All checks run in this review passed.

## What was done

What this change does: it routes reserved `claude-code/` text models to a server-configured bridge, adds model/effort parsing and a text preset, and reports bridge health. OpenRouter and Ollama keep their transports and credentials.

Read the design, capability spec, builder handoff/done note, scoped source/tests/snapshot and relevant diffs. Traced save/create/import, key resolution, usage, budget and helper callers. Assumed the design's local owner deployment; hosted/multi-user subscription service is explicitly a non-goal.

Only file written: this review note. The handoff's “write only the review note” overrides the done-note template's optional log append and the general claim/task-record workflow. No claims, task checkboxes or other logs were changed.

## Review

**Reviewer:** Codex (GPT-6), different from the handoff's named author, Codex Terra.

### Must fix

1. **Malformed Claude strings can be saved through the shared schema** — **fix-now, P2** (`apps/web/src/lib/ai/roles.ts:209`; persistence callers `apps/web/src/lib/engine/stories.ts:248` and `:301`).
   - **What this is:** `modelConfigSchema` guards story creation and model-config updates. Its refinement rejects Claude media roles but never requires the parser to accept Claude text-role or text-tier values.
   - **Problem/root cause:** `knownModelModality` catches parser errors and returns `unverified`; text tiers permit that result, and text-role overrides have no grammar check. Real in-memory probes returned `true` for both `modelConfigSchema.safeParse({ narrator: 'claude-code/' }).success` and `safeParse({ tiers: { writer: 'claude-code/sonnet@turbo' } }).success`. The accepted config reaches `updateStoryModelConfig` or `createStory` persistence, then later fails generation. The currently edited settings action separately invokes the parser; that protects its submitted fields, but does not repair the common save boundary or story creation.
   - **Smallest fix:** in the existing refinement, parse every reserved-prefix role and tier string and add a Zod issue at its field path on failure. Add schema regression cases for invalid direct roles and text tiers; verify the create/update boundaries reject them. Keep non-Claude unverified IDs allowed.
   - **If skipped:** the handoff's explicit save-validation requirement remains unmet, and an apparently accepted story configuration cannot generate with the affected role. Runtime endpoint validation does prevent a malformed chat request from being sent.

### Should fix

2. **Credential isolation lacks a persistent test with both credentials populated** — **fix-later, P3** (`apps/web/src/lib/ai/gateway.test.ts:51`, `:66`).
   - **What this is:** transport separation is correct in the inspected code and in my mocked probes.
   - **Problem/root cause:** compatibility pins pass only the OpenRouter key; Claude tests pass an empty OpenRouter key. They do not directly catch a future bug that leaks an explicitly populated `claudeBridgeToken` into an OpenRouter request, or selects a populated OpenRouter key for the bridge only when both exist.
   - **Smallest fix:** run all three routes with distinct nonempty keys in the same dependency fixture and assert each Authorization header. Include the stream path if its routing is ever separated.
   - **If skipped:** this security property is checked by review/probe today, but the specific both-credentials regression has no durable test. This is not evidence of a current leak.

## Parser table

Code grammar (`roles.ts:480`): exact case-sensitive prefix `claude-code/`; model `[A-Za-z0-9][A-Za-z0-9._\[\]-]{0,63}` (1–64 ASCII characters); optional single `@` followed by exactly `low|medium|high|xhigh|max`. No trimming. The `match[0] === value` guard rejects the trailing newline that JavaScript's `$` can otherwise tolerate. `isClaudeCodeModel` is only a prefix predicate, not validation.

All rows below were executed against the actual TypeScript module transpiled in memory. `undefined` effort is omitted by JSON serialization in probe output.

| Input | Result |
|---|---|
| `claude-code/sonnet` | `{ model: 'sonnet', effort: undefined }` |
| `claude-code/opus@high` | `{ model: 'opus', effort: 'high' }` |
| `claude-code/model.v1[abc]@max` | `{ model: 'model.v1[abc]', effort: 'max' }` |
| `claude-code/` | `ClaudeCodeModelError` |
| `claude-code/@high` | `ClaudeCodeModelError` |
| `claude-code/sonnet@` | `ClaudeCodeModelError` |
| `claude-code/sonnet@turbo` | `ClaudeCodeModelError` |
| `claude-code/a@b@c` | `ClaudeCodeModelError` |
| `claude-code/--tools` | `ClaudeCodeModelError`; leading dash cannot become an option |
| `claude-code/a b` | `ClaudeCodeModelError` |
| `claude-code/a"b` (and single quote by grammar) | `ClaudeCodeModelError` |
| `claude-code/a&b` | `ClaudeCodeModelError` |
| `claude-code/a\|b` | `ClaudeCodeModelError` |
| `claude-code/a%b` | `ClaudeCodeModelError` |
| `claude-code/sоnnet` (Cyrillic o) | `ClaudeCodeModelError` |
| Prefix + 65 `a` characters | `ClaudeCodeModelError` |
| `claude-code/sonnet@HIGH` | `ClaudeCodeModelError` |
| `claude-code/sonnet` + LF | `ClaudeCodeModelError` |

Every typed parser error has message `Invalid Claude subscription model.` The three valid samples round-tripped through `formatClaudeCodeModel(parseClaudeCodeModel(value))`. The formatter validates its final string before returning, so it cannot return a grammatically invalid string even with an invalid runtime effort/model argument. Its argument type is not a separate runtime component schema: for example a `model` containing a valid effort suffix with no separate effort is interpreted by the final-string parser. That does not escape the allowed wire grammar.

## Answers to the routing and validation questions

1. **Compatibility and snapshot provenance.** Both snapshot entries contain a structured and streamed request. Compared their URL, POST, headers and parsed body to the old code shown by `git diff`: OpenRouter uses its fixed URL/key, schema/reasoning/provider fields; Ollama uses `/v1`, `ollama-local`, stripped ID, unchanged role preamble and keep-alive, without the hosted reasoning/provider fields. They match. The builder explicitly records 84 passes/1 bridge failure and two snapshots written *before gateway edits*. This is consistent with source, but an untracked snapshot and narrative cannot independently prove historical creation order or that it was never regenerated. I did not update snapshots.

   The route-specific diff changes local endpoint lookup, provider labels, Claude-only 404 exclusion, local 402 exemption and Claude 429/connection messages. It leaves other-route wire behavior, schema retry count, timeout handling and no-fallback behavior intact. HEAD also predates unrelated usage normalization, failed-record handling, per-attempt budget admission, and evaluation hooks; these are visible in the diff but documented by the earlier `2026-11-22-builder-image-privacy-group1-round2.md` and `2026-11-22-builder-gateway-usage-on-failure-round2.md` work. They are not attributed to this route job. Existing embedding transport is unchanged apart from the new pre-request Claude refusal.

2. **Validation boundaries/media.** Chat requests validate in `resolveEndpoint` before admission/fetch. Save-time grammar validation is missing as finding 1 explains. Direct Claude `embedder`, `illustrator`, `videographer` entries fail the shared schema; artist-tier Claude strings fail too. `mergeModelPreset` only merges/prunes values and does not itself validate, but validated inputs cannot manufacture a media assignment: text tiers contain text roles and artist is refused. `createStoryInputSchema` parses overrides before merging a trusted preset. Current import CLI creates through `createStory`; campaign import reuses the target story's config and does not import model-config fields from campaign content. Thus no inspected ordinary save/create/import route bypasses the media refusal. A hand-built/stored invalid embedder is additionally refused by `embedText` with `EmbeddingError` before fetch. This review does not certify arbitrary direct database writes.

3. **One route table and credentials.** `LOCAL_ROUTES` defines prefixes/labels/strip operations once. `resolveEndpoint` consumes it and dispatches local endpoint factories by label: Ollama's own URL/token/keep-alive, or bridge URL/token and parser. Claude uses only server `CLAUDE_BRIDGE_URL` (default `http://127.0.0.1:8791`) plus `/v1`; token is server `CLAUDE_BRIDGE_TOKEN` or `claude-bridge-local`; model is prefix-stripped with effort retained. Story values cannot set a hostname, path, port or token. Test dependency overrides are trusted server arguments, not story fields.

   Executed mocked isolation probe with both distinct sentinels present:
   ```text
   custom/model => https://openrouter.ai/api/v1/chat/completions Bearer openrouter-sentinel
   ollama/example => http://localhost:11434/v1/chat/completions Bearer ollama-local
   claude-code/sonnet => http://127.0.0.1:8791/v1/chat/completions Bearer bridge-sentinel
   ```
   Sentinels above are invented, not environment secrets.

4. **Hosted default/loopback.** There is no hosted-deployment gate: a stored Claude text string attempts the hosting server's loopback endpoint, never the owner's PC. This is a fixed destination, not arbitrary story-controlled SSRF. On an ordinary host an unrelated service at that exact address could receive prompt data; it is consequently not a supported hosted route. Without a bridge, connection rejection is caught and becomes the fixed bridge-start instruction below; timeout becomes the generic timeout message. Preflight reports unavailable. Cloudflare's actual treatment of this loopback fetch was not executed or researched because this handoff prohibits network calls; I cannot certify its underlying runtime rejection or exact timing. The catch mapping is verified with mocked rejection.

5. **Errors and retries.** Mocked structured probes of the actual module yielded the following, each with one physical request, one failed usage entry and `usedFallbackModel: false` for an explicitly configured model. Streaming generic HTTP messages insert ` streaming` after `Claude bridge`.

   | Bridge result | Error class and message | Automatic retry/fallback |
   |---|---|---|
   | 429 | `ProviderRateLimitError`: `Claude subscription limit reached. Try again after it resets, or switch this role to another model in settings.` | Retryable by caller/user; no gateway HTTP retry or fallback |
   | Connection refused/rejected fetch | `Error`: `The Claude bridge is not running. Start StoryForge with storyforge-local.bat, or run node scripts/claude-bridge.mjs in apps/web.` | No automatic retry/fallback |
   | Client `TimeoutError` | `Error`: `AI provider request timed out after 1 seconds.` in the 1,000 ms probe; actual seconds use configured timeout | No automatic retry/fallback |
   | 401 wrong token | `Error`: `Claude bridge request failed (401).` | No automatic retry/fallback |
   | 400 | `Error`: `Claude bridge request failed (400).` | No automatic retry/fallback |
   | 502 | `Error`: `Claude bridge request failed (502).` | No automatic retry/fallback |
   | Bridge 504 timeout | `Error`: `Claude bridge request failed (504).` | No automatic retry/fallback |

   A bridge 402 is generic, never `ProviderCreditError`. A bridge 404 cannot become `ModelUnavailableError` suggesting a hosted replacement. `postChatCompletion` returns the requested model and `usedProviderFallback: false`; there is no replacement provider request. Only schema/JSON-content rejection has the existing one retry, with the error and rejected output appended; it retains the same configured route. Mid-stream interruption keeps the existing partial-output failure handling.

6. **Keys, callers and budget.** `resolveStoryApiKey` already returns an empty platform key if no saved/platform key exists; there is no missing-key exception to weaken. Searched its production callers: moderation, memory generation/arc compaction/retrieval, validator call, beat check, baseline, chapter revision, gatekeeper, extraction worker, turns, world advisor/authoring, entity design and schema actions. They pass the resolved key to the gateway; local chat endpoint resolution ignores it. User/platform resolution also permits empty keys for calls before a story exists. Budget admission remains mandatory even for zero cost: a reached cap, including cap zero, blocks these calls as it does any existing zero-cost call. Successful or failed bridge usage with no cost does not increase recorded spend.

   This does not make embedding a subscription feature. Concurrent `turns.ts:1441` work now checks `shouldSkipRetrieval` for missing embedding credentials, separate from this gateway review. `memory/generate.ts` still treats post-publication embedding failure as failed memory rather than reversing publication. No end-to-end turn or database behavior was executed here.

7. **Usage and preset.** Structured success, HTTP failure, transport failure, output-validation failure and streaming use the existing recorders after submission. Invalid strings fail before submission and create no attempt record. Model is retained in full, bridge-reported token fields are normalized, absent cost becomes zero, and schema rejection records failed before retry. A probe using token counts 3/4 recorded exactly those values with zero cost. The route does not forcibly overwrite a malicious reported cost; zero relies on the bridge contract, which omits cost. Durable database insertion is not proven by unit tests; the existing recorder can log/swallow insertion failures.

   `claudeSubscriptionModelConfig` sets `premise` and every configurable text role, derives cheap/default choices from judge/bookkeeper tier membership, and leaves embedder/media absent. Both default and explicit-choice configurations pass the schema. `selects default models by tier and applies an explicit choice to every text role` compares the text-role set with the tier lists, so adding a configurable role without tier coverage fails. `covers every text role and excludes other roles` fails if the preset omits a configurable role.

8. **Preflight, literals and callers.** `checkClaudeBridgeHealth` runs only if premise/configurable text resolves to a reserved Claude prefix, uses GET `/health` and a 2,000 ms abort signal, and makes no model call. It validates the health shape and returns only availability/version or the fixed launcher instruction. The async badge is a server component; token is not in report, returned health result, props or markup. Existing Ollama preflight classifies locality without an Ollama health request. Model/effort picker lists each have one definition; preset defaults contain the specifically authorized sonnet/haiku choice literals in `roles.ts`, not call-site model strings. No new genre/universe/media-type conditional was found in gateway engine logic.

   Helper inventory: `roles.ts` uses Claude predicates for schema/modality and retains Ollama-only prompt contextualization; gateway uses route lookup for endpoint/provider label and no-key classification for credits, with provider-specific rate-limit/embedding handling; preflight uses lookup for locality and Claude predicate for health; concurrent settings action uses the Claude parser; concurrent retrieval policy uses `needsNoOpenRouterKey`. Picker's existing `isOllamaModel` label and performance profile's Ollama count remain Ollama-specific and belong to the other screen job. Test references exercise the corresponding behaviors; the full suite includes them.

## Checks

| Check | Result | Real output/evidence |
|---|---|---|
| Focused tests, from `apps/web`: `npm test -- --configLoader native --pool threads src/lib/ai/roles.test.ts src/lib/ai/gateway.test.ts src/lib/ai/deployment-preflight.test.ts 'src/app/stories/[storyId]/deployment-preflight-badge.test.ts' src/lib/env.test.ts` | PASS, exit 0 | `Test Files 5 passed (5)`; `Tests 175 passed (175)`; duration `3.03s` |
| Full suite: `npm test -- --configLoader native --pool threads` | PASS, exit 0 | `Test Files 170 passed (170)`; `Tests 2166 passed (2166)`; duration `5.62s`; start `00:39:12` |
| `npm run typecheck` | PASS, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics |
| In-memory actual-module parser/schema probe | PASS execution; validation defect reproduced | All parser rows above; malformed narrator and writer tier returned schema success `true`; media/artist entries returned `false`; `roundTrip=true`; invalid formatter raised `ClaudeCodeModelError` |
| In-memory actual-module gateway probes with mocked fetch/usage/environment | PASS | Error table, isolation output and 3/4-token usage above; no real network request |
| Compatibility snapshot reading/current execution | PASS with provenance limit | Both pins green; old source agrees; historical execution order only documented by builder, not independently reproducible |

### Which tests catch the requested regressions

- Malformed string sent: `Claude subscription route > rejects malformed models and embedding without sending a request`; parser table `rejects %s`. These do **not** check save-time rejection (finding 1).
- Bridge token sent to OpenRouter: compatibility `pins structured and stream requests for custom/model` detects a changed header in its fixture, but does **not** provide a bridge token alongside the OpenRouter key (finding 2). My separate isolation probe covers that case today.
- 429 treated as credit: `Claude subscription route > records failure and maps 429` fails on a credit-message substitution; it asserts the subscription message, not `instanceof ProviderRateLimitError`. My probe confirms the class. No route-specific persistent 401/400/502/504/timeout matrix test exists.
- Embedder accepts route: `rejects the route for embedder` in roles tests and `rejects malformed models and embedding without sending a request` in gateway tests.
- Preset misses role: `covers every text role and excludes other roles`, plus `selects default models by tier and applies an explicit choice to every text role`.
- Preflight: `checks bridge health only when a text role uses it` checks healthy, failed fetch and not-used. Badge test mocks health to undefined, so it does not verify rendered healthy/down text, timeout or token non-disclosure with a populated token. Those properties were checked by reading, not that rendering test.

## Failed or skipped

- No failing test/typecheck in this review; the previously known docs and bridge-concurrency failures did not reproduce in the current concurrent tree.
- One exploratory `rg` with a Windows wildcard path reported `The filename, directory name, or volume label syntax is incorrect. (os error 123)`; reran successfully by passing the import directory and `-g '*.ts'`. Git emitted LF-to-CRLF warnings on read-only diff commands; no git mutation was performed.
- No database commands, build, dev server, real model/network calls, paid generation, snapshot update, implementation edits or live writes. Manager's reported real bridge experiment was read as supplied evidence, not rerun.
- No Graphify index exists; creating one would violate the write-only-note scope. No graph generated. Hosted runtime behavior and historical snapshot timestamps are unverified as detailed above.
- Concurrent screen/docs/turn changes were left intact; this review is of the tree observed during the check, not a frozen commit.

## Questions for the owner

None. The Manager can dispatch the shared-schema fix without a design decision; no gate was cleared.

## Next

Manager: hand finding 1 to a different Builder with role/tier schema regression tests, then return the patch for independent review. Add the credential-isolation regression when doing that bounded test pass. Keep tasks 2.1–2.3 subject to Manager acceptance despite the now-green suite.

**Verdict: CHANGES NEEDED.**

## Re-review 1

**By:** Codex (GPT-6), Reviewer  **Date:** 2026-11-23  **Brief:** `handoffs/2026-11-23-reviewer-claude-route-2-rereview.md`

**Result:** Done. The round 2 and round 3 changes satisfy the binding decisions. Both findings from the original gateway review are resolved. The approval below applies to these scoped fixes; it does not certify automatic recovery of failed background jobs.

### Earlier findings and requested fixes

| Item | State | Evidence |
|---|---|---|
| Original finding 1: malformed reserved strings pass save schema | Resolved | `roles.ts:190` checks raw tier values before trim; shared refinement parses reserved role/tier strings and issues field-path errors. Role/tier and creation-boundary regressions pass. |
| Original finding 2: no both-credentials isolation test | Resolved | `gateway.test.ts:52`, `isolates all route credentials for structured and streamed calls`, supplies nonempty distinct OpenRouter/bridge tokens and the distinct Ollama placeholder; checks all six headers. |
| Retrieval review finding 1: initial lookup errors become apparent missing key | Resolved | `api-key.ts:141` captures both result errors and `:152` rejects them with fixed messages. Parameterized tests cover both queries with an owner key and no platform key. |
| Retrieval review finding 3: no owner/GM memory-search notice | Resolved for the agreed current-capability notice | Badge uses the shared retrieval policy on the server, inside the owner/GM page gate, and suppresses the extra notice on lookup failure. It does not claim a durable historical record for a particular turn. |
| Round 3: arc lookup failure invalidates saved chapter memory | Resolved | Both lookups moved inside their existing outcome catches. Worker regression observes persisted chapter summary/embedding and complete queue after second lookup throws. |

### New findings

1. **P2, fix-later — failed extraction/memory jobs have no automatic reclaim path in the inspected code.** `apps/web/src/lib/engine/memory-worker.ts:56`, `apps/web/src/lib/engine/extraction-worker.ts:78`, `supabase/migrations/20260819000001_chapter_memory.sql:75`, `supabase/migrations/20260812000005_extraction_queue.sql:56`.

   Root cause: workers write status `failed`, but the claim functions select only `queued` or stale `claimed`. Searching production queue references found no application requeue action. A transient story/GM lookup failure can now put a job that previously might have continued with a platform key into this existing terminal failure state. The row and chapter remain available for an explicit recovery operation, and publication is preserved, but simply running the worker again will not retry that row. Arc compaction failure similarly produces no separate arc retry job.

   This is a pre-existing recovery gap shared by other provider failures, not a defect in the requested error-to-outcome moves. Do not describe these rows as automatically retried or stale-claim recoverable once marked failed. Manager should track an explicit retry/requeue mechanism and its retry test separately; no migration or worker change is authorized by this review. No new fix-now finding in rounds 2/3.

### Answers to the brief

**1. Save boundaries and existing stories.** Every reserved role value and every tier value is parsed in the shared refinement. Tier values additionally pass the raw-value parser before `.trim()`, so trailing whitespace/newlines cannot disappear before validation. Zod issues identify `[role]` or `['tiers', tier]` and use `Invalid Claude subscription model.` Other unverified IDs still pass; nonreserved tiers retain the previous trim behavior. Existing media/artist refusals remain in place.

`createStoryInputSchema` uses `modelConfigSchema`, `updateStoryModelConfig` parses at `stories.ts:249`, and settings actions validate before that same update function. Creation subscription choices use `subscriptionChoiceSchema`/`resolveCreationPreset` and the validating formatter; their trusted preset values are valid. Import creates through `createStory` or reuses an existing story, rather than importing model-config strings from campaign files. No inspected application save path persists a malformed reserved value. Direct database writes are outside this claim. Settings may intentionally trim a submitted string before validation; what they persist is the resulting valid string, not a malformed value.

Valid stored configurations keep their acceptance. Reserved strings that never matched the agreed grammar are now rejected on a write, as intended. `stories.ts:119` casts `row.model_config` when reading; it does not parse it through the stricter schema. Reading an old malformed config therefore still works. The earlier gateway runtime parser still refuses generation with that invalid role, and a write retaining the invalid field is rejected until repaired. No automatic rewrite or data removal occurs.

**2. Isolation test.** Yes, swapping a bridge token into an OpenRouter Authorization header or an OpenRouter key into the bridge header fails this test on either structured or streamed calls. Each route makes the two calls using the same populated dependency fixture, and the last two captured headers are checked against that route's expected credential. The Ollama token is its existing fixed `ollama-local` placeholder, not a new configurable credential. This test correctly passed before round 2 implementation changes: it adds coverage for already-correct code, so claiming a failing pre-fix implementation test would have been false.

**3–4. Lookup errors, callers and previously successful calls.** The initial `stories` owner query and `story_members` GM query now reject their error results as `Failed to look up story owner.` and `Failed to look up story GM.` respectively. A resolved query with no row remains non-error and proceeds through the existing source precedence. These new messages contain neither underlying DB diagnostics, row values nor credentials. Later `getUserApiKey` failures already threw before these rounds; their behavior is unchanged.

This intentionally changes availability: a transient initial-query error no longer allows a call to proceed using the platform key or whichever user lookup happened to succeed. Even local Claude/Ollama callers still invoke this resolver and can fail on that DB error. That is the Manager's explicit decision to avoid treating unknown billing/retrieval state as confirmed absence. No physical model request or usage entry is created for the failed lookup itself.

| Caller(s) inspected | What happens when the lookup throws; recovery/loss assessment |
|---|---|
| `moderation/moderate.ts` → `completeModeration` in `turns.ts` | Non-structured error propagates; moderation claim is failed/cleared through `fail_turn_moderation`, and user gets `Moderation could not complete; retry this turn.` Submissions stay stored. No publication has happened. |
| Turn retrieval precheck, `memory/retrieval.ts`, narration setup | Error reaches `generateTurn`'s outer catch and `markTurnFailed`. Original submissions and any partial prose remain; `retryTurn` reuses submissions. This failure is before publication and cannot itself publish a duplicate chapter. |
| `gatekeeper.ts` per-action and batch | Lookup errors propagate rather than taking the structured-output degradation/fallback path. Generation fails through the turn catch. Successfully persisted sibling rulings can remain and be reused; original submissions remain. |
| `ai/validator-call.ts` | Only structured-output errors get its special wrapper. Lookup error propagates to failed generation before publication; ordinary failed-turn retry applies. |
| `engine/extraction-worker.ts` | Worker marks extraction queue/chapter extraction status failed and rethrows; lookup happens before extraction/diff application. Published prose and submissions are untouched. Row is retained, but automatic retry is absent as finding 1 explains. |
| `memory/generate.ts` → `memory-worker.ts` | Lookup is now inside the summary try; returns `{ status: 'failed', error }`. Worker persists failed memory status and failed queue status normally, with no uncaught lookup failure. Chapter publication is untouched. Explicit requeue is still needed for retry. |
| `memory/arc-compaction.ts` → `memory-worker.ts` | Lookup returns failed arc outcome. Worker preserves already-saved chapter memory and completes its queue; returns `arcCompacted: false`. No arc row is inserted. Direct outcome test and worker regression both pass. There is no automatic arc retry job. |
| `engine/beat-check.ts` | Propagates to the isolated post-publication catch in `generateTurn`, which logs beat-check failure and keeps the chapter published. No beats have been armed by this invocation before its model call. Can be invoked again, but this path does not schedule an automatic retry. |
| `engine/baseline.ts` | Propagates to the user-triggered baseline operation before a generated baseline result is saved. The user can request it again; no chapter publication/turn queue mutation is introduced. |
| `engine/chapter-revision.ts` | Wrapped as `NarratorRevisionError` before the revision is produced. User can retry; existing published chapter is not replaced by this failed operation. |
| `engine/world-advisor.ts` | Non-structured error propagates before an answered request is inserted. Request can be submitted again; no successful model answer or accepted world edit is lost. |
| `engine/world-authoring.ts` | Lookup in arc-plan drafting propagates; no generated plan is applied by that failed call. User can retry drafting. |
| Entity-design and world-schema server actions | Existing catches return error form states before a generated design/proposal can be applied. User can retry; the key failure does not write a partial generated entity/schema. |
| Deployment preflight badge | Its own catch hides the extra missing-key notice and returns markup. An unconfirmed key lookup is not described as absent; page rendering continues. |

These are source traces plus the listed regression tests, not live database failure experiments. No new queue stays `claimed` because of these handled lookup failures when the subsequent bookkeeping writes succeed. Existing bookkeeping DB failures can still prevent the failure status from saving; stale-claim recovery applies to that different case. I cannot claim every background failure is automatically retryable without loss: see the recovery finding and the post-publication beat/arc limitations above.

**5. Notice and page cost.** The badge invokes `shouldSkipRetrieval(embedder.model, Boolean(key))`, the same shared missing-key/local-route rule used by the turn guard. It is a capability notice; it does not additionally test the current turn's nonempty-query/retrieval-count gate or assert that a particular turn skipped. That matches the binding decision's wording. A saved user key or platform key suppresses it; a local embedder route suppresses it; a thrown lookup suppresses it. The rule does not add local embedding support.

Key resolution occurs inside the async server component, and the only added prop is `storyId`. Neither the resolved key nor its source/fingerprint is included in props or markup. The page renders the badge only in `{isGM && ...}`; `isGM` is owner or GM from the story membership. Rendering tests include an invented secret sentinel and assert it is absent, and prove lookup failure does not reject rendering.

Yes, each owner/GM page render with an embedder in the report adds a resolver invocation: two initial DB reads in parallel and up to two additional stored-key reads/decryptions, even for a local embedder (the local rule is checked after resolution). Players/viewers do not incur the badge lookup. At this design's small local-owner load this is acceptable for an accurate current-capability notice. It is extra DB work, not “one read”; no latency/load benchmark was run. A future short-circuit for local models would be an optimization, not required for correctness.

**6. Regression tests and limits.**

- Shared schema: `rejects malformed reserved role and tier values at their field paths` covers every role/tier, valid/unverified IDs, and raw writer trailing whitespace. `rejects malformed Claude values at creation and model update schemas` covers the exported creation schema and the actual schema used by update. It does not call the update persistence function; continued use of that schema in `stories.ts` was checked by reading.
- Credential separation: `isolates all route credentials for structured and streamed calls` catches either token swap on both transports. Existing snapshot pins also remain green.
- Initial query errors: parameterized `throws a fixed error when %s lookup fails` covers `stories` and `story_members`; existing GM/owner/platform/no-GM precedence tests remain green. No dedicated test asserts all possible no-row combinations, but no error is added for null data.
- Memory notice: `shows missing-key memory notice only for a remote embedder with no key` covers shown/with-key/local-route/lookup-throws and absence of the sentinel key from markup. Page's owner/GM gate and its new `storyId` wiring are read-verified, not covered by that component test.
- Round 3 arc handling: `returns a failed arc outcome without inserting when the key lookup throws` and `keeps chapter memory and queue complete when arc key lookup fails`. The latter executes the worker, fails lookup 2 after chapter-memory persistence, and asserts complete summary/embedding/queue, unchanged publication timestamp, no arc insert and `arcCompacted: false`.
- Round 3 chapter handling: `returns a failed outcome when the key lookup throws` also asserts no usage entry. Existing memory-worker failure tests check failed memory/queue and untouched publication fields.
- No implementation fix in the two rounds lacks a relevant regression test. End-to-end browser/database retries, historical red runs and automatic recovery of failed queues were not demonstrated by these tests. Builder's quoted red outputs were read, not recreated by modifying implementation.

### Checks run in this re-review

All commands ran from `apps/web`; no snapshot update flag.

| Check | Result | Real output |
|---|---|---|
| `npm test -- --configLoader native --pool threads src/lib/ai/roles.test.ts src/lib/ai/roles-story-boundary.test.ts src/lib/ai/api-key.test.ts src/lib/ai/gateway.test.ts 'src/app/stories/[storyId]/deployment-preflight-badge.test.ts' src/lib/memory/generate.test.ts src/lib/memory/arc-compaction.test.ts src/lib/engine/memory-worker.test.ts` | PASS, exit 0 | `Test Files 8 passed (8)`; `Tests 189 passed (189)`; start `00:53:48`; duration `3.24s` |
| `npm test -- --configLoader native --pool threads` | PASS, exit 0 | `Test Files 173 passed (173)`; `Tests 2237 passed (2237)`; start `00:53:48`; duration `9.87s` |
| `npm run typecheck` | PASS, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics |

### Failed/skipped steps and owner questions

The named re-review brief was initially missing (`Cannot find path ... because it does not exist`). It appeared while the available round 2/3 artifacts were being checked; I then read it and answered all six questions. No blocker remains.

One exploratory PowerShell command failed parsing Bash brace expansion (`Missing argument in parameter list`); reran with explicit file arguments. Later searches reported one unsupported Windows wildcard path and two guessed nonexistent paths; directory/glob searches and direct reads located the actual queue migrations and preset implementation. These were search failures, not failing checks or source defects.

Only this section was appended. No implementation edits, task ticks, database commands, builds, model/network calls, git mutations, generated graph, or live writes. The earlier hosted-runtime and snapshot-history verification limits remain. No owner approval question; Manager should separately track the existing failed-job recovery limitation.

**Verdict: APPROVE.**
