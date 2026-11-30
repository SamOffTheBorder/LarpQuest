## Context

The audit was checked against the code on 2026-11-24, and this design rests on what the code actually does. It was revised the same day after a different-model review (`handoffs/2026-11-24-done-model-call-reduction-spec-review.md`) and rebased on the retrieval and privacy work that landed since. Paths are relative to `apps/web/src` unless shown in full.

- **Story creation:** the only `create_story` call site is `lib/engine/stories.ts:298-312`. It passes `mergeModelPreset(resolveCreationPreset(...) ?? fastDefaultModelConfig(), parsed.modelConfig ?? {})`. That makes it the single seam for new-story pass defaults.
- **Pass keys:** `model_config.passes` is a strict zod object in `lib/ai/roles.ts`. Today it holds `gatekeeper` (`per_action`/`batch`), `validator` (`standard`/`compact`) and `canon` (`separate`/`combined`). An absent key means the default, and `settings-actions.ts:172-188` deletes a key when it is set back to its default.
- **Turn path** (`lib/engine/turns.ts`):
  - moderation runs at 665-695, through `begin_turn_moderation`, `complete_turn_moderation` and `fail_turn_moderation`;
  - the batch gatekeeper is at 1195;
  - retrieval is at 1437-1454, with `shouldSkipRetrieval` checked first (around 1438);
  - after publication, `runBeatCheck` runs inline and is caught (around 905-935).
- **Live chapters:** `lib/memory/live-chapters.ts` is the single definition: a chapter is live when `hidden_at`, `archived_at` and `rolled_back_at` are all null (`NON_LIVE_CHAPTER_FILTER`, `onlyLiveChapters`, `isLiveChapter`), and an arc is dropped when its chapter range touches a non-live chapter (`arcTouchesNonLive`). Retrieval, arc compaction, the arc planner, the World Advisor and the image and video paths all use it (`handoffs/2026-11-24-done-retrieval-hidden-chapters-2.md`).
- **Retrieval:** `lib/memory/retrieval.ts` calls `embedText` unconditionally at its start, calls the vector RPCs with a 3x over-fetch (`OVERFETCH = 3`), filters non-live chapters and arcs app-side, and throws on an RPC error; the turn catches it and continues with no summaries.
- **Workers:** extraction and memory run from the scheduled workers (`app/api/worker/extract`, `app/api/worker/memory`, `.github/workflows/workers.yml`), using `claim_extraction_job` and `claim_memory_job`.
- **Memory:**
  - `lib/memory/generate.ts` makes the summarizer call, then calls `embedText`. When embedding throws, it returns `failed` and discards the summary.
  - `lib/memory/arc-compaction.ts` starts at `ARC_COMPACTION_THRESHOLD_CHAPTERS = 50`, compacts groups of 12 over the stored formatted summary text, embeds the result and inserts it into `arc_summaries`.
  - `lib/memory/retrieval-policy.ts` treats an embedder as usable when `needsNoOpenRouterKey` (`roles.ts:585`) is true, which covers `ollama/`, `agy/` and the `claude-code/` bridge, but `embedText` (`lib/ai/gateway.ts:672-713`) always posts to OpenRouter and throws for those.
- **Moderation:** `lib/moderation/moderate.ts` makes one `moderator` call with `moderationResultSchema`. It fails open to `flag` with `degraded` only on `StructuredOutputError` (lines 70-78); budget and network errors throw and become a retryable failure. Its inputs come from the claim frozen by `begin_turn_moderation` (`supabase/migrations/20261123000010_moderation_completion.sql:78-104`), which captures `content_rating` and `model_config` only. `guard_moderation_completion` trusts that function by its exact signature and owner. `continue_fight_turn` copies the parent's `moderation_config`.
- **Privacy:** the latest applied local migration is `20261124000005`. The granted helpers `can_read_story(p_story_id)` (membership) and `can_read_private_story(target_story)` (owner or GM) exist. Any new GM-only data goes in a manager-only table, never a column on `stories` (`openspec/changes/database-privacy-hardening/design.md`).
- **Search vectors:** `chapters.search_vector` already exists, but it is built over the prose as well as the summary, and prose can carry GM notes. Retrieval must not rank by it.
- **Rules and validation:** rules are data (`lib/engine/rules/standard-pack.ts`); `rule-engine.ts` keeps evaluation pure; `applicableRules` is in `lib/engine/rule-engine.ts:31`. `runValidation` (`lib/engine/validator.ts:89-119`) runs a member call over rules whose visibility is not `gm`, and a private call over `gm` rules plus the canon contradiction check, in parallel; private flags are stored with `visibility: 'gm'`.
- **Beats:** an unfired beat is GM-private (`stripPrivateArcDirection`, `lib/engine/world-authoring.ts`). Both the extractor and the summarizer strip GM notes from the prose before calling the model.

## Goals / Non-Goals

**Goals:**

- Cut avoidable calls in five independent slices.
- Give each slice its own per-story switch, a free measurement and an owner-gated paid test before any default flips.
- Preserve rules 2, 3, 4, 5, 6, 7 and 8 of CLAUDE.md unchanged, and rule 1 by construction.

**Non-Goals:** see the proposal. In short: stages 5 and 6; Jev; a paid bake-off; default model changes; merging moderation into the gatekeeper; automatic image prompts; an Ollama embedding route; removing vector columns.

## Decisions

### D0. Pass keys and the creation seam (shared by all slices)

Four keys are added to the strict `passes` object in `lib/ai/roles.ts`. Each is optional, and its absence keeps today's behaviour.

| Key | Values | Absent means |
|---|---|---|
| `validator_rules` | `model` \| `code_assist` | `model` |
| `retrieval` | `fts` \| `vector` \| `hybrid` | `vector` (today's path) |
| `moderation` | `model` \| `prefilter` | `model` |
| `post_publish` | `separate` \| `bookkeeper` | `separate` |

A new pure helper, `withNewStoryPassDefaults(config)` in `lib/ai/roles.ts`, sets `passes.gatekeeper = 'batch'` when that key is absent and never overrides a value the creator chose. In slice 0 it sets nothing else. `stories.ts` wraps the existing merge with it, which covers blank, premise and guided creation. A retrieval default for new stories is added to the same helper only by task 2.8, in slice 2, after the FTS code and null-embedding persistence exist and owner decision 8 is answered.

The settings action keeps its rule of deleting a key that equals the default. `retrieval` is the exception and is always stored explicitly: once task 2.8 makes `fts` the new-story default, the absent-key meaning (`vector`) and the new-story value differ, so deleting the key would silently move an `fts` story to `vector`.

**Why not a migration default?** `model_config` is opaque jsonb, and a column default would not reach the merge that `create_story` receives.

### D1. Slice 0: batch gatekeeper as the new-story default

- **Calls:** no new call. The existing `gatekeeper` role and batch schema are reused unchanged, including the per-action fallback after twice-invalid output and the batch limit of 8.
- **Failure:** timeout fails the turn retryably, as today; invalid output gets one retry inside `callStructured`; retries exhausted fall back to per-action calls for that batch only.
- **Measurement:** free: count calls in a mocked 3-action turn (3 become 1), and parse recorded gatekeeper outputs from `apps/web/scripts/bakeoff/fixtures/structured.json` through the batch schema if the fixture has them (if it does not, the task says so and uses a hand-built recorded output). Paid (owner-gated): one bake-off run of `per_action` versus `batch`.
- **Switch-off:** the existing Gatekeeper select under Pass options.
- **Migration:** none. Existing stories are not touched.

### D2. Slice 1: deterministic validator checks

A new module, `lib/engine/rules/code-checks.ts`, exports `CODE_CHECKS`, a dispatch table keyed by rule id:

| Rule id | Checker input | Finding when |
|---|---|---|
| `standard.dead_entity_acts` | the entities in the turn, the submissions, and `TERMINAL_ENTITY_STATUS_TERMS` (data) | a submitting or acting entity's `status` value matches a terminal term |
| `standard.destroyed_stays_destroyed` | the entities touched by submissions, and `DESTROYED_STATUS_TERMS` (data) | a referenced entity's `status` matches a destroyed term |
| `standard.capability_gating` | the submission's `capability_id`, the entity's `capability_list` items, the active progression model's `statuses` and `usableStatuses` | the capability's status is declared in `statuses` and not in `usableStatuses` |

- **Vocabulary is data.** The term lists live in `lib/engine/rules/code-check-data.ts`, keyed by status vocabulary, not by universe; matching is whole-value and case-insensitive. `usableStatuses` is a new registry field (`['available','mastered']` for `ability_unlock`, omitted elsewhere). A status the model does not declare produces no finding.
- **No genre branch.** The checker iterates `applicableRules(...)` and calls `CODE_CHECKS[rule.id]` when an entry exists.
- **Routing by owner.** Each finding carries the visibility of the rule that produced it and is routed with the same split as `runValidation`: member-visible findings go to the member validator call only; `gm` findings go to the private call only and never reach the member call, a stored public explanation or the narrator. The narrator's must-not list is built from member-visible findings only.
- **Order and overflow.** Findings are ordered by their rule's position in the `applicableRules` result, then entity id ascending. With 8 or fewer, all are rendered. With more than 8, the narrator list renders the first 7 and one line `and N more`; the owning validator call still receives every finding. First-N in a stable order is chosen over severity ranking because the rules have no severity field and inventing one would be a design change outside this slice.
- **Advisory only.** A finding never sets a verdict alone; validator output still goes through `evaluateRules`, so canon-exception suppression is unchanged.
- **Calls:** none new. The validator keeps its schema, retry and `MAX_BLOCK_RETRIES = 2`.
- **Failure:** a thrown checker is caught, logged and treated as no findings.
- **Measurement:** free: run the checkers over a hand-built entity-snapshot fixture with known answers (the validator known answers in `structured.json` contain no status cases, so they cannot measure this), and over local chapter entity snapshots on the local stack. Report agreement, false positives and misses. Paid (owner-gated): a 10-turn A/B, `code_assist` on and off.
- **Switch-off:** `passes.validator_rules`. **Migration:** none.

### D3. Slice 2: lexical retrieval, arcs by code, and embedder routing

**Full-text RPC** (`drafts/arc_summaries_search_vector.sql`): adds a summary-only generated column `chapters.summary_search_vector` (the existing `chapters.search_vector` includes prose and therefore GM notes, so it is not used), a generated `arc_summaries.search_vector`, a GIN index on each, and `match_summaries_fts(p_story_id, p_query, p_entity_ids, p_match_count)`:

```
score = ts_rank_cd(summary vector, websearch_to_tsquery('english', p_query))
      + 0.3 * (chapters.entity_ids overlaps p_entity_ids)
      + 0.1 * (turn_number / max live turn_number)
```

- **Live only, in SQL.** A chapter is returned only when it is live and no non-live chapter shares its turn number (the app's exclusion is by turn number, so the SQL matches it). An arc is returned only when no non-live chapter lies inside its range. Hidden, archived and rolled-back chapters are all excluded. This is a decided requirement, not an owner option: it is the project's single live-chapter definition.
- Ties break by score, then latest `to_chapter`, then chapters before arcs.
- `security definer`, `set search_path = public, extensions, pg_temp`, execute revoked from `public`, `anon` and `authenticated` and granted to `service_role`. There is no in-function authorization check, so the caller must pass a `story_id` it has already authorized; that is a requirement on the caller.
- The draft is idempotent (`add column if not exists`, `create index if not exists`, `create or replace function`).

**Dispatch.** `retrieveRelevantSummaries` dispatches on the resolved `passes.retrieval` through a table of `{ fts, vector, hybrid }` functions. `embedText` moves inside the `vector` and `hybrid` entries, so the `fts` path never calls it. The `shouldSkipRetrieval` check at `turns.ts:~1438` moves behind the mode resolution, because it only describes whether the embedder can run. The `fts` entry still passes its rows through `onlyLiveChapters` / `arcTouchesNonLive` as a defence in depth, and the RPC rows are parsed with a zod row schema. An RPC error throws as today and the turn's existing catch continues with no summaries.

**Hybrid.** Fetch `k * 3` from each side (k = requested count, matching `OVERFETCH`), merge by reciprocal rank fusion with constant 60, break ties by the FTS rank, then the latest chapter. When the embedder is unusable, hybrid runs as `fts`.

**Vector RPCs** (`drafts/match_summaries_live_only.sql`, task 2.7). This draft adds the same live filter to `match_chapter_summaries` and `match_arc_summaries`, so their top-K is computed over live rows. That changes vector retrieval for existing stories: a story with many non-live chapters can get different, usually more, live results than the app-side filter leaves today. The app-side over-fetch already keeps results correct, so this is an improvement, not a fix, and it is held as its own reviewed task behind owner decision 7. `OVERFETCH` stays as it is either way.

**Embedder routing (bug fix).**

- A pure `isRoutableEmbedder(modelId, hasOpenRouterKey)` treats an embedder as usable only when `embedText` can route it: an OpenRouter id with a key. `ollama/`, `agy/` and `claude-code/` are not usable. Option A is decided: a real Ollama route would need a vector-dimension migration, which this change excludes; only "build an Ollama route later?" remains, as owner decision 4.
- Wiring it into `shouldSkipRetrieval`, the deployment preflight and the turn path changes behaviour for existing stories whose embedder is unusable: today they get no retrieved summaries; afterwards they get FTS results. That is owner decision 5: (A) silent fallback to FTS, (B) FTS plus a visible notice in Settings that the embedder cannot be called (recommended), or (C) keep today's behaviour until the owner edits the story. Task 2.3a builds the pure check unwired; task 2.3b wires it after the decision.
- The settings action rejects saving an unusable embedder only when the embedder value changes, so saving another setting on an old story does not fail.

**Mode switches do not backfill.** Chapters written under `fts` have a null embedding; the vector RPC skips them. A story switched to `vector` therefore retrieves only chapters that were embedded. A story switched to `fts` uses the summary vectors, which exist for every summarised chapter. No backfill job is in this change (owner decision 6, recommendation no; a backfill would be a paid embedding run).

**Summary persistence (bug fix).** `MemoryOutcome` gains `embedding: number[] | null`. `generateChapterMemory` returns the summary when embedding throws or is skipped (mode `fts` or unusable embedder). `persistChapterMemory` writes the summary with `embedding = null` and `memory_status = 'complete'`. A billed embedding failure still writes its usage row (rule 8).

**Arc summaries in code.** `buildArcSummaryText(chapters)` is a pure function in `lib/memory/arc-compaction.ts`. Per chapter, in turn order: parse the first line as `what_happened` and the `Changed:` line as `what_changed`; emit `Ch N: <what_happened>` plus changes; drop duplicate change clauses; truncate to `ARC_SUMMARY_CHAR_BUDGET = 2400` characters, keeping the latest chapters. An unparseable summary contributes its first 300 characters with whitespace collapsed to single spaces. It is built unwired first (2.5a), then used for `fts` stories (2.5b), inserting with `embedding = null` and making no model call.

**Measurement:** free: top-5 overlap between vector and FTS over local chapters with stored embeddings, using recorded query embeddings; no new embedding. Paid (owner-gated): a 10-turn blind narration A/B.

**Switch-off:** `passes.retrieval`.

### D4. Slice 3: moderation pre-filter

`lib/moderation/prefilter.ts` exports `prefilterSubmissions(submissions, rating, storyTerms)`, returning `{ tripped, matches }`.

- **Term packs:** `MODERATION_TERM_PACKS` in `lib/moderation/term-packs.ts`, keyed by content rating. Lower ratings include higher-rating terms; `mature` keeps the hard categories. Normalisation: case, NFKC, digit and letter substitutions. The existing no-genre-literals test covers the pack files.
- **Per-story terms in a GM-only table** (`drafts/story_moderation_terms.sql`). The terms may name plot points, so they are not a column on `stories` (RLS does not hide columns). The table `story_moderation_terms` has one row per story; RLS is enabled in the creating migration; select is `can_read_private_story(story_id)`; insert, update and delete by `authenticated` are refused; the owner/GM settings action writes with the service-role client. This is decided by the privacy design, not an owner option.
- **Terms reach the frozen claim.** The same migration replaces `begin_turn_moderation` with the same signature and owner (so `guard_moderation_completion` keeps trusting it), adding `moderation_terms` to the captured `moderation_config`. The pre-filter reads rating and terms from the claim only. A claim without the key means the pack alone. A retry with an unchanged hash reuses the claim, so it sees the same terms; `continue_fight_turn` copies the parent's config, so fight continuations inherit them. Reading the terms table at prefilter time was rejected because it would break the frozen-inputs guarantee the claim exists for.
- **Flow under `prefilter`:** not tripped records `pass` through `complete_turn_moderation` with reason `prefilter`, no model call, no usage row, no schema change; tripped calls `moderateTurnSubmissions` as today with the matches as context; a pre-filter exception counts as tripped.
- **Fail-open stays narrow.** The moderator fails open to `flag`/`degraded` only on `StructuredOutputError`, as today. Budget, network and timeout errors stay retryable through `fail_turn_moderation`. Widening fail-open would let unmoderated text generate during a provider outage; the retryable path loses nothing because submissions persist (rule 4).
- **Measurement:** free: the moderator known answers in `structured.json` hold 2 positive cases (one `flag` that is a prompt injection and one `block`). The fixture test reports each case separately and asserts recall only on cases a term list can catch; with n = 2 it is a smoke test, not a safety proof. The gate is the owner-gated 50-submission adversarial paid test.
- **Switch-off:** `passes.moderation`. Ships opt-in.

### D5. Slice 4: post-publication bookkeeper (DEFERRED)

The slice is specified as target behaviour but deferred. No 4.x task is buildable until all of these are resolved in a revised change and reviewed by a different model:

1. Owner decision 2: superseding the prior rule that the digest "MUST NOT contain entity diffs".
2. `claim_bookkeeper_job` declares `returns table (story_id ...)`, whose output variable shadows table columns inside plpgsql; every column reference must be qualified or the outputs renamed.
3. The draft increments both queues' `attempt_count` on one claim, coupling their retry budgets; each queue must count only its own section's attempts.
4. Release to `queued` is code-side and not atomic; it needs a `release_bookkeeper_job(p_extraction_job_id, p_memory_job_id, p_extraction_outcome, p_memory_outcome)` RPC.
5. The two-row lock order must match the legacy `claim_extraction_job` / `claim_memory_job` callers, proved by a concurrency test; the legacy functions must stay unchanged.
6. Re-entry after a partial failure: only the failed section is retried, an applied diffs section is never re-applied, and each applied diff keeps exactly one `entity_history` row.
7. Exporting the shared apply helper from `extraction-worker.ts` needs a regression test on the legacy path.

The design otherwise stands as written before: one `chapter_bookkeeper` role resolving through `model_config` and falling back to the summarizer's model; per-section zod parsing with one single-purpose re-ask per invalid section; diffs through `apply_entity_update`; started with `after()` after the publication commit; GM-stripped prose with no arc, beat or private canon text. The private beat check stays a separate `beat_checker` call; that is a decided requirement from the prior change, not an owner option. `drafts/claim_bookkeeper_job.sql` is marked DEFERRED with these defects in its header.

### D6. Slice 5: author-tier settings presentation

- `model-settings.tsx` already renders one `TierModelPicker` per tier; every tier also renders all of its `RoleModelPicker`s open. This slice wraps each tier's role grid in a collapsed `<details>` titled "Advanced: per-role models (N overridden)", open by default only when N > 0.
- New pass selects join the Pass options block, but a select renders only once the slice implementing its key has shipped; `post_publish` stays hidden while slice 4 is deferred. Depends on task 0.1.
- No new role ids; adding `chapter_bookkeeper` early would add a visible picker that does nothing, which is one reason 4.1 is deferred with the rest of slice 4.

## Risks / Trade-offs

- **Prefilter misses a flag.** Ships opt-in; a pre-filter error counts as tripped; the paid adversarial test runs before any default flips. The free fixture is too small to prove safety.
- **FTS ranks worse than vectors for paraphrased recall.** `hybrid` stays available, and recent chapters still come in as full prose.
- **Mode switches without backfill** leave a `vector` story blind to chapters written under `fts`. Disclosed in Settings copy and owner decision 6.
- **Code checks wrong on unusual status words.** Advisory only; vocabulary is data.
- **Prompt growth.** The must-not list is capped at 8 lines with an explicit overflow rule.
- **Replacing `begin_turn_moderation`.** The guard trusts it by signature and owner; the migration keeps both and re-asserts the grants, and the task tests the guard still accepts its writes.

## Migration Plan

All SQL is draft only, under `openspec/changes/model-call-reduction/drafts/`. Each draft names a placeholder file `2026112400XXXX_<name>.sql`; the implementer replaces `XXXX` with the next free number above `20261124000005` (or a later date) when the task runs, copies the draft to `supabase/migrations/`, and runs, locally: `supabase db reset`, `supabase/tests/rls_coverage.sql`, and `supabase db advisors`. Every draft is idempotent.

| Draft | Task | Status |
|---|---|---|
| `arc_summaries_search_vector.sql` | 2.1 | Ready to copy |
| `match_summaries_live_only.sql` | 2.7 | Held for owner decision 7 |
| `story_moderation_terms.sql` | 3.4 | Ready to copy |
| `stories_moderation_terms.sql` | none | SUPERSEDED, kept for history |
| `claim_bookkeeper_job.sql` | none | DEFERRED with slice 4 |

Rollback is per slice: set the pass key back. The drafts add columns, indexes, functions and one table; `begin_turn_moderation` with a terms key is backward compatible because a missing key means the pack alone.

## Decided requirements (formerly owner decisions)

- Retrieval excludes hidden, archived and rolled-back chapters, and arcs touching them (project live-chapter definition).
- The private beat check stays a separate `beat_checker` call (prior change spec).
- Per-story moderation terms go in a GM-only table, never a `stories` column (privacy design).
- Full-text retrieval ranks by summary-only vectors, never by prose.
- Embedders that `embedText` cannot route (`ollama/`, `agy/`, `claude-code/`) are not usable (option A).

## Open owner decisions

1. **Validator compact and canon combined for new stories.** Recommendation: not in this change; decide after the bake-off.
2. **Slice 4 supersedes "Digest MUST NOT contain entity diffs".** Recommendation: yes, but only when slice 4 is un-deferred.
3. **Automatic image prompts as a bookkeeper section.** Recommendation: no.
4. **Build an Ollama embedding route later** (a separate change with a dimension migration). Recommendation: not now.
5. **Existing stories whose embedder is unusable.** Today they retrieve nothing. (A) silent fallback to FTS; (B) FTS plus a visible Settings notice (recommended); (C) keep today's behaviour until the story is edited.
6. **Backfill on a mode switch.** Recommendation: no backfill; disclose in Settings that a switch to `vector` only sees embedded chapters.
7. **Apply the live-only filter to the vector RPCs** (`match_summaries_live_only.sql`). It changes vector top-K for existing stories. Recommendation: yes, after 2.2 ships, as its own reviewed migration.
8. **Default flips after the paid tests:** retrieval `fts`, moderation `prefilter`, validator_rules `code_assist` for new stories (and post_publish `bookkeeper` if slice 4 ships). One decision per slice, with that slice's report in hand.

## Build-order check

Every slice modifies a shipped phase: Phase 1 (turn loop, moderation), Phase 4 (memory) and Phase 6 (validation and gatekeeping). Nothing pulls Phase 7 or Phase 8 forward. Suggested order: 0, 2, 1, 3, 5; slice 4 stays deferred.
