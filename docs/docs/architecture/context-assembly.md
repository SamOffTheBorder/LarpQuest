---
sidebar_position: 5
title: Context Assembly
---

# Context Assembly

```
assembleContext(story, turn) -> string
```

The single most important function in the codebase. Everything about long-story coherence comes down to what this function puts in front of the narrator.

It is a **pure function**: same inputs, same output, no writes. A failed generation leaves no context residue, and the assembled prompt is never stored — a stored context goes stale immediately, and stale context is exactly the drift the architecture exists to prevent.

## What it assembles

```
assembleContext(story, turn):
  ALWAYS:
    - Canon Bible (compressed; full rules, condensed lore)
    - Entity Schema
    - All entities with status = active
    - World ledger (deaths, destructions, unresolved threads, active threats)
    - Story tone/style directives

  RECENT:
    - Last N chapters in full prose (default 2–3)

  RETRIEVED:
    - Top-K chapter summaries by vector similarity to current turn input
    - Biased per universe context_policy

  CURRENT:
    - This turn's scene setup
    - All player submissions
    - Any Gatekeeper rulings from this turn
```

The four groups are ordered by how reliably they must be present. `ALWAYS` content is the world's current truth and is never dropped. `RECENT` is continuity. `RETRIEVED` is relevant history. `CURRENT` is what the chapter must actually address.

The current-turn section renders submissions twice for two distinct consumers: the existing numbered **Player actions** block gives the narrator the raw turn input, while **Player Choices This Turn** pairs each character name with its action in the exact source shape a `campaign` chapter needs to echo. Both remain fenced as untrusted user content. With no submissions, the choices section explicitly says `(none)`.

### Story Direction (GM-authored)

When a story has a GM-authored [arc plan](/architecture/schema-system#the-world-tab), the current-turn section also carries a **Story Direction (GM-authored)** block, listing every arc the GM has marked **Active now**. Story arcs and per-character arcs run in parallel — there is no per-track selection. `liveArcs(plan)` is simply `plan.filter(a => a.active)`; `track` is an organisational label and `startsAfter` a planning hint, neither affects what is live. `buildTurnContext` maps the active arcs to `arcDirections`; `assembleContext` renders one block per arc (name, kind, `track`, one-paragraph summary, main-character list), with no branch on chapter format. When more than one arc is active the block opens with a line saying the arcs run in parallel. It always ends with an explicit *context, not an instruction* line — the narrator is told not to force any arc to begin this turn. In the `campaign` structural tail, the open-threads guidance points at this section (one or more concurrent arcs) when it is present. A story with no arc plan, or with no arc marked active, gets no such section.

**Visibility and scheduled beats.** An arc carries `visibility` — `shared` or `gm_private`. Visibility is *not* a live filter: a `gm_private` arc that is `active` still drives the narrator, exactly like a shared one. It is applied at two other points instead. At **read time**, `getArcPlan` strips `gm_private` arcs for anyone who is not owner or GM (`getArcPlanForEngine` keeps everything, for engine-internal callers). For **player-facing assembly** — recap, summaries, end-of-chapter options, export — `stripPrivateArcDirection` is the single named function that keeps only shared arcs and, within them, only `fired` beats. It mirrors how `stripGmNotes` splits chapter prose for readers vs. the model. The narrator's Story Direction block additionally lists any `armed` scheduled beat on a live arc (its summary and trigger) with an explicit *do not foreshadow or announce* instruction — the beat surfaces only inside the prose, and only if the scene genuinely produces its trigger. An `armed` or `pending` beat never reaches a player-facing surface.

## Context policy

Retrieval is tuned per universe, because different genres need different history:

```json
{
  "recent_chapters": 3,
  "retrieved_chapters": 5,
  "retrieval_bias": "precedent|information|emotional|thematic",
  "canon_compression": "full|summary|rules_only",
  "token_budget": 24000
}
```

| Bias | For | The question it answers |
|---|---|---|
| `precedent` | Action universes | "How did this power work before?" |
| `information` | Mysteries | "What has been revealed, and to whom?" |
| `emotional` | Drama | "What is the history between these characters?" |
| `thematic` | Literary | "What motifs are running?" |

A mystery retrieving on emotional similarity would surface the wrong chapters entirely — hence the per-universe setting rather than one global retrieval strategy.

## Per-chapter artifacts

On publish, each chapter generates the material assembly later draws on:

- **Full prose** — for humans
- **Structured summary** — what happened, who was involved, what changed
- **Embedding** — of the *summary*, not the prose
- **Extracted diffs** — the state changes
- **Entity index** — which entities appeared, for filtered retrieval

:::tip Embed the summary, not the prose
A summary embeds what the chapter *was about*. Prose embeds its incidental vocabulary — a fight scene and an unrelated argument can look similar in embedding space because both are tense and loud. The summary is the better retrieval signal.
:::

## Token budget

When assembled content would exceed the budget, the function drops in a defined priority order rather than truncating mid-structure:

1. Oldest full-prose chapters go first
2. Entity state, world ledger, and current submissions are retained
3. Whole records are dropped, never half an entity or half a chapter
4. If required content alone exceeds the budget, raise an explicit error naming what could not fit — never silently send an over-budget prompt

## Long-story compaction

Beyond roughly 50 chapters, linear context growth becomes untenable. The system generates **arc summaries** — one per 10–15 chapters — and retrieves at two granularities:

- **Arc granularity** for distant history
- **Chapter granularity** for recent history

This keeps assembled context roughly constant as a story grows, which is what allows a 100-chapter campaign to run on the same budget as a 20-chapter one.

## What's implemented (Phase 4)

Retrieval, canon compression, and arc compaction are implemented, exactly on the Phase 1 signature — no caller needed to change. `assembleContext` still performs no writes and no database reads; the caller (`buildTurnContext` in `turns.ts`) resolves the pinned universe version's `context_policy`, runs retrieval, and resolves compressed canon-bible text upstream, then hands `assembleContext` plain data to render. See [Memory & Context](/architecture/memory-and-context) for the generation, retrieval, and compaction mechanics behind what this function receives.

One difference from the design sketch above: `RETRIEVED` biases the *summaries being ranked*, not the ranking function itself. `retrieval_bias` shapes the prompt used to generate a chapter or arc summary (see [Memory & Context](/architecture/memory-and-context#retrieval-bias-is-a-prompt-instruction-not-a-ranking-strategy)) — the similarity search itself is one code path, unconditional on genre, universe, or bias, per CLAUDE.md's non-negotiable #1.

Gatekeeper rulings in `CURRENT` remain a Phase 6 addition — not present in the assembled prompt yet.

## GM notes are not story, and never enter context

A chapter's prose can carry `**GM note on this chapter's shape:** …` paragraphs — a GM's out-of-fiction structural reasoning, at the chapter top or between sections. Imported campaigns (`campaign-importer.ts`) bring these in verbatim as part of `chapters.prose`.

They are a *rendering* and *prompt* concern only, handled by `stripGmNotes` (`lib/markdown/gm-notes.ts`):

- **`renderChapter`** (the recent-chapters section here) strips them before a chapter's prose goes into the Narrator's context. Also stripped anywhere else a chapter's prose reaches a model: the [baseline](/architecture/turn-loop) regeneration, an in-place [chapter revision](/architecture/chapter-lifecycle), extraction, and summarization. A GM note never influences generated content.
- **The reader UI** removes them from the flowing prose for everyone. For owner/GM only, each note re-appears as a collapsed "GM note" aside at the spot it occupied; players, spectators, the public share view, and exports see the cleaned prose with no trace of the note.
- **`chapters.prose` on disk is unchanged** — the note text stays in the row as the durable record; every user- and model-facing surface filters at read time.

Note: an in-place AI revision of a chapter drops that chapter's GM note (it is not prose to rewrite); the owner can re-add one via manual edit.

## Phase 1 form (superseded)

Phase 1 shipped this function with **no retrieval and no compression** — active entities, world ledger, tone, recent chapters, scene setup, submissions. It used the signature Phase 4 kept, which is why the sections above landed without touching a single existing caller.
