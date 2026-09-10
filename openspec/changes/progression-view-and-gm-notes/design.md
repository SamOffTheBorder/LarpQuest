## Context

**Progression.** `progression-models.ts` registers three models in a dispatch table (`none`, `ability_unlock`, `gated_capability_ladder`). The `ProgressionModel` interface exposes only `name` and an optional `validateTransition`. The status-transition tables (`ABILITY_UNLOCK_TRANSITIONS`, `GATED_CAPABILITY_LADDER_TRANSITIONS`) and `allowedCauseTags(config)` are module-private. A universe version already carries `progressionModel` (slug) and `progressionConfig` (opaque jsonb) — `getUniverseVersion` returns both. So the data to render a ladder exists; the model just cannot describe itself.

**GM notes.** Imported NarutoLarp chapters (`campaign-importer.ts` inserts `chapter.body` verbatim as `chapters.prose`) contain `**GM note on this chapter's shape:** …` paragraphs — 7 chapters have one at the top, some (ch. 39, 40, 42, 43) have them between sections. They render inline via `ChapterProse` for every viewer. `renderChapter` in `context.ts` (`### Chapter N\n${chapter.prose}`) feeds the whole prose — GM note included — into the Narrator's "Recent Events" for later turns. `baseline.ts` and `chapter-revision.ts` similarly pass raw chapter prose to a model. `chapters.prose` is the source of truth and is not being rewritten.

Constraints: no engine branch on genre/universe/media type or on progression-model name; no new model role (nothing here calls a model — it removes text from what models see); new persisted state would need RLS through `story_members` — there is none here (no migration).

## Goals / Non-Goals

**Goals:**
- A member can open a per-story tab and see exactly which capability-status transitions the engine will accept for their story, and which cause tags a transition may cite.
- A GM note is out of the reading flow for everyone, one click away for owner/GM at the spot it belonged, and never part of what any model is shown.
- Zero schema change; `chapters.prose` keeps every byte.

**Non-Goals:**
- Editing progression, or adding a model.
- A GM-note authoring field/editor — notes are recognized by their `**GM note …:**` lead-in.
- Rewriting already-generated chapters that absorbed a note into their own prose.
- Per-note visibility — one rule for all notes.

## Decisions

### D1. `ProgressionModel.describe(progressionConfig?)` — additive dispatch-table method

Extend the interface:

```ts
export interface ProgressionModelDescription {
  statuses: readonly string[];
  /** status -> the statuses it may transition to */
  transitions: Readonly<Record<string, readonly string[]>>;
  terminalStatuses: readonly string[];
  /** cause tags a transition may cite; empty when the model does not use them */
  causeTags: readonly string[];
}

export interface ProgressionModel {
  name: string;
  validateTransition?(...): boolean;            // unchanged
  describe?(progressionConfig?: Record<string, unknown>): ProgressionModelDescription | null;
}
```

- `none.describe()` → `null` (no ladder).
- `ability_unlock.describe()` → its six statuses, `ABILITY_UNLOCK_TRANSITIONS`, terminal `['mastered','lost','sealed']`, `causeTags: []`.
- `gated_capability_ladder.describe(config)` → its four statuses, `GATED_CAPABILITY_LADDER_TRANSITIONS`, terminal `['mastered','lost']`, `causeTags: allowedCauseTags(config)`.

The transition tables become the single source for both `validateTransition` and `describe` (derive terminal = statuses whose transition list is empty, so the two cannot disagree). The Progression page calls `resolveProgressionModel(slug).describe?.(config) ?? null` and renders — one code path, no `if (slug === …)`.

*Alternative considered:* a parallel `PROGRESSION_MODEL_DESCRIPTIONS` map. Rejected — a second structure keyed by the same slugs is exactly the drift risk the dispatch-table discipline exists to avoid; the description belongs on the model object.

### D2. GM-note parsing is a pure module, `lib/markdown/gm-notes.ts`

```ts
type GmNoteAnchor = { kind: 'top' } | { kind: 'before-heading'; heading: string };
interface GmNote { anchor: GmNoteAnchor; text: string; }
interface ExtractedGmNotes { cleanedProse: string; notes: GmNote[]; }

export function extractGmNotes(prose: string): ExtractedGmNotes;
export function stripGmNotes(prose: string): string;   // = extractGmNotes(prose).cleanedProse
```

Recognition: split on blank lines into paragraphs (same as `render-narrative`'s block split). A paragraph is a GM note when, after trimming, it matches `^\*\*\s*GM note[^\n*]*:\*\*` (case-insensitive) — the bold `GM note … :` lead-in the importer produced. The whole paragraph is the note text (lead-in stripped for display, kept for the model-strip since it is removed wholesale anyway).

Anchor: if a note paragraph is the first non-empty block, or every block before it is also a note, its anchor is `{kind:'top'}`. Otherwise its anchor is `{kind:'before-heading', heading}` where `heading` is the text of the next `^##\s+` block after it (the section it precedes). If there is no following heading (a trailing note), anchor falls back to `{kind:'top'}` semantics rendered at the end — rare; documented.

`cleanedProse` is the blocks re-joined with the note blocks removed. Pure, unit-tested against: a real ch. 46 top note, a real ch. 40 mid-section note, a two-note chapter, a no-note chapter, and a note whose lead-in casing/spacing varies.

### D3. Rendering: `ChapterProse` gains `showGmNotes`, splits into segments at note anchors

`ChapterProse` currently renders `renderNarrativeMarkdown(children)` as one `dangerouslySetInnerHTML` block. Change: it first runs `extractGmNotes(children)`.

- **Not `showGmNotes`** (players, spectators, share view, export): render `renderNarrativeMarkdown(cleanedProse)` — one block, notes simply gone. Behaviourally identical to today minus the note text.
- **`showGmNotes`** (owner/GM on the story page): render the cleaned prose in segments split at each note's anchor position, with a `<GmNoteAside>` between segments. A `top` note renders its aside before the first segment; a `before-heading` note renders its aside immediately before that heading's segment. Each segment is its own `renderNarrativeMarkdown(...)` call over that slice of `cleanedProse` (the slices are whole-paragraph boundaries, so markdown stays well-formed). `<GmNoteAside>` is a `<details>`-style collapsible, `<summary>` "GM note", body = the note text rendered through `renderNarrativeMarkdown`.

The story page passes `showGmNotes={isGM}`. `share/[token]/page.tsx` and the export never pass it (default `false`).

*Alternative considered:* keep one prose block and float the asides via CSS anchored to headings. Rejected — reliable anchoring needs the note to sit between real DOM siblings; segmenting the render is simpler and keeps the aside in document flow for screen readers.

### D4. Model-facing strip: `stripGmNotes` at every prose→model boundary

- `context.ts` `renderChapter`: `` `### Chapter ${n}\n${stripGmNotes(chapter.prose)}` ``. This is the one that matters most — it is the leak in the current build.
- `baseline.ts`: `priorChapters.map(c => … stripGmNotes(c.prose) …)`.
- `chapter-revision.ts`: both the `recentChapters` slice and the "Chapter N — current text" of the chapter being revised use `stripGmNotes(...)`. A GM note is not prose to revise; after the revision saves, `extractGmNotes` re-anchors nothing (the note was never in the new prose) — acceptable and expected: an in-place AI revision drops the chapter's GM note, which the owner can re-add via manual edit if wanted. Documented.
- Memory/summarization (`memory/generate.ts`): strip before the chapter text goes to the summarizer.

`stripGmNotes` is a cheap regex-driven string pass; no failure mode of its own (a malformed prose just yields fewer or no matches). No model call, no Zod, no retry semantics involved — it only removes text from prompts.

### D5. The Progression page

`app/stories/[storyId]/progression/page.tsx` — server component. `requireUser()`, `getStory(storyId, user.id)` (throws → `notFound()` for a non-member, same as `baseline/[turnNumber]/page.tsx`). If `story.universeId && story.universeVersion`, `getUniverseVersion(...)` → `{ progressionModel, progressionConfig }`; else treat as `none`. `const desc = resolveProgressionModel(slug).describe?.(config) ?? null`.

Render:
- `desc === null` → "Progression is unconstrained" explanatory copy.
- `desc !== null` → the model name, a ladder (each status as a node with arrows to its `transitions[status]`, terminal statuses badged "terminal"), and — when `desc.causeTags.length > 0` — a "Cause tags" list with a one-line explanation that a capability change must cite one.

Add a "Progression" `<Link>` to the story-page nav row (every member, like "Consistency").

### D6. Failure behavior

| Path | Behavior |
|---|---|
| Progression page, non-member | `getStory` throws `StoryNotFoundError` → `notFound()` |
| Progression page, unknown `progression_model` slug | `resolveProgressionModel` throws `UnknownProgressionModelError` (existing) — the page lets it propagate to the route error boundary; a story cannot normally reach this since the slug was validated at universe-version creation |
| `describe()` absent on a model | `?.()` yields `undefined` → `?? null` → unconstrained copy. No throw. |
| `extractGmNotes` on malformed/empty prose | Returns `{cleanedProse: prose, notes: []}` — no throw, chapter renders as today |
| `stripGmNotes` in a model prompt path | Pure string op; worst case removes nothing. No model, no timeout, no retry. |

No new persisted state, so no RLS section applies. No new model role.

## Risks / Trade-offs

- **[A GM note that is not a single paragraph — e.g. a note with an embedded blank line]** → The regex anchors on the paragraph that starts with the lead-in; a note split across paragraphs would keep its later paragraphs in the prose. Real NarutoLarp notes are single paragraphs (verified across all 7). If a multi-paragraph note appears, only the lead paragraph is pulled — a visible-but-bounded miss, not a crash. A follow-up could extend recognition to "until the next heading or double-blank"; not now.
- **[Segmented render makes multiple `renderNarrativeMarkdown` calls per chapter for owner/GM]** → Only when `showGmNotes` and only for chapters that have notes (a small minority). Each call is a synchronous `marked` parse of a slice; negligible. Players get the single-block path unchanged.
- **[In-place AI revision silently drops a chapter's GM note]** → By design (D4) — the note is not prose the narrator should rewrite or reproduce. Called out in docs; the owner can re-add a note via manual edit, and the pre-revision chapter is recoverable if archived first.
- **[`chapters.prose` still contains the note, so a future reader of the raw column sees it]** → Intended (Non-Goals). Every user-facing and model-facing surface filters; the raw column is the durable record. A later change can migrate notes to their own column.
- **[Progression ladder rendering for a model with many statuses/edges]** → The three current models have 4–6 statuses and linear-ish ladders. A dense future model would need a better layout; the page renders a simple list-with-arrows now and can grow a diagram later.

## Migration Plan

1. No database migration. No `database.types.ts` change.
2. `progression-models.ts`: add `ProgressionModelDescription`, the `describe?` method on the interface, and implement it on the three models by deriving from the existing transition tables. Keep `validateTransition` byte-identical.
3. New `lib/markdown/gm-notes.ts` + `gm-notes.test.ts`.
4. `chapter-prose.tsx`: `showGmNotes` prop + segmented render + `GmNoteAside`. Default `false` everywhere except the story page.
5. Apply `stripGmNotes` at the four prose→model call sites (D4).
6. New `progression/page.tsx` + nav link.
7. Docs: `docs/docs/architecture/` — a short "Progression tab" note and a "GM notes are render-time only and generation-excluded" note; cross-link from `campaign-import.md` and `turn-loop.md`. `npm run build` in `docs/` stays clean.
8. **Rollback:** every change is additive or a render/prompt filter. Reverting the app code restores inline notes and the pre-strip prompts; nothing persisted changed.
9. Verify: `apps/web` `npm test` / `typecheck` / `build`; a manual pass on the live NarutoLarp story confirming ch. 46's top note and ch. 40's mid-section note render as owner-only asides, are absent for a player, and a newly generated turn's context (inspected via a debug log or the baseline page) contains no note text.

## Open Questions

- **Should the Progression tab also show, per active entity, where each of its capabilities currently sits on the ladder?** That would make it a live progress view, not just a rules reference. Deferred — this change is the rules reference; an entity-progress overlay is a clean follow-up.
- **Trailing GM note (after the last section) anchor** — rendered at the end for owner/GM. Fine for the rare case; revisit if it turns out common.
