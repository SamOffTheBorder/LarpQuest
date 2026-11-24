# Done: turn panel drafts and GM-note leaks

Builder fix round after `2026-11-23-done-ui-redesign-turn-panel-fixes-review.md`. App in `apps/web`. No git, db, build, migration or process commands were run; `package.json` and `.env*` untouched.

## Part 1: turn-panel.tsx

Files: `src/app/stories/[storyId]/turn-panel.tsx`, new `turn-panel-drafts.ts` and `turn-panel-drafts.test.ts`, `submission-form.tsx` (new `disabled` prop).

1. HIGH, stale drafts. Root cause: `drafts` was a flat map in component state, never reset, and the restore effect copied it into whatever boxes mounted next. Fix: drafts are now `{ turnId, texts }` (pure helpers in `turn-panel-drafts.ts`); `draftsForTurn` returns `{}` for any other turn id, so last turn's text is never read. A `useEffect` on the turn id clears the unsaved prompt and the stale state (turn-panel.tsx ~119-135). A saved box's draft is dropped via `withoutDrafts` right after its successful `submitAction` (in `saveAndGenerate`, ~342-370). Every `SubmissionForm` is keyed by turn id so uncontrolled textareas remount on a new turn.
2. Trim. `dirtyDraftKeys` compares `draft.trim()` to `saved.content.trim()` (server trims at `engine/turns.ts:383`). Used at turn-panel.tsx ~326.
3. Submit disabled during "Save and generate". `SubmissionForm` got `disabled` (OR-ed with `pending`); all three form usages pass `disabled={savingDrafts}`.
4. Failed-view Retry guard. The failed view now tracks edits (`onInput={recordDraft}`), computes dirty forms from the saved submissions, and "Retry generation" calls `requestGeneration('retry')`. When text is unsaved it shows "Save and retry" / "Retry without them" (~640-660). `saveAndGenerate` takes a mode ('lock' or 'retry'); the prompt is typed `{ names, mode }` and each view shows only its own mode.

Tests: `turn-panel-drafts.test.ts`, 5 tests (other-turn read is empty, new-turn edit starts fresh, saved keys dropped only for the matching turn, trimmed dirty check, untouched forms ignored). The component itself has no render test; the JSX wiring is verified by typecheck only.

## Part 2: GM-note leaks

### 5. Export (HIGH)
Root cause: `readExportableChapters` read raw prose, included hidden chapters for everyone, and any member could trigger an export containing GM notes. Also, members could list and download any job.
Files: `src/lib/engine/export.ts` (lines ~57-114, 212-234, 304-329), `export.test.ts`.
- `requestExport` computes `includeGmContent = holdsRole(owner, gm)` and passes it for markdown, PDF and EPUB (all three go through `readExportableChapters`).
- Non-managers: `hidden_at is null` filter and `stripGmNotes(prose)` (dice appended after stripping). Archived and rolled-back are excluded for everyone, matching `listChapters`. Owner and GM exports keep notes and hidden chapters.
- `renderStoryMarkdown` is player-safe by default.
- Extra leak: `listExportJobs` filters `requested_by = userId` for non-managers; `getExportDownloadUrl` throws "Export not found." unless requester or manager.
- Export page and `actions.ts` only call these functions and touch no prose.
Tests: new describe "GM notes and hidden chapters in exports" (player markdown/PDF/EPUB clean; owner/GM complete except archived; job list and download scoped). 15 pass.

### 6. Search (MEDIUM)
Root cause: `searchStory` used the RPC `ts_headline` snippet and matched against raw prose, so notes appeared in snippets.
Files: `src/lib/engine/search.ts` (`isGM` option, select now includes `summary`, ~50-100), new `src/lib/search/narrative.ts` (`playerSafeChapterSnippets`), `search/page.tsx` and `api/stories/[storyId]/chapter-search/route.ts` (both pass `isGM` from `holdsRole`), tests `search.test.ts` (11 pass) and `chapter-search/route.test.ts` (4 pass, mocks `holdsRole`).
Behaviour for non-GM: DB snippet never used for chapters; snippets come from GM-stripped prose, else the summary; a hit whose match is only in a GM note is dropped; a stem-only match falls back to a neutral 200-char lead with no highlight. GM behaviour unchanged.
Limitation (needs a database change, not made): the RPC's `search_vector` indexes raw prose, so a stem-only term that appears only in a GM note can still return a hit (neutral lead, no note text). Full fix: index GM-note-stripped prose in the search vector and the `ts_headline` source. Chapter summary is assumed GM-note-free (not verified).

### 7. Other raw-prose surfaces (audit)
- `app/share/[token]/page.tsx:45`: `ChapterProse` without `showGmNotes` strips at render; data (`share-links.ts:171-176`) excludes hidden and archived. Safe. `share-links.ts:212` still hands raw prose to the page; adding `stripGmNotes` there is optional defence in depth, left unchanged (out of scope).
- `stories/[storyId]/archive/page.tsx:81`: prints raw prose, owner-only (`notFound` otherwise). Safe.
- `baseline/[turnNumber]/page.tsx`: `ChapterProse` without `showGmNotes`; `generateBaseline` rejects non-managers. Safe.
- `app/overlay`, `app/viewers`: no prose or chapters. Safe.
- `chapter-card.tsx:109`: `showGmNotes={isGM}`. Safe (not edited).
- `account-export.ts`: no chapter prose.
No edits were needed for item 7.

## Checks (from apps/web)

`npx vitest run`:
```
 Test Files  198 passed (198)
      Tests  2541 passed (2541)
   Start at  21:54:18
   Duration  9.79s
VITEST_EXIT=0
```
`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit
TC_EXIT=0
```
An intermediate run failed (chapter-search route test failed on env config after the route started importing `holdsRole`, and `search.test.ts` had a typing gap for `summary`); both fixed by mocking `@/lib/engine/membership` in the route test and adding `summary` to the mock chapter type.

## Not verified
- No browser run of the turn panel; no render test for the component. Draft helpers are unit tested only.
- Storage bucket and `export_jobs` RLS policies (migration territory): a player may still read a GM's export file directly if policies allow. Not inspected.
- The search RPC index leak above (database change required).
- Chapter summaries being free of GM notes.

## Open questions for the owner
- Approve a migration to index GM-stripped prose in `search_story`?
- Add `stripGmNotes` in `share-links.ts` as defence in depth?
