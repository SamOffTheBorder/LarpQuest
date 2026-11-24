# Review: turn panel drafts and GM-note leaks (fix round)

Reviewer: Claude Opus (subagent). Author of the reviewed code: Claude Sonnet. Reviewed against `2026-11-23-done-ui-redesign-turn-panel-fixes-review.md` (findings 1-6) and the Builder note `2026-11-23-done-turn-panel-drafts-and-gm-note-leaks.md`. Read-only apart from this note. I ran no git writes, database commands, builds or process starts and stops, and read no `.env*` files or campaign folders.

## Verdicts

| Area | Verdict |
|---|---|
| 1. Drafts (turn-panel.tsx and helpers) | APPROVE |
| 2. Export | REQUEST CHANGES (the app layer is correct; the RLS on `export_jobs` and the `story-exports` bucket bypasses it) |
| 3. Search | APPROVE at the app layer; the database index leak goes to the owner |
| 4. Share page | APPROVE (raw prose is not serialized to the browser) |
| 5. Tests | APPROVE with gaps (listed below) |

## Ranked findings

### 1. HIGH, fix-now (needs a migration): any member can list and download every export, GM exports included, straight from Supabase
- `supabase/migrations/20260823000004_export_jobs.sql:25-26`: `export_jobs_select ... using (is_story_member(story_id))`.
- `supabase/migrations/20260823000004_export_jobs.sql:42-46`: `story_exports_bucket_select ... is_story_member(foldername(name)[1])`.
- No later migration changes either policy. I grepped every migration that mentions `export_jobs`.
- Files are stored at `${storyId}/${job.id}.<ext>` (`export.ts:253`).
- **How a player gets the files:** sign in, then use the anon-key browser client (`src/lib/supabase/client.ts`, which is already shipped to the browser). With it a player can:
  - `select storage_path from export_jobs` for the story, or call `storage.from('story-exports').list(storyId)`;
  - then `download` any file, including an owner or GM export with GM notes and hidden chapters.
- **What the app-layer fix does and does not cover:**
  - It is correct: `listExportJobs` filters `requested_by` at `export.ts:304`, and `getExportDownloadUrl` checks the requester or a manager at `export.ts:329`.
  - It only protects the app's own routes. RLS is the real boundary here.
- **Guessed id via the app:** not possible. The only caller of `getExportDownloadUrl` is `requestExportAction`, for the job it just created, and the export page lists format and status with no links.
- **Fix:** a new migration that does two things.
  - Replace `export_jobs_select` with `is_story_member(story_id) and (requested_by = auth.uid() or <owner/gm check>)`.
  - Replace the bucket policy with an `exists (select 1 from export_jobs j where j.storage_path = storage.objects.name and (j.requested_by = auth.uid() or <owner/gm check>))` gate.
- **Checks after the migration:** the CLAUDE.md RLS coverage query and `db advisors`. Add a pgTAP or SQL test proving that a player cannot read a GM job row or object.

### 2. HIGH, owner-decision (pre-existing, outside this round): the chapters RLS exposes raw prose and hidden chapters to every member
- **Read:** `supabase/migrations/20260812000004_chapters.sql:34-35`: `chapters_select ... using (is_story_member(story_id))`. It has never been changed.
  - Any signed-in player can select `prose` for every chapter, hidden ones included, through the browser client.
  - So every app-layer strip is defence in depth only until this is closed: export, search, share and ChapterProse.
- **Write:** line 40-41, `chapters_update`, is also member-wide. Players could rewrite chapter prose directly. Worth confirming separately.
- **Options:**
  1. Move GM notes out of `prose` into their own column or table with manager-only RLS. This is the cleanest option. Extraction and generation would write the notes there.
  2. Add `hidden_at is null or <owner/gm>` to `chapters_select`, revoke column `select (prose)` from `authenticated`, and expose a player view over stripped prose.
  3. Restrict `chapters_update` to owner and GM (or the service role only).
- This needs a design decision and a migration, so it is the owner's call.

### 3. MEDIUM, owner-decision: player exports made before this round still contain GM notes and hidden chapters
- Exports a player requested before this fix were rendered from raw prose. They still sit in `story-exports`.
- After finding 1's migration, the player who requested one can still download their own old file.
- Options (no deletes, per hard rule 1):
  - retire the pre-fix objects to a quarantine prefix and mark those jobs `failed` with a "superseded" error; or
  - accept the exposure as already disclosed.

### 4. LOW-MEDIUM, owner-decision: search can confirm a guessed term that appears only in a GM note (stem-only case)
- `src/lib/engine/search.ts:81-90` with `src/lib/search/narrative.ts`.
- The RPC's `search_vector` and `ts_headline` index raw prose. Suppose a guessed word matches a GM note only through stemming, so no literal match exists (for example "traitors" against "traitor").
  - The player still gets a chapter hit with a neutral 200-character lead. No note text leaks.
  - But the hit's existence confirms the word, per chapter. That is a yes/no oracle on guessed terms. Literal note-only matches are dropped correctly.
- **DB change that closes it:** a migration that redefines `chapters.search_vector` to index GM-note-stripped prose, plus the matching `ts_headline` source in `search_story`.
  - The stripped prose would come from an immutable SQL function that removes `**GM note ...:**` paragraphs with `regexp_replace`, mirroring `stripGmNotes`.
  - GMs keep note search through a second vector or a separate manager-only RPC.
- Moot while finding 2 is open, because a player can read the raw prose directly.

### 5. LOW, owner-decision: owner and GM exports exclude archived chapters
- `export.ts:76` filters `archived_at is null` for everyone.
- This is not a behaviour change: compared with HEAD, the previous code already excluded archived (and hidden) chapters for everyone. The only change for managers is that they now gain hidden chapters.
- Whether an owner backup should include archived chapters is a product question. The archive page (`archive/page.tsx`) already shows them to the owner.

### 6. LOW, fix-now: failed-view form keys can collide on story actions with no entity
- `turn-panel.tsx:317` keys failed-view drafts by `submission.entityId ?? 'none'`.
- If a failed turn holds more than one submission with no entity, the drafts share one key. Typing in one marks both, and saving one clears both. The textarea id `content-none` (`submission-form.tsx:37`) is also duplicated.
- **Fix:** key by `submission.id` in the failed view (the React key at :593 already does), and use the submission id in the field id.
- If the engine guarantees at most one entity-less submission per turn, downgrade this to informational.

### 7. LOW, fix-now: test gaps
- **Turn panel:** there is no render test. The wiring is proven only by typecheck plus the 5 helper tests. Untested paths:
  - the effect that resets on turn change (`turn-panel.tsx:129-132`);
  - the Retry guard prompt (around :634-662);
  - `disabled={savingDrafts}`.
  - A React Testing Library test that changes `currentTurnId` and asserts empty textareas and no prompt would close this.
- **Search snippets:** there is no `src/lib/search/narrative.test.ts`.
  - `playerSafeChapterSnippets` is covered only indirectly through `search.test.ts` (5 player cases, including the neutral lead at :112-117).
  - The empty-text-returns-null branch and the matches-only-in-a-note-while-summary-is-null branch are not tested directly.
- **Stale test name:** `export.test.ts:292` is still titled "readable by any member". The behaviour is now requester-or-manager; the test passes only because MEMBER is the requester.
- **Brief's test command misses two files:** the vitest command in the brief does not cover `src/lib/engine/search.test.ts` or `src/app/api/stories/[storyId]/chapter-search/route.test.ts`. I ran them separately (output below).

### 8. INFO: share page (finding 4 of the brief), no action required
- `share-links.ts:212` returns raw `chapter.prose` to `app/share/[token]/page.tsx`. Both the page and `src/components/chapter-prose.tsx` are server components (no `'use client'`; `ProseBlock` and `GmNoteAside` are plain server JSX).
- With `showGmNotes` false, only `extractGmNotes(...).cleanedProse` is rendered, as HTML. Nothing is passed as a prop to a client component, so the raw prose is not in the RSC payload.
- Hidden, archived and rolled-back chapters are excluded at :171-176.
- Optional defence in depth: apply `stripGmNotes` at :212. That way, if ChapterProse ever becomes a client component, it cannot start leaking.

## Area notes

**Drafts (APPROVE).** I checked each point in the brief:
- **Keyed by turn:** `draftsForTurn` returns `{}` for any other turn or for null, and `withDraft` starts a fresh map on a new turn. Last turn's text is never read or submitted.
- **Cleared on save:** `withoutDrafts` runs after each successful `submitAction` in `saveAndGenerate` (342-370). On a failed save it returns before generation, so unsaved text is not lost.
- **Unsaved prompt reset:** done by the turn-id effect at 129-132.
- **Trimmed compare:** in `dirtyDraftKeys`.
- **Submit disabled:** `disabled={pending || disabled}`, with all three usages passing `savingDrafts`.
- **Retry guard:** "Retry generation" goes through `requestGeneration('retry')`. The two options are "Save and retry" and "Retry without them". Retry without them reuses the saved originals unchanged.
- **Rule 4 (remount):** the form keys are `${turn.id}:none`, `${turn.id}:${character.id}` and `${turn.id}:${submission.id}`.
  - A remount only discards client-side unsaved text.
  - Saved submissions come from server props as `existing`, so they redisplay through `defaultValue`. Nothing deletes or alters a submission.
- **router.refresh mid-typing:** within the same turn the keys are stable, so React reconciles rather than remounts.
  - An uncontrolled textarea keeps both its DOM value and its focus.
  - `defaultValue` changes after a refresh, for example when `existing` goes from null to saved, do not overwrite the typed text.
  - No text or focus is lost.

**Export (REQUEST CHANGES, for finding 1).**
- **App layer:**
  - `requestExport` derives `includeGmContent` from `holdsRole(owner, gm)` on the server (`export.ts:212`).
  - Markdown, PDF and EPUB all render from `readExportableChapters` (:234).
  - Non-managers get a `hidden_at is null` filter (:72) and `stripGmNotes(prose)`, with dice appended after stripping (:104).
  - `renderStoryMarkdown` is player-safe by default (:113).
- **Tests:** they prove the player output is clean in all three formats, manager output is complete in all three, and the job list and download are scoped (`export.test.ts:302-370`).
- **Still open:** the database policies undo this boundary (finding 1), and old files remain (finding 3).

**Search (APPROVE).**
- **isGM on the server:** both `search/page.tsx:50` and `api/stories/[storyId]/chapter-search/route.ts` take `isGM` from `holdsRole(storyId, user.id, ['owner','gm'])` on the server. No client input feeds it.
- **The route sends no text:** it returns only `{ id, turnNumber, hitCount }` with `Cache-Control: private, no-store`.
- **Non-GM chapter hits:**
  - They never use the DB headline. Snippets come from stripped prose, then the summary, then a neutral lead.
  - Hits whose literal match is only inside a GM note are dropped.
- **Not verified:** whether summaries are free of GM notes. The Builder flagged the same.
- **Entity hits** still use the DB headline. That is acceptable unless entity text can contain GM notes; I did not verify it.

## Check output (from `apps/web`)

`npx vitest run src/lib/engine/export src/lib/search "src/app/stories/[storyId]"`
```
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  33 passed (33)
      Tests  253 passed (253)
   Start at  21:58:14
   Duration  1.44s (transform 3.54s, setup 0ms, import 9.72s, tests 475ms, environment 3ms)

VITEST_EXIT=0
```

`npm run typecheck`
```
> web@0.1.0 typecheck
> tsc --noEmit

TC_EXIT=0
```

Extra (not in the brief's command, run because it misses the search engine and route tests): `npx vitest run src/lib/engine/search.test.ts "src/app/api/stories/[storyId]/chapter-search"`
```
 Test Files  2 passed (2)
      Tests  15 passed (15)
   Start at  21:58:23
   Duration  182ms

VITEST2_EXIT=0
```

## Open questions for the owner
1. Approve the migration in finding 1 (`export_jobs` and `story-exports` policies scoped to requester or manager)?
2. How to close the chapters RLS exposure (finding 2): a separate GM-notes column or table, or a column revoke plus a player view? Also restrict `chapters_update`?
3. Retire the pre-fix player export files (finding 3)?
4. Approve the search-vector migration (finding 4), after finding 2 is settled?
5. Should owner exports include archived chapters (finding 5)?
