# Done note: model-call-reduction plan

**By:** Claude subagent (Opus), planner lane  **Date:** 2026-11-24  **Source:** `handoffs/2026-11-24-done-model-role-audit.md` (Manager brief passed in the prompt)

## Result

Done. The OpenSpec change `openspec/changes/model-call-reduction/` is complete (4/4 artifacts) and validates. No code, migrations or database changes were made.

## What was done

- `openspec/changes/model-call-reduction/.openspec.yaml`
- `openspec/changes/model-call-reduction/proposal.md`: why, the phase, a slice table with call counts, capabilities, non-goals, genre conditionals and owner decisions 1-7.
- `openspec/changes/model-call-reduction/design.md`: pass keys D0 and the new-story seam, then D1-D6 per slice. Each call has its role, Zod schema and its behaviour on timeout, invalid output and retry exhaustion. Also the RLS notes, risks, migration plan, open decisions 1-8 and the build-order check.
- `openspec/changes/model-call-reduction/specs/` holds six ADDED capability deltas, 24 requirements in all, each with at least one scenario:
  - `gatekeeper-batch-default`
  - `deterministic-validator-checks`
  - `lexical-retrieval`
  - `moderation-prefilter`
  - `post-publication-bookkeeper`
  - `author-tier-settings`
- `openspec/changes/model-call-reduction/tasks.md`: 27 tasks in sections 0-6, each at most 120 minutes. Every database task names its migration file. Paid tests are owner-gated and sit outside the tasks.
- `openspec/changes/model-call-reduction/drafts/` holds draft SQL only. Nothing is in `supabase/migrations/`.
  - `arc_summaries_search_vector.sql`: a generated `search_vector` and GIN index on `arc_summaries`, plus `match_summaries_fts`. The function skips rolled-back and hidden chapters, is security definer with a pinned search_path, and has execute revoked.
  - `claim_bookkeeper_job.sql`: claims the `extraction_queue` and `memory_queue` rows for a chapter both or neither, using skip locked and stale-claim recovery.
  - `stories_moderation_terms.sql`: an optional nullable jsonb column, capped at 200 entries.

## Slices in order (suggested ship order 0, 2, 1, 3, 5, 4)

| Slice | Size | Switch (`model_config.passes`) | Saves per 3-player turn | Free measurement | Paid test (owner-gated) |
|---|---|---|---|---|---|
| 0. Batch gatekeeper default | S | `gatekeeper` (new stories get `batch`) | 2 calls (cost, not latency: today's calls are already concurrent) | Mocked call count plus parsing the recorded known answers | Bake-off: per_action vs batch |
| 2. Lexical retrieval, arcs by code, embedder fix | M | `retrieval` fts / vector / hybrid (new stories get `fts`) | 1 query embedding, 1 chapter embedding, plus 1 summarizer call and 1 embedding per 12 chapters | Vector vs FTS top-5 on existing local embeddings, no new embedding calls | 10-turn blind narration A/B |
| 1. Deterministic validator checks | M | `validator_rules` model / code_assist | 0 calls; fewer tokens and redrafts | Checkers run over the validator known answers and local snapshots | 10-turn A/B of redrafts and tokens |
| 3. Moderation pre-filter | M | `moderation` model / prefilter | 1 call when the filter does not trip | 100% recall on the recorded flag/block cases | 50 adversarial submissions |
| 5. Settings presentation | S | n/a (UI) | 0 | Mocked catalog render | none |
| 4. Post-publication bookkeeper | L | `post_publish` separate / bookkeeper | 1 call per chapter | Call count and diff parity on a bookkeeper-shaped fixture | 10-chapter A/B |

An absent key keeps today's behaviour, with one exception: retrieval falls back to FTS instead of returning nothing when the embedder cannot be called. Slice 4 depends on task 2.4, which persists the summary without an embedding.

## Audit claims corrected (checked against the code)

1. **Image prompts are not filled automatically.** `image_prompt_queue` has not been filled since migration `20260826000003`, and the comment at `apps/web/src/lib/engine/image-prompts.ts:22-26` is stale. Automatic image-prompt calls are 0 today, not 1 per chapter.
2. **Stage 4 merges 2 calls, not 4.** Pending beats are GM-private (`stripPrivateArcDirection` in `world-authoring.ts`), and the prior change's spec requires an isolated `beat_checker` call. Only the extractor and summarizer merge (2 calls become 1). The beat check stays separate.
3. **Arc summaries cannot join `what_changed` fields.** Only the formatted text is stored in `chapters.summary`. The code arc builder parses the first line and the `Changed:` line instead.
4. **`who_was_involved` and `what_changed` are string arrays,** not strings. The bookkeeper reuses `chapterSummarySchema` unchanged.
5. **The embedder bug is worse than the audit says.** `embedText` always posts to OpenRouter, even though the policy treats `ollama/` and `agy/` embedders as usable. Separately, `generateChapterMemory` throws away an already-paid summary when embedding fails. Task 2.4 fixes the second problem.
6. **Retrieval leaks excluded chapters.** `match_chapter_summaries` does not filter out `hidden_at` or `rolled_back_at` chapters. The new FTS function excludes both.
7. **Batching the gatekeeper does not cut latency.** Its per-action calls already run concurrently, so batching saves cost only. The audit's Stage 0 also bundled the validator `compact` and canon `combined` defaults; that is split out as owner decision 1.
8. **Stage 1 does not remove a validator call.** It saves tokens and redrafts. Code findings are advisory, and the model validator keeps the final verdict.
9. **Stage 3 is escalate-only and opt-in.** It is not merged into the gatekeeper.
10. **The tier pickers already exist** (`tier-model-picker.tsx`, from task 1.3 of the prior change). Slice 5 only collapses each tier's role pickers under Advanced and adds the new pass selects. Adding a canon select is out of scope.
11. **RLS does not hide columns.** A `stories.moderation_terms` column is readable by every story member, so an owner/GM-only table is offered as the alternative (decision 7).

## Open owner decisions (recommendation in brackets)

1. Should new stories also default to `validator = 'compact'` and `canon = 'combined'`? [Not in this change. Decide after the existing bake-off.]
2. Should FTS exclude hidden chapters as well as rolled-back ones? [Yes, both, matching `search_story`.]
3. Should Stage 4 supersede the prior rule that the digest "MUST NOT contain entity diffs"? [Yes, but build it last and turn it on only after the paid test.]
4. Should automatic image prompts return as a bookkeeper section? [No. Keep them on-demand.]
5. Should the beat check stay its own isolated call? [Yes. Every pending beat is GM-private.]
6. Ollama embedder: A, reject it and use FTS; or B, build an Ollama route, which needs a vector-dimension migration? [A]
7. Should per-story moderation terms ship, as a column or as an owner/GM-only table? [Yes, as the last task of Slice 3. Use the table if players must not see the list.]
8. Default flips after each slice's paid test. [Decide one slice at a time, with the measurement report.]

## Checks

| Check | Result | Output |
|---|---|---|
| `openspec validate model-call-reduction` | pass | `Change 'model-call-reduction' is valid` (exit 0) |
| `openspec validate model-call-reduction --strict` | pass | `Change 'model-call-reduction' is valid` (exit 0) |
| `openspec status --change model-call-reduction` | pass | `Progress: 4/4 artifacts complete ... All artifacts complete!` |
| Scenario headers use exactly 4 hashes | pass | Strict validation passed. |
| Tasks at most 2 h; database tasks name a migration file | pass | Largest task is 90 min. Tasks 2.1, 3.4 and 4.2 name `supabase/migrations/<timestamp>_*.sql`. |

## Failed or skipped

- No code, no tests, no `npm` builds, no database, docker or model calls, and no git writes, all per the brief.
- I wrote no file in `supabase/migrations/`. The SQL drafts have not been executed or syntax-checked against Postgres. Running them, and rls_coverage and the advisors, belongs to the implementer in tasks 2.1, 3.4 and 4.2.
- I did not run a free measurement. Each measurement is a task inside its slice.
- I did not append a line to `handoffs/history/done-notes-log.md`, even though the template asks for it, because the brief limited writes to the openspec folder and this note. The Manager should append it.
- The task timestamps are left as `<timestamp>` placeholders. The latest existing migration is `20261123000031`.

## Review

**Reviewer:** not yet assigned. It must be a different agent from this one, for example Codex B. Suggested focus:

- the SQL drafts: the security definer settings and the both-or-neither claim;
- whether the advisory-only validator findings and FTS-by-default for new stories are acceptable;
- the Slice 4 queue-release path.

## Next

1. Send the change to the Reviewer.
2. Put decisions 1-7 to the owner; decision 8 comes after the paid tests.
3. Then hand Slice 0 (tasks 0.1-0.3) to the Builder.
