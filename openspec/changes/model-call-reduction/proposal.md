## Why

The model-role audit (`handoffs/2026-11-24-done-model-role-audit.md`) found that a normal turn makes more model calls than the work needs. Some calls repeat work code can do: rule checks on status fields, a moderation pass on clean text, and retrieval embeddings that are either paid per turn or silently fail. Others could share one call: the post-publication bookkeeping. The owner approved the direction. This change specifies stages 0-4 of the audit as five slices that can each ship alone, plus one small settings slice.

The audit's claims were checked against the code before this change was written. Several were wrong or incomplete and are corrected here; the done note `handoffs/2026-11-24-done-model-call-reduction-plan.md` lists them:

- `publish_chapter` no longer fills `image_prompt_queue`. It was dropped in `20260826000003`, and the comment at `apps/web/src/lib/engine/image-prompts.ts:22-26` is stale. So automatic image-prompt calls are 0 today.
- Beats that have not fired yet are GM-private: `stripPrivateArcDirection` shows players fired beats only (`apps/web/src/lib/engine/world-authoring.ts`). Entity diffs and summaries are visible to players. The prior change's spec requires private beats to be evaluated in an isolated `beat_checker` call. So Stage 4 merges the extractor and the summarizer (2 calls become 1), not "4 become 1", and the beat check stays separate.
- Arc summaries cannot "join 12 `what_changed` fields". Only the formatted summary text is stored in `chapters.summary`. The code arc builder parses that text.
- In the summary, `who_was_involved` and `what_changed` are string arrays, not strings. The merged schema reuses `chapterSummarySchema` unchanged.
- The tier pickers the audit asks for already exist (`apps/web/src/app/stories/[storyId]/model-settings.tsx`, `tier-model-picker.tsx`). The remaining work is to collapse each tier's role pickers so that the author tier reads as one setting.
- The ollama/agy embedder bug is real, and worse than the audit says. The policy treats an `ollama/` embedder as usable, but `embedText` always posts to OpenRouter. On top of that, `generateChapterMemory` throws away the already-paid summary when embedding fails.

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
| 2. Lexical retrieval and arcs by code | 1 embedding per turn (or nothing at all if the embedder is unusable), 1 embedding per chapter, 1 summarizer call and 1 embedding per 12 chapters | 0 embeddings by default; 0 arc calls | New stories get FTS; existing stories with an unusable embedder fall back to FTS |
| 3. Moderation pre-filter | 1 moderator call per turn | 0 calls unless the filter trips | Opt-in (`passes.moderation`) |
| 4. Post-publication bookkeeper | extractor + summarizer = 2 calls; the beat check (when beats are pending) is a third | 1 call for diffs and summary, plus a re-ask only for a section that fails validation. The beat check stays its own call. | Opt-in (`passes.post_publish`) |
| 5. Author-tier settings | Tier pickers already exist (prior change task 1.3), but each tier shows all of its role pickers open underneath, so the author tier still looks like five settings | The author tier reads as one control; each tier's role pickers are collapsed under Advanced, with an override count | Presentation only |

Each slice has:

- its own per-story switch under `model_config.passes`;
- a free measurement on recorded fixtures or existing chapters;
- a paid test that the owner must approve before any default flips.

An absent pass key keeps today's behaviour. There is one deliberate exception: when the configured embedder cannot be called, retrieval falls back to FTS instead of returning nothing.

## Capabilities

### New Capabilities

- `gatekeeper-batch-default`: new stories are created with `passes.gatekeeper = 'batch'`. Existing stories are unchanged.
- `deterministic-validator-checks`: a code checker for `standard.dead_entity_acts`, `standard.destroyed_stays_destroyed` and `standard.capability_gating`, dispatched by rule id. It takes status vocabulary from data and produces a "must not" list for the narrator plus advisory findings for the validator.
- `lexical-retrieval`: Postgres full-text plus entity-overlap retrieval of chapter and arc summaries. Arc summaries are built in code. The chapter summary persists even when embedding fails or is skipped. Only embedders that can actually be routed count as usable.
- `moderation-prefilter`: a data-driven term and pattern pre-filter keyed by content rating, with optional per-story terms. The moderator model is called only when the filter trips.
- `post-publication-bookkeeper`: one `chapter_bookkeeper` call returns the entity diffs and the chapter summary. Each section is validated and retried separately. The call runs after publication and never blocks it. The private beat check stays a separate, isolated `beat_checker` call.
- `author-tier-settings`: the settings page shows tier pickers first, with the author tier as one control. Per-role pickers sit in a collapsed Advanced section. Role ids stay in `usage_log`.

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

1. Should new stories also default to `validator = 'compact'` and `canon = 'combined'`, as the audit's Stage 0 proposed? Recommendation: not in this change. Keep Stage 0 to the batch gatekeeper only, and decide the other two after the existing bake-off.
2. Should FTS retrieval exclude hidden chapters as well as rolled-back ones? Recommendation: yes. Exclude both, as `search_story` already does.
3. Should Stage 4 supersede the prior change's rule that the digest "MUST NOT contain entity diffs"? Recommendation: yes, but build the bookkeeper last and turn it on only after the paid test.
4. Should automatic image prompts come back as a bookkeeper section? Recommendation: no. Keep them on-demand (0 calls today), and revisit after Stage 4 ships.
5. Should the beat check stay its own call? The brief asked for beats to be merged into the bookkeeper, but every pending beat is GM-private. Recommendation: keep it isolated, as the prior change's spec requires. Stage 4 then saves 1 call per chapter. The beat check already costs nothing when no beats are pending.
6. Ollama embedder: option A, reject it and use FTS; or option B, build an Ollama embedding route? Recommendation: A.
7. Should per-story moderation terms ship, with a nullable column? Recommendation: yes, but as the last task of Slice 3. The rating packs alone are enough to ship. A column on `stories` can be read by every story member; if the list must be hidden from players, use an owner/GM-only table instead.

## Impact

- **Code:** `apps/web/src/lib/ai/roles.ts`, `apps/web/src/lib/engine/stories.ts`, `apps/web/src/lib/engine/validator.ts`, `apps/web/src/lib/engine/rules/` (new code-check module), `apps/web/src/lib/memory/` (retrieval, generate, arc-compaction, retrieval-policy), `apps/web/src/lib/engine/turns.ts`, `apps/web/src/lib/moderation/` (new prefilter module), `apps/web/src/lib/engine/bookkeeper.ts` (new), `apps/web/src/app/stories/[storyId]/model-settings.tsx`, `apps/web/src/app/stories/[storyId]/settings-actions.ts`.
- **Database:** draft SQL only, in `openspec/changes/model-call-reduction/drafts/`. The implementer copies each draft into a new timestamped file in `supabase/migrations/` when that task runs. No migration is written by this change.
- **Docs:** `docs/docs/reference/model-roles.md`, plus the memory and turn-loop architecture pages.
- **Cost:** with all slices on, a normal 3-player turn with retrieval enabled makes about 6 fewer calls:
  - gatekeeper: -2
  - moderation: -1 when the filter does not trip
  - bookkeeper: -1
  - query embedding: -1
  - chapter-summary embedding: -1

  There is also one fewer summarizer call and one fewer embedding every 12 chapters. No default model changes.
