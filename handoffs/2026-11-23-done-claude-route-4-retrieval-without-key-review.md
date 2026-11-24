# Done note: Claude route retrieval without a key — independent review

**By:** Codex (Reviewer, GPT-6)  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-reviewer-claude-route-4-retrieval-without-key.md`

## Result

Done: scoped review and all requested checks completed; CHANGES NEEDED for lookup-error handling and premature task completion.

## What was done

- Read the project/shared rules, builder brief and done note, final spec requirement, retrieval guard/helper/tests, key resolver, model resolution, embedding gateway, post-publication memory generation, and existing notice surfaces.
- Compared the retrieval block against the read-only git diff. Wrote only this review note; no implementation, task, claim table, or history-log edits, per the handoff's explicit one-note write scope.

## Checks

All commands below ran from `apps/web`. These are this review's results, not the builder's earlier totals.

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `npm test -- --configLoader native --pool threads src/lib/memory/retrieval-policy.test.ts src/lib/engine/turns.test.ts` | pass, exit 0 | `Test Files 2 passed (2)`; `Tests 126 passed (126)`; duration 948ms. |
| `npm test -- --configLoader native --pool threads` | fail, exit 1 | `Test Files 1 failed \| 169 passed (170)`; `Tests 1 failed \| 2172 passed (2173)`; duration 5.31s. Failure reproduced below. |
| `npm run typecheck` | pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics. |

Full-suite failure:

```text
FAIL src/lib/research/model-preset.test.ts > resolves subscription research presets and preserves legacy configurations
TypeError: resolveCreationPreset is not a function
 ❯ src/lib/research/model-preset.test.ts:65:10
     63| it('resolves subscription research presets and preserves legacy config…
     64|   const { resolveCreationPreset, claudeSubscriptionModelConfig } = awa…
     65|   expect(resolveCreationPreset('local')).toEqual(localModelConfig());
       |          ^
```

This failure concerns the concurrent creation-preset work, outside the retrieval patch; reported without judging or modifying that work.

## Failed or skipped

- The full suite failed as shown above. The changed test files and typecheck passed.
- No database, network/model calls, build, dev server, git mutation, or implementation edits were performed, as instructed. No live integration behavior is claimed.
- The builder's pre-change failure was not rerun: recreating it would require changing implementation, forbidden in this review. Its done note reports the original failure.
- OpenSpec validation was not rerun: it is a builder check, not among this reviewer handoff's authorized commands. The builder reports it passed.
- Read the graphify skill and checked for `graphify-out/graph.json`: absent. Graph creation was skipped because the explicit task permits only read-only review and this note, not generated project artifacts.

## Questions for the owner

- None. The Manager can dispatch the fixes and track the visible-notice/docs follow-ups within the existing decisions.

## Review

**Reviewer:** Codex (GPT-6), separate from the handoff's named author, Codex Terra.

### Ranked findings

1. **P2 — fix-now: a failed key lookup can be converted into a successful no-key skip.** `apps/web/src/lib/engine/turns.ts:1441`–1443 trusts `resolveStoryApiKey` as evidence of absence. That resolver discards both initial query error fields at `apps/web/src/lib/ai/api-key.ts:141`–150. For example, with no platform key and no GM row, a transient failure reading the story's owner produces `story = null`, no candidates, and `key = ''` at line 171, even when the owner has a stored key. The new branch then logs “no embedding provider” and continues without retrieval. Root cause: a resolver designed to fall back permissively does not distinguish an unsuccessful lookup from confirmed absence; the new skip turns that ambiguity into successful degraded generation. `getUserApiKey` errors do throw (line 60), and those are not swallowed. Request a Manager-scoped follow-up to propagate the initial lookup errors, with a regression covering an existing owner key plus a failed story/GM lookup and no platform key. The new turn tests mock the resolver and cannot catch this. This is a static trace, not a database failure injected during this review.

2. **P2 — fix-now: task 2.6 is marked complete before its documentation is complete.** `openspec/changes/claude-subscription-route/tasks.md:20` includes “note in the local deployment page.” The builder explicitly reports that item was skipped; the inspected local-deployment page still lacks the new missing-key behavior. Root cause: completion of the scoped code/checks was treated as completion of a task containing another builder's deliverable. The tick should not stand until that docs change lands and is checked, or the Manager splits out and tracks the outstanding item. No task edit was made by this reviewer.

3. **P3 — fix-later: the server warning does not satisfy the final owner/GM-visible spec.** `apps/web/src/lib/engine/turns.ts:1443`; `openspec/changes/claude-subscription-route/specs/claude-subscription-route/spec.md:99`–103. This is the fallback explicitly allowed by binding decision 3, so it is not itself a reason to reject the scoped implementation. Root cause: no existing turn-context notice channel carries this event to the UI. Smallest existing display location: `apps/web/src/app/stories/[storyId]/deployment-preflight-badge.tsx:43`, next to the embedding explanation. Its story-page call site is already owner/GM gated at `apps/web/src/app/stories/[storyId]/page.tsx:219`–223 (`isGM` includes owner at line 100). A follow-up can pass server-derived embedding/key availability there without a migration or exposing the key. Such a notice describes current capability; a durable historical “this turn skipped” record still needs an explicit design. Do not mark the final visibility requirement fulfilled by the present server log.

### Answers to the handoff questions

1. **Exact skip and key behavior.** The outer gate is `queryText.length > 0 && (contextPolicy.retrievedChapters ?? 0) > 0` (`turns.ts:1439`). Inside it, the skip is `!Boolean(key) && !needsNoOpenRouterKey(resolveModel('embedder', modelConfig).model)` (helper line 4). Query text is the submissions joined with newlines, unchanged from before; whitespace text still counts as text. Both precheck and actual retrieval use `resolveStoryApiKey(turn.storyId)`; resolution is GM key, then owner key, then platform, not a distinct story-key store. Unreadable ciphertext falls through via `safeDecrypt` (`api-key.ts:121`–128), identically for both paths. An actual thrown lookup error propagates; no catch was added. Initial query result errors are different: see finding 1. Empty string is false and skips; whitespace is true and retrieval attempts the embedding call, so whitespace does not hide a provider error. Normal saved user keys reject emptiness/whitespace and trim before encryption (`api-key.ts:43`–45, 77, 98); a malformed stored ciphertext decrypting to empty would nevertheless be treated as absent. Platform env parsing rejects an explicitly empty configured value (`env.ts:52`); an absent platform key becomes `''` normally.

2. **With a key.** The `retrieveRelevantSummaries` call retains the same story ID, query, k, model config, null-user usage recorder, and budget guard (`turns.ts:1445`–1451). Retrieval itself is unchanged. It resolves the key again (`retrieval.ts:47`) and calls `embedText`. Budget errors, transport/provider errors, response errors, and matching-RPC errors are not caught or converted into skips. Actual embedding usage recording stays at `gateway.ts:705`–710, including billed failed calls. A skipped call creates no usage recorder and makes no embedding call, so no usage row is appropriate. Strictly, behavior gains an additional lookup and earlier model resolution; it is not identical in database work or concurrent key-change races.

3. **Model and local route.** Both guard and embedding use `resolveModel('embedder', modelConfig)` with the same story config (`turns.ts:1413`, `gateway.ts:678`), including `LEGACY_DEFAULT_MODELS.embedder = 'openai/text-embedding-3-small'` (`roles.ts:166`, fallback line 430). The helper attempts retrieval for a no-key local route. There is no local embedding transport today: `embedText` always posts to OpenRouter at line 685, and rejects Claude subscription embeddings at line 679. Thus an `ollama/` embedder does not gain local embedding support and its errors continue to fail generation. Claude media/embedder selections are also rejected by config validation (`roles.ts:217`–218). No route support was added by this patch.

4. **Logging.** Fixed text plus story/turn IDs only; no prompt, key, or error body. The context builder is invoked once before the narrator retry loop (`turns.ts:773`, loop at 794), so the log appears once per generation attempt even if the narrator retries. An explicit retry of a failed turn can log again: there is no durable once-per-turn deduplication. The test proves one emission in one successful attempt, not across retries. UI follow-up location is in finding 3.

5. **Scope and overhead.** The relevant change is the retrieval block and its two supporting imports (`resolveModel` and `shouldSkipRetrieval`). Git's broader `turns.ts` diff includes other accepted/concurrent work; no claim is made that this diff isolates the builder's authorship. Nothing else was identified as necessary to this retrieval job. The extra resolver call occurs only when query text is nonempty and requested k is positive, not on every turn. Each resolver invocation performs two initial DB reads in parallel, then up to two key reads/decryptions; it is more than one DB query. With a key, retrieval repeats the resolution, and narration later resolves its own key. Placement after the query/k gate and before embedding is reasonable for this small patch; repeated reads are a follow-up optimization, not a blocking performance finding. The lookup-error ambiguity is blocking separately.

6. **Tests and limits.** `propagates retrieval failures when a key exists` (`turns.test.ts:951`) fails if a keyed provider/retrieval error is swallowed. `does not retrieve or log with zero policy` (parameterized case at line 933) fails if that policy incorrectly enters the skip/log path. `skips retrieval without a key and still generates` (line 917) asserts `toHaveBeenCalledOnce` at line 928 and catches two emissions in that attempt. The helper table alone catches none of those integration mistakes. The turn tests mock retrieval and key resolution, return no actual retrieved summaries, and stub usage, so they do not establish resolver error handling, real usage recording, keyed retrieval arguments/content, local-route integration, or cross-attempt log deduplication. No dedicated tests cover empty decrypted stored keys or whitespace keys. Existing key-resolution tests cover source precedence and unreadable-row fallback, not initial query errors. Those coverage limits are not a claim that the unchanged retrieval/gateway code is broken.

7. **Task tick.** Should not stand while the included documentation deliverable is outstanding; see finding 2. The full-suite failure observed in this review is separately recorded and belongs to the concurrent preset work.

Post-publication generation was left unchanged: `apps/web/src/lib/memory/generate.ts:91` calls embedding; lines 98–103 return a failed memory outcome for both typed and other errors, rather than propagating the embedding failure into publication.

**Verdict: CHANGES NEEDED.**

## Next

Manager: scope a fix for the key resolver's initial database error handling and its regression test, reconcile task 2.6 with the docs builder, and track the visible-notice follow-up. Route the unrelated preset-test failure to its current author. Request independent review after fixes; no owner gate was cleared here.
