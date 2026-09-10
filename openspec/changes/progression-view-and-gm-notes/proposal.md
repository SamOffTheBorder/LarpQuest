## Why

Two readability gaps in an active story:

1. **How progression works is invisible.** A story pins a universe version with a progression model (`none`, `ability_unlock`, or `gated_capability_ladder`) that governs which capability-status transitions the engine will accept and, for `gated_capability_ladder`, which narrative-cause tags a transition may cite. That model is enforced on every extracted diff, but a member has no way to see the ladder — they only find out a transition is disallowed when it silently fails to apply.
2. **GM notes are mixed into the story text and leak into generation.** Imported NarutoLarp chapters carry `**GM note on this chapter's shape:** …` blocks — sometimes at the chapter top, sometimes between sections. They render inline with the narrative (cluttering the read for everyone), and `renderChapter` in context assembly feeds the whole `prose` — GM note included — into "Recent Events" for the next turn's narrator. The narrator is being told the GM's out-of-fiction structural reasoning as if it were story.

## What Changes

- **New per-story Progression tab** at `/stories/[storyId]/progression`, in the story nav, viewable by every member. It shows the story's pinned universe version's progression model: its name, its capability-status ladder (each status and the statuses it may transition to, terminal states marked), and — for a model that reads cause tags — the allowed cause-tag set from `progression_config`. A story with no pinned universe (model `none`) gets a page stating progression is unconstrained.
- **`ProgressionModel` gains a self-description.** An optional `describe(progressionConfig)` returning `{ statuses, transitions, terminalStatuses, causeTags }` (or null for `none`). Resolved through the existing dispatch table — the page calls `resolveProgressionModel(slug).describe(config)` and renders whatever it gets, with no branch on the model name.
- **GM notes are parsed out of chapter prose at render time.** A `**GM note …:**` block (whole paragraph, from the bold lead-in to the next blank line) is removed from the main `ChapterProse` render and replaced, at the position it occupied, with a collapsed **"GM note"** disclosure that expands inline. A note between two sections anchors before the following `## ` heading; a note at the top anchors above the first section. Owner/GM only — players and spectators see the cleaned prose with no disclosure and no indication a note was there.
- **GM note text stops reaching the narrator.** `renderChapter` (context assembly) strips `**GM note …:**` blocks from each recent chapter's prose before it goes into "Recent Events". The same strip is applied anywhere else a chapter's prose is fed to a model (baseline regeneration, chapter revision, summarization) so a note never influences generated content. `chapters.prose` is unchanged on disk — this is a read/render-time filter only.

## Capabilities

### New Capabilities
- `progression-view`: The per-story Progression tab and the `ProgressionModel.describe()` contract that feeds it — a read-only, member-visible rendering of the active progression model's status ladder and cause tags, resolved through the progression dispatch table with no per-model branch in the page.
- `gm-notes`: Parsing `**GM note …:**` blocks out of a chapter's prose at render time, showing them as owner/GM-only collapsible asides anchored to their in-prose position, and stripping them from any chapter prose fed to a model so they never shape generation.

### Modified Capabilities
- `progression-models`: The `ProgressionModel` interface gains an optional `describe(progressionConfig?)` method returning the model's status ladder, terminal states, and configured cause tags for display. Purely additive — `none` may return null; existing callers (`validateTransition` only) are untouched.
- `context-assembly`: A recent chapter's prose has `**GM note …:**` blocks removed before it is rendered into the Narrator's "Recent Events" section, so an out-of-fiction GM note never enters generation context.

## Impact

- **`apps/web/src/lib/engine/progression-models.ts`**: add `describe()` to the interface and to `ability_unlock` / `gated_capability_ladder` (returning their transition tables + terminal set; `gated_capability_ladder` also returns `allowedCauseTags(config)`); `none.describe()` returns null. Export a `ProgressionModelDescription` type.
- **`apps/web/src/lib/markdown/`**: new `gm-notes.ts` — `extractGmNotes(prose): { cleanedProse, notes: { anchor: 'top' | { beforeHeading: string }, text: string }[] }` and a `stripGmNotes(prose): string`. Unit-tested against the real NarutoLarp chapter shapes (top note, mid-section note, none).
- **`apps/web/src/components/chapter-prose.tsx`** (or a wrapper): when given `showGmNotes`, render the cleaned prose with a `<GmNoteAside>` disclosure at each note's anchor; otherwise render cleaned prose only. The story page passes `showGmNotes={isGM}`; the share view and export never do.
- **`apps/web/src/lib/engine/context.ts`**: `renderChapter` calls `stripGmNotes(chapter.prose)`.
- **`apps/web/src/lib/engine/baseline.ts`, `chapter-revision.ts`, memory/summarization**: apply `stripGmNotes` to any chapter prose passed to a model.
- **`apps/web/src/app/stories/[storyId]/progression/page.tsx`**: new route; `requireUser` + `assertMember`; reads the story, resolves the universe version (if any) and the progression model, renders the description. Add a "Progression" link to the story nav.
- **`apps/web/src/lib/engine/universes.ts`**: no change — `getUniverseVersion` already returns `progressionModel` + `progressionConfig`.
- **Docs**: `docs/docs/architecture/` note on the Progression tab and on GM notes being render-time-only and generation-excluded; cross-reference from the campaign-import and turn-loop docs.
- No new table, column, or migration. No new model role. No engine branch on genre, universe, media type, or progression-model name.

## Non-goals

- **No editing progression from the tab.** It is read-only. Changing a story's progression model is a universe-version concern, out of scope here.
- **No new progression model.** This surfaces the three that exist; it does not add `numeric_scaling` or any other.
- **No GM-note authoring UI.** Notes are recognized by their `**GM note …:**` lead-in in prose (as the importer produced them and as a GM may type them into a manual chapter edit). This change parses and hides them; it does not add a separate note field or editor.
- **No change to `chapters.prose` on disk.** The note text stays in the row; every filter here is at read/render time. A future change could move notes to their own column, but not now.
- **No retroactive strip of already-generated chapters.** Chapters generated before this ships that absorbed a GM note into their own prose are not rewritten; the strip applies going forward to what feeds new generation.
- **No per-note visibility controls.** All GM notes share one rule: owner/GM see them, nobody else does.
- Phase: **Phase 8 (Polish)** — presentation and transparency over the Phase 2 progression system and the Phase 1/4 context assembly, no new phase mechanics.
