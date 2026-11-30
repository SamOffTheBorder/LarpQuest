# Done note: spec review of `model-call-reduction`

Reviewer: Claude Sonnet (different model from the Opus author). Read-only review. No code, spec, database, model or git actions. Files read: the whole change folder (proposal, design, tasks, six specs, four drafts), the plan done note, and the code named below. Nothing was run, so no checks are claimed.

Markers: FIX-NOW = spec edit before build. OWNER = needs an owner answer.

## Verdicts

| Slice | Verdict |
|---|---|
| 0 Batch gatekeeper default | READY AFTER FIXES |
| 1 Validator rules in code | READY AFTER FIXES |
| 2 FTS retrieval and code arcs | READY AFTER FIXES (privacy fixes are mandatory) |
| 3 Moderation pre-filter | READY AFTER FIXES |
| 4 Post-publication bookkeeper | NOT READY |
| 5 Settings presentation | READY AFTER FIXES (depends on 0.1) |

## Q1. Claims about current behaviour (spot checks)

Slice 0
- TRUE: `turns.ts:1195` reads `context.modelConfig?.passes?.gatekeeper === 'batch'`; the batch branch exists (1195-1226) and per-action runs through `Promise.allSettled` below it.
- TRUE: single `create_story` call site at `stories.ts:298-312`, merged through `mergeModelPreset(...)`.
- TRUE: `settings-actions.ts:172-184` already parses `passes.gatekeeper` / `passes.validator` through `modelConfigSchema.shape.passes`.

Slice 1
- TRUE: the three rule ids exist in `engine/rules/standard-pack.ts` (lines 16, 35, 44). `capability_gating` is `applies_when progression_model_in ['ability_unlock']`, and its text names "available" or "mastered" as usable, which matches `usableStatuses`.
- TRUE: `MAX_BLOCK_RETRIES = 2` at `validator.ts:26`; `applicableRules` is in `engine/rule-engine.ts:31` (not in `rules/`).
- TRUE: `progression-models.ts` has `statuses` (line 24) and `terminalStatuses` (28); no `usableStatuses` today.
- STALE detail: `validator.ts:90-120` runs a member call and a separate private (GM) call in parallel. The spec's "pass findings to the validator as advisory context" does not say which call gets them. See finding S1-2.

Slice 2
- TRUE: `embedText` always posts to OpenRouter and throws for Claude Code models (`gateway.ts` ~672-713). `needsNoOpenRouterKey` (`roles.ts:585`) returns true for ollama, the claude bridge and agy, so `shouldSkipRetrieval` treats them as usable. The embedder bug is real.
- TRUE: `generateChapterMemory` returns `failed` when embedding throws and discards the paid summary.
- TRUE: arcs start at `ARC_COMPACTION_THRESHOLD_CHAPTERS = 50`, size 12 (`arc-compaction.ts`). The scenario "twelve chapters compacted" needs a 50+ chapter fixture.
- STALE: plan claim "retrieval leaks excluded chapters" and D3's comment on `retrieval.ts`. `retrieval.ts` now over-fetches x3 (`OVERFETCH`) and filters non-live chapters and arcs app-side using `live-chapters.ts` (`NON_LIVE_CHAPTER_FILTER`, `arcTouchesNonLive`).
- STALE: migration timestamp guidance. Latest migration is `20261124000001_policy_helpers_and_storage.sql`, not `20261123000031` (tasks 2.1, 3.4, 4.2, design, draft headers).

Slice 3
- TRUE: `moderateTurnSubmissions` fails open to `flag`, `degraded: true`, but only on `StructuredOutputError` (`moderate.ts:70-78`). Other errors (budget, network) throw, and `turns.ts:~690` turns that into a retryable failure. The spec says "fail open" in general; keep it precise.
- TRUE: moderation runs at lock via `begin_turn_moderation` / `complete_turn_moderation` / `fail_turn_moderation` (`turns.ts:665-695`); `turns.moderation_status` allows pass, flag, block (`20260820000005`).
- GAP: `moderation_config` handed to `moderateTurnSubmissions` is frozen inside the `begin_turn_moderation` claim (content_rating, model_config). Per-story terms are not in it. See S3-2.

Slice 4
- TRUE: `extraction_queue` and `memory_queue` both have `status`, `attempt_count`, `claimed_at`, `last_error` and stale-claim claim RPCs (`20260812000005`, `20260819000001`). The draft's columns exist.
- TRUE: beat check runs inline after publication at `turns.ts:~924` inside its own try/catch (the 4.5 insertion point "before runBeatCheck" is correct).
- TRUE: the memory worker piggybacks arc compaction on a successful chapter-memory job, uses `onlyLiveChapters` and `stripGmNotes`.

Slice 5
- TRUE per plan: `model-settings.tsx` and `tier-model-picker.tsx` exist; `<details>` is not used yet (grep found no "Advanced" or "details").

## Q2. Project rules 1-8

- Rule 1: slices 1 and 3 use data tables keyed by rule id and by content rating. Acceptable, with the S1-1 caveat: `DESTROYED_STATUS_TERMS` and `TERMINAL_ENTITY_STATUS_TERMS` must be keyed by status vocabulary, not by universe. The 1.2 "no genre literals" test is the right guard; extend it to moderation packs (3.1 only says "no genre keys").
- Rule 2: slice 4 runs after publication in `after()`, never blocks. OK. Slice 2 must keep "RPC error yields no summaries" (2.2 says so).
- Rule 3: slice 4 must apply diffs only through `apply_entity_update` (4.4 says so). OK. Note one `entity_history` row per diff must hold for the merged path, not per call. Test in 4.4 covers it.
- Rule 5: new SQL adds columns/functions only; no new table in drafts except the optional owner/GM-only table variant, which must then ship RLS in the same migration. 3.4 must say that explicitly.
- Rule 6: `chapter_bookkeeper` needs a role-table row and fallback (4.1). OK. Prefilter makes no call, so no role.
- Rule 7: the bookkeeper must Zod-parse each section (4.3 covers); the FTS RPC rows should be parsed too (low risk, SQL typed).
- Rule 8: slice 4 re-ask rows and slice 2 failed billed embeds are covered (2.4, 4.3). A prefilter pass writes no usage row; correct since no call is made.

## Q3. Privacy

- S2-1 FIX-NOW (high). `drafts/arc_summaries_search_vector.sql` `match_summaries_fts` chapter hits filter `rolled_back_at` and `hidden_at` but NOT `archived_at`. The project's live definition (`live-chapters.ts`) is all three null. Also fix design D3 and owner decision 2 text ("hidden and rolled-back" becomes "hidden, archived and rolled back").
- S2-2 FIX-NOW (high). Arc hits have no non-live exclusion. The draft's remark "arc compaction already reads only visible chapters" is stale: an arc is built from live chapters but a chapter hidden, archived or rolled back later taints it. The app-side `arcTouchesNonLive` covers vector; FTS must do the same, preferably in SQL with a `not exists` over the arc's chapter range (see `drafts/match_summaries_live_only.sql`, which already does this) so top-K is over live rows.
- GM notes: summaries are built from `stripGmNotes` prose, and the code arc builder only parses stored summary text, so no GM note reaches FTS. OK.
- S3-1 FIX-NOW. Slice 3 matches terms against player submissions, which is fine. But a `stories.moderation_terms` column on `stories` is readable by every member via RLS (RLS does not hide columns). If terms can reveal plot (spoiler names), they leak. The draft `stories_moderation_terms.sql` must either use the owner/GM-only table variant by default or be marked OWNER (decision 7). Recommend: ship the GM-only table, not the column.
- Slice 4: prompt built from GM-stripped prose with no beat or arc text (4.3). OK. The merged call must not receive private canon. State it as a requirement.

## Q4. Independence and default switches

Defects:
- S0-1 FIX-NOW. Task 0.2 sets `retrieval: 'fts'` for new stories, but the FTS RPC and code arrive in slice 2. Shipping slice 0 alone would make new stories store `retrieval: 'fts'` while the engine still ignores it (harmless only if 0.1's resolver is not wired) or, worse, if 0.1's resolver is wired early, break retrieval. Split 0.2: slice 0 sets `gatekeeper` only; the `retrieval: 'fts'` default moves to a new task after 2.4 (so a new story has FTS code and null-embedding persistence behind it).
- S2-3 OWNER. "Existing stories with an unusable embedder fall back to FTS" is a deliberate behaviour change for existing stories. It is disclosed in proposal line 41. Stays an owner confirmation, but it is low risk (today they get nothing).
- S2-4 FIX-NOW (spec note). No backfill: a story that switches between fts and vector later has chapters with null embeddings, which vector skips. Document it as a trade-off; do not hide it.

## Q5. Draft SQL review (not run)

- All four drafts use plain `create function` and `alter table add column` without `or replace` / `if not exists`. FIX-NOW: make them re-runnable (`create or replace function`, `add column if not exists`, `create index if not exists`).
- `match_summaries_fts`: search_path pinned, `stable security definer` is fine. Revoke from public, anon, authenticated is correct; add an explicit `grant execute ... to service_role`. No in-function authorization check, which is acceptable only because execution is service-role only; the caller must pass a `story_id` it has already authorized. Add that as a requirement.
- Filters: see S2-1 and S2-2 (missing `archived_at`, missing arc exclusion).
- Generated `search_vector` on arc summaries plus GIN index: correct; index creation locks the table briefly (small table).
- `match_summaries_live_only.sql` is not mentioned in the proposal, design or tasks. FIX-NOW: either add it as a task or fold its filters into the FTS draft and delete mention of it. It also changes the vector RPCs, which would alter existing stories (it makes top-K live-only). That is a behaviour change to vector retrieval, so it must be opt-in or explicitly called out; the app-side over-fetch already handles correctness.
- `claim_bookkeeper_job` (slice 4): claims two rows; early return when either is unclaimable avoids half claims. Risks: (a) `returns table (story_id ...)` makes `story_id` an output variable that can shadow table columns inside plpgsql; qualify every column reference or rename outputs. (b) Incrementing both `attempt_count` values couples two queues' retry budgets; one failed section would exhaust the other's retries. (c) `for update skip locked` on two rows in a fixed order is correct to avoid deadlocks; confirm order is the same in `claim_extraction_job` and `claim_memory_job` callers so the legacy path cannot deadlock against it. (d) The release-both-to-queued path in 4.4 is code-side and not atomic; add a `release_bookkeeper_job` RPC or accept stale-claim recovery explicitly.
- Locking and idempotence of the legacy workers: when `post_publish = 'bookkeeper'` is off for a story, the existing workers must still claim as today. The draft must not change `claim_extraction_job` or `claim_memory_job`. State it.

## Per-slice findings

Slice 0
- S0-1 above (FIX-NOW). 0.3 relies on `structured.json` gatekeeper known answers parsing through `gatekeeper-batch-schema.ts`; verify the file has them (not checked here).

Slice 1
- S1-1 FIX-NOW. 1.2 needs the vocabulary tables to be data with a clear owner (new file is fine) and a test that a status absent from the model's `statuses` is ignored.
- S1-2 FIX-NOW. 1.3 must say advisory findings go only to the call whose rule list contains that rule (member call for public rules). Findings from private rules must never enter the member call, and never appear in a stored public explanation (the existing comment at `validator.ts:~105` states this rule).
- S1-3 FIX-NOW. "At most 8 must-not lines" is a design decision; state the overflow behaviour (drop lowest severity? first 8?).
- 1.4 reads local chapter entity snapshots via service role: fine on local stack only.

Slice 2
- S2-1, S2-2, S2-3, S2-4 above.
- S2-5 FIX-NOW. 2.3 must also reject the `claude-code/` embedder prefix, not only `ollama/` and `agy/`; `embedText` throws for Claude Code models.
- S2-6 FIX-NOW. 2.4: `MemoryOutcome` needs `embedding: number[] | null`; callers in `memory-worker.ts` change. Name the type.
- S2-7 FIX-NOW. 2.2 must be rebased on `live-chapters.ts` and the over-fetch: the FTS branch must apply `NON_LIVE_CHAPTER_FILTER` / `arcTouchesNonLive` (or the SQL equivalent), and the dispatch must not call `embedText` for `fts` (today `retrieveRelevantSummaries` embeds unconditionally at its start). The `shouldSkipRetrieval` check at `turns.ts:~1438` must move behind the mode check.

Slice 3
- S3-1 above.
- S3-2 FIX-NOW. Terms must reach the prefilter from the frozen claim (add to `moderation_config` in `begin_turn_moderation`, which needs a migration) or be read separately and snapshot-stated. Pick one in the spec; the claim exists so inputs are frozen.
- S3-3 FIX-NOW. 3.2: say the prefilter `pass` is recorded through `complete_turn_moderation` with reason `prefilter`; no schema change needed. Say a prefilter exception means tripped, and tripped means today's model call.
- S3-4 FIX-NOW. 3.3 asserts 100 percent recall on the known flag/block cases. A known-answer set is small; state the sample size and that this is not a safety proof. Keep the owner-gated adversarial paid test as the gate.

Slice 4 (NOT READY)
- S4-1 OWNER. Decision 3 (superseding the prior rule that the digest must not contain entity diffs) is needed before any build. It is the only slice that changes an earlier spec.
- S4-2 FIX-NOW. Draft SQL issues above (a)-(d).
- S4-3 FIX-NOW. Failure semantics: when one section fails and its sibling succeeds, define which queue row is retried and that the successful section is not re-applied (diffs would double-apply). 4.4 says "mark separately" but not the re-entry rule.
- S4-4 FIX-NOW. 4.4 touches `extraction-worker.ts` to "export the shared apply helper, no behaviour change"; add a regression test requirement on the legacy path.
- Depends on 2.4 (persist summary without embedding); keep it last.

Slice 5
- S5-1 FIX-NOW. 5.1 adds selects for pass keys that exist only after 0.1; note the dependency and that selects for keys whose slice has not shipped must be hidden or disabled, otherwise the page offers settings that do nothing.
- 5.2: "a default value deletes the key, except retrieval, which is stored explicitly" is a hidden design decision; fine, but state why (new stories default to fts, absence means current behaviour).

## Q6. Task review

- Wrong order: 0.2 (see S0-1). Task 2.3 and 2.2 both edit `turns.ts` retrieval; do 2.3 first or merge to avoid conflict.
- Too vague: 2.2 "hybrid merges by reciprocal rank" (constant k, tie-breaks, over-fetch size unspecified); 2.5 "fall back to 300 characters"; 1.3 "at most 8" (S1-3); 4.4 "release both rows" (not atomic).
- Hidden decisions: moderation terms transport (S3-2); GM-only table versus column (S3-1); retrieval backfill (S2-4); `live_only` draft sequencing.
- Timing: 3.4 and 4.2 task sizes look light if the claim RPC and `release` RPC are added.

## Q7. Owner decisions

1. validator compact/canon combined: genuine owner decision.
2. FTS excluding hidden: NOT a decision. The project's live definition already requires hidden, archived and rolled back excluded. Remove it from the owner list and fix the spec (S2-1).
3. Supersede "digest MUST NOT contain entity diffs": genuine owner decision.
4. Auto image prompts: genuine owner decision, recommendation no.
5. Beat check isolated: NOT a decision. The prior change spec already requires isolation. Move it to a constraint.
6. Ollama embedder: technical. Option A is already the only option that fits "No new vector-dimension migration"; the spec should state it and leave only "build an Ollama route later?" as a question.
7. Moderation terms: genuine, but the privacy default (GM-only) should be in the spec, not left open.
8. Default flips after paid tests: genuine.
Missing decisions: (a) whether existing stories with an unusable embedder silently move to FTS (proposal discloses, ask for explicit approval); (b) whether to backfill embeddings or build FTS-only text when a story switches modes.

## Tasks a builder can start today (no paid test, no owner decision, no change to any existing story)

Safe now, assuming the S0-1 split is made (or the builder only does the gatekeeper part):
- 0.1 (pass keys and pure resolvers; absent key returns today's behaviour)
- 0.2 gatekeeper-only half, and only because it affects new stories; hold the `retrieval: 'fts'` half
- 0.3 (mocked measurement)
- 1.1, 1.2 (pure data and pure functions, not wired)
- 1.4 (measurement script, no model calls, local stack)
- 3.1 (pure term packs and prefilter, not wired)
- 3.3 (fixture test)
- 2.5 (pure arc text builder; do not wire it until 2.2 and 2.4 land)
- 2.6 (measurement script)
- 4.1 (role entry and fallback; nothing calls it)
- 5.1 and 5.2 only after 0.1, with unshipped keys hidden

Hold:
- 1.3, 3.2, 2.2, 2.3, 2.4 wiring tasks: they change `turns.ts` or live behaviour; build after the fixes above and gate behind the absent-key default. 2.3 changes existing-story behaviour (the embedder fallback), so it needs the owner confirmation in Q7(a).
- 2.1, 3.4, 4.2 migrations: need the timestamp fix and draft SQL fixes first.
- 4.3-4.6: after owner decision 3 and the S4 fixes.
- 6.x: after each slice.

## Not verified

I did not open `gatekeeper-batch-schema.ts`, the `structured.json` fixture contents, `tier-model-picker.tsx` internals, or the `begin_turn_moderation` function body (so S3-2 is inferred from the call site, which reads `claim.moderation_config` with only `content_rating` and `model_config`). Treat those three as unchecked.
