## Context

The audit was checked against the code on 2026-11-24, and this design rests on what the code actually does. Paths are relative to `apps/web/src` unless shown in full.

- **Story creation:** the only `create_story` call site is `lib/engine/stories.ts:298-312`. It passes `mergeModelPreset(resolveCreationPreset(...) ?? fastDefaultModelConfig(), parsed.modelConfig ?? {})`. That makes it the single seam for new-story pass defaults.
- **Pass keys:** `model_config.passes` is a strict zod object in `lib/ai/roles.ts`. Today it holds `gatekeeper` (`per_action`/`batch`), `validator` (`standard`/`compact`) and `canon` (`separate`/`combined`). An absent key means the default, and `settings-actions.ts:172-188` deletes a key when it is set back to its default.
- **Turn path** (`lib/engine/turns.ts`):
  - moderation runs at 665-695;
  - the batch gatekeeper is at 1194;
  - retrieval is at 1437-1454;
  - after publication, `runBeatCheck` runs inline and is caught (around 905-935).
- **Workers:** extraction and memory run from the scheduled workers (`app/api/worker/extract`, `app/api/worker/memory`, `.github/workflows/workers.yml`). They use `claim_extraction_job` and `claim_memory_job`, which claim queued rows, or claimed rows older than `stale_after`.
- **Memory:**
  - `lib/memory/generate.ts` makes the summarizer call, then calls `embedText`. When embedding throws, it returns `failed` and discards the summary.
  - `lib/memory/arc-compaction.ts` makes the arc summarizer call over the stored formatted summary text every 12 chapters, embeds the result and inserts it into `arc_summaries`.
  - `lib/memory/retrieval-policy.ts` treats `ollama/` embedders as usable, but `lib/ai/gateway.ts:672-713` always posts embeddings to OpenRouter.
- **Moderation:** `lib/moderation/moderate.ts` makes one `moderator` call, with schema `moderationResultSchema` (verdict `pass|flag|block`, plus reason). It fails open to `flag` on `StructuredOutputError`.
- **Rules:** rules are data (`lib/engine/rules/standard-pack.ts`). `rule-engine.ts` keeps evaluation pure and drops unknown rule ids. Progression models live in a registry (`lib/engine/progression-models.ts`) with `statuses`, `transitions` and `terminalStatuses`.
- **Beats:** an unfired beat is GM-private (`stripPrivateArcDirection`, `lib/engine/world-authoring.ts`). Both the extractor and the summarizer strip GM notes from the prose before calling the model.

## Goals / Non-Goals

**Goals:**

- Cut avoidable calls in five independent slices.
- Give each slice its own per-story switch, a free measurement and an owner-gated paid test before any default flips.
- Preserve rules 2, 3, 4, 5, 6, 7 and 8 of CLAUDE.md unchanged, and rule 1 by construction.

**Non-Goals:** see the proposal. In short:

- stages 5 and 6;
- Jev;
- a paid bake-off;
- default model changes;
- merging moderation into the gatekeeper;
- automatic image prompts;
- an Ollama embedding route;
- removing vector columns.

## Decisions

### D0. Pass keys and the creation seam (shared by all slices)

Four keys are added to the strict `passes` object in `lib/ai/roles.ts`. Each is optional, and its absence keeps today's behaviour.

| Key | Values | Absent means |
|---|---|---|
| `validator_rules` | `model` \| `code_assist` | `model` |
| `retrieval` | `fts` \| `vector` \| `hybrid` | `vector` when the embedder is usable, otherwise `fts` |
| `moderation` | `model` \| `prefilter` | `model` |
| `post_publish` | `separate` \| `bookkeeper` | `separate` |

A new pure helper, `withNewStoryPassDefaults(config)` in `lib/ai/roles.ts`, sets `passes.gatekeeper = 'batch'` and `passes.retrieval = 'fts'` when those keys are absent. It never overrides a value the creator chose. `stories.ts` wraps the existing merge with it. That one call site covers blank creation, premise creation and guided creation.

The settings action keeps its rule of deleting a key that equals the default. For `retrieval`, the stored value is always explicit, because the default depends on the embedder.

**Why not a migration default?** `model_config` is opaque jsonb, and a column default would not reach the merge that `create_story` receives. Doing it in code keeps one source of truth, and the change can be tested without a database.

### D1. Slice 0: batch gatekeeper as the new-story default

- **Calls:** no new call. The existing `gatekeeper` role and batch schema, built and reviewed under `model-tiers-and-pass-consolidation`, are reused unchanged, including the per-action fallback after twice-invalid output and the batch limit of 8.
- **Failure:**
  - timeout: the turn fails retryably, as today;
  - invalid output: one retry inside `callStructured`;
  - retries exhausted: fall back to per-action calls for that batch only.
- **Measurement:**
  - Free: run the batch contract over the gatekeeper known answers in `apps/web/scripts/bakeoff/fixtures/structured.json` using recorded outputs; that is a parse test only, with no model call. Then count calls in a mocked 3-action turn: 3 become 1.
  - Paid (owner-gated): one bake-off run of `per_action` versus `batch` on the judge tier, using the existing two-flag consent (`--confirm-spend` and `--max-usd`).
- **Switch-off:** the per-story Gatekeeper select already exists in Settings, under Pass options.
- **Migration:** none.
- **Note:** the per-action calls already run concurrently, so batching saves calls and money, not latency.

### D2. Slice 1: deterministic validator checks

A new module, `lib/engine/rules/code-checks.ts`, exports `CODE_CHECKS`, a dispatch table keyed by rule id:

| Rule id | Checker input | Finding when |
|---|---|---|
| `standard.dead_entity_acts` | the entities in the turn, the submissions, and `TERMINAL_ENTITY_STATUS_TERMS` (data) | a submitting or acting entity's `status` field value matches a terminal term |
| `standard.destroyed_stays_destroyed` | the entities touched by submissions, and `DESTROYED_STATUS_TERMS` (data) | a referenced entity's `status` matches a destroyed term |
| `standard.capability_gating` | the submission's `capability_id`, the entity's `capability_list` items, and the active progression model's `usableStatuses` | the capability's status is not in `usableStatuses` |

- **Vocabulary is data, not code.**
  - The terminal and destroyed term lists are exported constants in `lib/engine/rules/code-check-data.ts`. They are English status words, matched case-insensitively against a whole status value. There is no substring match in prose.
  - `usableStatuses` is a new field on the progression-model registry: `['available','mastered']` for `ability_unlock`; omitted for the others.
  - When a model has no `usableStatuses`, `capability_gating` produces no finding. That matches today's `applies_when`, which limits the rule to `ability_unlock`.
- **No genre branch.** The checker iterates `applicableRules(...)` and calls `CODE_CHECKS[rule.id]` when an entry exists. A universe's own research rules have no entry and stay model-only.
- **Use 1, before narration:** the findings become a short "must not narrate" list. It goes into the narrator context through the existing context assembly, in a new section of the turn prompt built from the findings. That prevents most redrafts.
- **Use 2, during validation:** the findings are passed to the existing `validator` call as advisory context ("already known: ..."). They are not a separate flag source. A code finding on its own never hard-blocks a chapter. The validator still judges the draft prose, and its output still goes through `evaluateRules`, so canon-exception suppression and the reserved-id rules apply unchanged.
- **Calls:** no new call. The `validator` role keeps its existing schema (`validatorResultSchema` in `lib/ai/validator-call.ts`) and its retry. The member/private split in `runValidation` is untouched.
- **Failure:** the code checks are pure and synchronous. A thrown checker is caught, logged and treated as no findings. The model call's timeout, invalid-output and retry-exhaustion behaviour is unchanged, including `MAX_BLOCK_RETRIES = 2`.
- **Measurement:**
  - Free: run the checkers over the validator known answers in `structured.json`, and over existing local chapters' entity snapshots. Report the code finding versus the recorded model violation per case: agreement, false positives and misses. No model call.
  - Paid (owner-gated): a 10-turn A/B on fixtures with `code_assist` on and off, comparing redraft count and validator tokens.
- **Switch-off:** `passes.validator_rules`, with a Settings select.
- **Migration:** none.

### D3. Slice 2: lexical retrieval, arcs by code, and embedder routing

**Retrieval:** a new RPC, `match_summaries_fts(p_story_id uuid, p_query text, p_entity_ids uuid[], p_match_count int)`. It returns chapter and arc summaries ranked by:

```
score = ts_rank_cd(search_vector, websearch_to_tsquery('english', p_query))
      + 0.3 * (overlap between chapters.entity_ids and p_entity_ids > 0)
      + 0.1 * recency
```

- `recency` is `turn_number / max(turn_number)`.
- Rolled-back chapters are excluded, and hidden chapters too (owner decision 2, recommended).
- It is `security definer` with `set search_path = public, extensions, pg_temp`, and execute is revoked from `public`, `anon` and `authenticated`. Only the service role calls it, as with `match_chapter_summaries`.
- Draft: `drafts/arc_summaries_search_vector.sql`. It adds a stored generated `search_vector` and a GIN index to `arc_summaries`. `chapters.search_vector` already exists.
- **RLS:** no new table. `arc_summaries` keeps its existing `is_story_member(story_id)` select policy, and writes stay service-role only.
- **Query:** `queryText` comes from the submissions, as today. `p_entity_ids` is the submitting entities plus the entity ids attached to submissions.

`retrieveRelevantSummaries` dispatches on `passes.retrieval` through a table of `{ fts, vector, hybrid }` functions, not a branch chain.

- `fts` makes no model call.
- `vector` is today's path.
- `hybrid` merges the vector and FTS results by reciprocal rank.

**Embedder routing (bug fix):**

- `shouldSkipRetrieval` and the deployment preflight treat an embedder as usable only when `embedText` can actually route it: an OpenRouter id with a key. An `ollama/` or `agy/` embedder is not usable.
- When the embedder is not usable, `vector` falls back to `fts` and logs one warning per turn. `hybrid` falls back to `fts` silently.
- The settings action rejects saving an `ollama/` or `agy/` embedder, with a message.
- The tests in `retrieval-policy.test.ts` that expect `ollama/` to be usable are corrected.
- Option B, a real Ollama embedding route, is owner decision 6 and not part of this change.

**Summary persistence (bug fix):** `generateChapterMemory` returns the summary even when embedding throws or is skipped. `persistChapterMemory` writes `summary`, sets `embedding = null` and sets `memory_status = 'complete'`. When retrieval is `fts`, or the embedder is unusable, the embedding call is skipped entirely. The usage row for the summarizer call is still written, because the gateway writes it. A billed embedding failure also writes its usage row (rule 8), as today.

**Arc summaries in code:** `buildArcSummaryText(chapters)` is a new pure function in `lib/memory/arc-compaction.ts`. For each chapter, in turn order, it:

1. parses the stored formatted summary: the first line is `what_happened`, and the line starting `Changed:` is `what_changed`;
2. emits `Ch N: <what_happened>` plus the changes;
3. removes duplicate change clauses;
4. truncates to an `ARC_SUMMARY_CHAR_BUDGET` of 2,400 characters, keeping the latest chapters when it must cut.

When `passes.retrieval` is `fts`, `generateArcSummary` uses it, inserts with `embedding = null`, and makes no summarizer or embedder call. When retrieval is `vector` or `hybrid`, today's summarizer path is unchanged.

**Failure:**

- FTS RPC error: log it and continue the turn with no retrieved summaries. Retrieval never fails a turn, which is today's behaviour.
- Unparseable stored summary: that chapter contributes its first 300 characters.
- Model calls: no new ones. Where vector or hybrid still embeds, the existing `embedder` role behaviour applies.

**Measurement:**

- Free: run vector and FTS side by side on existing local chapters with stored embeddings, for the same query, offline. The report gives top-5 overlap and a hand-labelled relevance check of 10 queries by the implementer. FTS needs no model call. The vector side uses only embeddings already stored, plus query embeddings recorded in a fixture. No new embedding is made unless the owner approves.
- Paid (owner-gated): a 10-turn narration A/B, `vector` versus `fts`, judged blind.

**Switch-off:** `passes.retrieval` (`vector` or `hybrid`), with a Settings select.

**Migration:** draft only, `drafts/arc_summaries_search_vector.sql`.

### D4. Slice 3: moderation pre-filter

`lib/moderation/prefilter.ts` (new) exports `prefilterSubmissions(submissions, rating, storyTerms)`, which returns `{ tripped: boolean, matches: string[] }`.

- **Term packs:** `MODERATION_TERM_PACKS` in `lib/moderation/term-packs.ts` (new). Packs are keyed by content rating (`everyone`, `teen`, `mature`). Each holds whole-word terms and a small set of regexes for hard categories: sexual content involving minors, real-person doxxing patterns, and self-harm instructions. Lower ratings include all the terms of higher ratings. `mature` keeps only the hard categories.
- **Matching:** the text is normalised (case, Unicode NFKC, and leetspeak folding for letters and digits) before matching.
- **Per-story terms:** `stories.moderation_terms jsonb null`, an array of extra terms set by the owner or GM in Settings. Draft: `drafts/stories_moderation_terms.sql`. Shipped as the last task of the slice; optional (owner decision 7).

Under `passes.moderation = 'prefilter'`, `completeModeration` runs the prefilter on every submission, ahead of any cached ruling.

- **Not tripped:** record `pass` with reason `prefilter` through the existing begin and complete moderation RPCs. No model call. The recorded hash covers the same fields as today.
- **Tripped:** call `moderateTurnSubmissions` exactly as today. The role is `moderator`, the schema is `moderationResultSchema`, and the matched terms go to the model as context.
- **Failure:**
  - timeout or invalid output: the existing behaviour, one retry, then fail open to `flag` with `degraded: true`;
  - prefilter throws: treat it as tripped, so the model is called. The prefilter can never weaken moderation by failing.
- **RLS:** the new column is on `stories`, so the existing stories policies apply. Writes go only through the owner/GM settings action (`requireRole(['owner','gm'])`). Row-level security does not hide columns, so any story member who queries `stories` directly can read the term list. That is acceptable for a list of words to screen out. If the owner wants the list hidden from players, the draft becomes a separate `story_moderation_terms` table, with a select policy for owner and GM only, created in the same migration. This is part of owner decision 7.
- **Measurement:**
  - Free: run the prefilter over the moderator known answers in `structured.json`, plus the recorded verdicts in local `turn_moderation` history where they exist. Report recall against `flag` and `block`, which must be 100% on the fixture set, and the trip rate on clean text.
  - Paid (owner-gated): a recall test of 50 adversarial submissions through the prefilter plus moderator.
- **Switch-off:** `passes.moderation`, with a Settings select. It ships opt-in, because the risk is a missed flag.

### D5. Slice 4: post-publication bookkeeper

- **Role:** a new role, `chapter_bookkeeper`, in the bookkeeper tier. It resolves through `stories.model_config` like every other role, falling back to the summarizer's resolved model when it is unset. Its `usage_log` rows carry `role = 'chapter_bookkeeper'`. The tier name `bookkeeper` is not reused as a role id.
- **Schema:** `chapterBookkeeperResultSchema = z.object({ diffs: extractionResultSchema.shape.diffs, summary: chapterSummarySchema })`. This is parsed per section, not as a whole:
  1. `JSON.parse` the response, then parse each section with its own schema.
  2. Apply each valid section:
     - diffs go through `applyDiffs`, then `apply_entity_update` for each applied diff, so each diff writes an `entity_history` row (rule 3);
     - the summary goes through `persistChapterMemory`.
  3. For each invalid section, make one re-ask with that section's single-purpose prompt and schema: `extractor` with `extractionResultSchema`, or `summarizer` with `chapterSummarySchema`. The validation error is appended, as `callStructured` already does (rule 7).
  4. If a section is still invalid, mark only its queue row `failed`, with `last_error`. The scheduled worker repairs it later.
- **Input:** the prose is stripped of GM notes, plus the touched-entity block the extractor gets today and the summarizer's retrieval-bias instructions. The beat plan is never included. Pending beats are GM-private, so `runBeatCheck` stays a separate, isolated `beat_checker` call after the bookkeeper (prior spec, private beat conditions).
- **Where it runs:** in the post-publish slot in `turns.ts`, after the publication commit, inside the existing catch, and before `runBeatCheck`.
  - It is started with `after()` from `next/server`, the pattern `illustration-actions.ts` already uses, so publication and the response never wait for it (rule 2).
  - It claims both queue rows for the chapter through the draft RPC `claim_bookkeeper_job(p_chapter_id uuid, stale_after interval)`. The RPC claims the `extraction_queue` and `memory_queue` rows together, or neither. If either row is already held under a live claim, it returns null and the bookkeeper does nothing.
  - The RPC is `security definer`, pins `search_path`, and revokes execute from `public`, `anon` and `authenticated`. Draft: `drafts/claim_bookkeeper_job.sql`.
- **RLS:** no new table. The queue tables keep their `is_story_member` select policies, and writes stay service-role only.
- **Play never waits on a worker** (prior amendment 3). The next turn narrates from recent prose, as today. If the bookkeeper fails, the queue rows return to the separate scheduled path.
- **Failure:**
  - Timeout or network error: both rows are released to `queued`, and the scheduled workers run the separate extractor and summarizer later.
  - Invalid output: the per-section re-ask described above.
  - Retries exhausted: only that section's row goes to `failed`, and the existing worker retry applies.
  - Usage: every attempt writes `usage_log` through the gateway, including billed invalid responses (rule 8).
  - Publication is never touched (rule 2), and submissions are never touched (rule 4).
- **Hidden chapters:** they get the bookkeeper call exactly as they get extraction and memory today. No image section exists.
- **Measurement:**
  - Free: run per-section parsing and the apply logic over recorded extractor and summarizer outputs in `structured.json`, combined into a bookkeeper-shaped fixture with one deliberately invalid section. Assert that exactly one re-ask happens, and that `entity_history` rows match the separate path, using a mocked RPC.
  - Paid (owner-gated): a 10-chapter A/B, separate versus bookkeeper, comparing diff agreement, summary fact scores and parse rate.
- **Switch-off:** `passes.post_publish`, with a Settings select.
- **Migration:** draft only, `drafts/claim_bookkeeper_job.sql`.
- **Supersedes:** the prior spec line "Digest MUST NOT contain entity diffs". This needs owner sign-off (owner decision 3). Recommendation: build it last.

### D6. Slice 5: author-tier settings presentation

- Already in place: `model-settings.tsx` renders one `TierModelPicker` for each tier (from `MODEL_TIER_ROLES`), along with a "Clear <tier> role overrides" button. The audit did not know this.
- What is missing is that every tier also renders all of its `RoleModelPicker`s open underneath. The author tier therefore still shows six controls: the tier picker plus `premise`, `character_designer`, `world_builder`, `arc_planner` and `researcher`.
- This slice wraps each tier's role grid in a collapsed `<details>` element titled "Advanced: per-role models (N overridden)". It opens by default only when N > 0.
- The new pass selects join the existing Pass options block, which today has Gatekeeper and Validator selects. `passes.canon` has no select today, and adding one is out of scope.
- Role ids are unchanged, every call still declares its own role, and `usage_log.role` is unchanged.
- No model call, migration or schema change.

## Risks / Trade-offs

- **Prefilter misses a flag.** Mitigations: it ships opt-in, it requires 100% fixture recall, the owner-gated paid test runs before any default flips, and a prefilter error counts as tripped.
- **FTS ranks worse than vectors for paraphrased recall.** Mitigations: `hybrid` stays available, and recent chapters still come in as full prose, so retrieval only adds older context.
- **Code checks are wrong on unusual status words.** Mitigation: the findings are advisory and never hard-block, and the term lists are data that can be extended without branching.
- **Bookkeeper coupling.** One bad response could affect two outputs. Mitigation: per-section validation, re-ask and fallback, so a bad summary never discards valid diffs.
- **Prompt growth.** The must-not list adds tokens to the narrator prompt. It is capped at 8 lines.

## Migration Plan

All SQL is draft only, under `openspec/changes/model-call-reduction/drafts/`. When implementing, copy each draft into a new file named `supabase/migrations/<timestamp>_<name>.sql`, with a timestamp after `20261123000031`. Then run, locally:

- `supabase db reset`;
- `supabase/tests/rls_coverage.sql`;
- `supabase db advisors`.

That is done by the implementer under their own handoff, not by this change.

Rollback is per slice: set the pass key back. Each draft is additive (a generated column, an index, a function, a nullable column), so code rollback needs no down-migration.

## Open owner decisions

1. **Validator compact and canon combined for new stories.** Recommendation: no, not in this change. Decide after the bake-off.
2. **FTS excludes hidden chapters.** Recommendation: yes, matching `search_story`.
3. **Stage 4 supersedes "Digest MUST NOT contain entity diffs".** Recommendation: yes, built last and opt-in.
4. **Automatic image prompts as a bookkeeper section.** Recommendation: no.
5. **Beat check stays isolated.** Recommendation: yes.
6. **Ollama embedder, option A (reject and use FTS) or option B (route plus a dimension migration).** Recommendation: A.
7. **Per-story moderation terms column.** Recommendation: yes, as the slice's last task.
8. **Default flips after the paid tests:** moderation `prefilter`, validator_rules `code_assist`, post_publish `bookkeeper` for new stories. Recommendation: one owner decision per slice, with that slice's paid-test report in hand.

## Build-order check

Every slice modifies a phase that has already shipped: Phase 1 (turn loop, moderation), Phase 4 (memory) and Phase 6 (validation and gatekeeping). Nothing pulls Phase 7 or Phase 8 forward.

`after()` is a framework primitive already in use. It is not the Phase 3 orchestration (Inngest), which already exists and is not extended here.

The slices are independent:

- 0, 1 and 3 touch different files;
- 2 touches memory;
- 4 depends on 2's summary-persistence fix, so build 2 first;
- 5 can go anywhere, but is best after the pass keys from 1 to 4 exist.

Suggested order: 0, 2, 1, 3, 5, 4.
