## 1. Progression model self-description

- [x] 1.1 In `apps/web/src/lib/engine/progression-models.ts`: add `ProgressionModelDescription` (`statuses`, `transitions`, `terminalStatuses`, `causeTags`) and an optional `describe?(progressionConfig?): ProgressionModelDescription | null` on the `ProgressionModel` interface. Export the type.
- [x] 1.2 Implement `describe` on `ability_unlock` and `gated_capability_ladder` by deriving from the existing `*_TRANSITIONS` tables (statuses = keys; terminal = keys whose list is empty; `gated_capability_ladder.causeTags = allowedCauseTags(config)`, `ability_unlock.causeTags = []`). `none` gets no `describe` (or one returning `null`).
- [x] 1.3 Leave `validateTransition` byte-identical for all three models; confirm `progression-models.test.ts` still passes unchanged.
- [x] 1.4 Add tests: `describe()` on each of the three models returns the expected ladder / null; `gated_capability_ladder.describe({causeTags:[...]})` reflects the config; `describe({})` yields an empty `causeTags`.

## 2. GM-note parsing

- [x] 2.1 New `apps/web/src/lib/markdown/gm-notes.ts`: `GmNoteAnchor` (`{kind:'top'} | {kind:'before-heading'; heading:string}`), `GmNote` (`{anchor, text}`), `ExtractedGmNotes` (`{cleanedProse, notes}`); `extractGmNotes(prose): ExtractedGmNotes` and `stripGmNotes(prose): string`. Paragraph split on blank lines; a paragraph is a note when it matches `^\*\*\s*GM note[^\n*]*:\*\*` case-insensitive. Anchor = `top` if it (and any preceding blocks) are notes, else `before-heading` with the next `^##\s+` block's text; trailing note falls back to end-of-chapter.
- [x] 2.2 New `apps/web/src/lib/markdown/gm-notes.test.ts`: a ch.46-style top note, a ch.40-style mid-section note (anchored before its `## ` heading), a two-note chapter, a no-note chapter (prose unchanged, `notes: []`), a lead-in with varied casing/whitespace, and `stripGmNotes` == `extractGmNotes(...).cleanedProse`.

## 3. Chapter rendering

- [x] 3.1 `apps/web/src/components/chapter-prose.tsx`: run `extractGmNotes(children)` first. When `showGmNotes` is false/absent, render `renderNarrativeMarkdown(cleanedProse)` as today (notes simply removed).
- [x] 3.2 When `showGmNotes` is true: render `cleanedProse` in segments split at each note's anchor, with a `<GmNoteAside>` between segments — a `top` note's aside before the first segment, a `before-heading` note's aside immediately before that heading's segment, a trailing note's aside after the last segment. Each segment is its own `renderNarrativeMarkdown(slice)`.
- [x] 3.3 New `<GmNoteAside>` (in the same file or a sibling): a `<details>`-style collapsible, `<summary>` reads "GM note", body is the note text via `renderNarrativeMarkdown`. Muted styling, clearly not story prose.
- [x] 3.4 `apps/web/src/app/stories/[storyId]/page.tsx`: pass `showGmNotes={isGM}` to every `<ChapterProse>` in the chapter list. Confirm `share/[token]/page.tsx` and `export` do not pass it.
- [x] 3.5 Update `chapter-prose`'s existing tests / add one: `showGmNotes` false hides the note and its aside; true shows a collapsed aside at the right anchor; player-path prose contains no note text.

## 4. Strip GM notes from model-facing prose

- [x] 4.1 `apps/web/src/lib/engine/context.ts` `renderChapter`: wrap `chapter.prose` in `stripGmNotes(...)`.
- [x] 4.2 `apps/web/src/lib/engine/baseline.ts`: `stripGmNotes` each prior chapter's prose before it goes into the baseline prompt.
- [x] 4.3 `apps/web/src/lib/engine/chapter-revision.ts`: `stripGmNotes` the `recentChapters` prose and the "Chapter N — current text" of the chapter being revised.
- [x] 4.4 `apps/web/src/lib/memory/generate.ts` (and any other chapter-prose→summarizer path found by grepping `from('chapters')`): `stripGmNotes` the chapter text before the summarizer call.
- [x] 4.5 Add/extend a `context.ts` test: a recent chapter containing a `**GM note …:**` block yields assembled context whose chapter prose does not contain the note text.

## 5. Progression tab

- [x] 5.1 New `apps/web/src/app/stories/[storyId]/progression/page.tsx`: server component; `requireUser`; `getStory(storyId, user.id)` with `StoryNotFoundError → notFound()` (mirrors `baseline/[turnNumber]/page.tsx`). Resolve the universe version if pinned; else model `none`.
- [x] 5.2 `const desc = resolveProgressionModel(slug).describe?.(config) ?? null`. `desc === null` → "Progression is unconstrained" copy. `desc !== null` → model name, a status ladder (each status → arrows to `transitions[status]`, terminal statuses badged), and a "Cause tags" section only when `desc.causeTags.length > 0` with a one-line explanation.
- [x] 5.3 Add a "Progression" `<Link>` to the story-page nav row (all members, styled like "Consistency").
- [x] 5.4 A lightweight render test or snapshot for the three model states (none / ability_unlock / gated_capability_ladder with cause tags).

## 6. Docs & verification

- [x] 6.1 `docs/docs/architecture/` — add a short "Progression tab" note (what it shows, read-only, member-visible) and a "GM notes" note (recognized by `**GM note …:**`, render-time only, owner/GM-only asides, stripped from all model context, `chapters.prose` unchanged, in-place AI revision drops them). Cross-link from `campaign-import.md` and `turn-loop.md`. `npm run build` in `docs/` clean.
- [x] 6.2 From `apps/web`: `npm test`, `npm run typecheck`, `npm run build` all pass.
- [x] 6.3 Manual check on the live local NarutoLarp story: `/stories/[id]/progression` shows the `gated_capability_ladder` with `theoretical → developing → mastered | lost` and the five cause tags; chapter 46's top note and chapter 40's mid-section note render as owner-only collapsible asides at the right spots and are absent for a non-manager view; a `stripGmNotes` unit assertion (or a debug log on a real turn's assembled context) confirms no note text reaches the narrator.
- [x] 6.4 `openspec validate progression-view-and-gm-notes` passes; run `openspec archive progression-view-and-gm-notes` after merge.
