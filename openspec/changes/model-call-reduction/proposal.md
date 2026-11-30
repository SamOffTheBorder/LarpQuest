## Why

The model-role audit (`handoffs/2026-11-24-done-model-role-audit.md`) found that a normal turn makes more model calls than the work needs. Some calls repeat work code can do: rule checks on status fields, a moderation pass on clean text, and retrieval embeddings that are either paid per turn or silently fail. Others could share one call: the post-publication bookkeeping. The owner approved the direction. This change specifies stages 0-4 of the audit as five slices that can each ship alone, plus one small settings slice.

The audit's claims were checked against the code before this change was written. Several were wrong or incomplete and are corrected here; the done note `handoffs/2026-11-24-done-model-call-reduction-plan.md` lists them:

- `publish_chapter` no longer fills `image_prompt_queue`. It was dropped in `20260826000003`, and the comment at `apps/web/src/lib/engine/image-prompts.ts:22-26` is stale. So automatic image-prompt calls are 0 today.
- Beats that have not fired yet are GM-private: `stripPrivateArcDirection` shows players fired beats only (`apps/web/src/lib/engine/world-authoring.ts`). Entity diffs and summaries are visible to players. The prior change's spec requires private beats to be evaluated in an isolated `beat_checker` call. So Stage 4 merges the extractor and the summarizer (2 calls become 1), not "4 become 1", and the beat check stays separate.
- Arc summaries cannot "join 12 `what_changed` fields". Only the formatted summary text is stored in `chapters.summary`. The code arc builder parses that text.
- In the summary, `who_was_involved` and `what_changed` are string arrays, not strings. The merged schema reuses `chapterSummarySchema` unchanged.
- The tier pickers the audit asks for already exist (`apps/web/src/app/stories/[storyId]/model-settings.tsx`, `tier-model-picker.tsx`). The remaining work is to collapse each tier's role pickers so that the author tier reads as one setting.
- The ollama/agy embedder bug is real, and worse than the audit says. The policy treats an `ollama/`, `agy/` or `claude-code/` embedder as usable, but `embedText` always posts to OpenRouter. On top of that, `generateChapterMemory` throws away the already-paid summary when embedding fails.

Revised 2026-11-24 after a different-model review (`handoffs/2026-11-24-done-model-call-reduction-spec-review.md`; changes listed in `handoffs/2026-11-24-done-model-call-reduction-plan-2.md`), and rebased on work that landed since:

- `apps/web/src/lib/memory/live-chapters.ts` is now the single live-chapter definition (hidden, archived and rolled-back all null; an arc touching a non-live chapter is dropped). Retrieval over-fetches 3x and filters app-side. The full-text RPC follows the same definition in SQL.
- The latest local migration is `20261124000005`; `can_read_story` and `can_read_private_story` exist; GM-only data goes in a manager-only table, never a column on `stories`.
- `chapters.search_vector` covers prose, which can carry GM notes, so full-text retrieval uses a new summary-only vector.

## Build-plan phase

This work refactors phases that have already shipped: Phase 1 Generic Core (turn loop, moderation), Phase 4 Memory (retrieval, arc compaction, chapter summaries) and Phase 6 Validation & Gatekeeping (validator, gatekeeper). It brings nothing forward from a later phase.

- Phase 7 Turn Modes and Phase 8 Polish are untouched.
- The settings slice changes only how the existing tier and role pickers are presented.
- No new orchestration infrastructure is added. The merged bookkeeper reuses the existing `extraction_queue` and `memory_queue` rows and the existing post-publish slot.

## What Changes

Per-turn call counts below are for a 3-player turn with no cached rulings, taken from the code.

| Slice | Today | After | Ships as |
|---|---|---|---|
| 0. Batch gatekeeper default | 3 gatekeeper calls (concurrent) | 1 batched call (at most 8 actions per batch) | Default for new stories only |
| 1. Deterministic validator checks | 1 validator call, sometimes a redraft | 1 validator call, fewer redrafts; three rules pre-checked in code | Opt-in (`passes.validator_rules`) |
| 2. Lexical retrieval and arcs by code | 1 embedding per turn (or nothing at all if the embedder is unusable), 1 embedding per chapter, 1 summarizer call and 1 embedding per 12 chapters | 0 embeddings under `fts`; 0 arc calls | Opt-in; FTS default for new stories only after task 2.8 and owner decision 8; existing stories unchanged until owner decision 5 |
| 3. Moderation pre-filter | 1 moderator call per turn | 0 calls unless the filter trips | Opt-in (`passes.moderation`) |
| 4. Post-publication bookkeeper | extractor + summarizer = 2 calls; the beat check (when beats are pending) is a third | 1 call for diffs and summary, plus a re-ask only for a section that fails validation. The beat check stays its own call. | DEFERRED: specified, not buildable until the blockers in design.md D5 are resolved |
| 5. Author-tier settings | Tier pickers already exist (prior change task 1.3), but each tier shows all of its role pickers open underneath, so the author tier still looks like five settings | The author tier reads as one control; each tier's role pickers are collapsed under Advanced, with an override count | Presentation only |

Each slice has:

- its own per-story switch under `model_config.passes`;
- a free measurement on recorded fixtures or existing chapters;
- a paid test that the owner must approve before any default flips.

An absent pass key keeps today's behaviour. The one candidate exception, falling back to FTS when an existing story's embedder cannot be called, is owner decision 5 and is not built until it is answered.

## Capabilities

### New Capabilities

- `gatekeeper-batch-default`: new stories are created with `passes.gatekeeper = 'batch'`. Existing stories are unchanged.
- `deterministic-validator-checks`: a code checker for `standard.dead_entity_acts`, `standard.destroyed_stays_destroyed` and `standard.capability_gating`, dispatched by rule id. It takes status vocabulary from data and produces a "must not" list for the narrator plus advisory findings for the validator.
- `lexical-retrieval`: Postgres full-text plus entity-overlap retrieval of chapter and arc summaries. Arc summaries are built in code. The chapter summary persists even when embedding fails or is skipped. Only embedders that can actually be routed count as usable.
- `moderation-prefilter`: a data-driven term and pattern pre-filter keyed by content rating, with optional per-story terms in a GM-only `story_moderation_terms` table that reach the frozen moderation claim. The moderator model is called only when the filter trips.
- `post-publication-bookkeeper` (DEFERRED): one `chapter_bookkeeper` call returns the entity diffs and the chapter summary. Each section is validated and retried separately. The call runs after publication and never blocks it. The private beat check stays a separate, isolated `beat_checker` call.
- `author-tier-settings`: the settings page shows tier pickers first, with the author tier as one control. Per-role pickers sit in a collapsed Advanced section. Pass selects render only for shipped slices. Role ids stay in `usage_log`.

### Modified Capabilities

None. Every requirement is added in a new capability folder. The behaviour of existing specs is unchanged while the new pass keys are absent.

## Non-goals

- Audit stages 5 and 6: research and premise consolidation, and narrator prompt slimming.
- Jev, or any new model id.
- Any paid bake-off, and any default model change (prior change amendment 5).
- Merging moderation into the gatekeeper call. Stage 3 is the escalate-only form only.
- Restoring automatic image-prompt generation after publication. That is an owner decision; see below.
- Dropping or rewriting the vector columns, or the `vector` extension. Embeddings stay available as `passes.retrieval = 'vector' | 'hybrid'`.
- An Ollama embeddings route. If the owner wants local embeddings, that is a separate change that needs a vector-dimension migration.
- Any change to the validator's member/private split, the turn state machine or the publication RPC.

## Genre, universe and media conditionals

This change adds no conditional on genre, universe or media type (CLAUDE.md rule 1).

- The validator code checks are chosen through a dispatch table keyed by rule id. Capability status vocabulary comes from the progression-model registry; entity terminal-status vocabulary comes from a rule-pack data table.
- Moderation term packs are keyed by content rating (`everyone`, `teen`, `mature`), which is story data, not genre.
- Retrieval ranks by text match, entity overlap and recency. None of these knows what a universe contains.

## Owner decisions

Each decision has a recommendation; the details are in design.md, "Open owner decisions".

1. Should new stories also default to `validator = 'compact'` and `canon = 'combined'`? Recommendation: not in this change; decide after the existing bake-off.
2. Should Slice 4 supersede the prior rule that the digest "MUST NOT contain entity diffs"? Recommendation: yes, but only when Slice 4 is un-deferred.
3. Should automatic image prompts come back as a bookkeeper section? Recommendation: no.
4. Should an Ollama embedding route be built later, as its own change with a dimension migration? Recommendation: not now. (Rejecting unroutable embedders, option A, is decided.)
5. Existing stories whose embedder is unusable retrieve nothing today. (A) silent fallback to FTS, (B) FTS plus a visible Settings notice, or (C) keep today's behaviour until the story is edited? Recommendation: B.
6. Backfill embeddings when a story switches retrieval mode? Recommendation: no; disclose in Settings that a switch to `vector` only sees embedded chapters.
7. Apply the live-only filter to the existing vector RPCs? It changes vector top-K for existing stories. Recommendation: yes, after task 2.2, as its own reviewed migration.
8. Default flips after the paid tests, one per slice. Recommendation: decide each with its measurement report.

Decided, no longer owner options: retrieval excludes hidden, archived and rolled-back chapters and arcs touching them; the private beat check stays a separate `beat_checker` call; per-story moderation terms live in a GM-only table.

## Impact

- **Code:** `apps/web/src/lib/ai/roles.ts`, `apps/web/src/lib/engine/stories.ts`, `apps/web/src/lib/engine/validator.ts`, `apps/web/src/lib/engine/rules/` (new code-check module), `apps/web/src/lib/memory/` (retrieval, generate, arc-compaction, retrieval-policy), `apps/web/src/lib/engine/turns.ts`, `apps/web/src/lib/moderation/` (new prefilter module), `apps/web/src/lib/engine/bookkeeper.ts` (new), `apps/web/src/app/stories/[storyId]/model-settings.tsx`, `apps/web/src/app/stories/[storyId]/settings-actions.ts`.
- **Database:** draft SQL only, in `openspec/changes/model-call-reduction/drafts/`, each idempotent and named with a placeholder timestamp above `20261124000005`. The implementer copies each draft into a new timestamped file in `supabase/migrations/` when that task runs. No migration is written by this change. Ready drafts: the full-text RPC (2.1) and the GM-only moderation terms table with the `begin_turn_moderation` replacement (3.4). Held: the live-only vector RPCs (2.7, owner decision 7). Superseded: the `stories` column draft. Deferred: the bookkeeper claim.
- **Docs:** `docs/docs/reference/model-roles.md`, plus the memory and turn-loop architecture pages.
- **Cost:** with all slices on, a normal 3-player turn with retrieval enabled makes about 6 fewer calls:
  - gatekeeper: -2
  - moderation: -1 when the filter does not trip
  - bookkeeper: -1 (only if the deferred Slice 4 ships)
  - query embedding: -1
  - chapter-summary embedding: -1

  There is also one fewer summarizer call and one fewer embedding every 12 chapters. No default model changes.
