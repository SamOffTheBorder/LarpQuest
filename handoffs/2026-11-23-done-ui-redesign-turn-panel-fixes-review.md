# Review: turn panel fixes + Voice Lab sentence highlight

**Reviewer:** Claude Opus (subagent), read-only. **Date:** 2026-11-23
**Author under review:** Claude Sonnet.
**Done notes reviewed:**
- `handoffs/2026-11-23-done-ui-redesign-turn-panel-fixes.md`
- `handoffs/2026-11-23-done-voice-lab-sentence-highlight.md`

**Earlier reviews they answer:**
- `2026-11-23-done-ui-redesign-turn-panel-review.md`
- `2026-11-23-done-voice-lab-render-hotfix-2-review.md`

**What I did not do:** start or kill processes, read `.env*` or campaign folders, run database commands or builds, or run any git command that writes.

**Baseline limits:**
- `experiments/` is gitignored (`.gitignore:50`), so there is no git diff for the Voice Lab files. Everything there was checked by reading.
- `chapter-card.tsx`, `open-details-on-hash.tsx` and its test are untracked (`??`).

## Verdicts

| Area | Verdict |
|---|---|
| 1. Privacy (B1) | **APPROVE** for the B1 fix. There are two older GM-note leaks elsewhere, export and search (findings 2 and 3). They are not caused by these jobs and need their own job. |
| 2. Turn panel | **REQUEST CHANGES**: drafts carry over into the next turn (finding 1). |
| 3. ChapterPlayer loading, polling and host pause | **APPROVE**, with low notes. |
| 4. Highlight select | **APPROVE**. One behaviour change needs an owner decision (finding 9). |
| 5. LinePlayer pause, `safeHashId` and its test | **APPROVE**, with low notes. |

## Ranked findings

1. **HIGH, fix-now: unsaved drafts carry over into the next turn and can be submitted there.**
   - **Where:**
     - `turn-panel.tsx:110`: the `drafts` state.
     - `turn-panel.tsx:133-141`: the restore effect, keyed only on `panelStateKey`.
     - `turn-panel.tsx:291-293`: `dirtyForms`.
     - `page.tsx:128`: `<TurnPanel>` has no `key`.
   - **What goes wrong:**
     - Nothing ever clears `drafts`. They survive a save, a finished generation and a turn change.
     - A server refresh keeps the TurnPanel instance and its state.
     - After turn N publishes, the panel goes from waiting to writing (or none to writing) for turn N+1. The restore effect then writes turn N's typed text back into the new turn's boxes, keyed by entity id.
     - `dirtyForms` compares that text with turn N+1's saved content, which is empty, so every form shows as unsaved.
     - "Lock and generate" then raises the unsaved prompt. "Save and generate", or the form's own Submit, sends last turn's action as this turn's submission.
     - Players will see their previous action pre-filled and may submit it without noticing.
   - **Fix:**
     - Reset `drafts` and `unsavedPrompt` when `turn?.id` changes. Keying TurnPanel by turn id at `page.tsx:128` also works, but it remounts the streaming state, so the in-component reset is safer.
     - Also drop a draft once it equals the saved content after a save.

2. **HIGH, fix-now (older code, outside these jobs): Story export gives any member the raw prose, GM notes included.**
   - **Where:**
     - `src/lib/engine/export.ts:197-199`: `requestExport` only checks `assertMember`.
     - `export.ts:55-96`: `readExportableChapters` returns `row.prose` unstripped.
     - Used at `export.ts:104`, `:125`, `:172` and `:227` for Markdown, PDF and EPUB.
   - A player who exports the story gets every GM-note paragraph.
   - **Fix:** apply `stripGmNotes` in `readExportableChapters` for non-GM requesters, or always.

3. **MEDIUM, fix-now (older code, outside these jobs): search can surface GM-note text to players.**
   - **Where:**
     - `supabase/migrations/20261122000001_search_story_visibility.sql:23-24`: `ts_headline(coalesce(chapters.summary, chapters.prose), ...)` runs over the raw prose whenever `summary` is null.
     - `search.ts:71,80`: when the stripped-text snippets come back empty, the result falls back to that database headline.
   - The client-side snippets are built from stripped text (`narrativeSearchText` uses `extractGmNotes(...).cleanedProse`). But the most likely way to reach the fallback is a word that appears only in a GM note, which is exactly the case where the database headline shows the note.
   - `search_vector` presumably also indexes the raw prose, so whether a hit exists leaks too.
   - **Fix:**
     - Drop the database-snippet fallback for chapters, or show a neutral "matches summary or word variants" line instead.
     - Longer term, index the stripped prose.
   - **Share page:** OK. `share/[token]/page.tsx:45` uses `ChapterProse` without `showGmNotes`. That is a server component (no `'use client'`), so the raw prose is not serialized to the browser.

4. **LOW-MEDIUM, fix-now: trailing whitespace makes a form look unsaved forever.**
   - **Where:** `turn-panel.tsx:292` compares the draft untrimmed, but the server trims (`turns.ts:383`, `content: z.string().trim()`).
   - Typing a trailing newline or space, then saving, leaves the form dirty. Every Lock then shows a false "unsaved" prompt.
   - **Fix:** compare `drafts[k].trim()` with the saved content.

5. **LOW-MEDIUM, owner-decision: Retry ignores unsaved text.**
   - **Where:** the Retry button at `turn-panel.tsx:587`.
   - The failed view restores drafts, but `onInput` is only on the write view (`:361-367`). Edits made in the failed view are not tracked, and Retry neither saves nor warns. Retry regenerates from the saved submissions only, which is consistent with rule 4.
   - **Owner decision:** add the same unsaved guard to Retry, or say in the failed view that edits there are not saved.

6. **LOW, fix-now: the form's own Submit is not disabled during "Save and generate".**
   - **Where:** `submission-form.tsx`, compared with `turn-panel.tsx:304-330`.
   - It can race with the saves in `saveAndGenerate`. Both go through the same create or update action, so the worst case is a second update or a duplicate create for a new submission.
   - What is safe: a failed save returns before generation (`:320-323`), the turn is not locked because locking happens in the generate route, and `savingDrafts` is reset in `finally`. There is no double generate.

7. **Info, owner-decision (older code): players' browsers receive every member's submissions.**
   - **Where:** `page.tsx:97` passes `listSubmissionsForTurn` (`turns.ts:595-614`, service role, all submissions) to a client component.
   - The new read-only list correctly shows a player only `mine` (`turn-panel.tsx:332-334`). The full set is still in the RSC payload.
   - **Owner decision:** if players' actions should be secret from each other before the chapter, filter on the server.

8. **LOW: a fetch error during the recheck stops polling silently.**
   - **Where:** the `ChapterPlayer.tsx` refresh effect, `~1519-1569`.
   - A transient error stops polling until the next host refresh. Acceptable; at most one retry would help.

9. **LOW, owner-decision: highlight behaviour change with hide-ahead set to sentence reveal.**
   - **Where:** `ChapterPlayer.tsx:2213` and `normalizeHighlight` at `:293-297`.
   - **What changed:**
     - Before, the highlight used the fog reveal state. With "hide ahead" on and reveal set to "sentence", the highlight lit whole sentences as they started.
     - Now word mode is strictly word by word whatever the fog mode.
     - The old look is exactly the new `highlight: sentence`. No capability was lost.
   - Old saves with `highlight: true` migrate to `word`. An owner who had hide-ahead on with sentence reveal will see word-by-word filling after this update until they pick "sentence".
   - **Optional one-line fix:** migrate `true` plus `fog && fogMode === "sentence"` to `"sentence"`. I cannot see the owner's saved settings (they are in browser localStorage), so the owner should decide.

10. **LOW: LinePlayer host pause does not stop a line that is mid-synthesis.**
    - **Where:** `LinePlayer.tsx:81,89-95`.
    - `stopFlag` is only checked at the top of the loop. If the frame is hidden while `api.synthesize` is in flight, the loop still creates and plays that line's Audio behind the hidden frame.
    - The user's own Pause button has the same gap. Its older quirk also carries over: status stays "playing" while paused, because the awaited promise never resolves.
    - **Fix (if wanted):** check `stopFlag` after the synthesize await.

11. **Nit: GM list labels.**
    - **Where:** `turn-panel.tsx:482-500`.
    - The GM's list labels other players' characters "Character action" instead of by name. This is cosmetic.

12. **Info: a pause signal can be set at mount.**
    - **Where:** `ChapterPlayer.tsx:1573`.
    - If the host has already bumped `pauseSeq` before the Chapter tab's first lazy mount, the mount sets `hostPaused` once. It is harmless, because `play()` (`:1671`) and `resume()` release it.

## Area notes

### 1. Privacy (B1)
- **chapter-card.tsx:**
  - `VoiceLabRenderButton` (client, raw prose) is now inside `isGM &&` (`chapter-card.tsx:85-92`).
  - `ChapterEditPanel` is GM-only (`:106-113`).
  - `ChapterProse showGmNotes={isGM}` is a server component (`:101`).
  - No other client prop carries prose.
  - **Did `chapter-card.tsx` change under me?** No. It was 134 lines with no image-display code at both the first and the final read.
- **Archive page:** owner-only, so not fix-now.
  - `archive/page.tsx:36` calls `notFound()` unless `isOwner`, and `getStoryArchiveView` (`chapters.ts:354-360`) also throws unless `isOwner`.
  - `isOwner` (`membership.ts:52-68`) checks `role = 'owner'`.
  - The raw `chapter.prose` at `archive/page.tsx:80-82` is visible only to the owner, who can see GM notes anyway.
- **Export, search and share:** see findings 2 and 3.

### 2. Turn panel
- **Draft keep and restore:** works within one turn. It leaks across turns (finding 1).
- **Save and generate:**
  - No double generate.
  - No generation after a failed save (`:320-323`).
  - The turn is not left locked (the lock happens only in `runGeneration`).
  - `savingDrafts` is reset in `finally`.
  - The Lock button is disabled while saving (`:423`).
- **"Generate without them"** (`:429-455`) only calls `runGeneration`. Saved submissions are not touched, so **rule 4 holds**.
- **Read-only list:** a player sees only `mine` (`:332-334`, `:482-500`).
- **`validating` is recoverable:**
  - `canRecover` includes it (`:278-280`).
  - The engine accepts it at `src/lib/engine/turns.ts:324` (`if (turn.status !== 'generating' && turn.status !== 'validating') throw`).
  - It is still behind the `updated_at` timeout (`turns.ts:339-347`). Confirmed.
- **Live regions:**
  - `role="status"` on the hint (`:341`).
  - `role="alert"` on the unsaved prompt (`:429`), the failed box (`:528`) and both error paragraphs (`:260`, `:594`). Present.
- **A5:** the dead "Generating…" branch is gone.
- **Missing Retry guard:** LOW-MEDIUM, owner-decision (finding 5).

### 3. ChapterPlayer loading
- **Mount load** (`~1579-1628`):
  - `failed` goes to the error state.
  - A render that is not yet completed goes to waiting and retries after 1500 ms through a timer that cleanup clears.
  - With user content open, a differing render key is offered through `pendingChapter` (`:2499-2506`, "Load it" calls `applyChapter`) and the paste box stays usable. Otherwise the render is applied.
- **Refresh effect** (`~1519-1569`):
  - It runs nothing without `refreshSeq`.
  - A single `recheckTimer` ref is cleared at the start of each run and in cleanup.
  - A `cancelled` flag guards the async continuation.
  - `pending` reschedules every 1500 ms. `failed`, completed-without-segments and a matching key all stop.
  - There is no idle polling. Strict mode is safe, because the cleanup clears the first run's timer.
- **A newer completed render:** applied when no user content is open, otherwise offered.
- **Legacy saves with no `source`:**
  - A null source counts as user content (`:1471-1476`), so the first differing render is offered rather than loaded. That costs one extra click.
  - It cannot get stuck: "Load it" calls `applyChapter`, which sets `source = "storyforge"` and `loadedKey` (`:1489-1514`).
  - A render the user has marked `edited` is always offered, which is by design.
- **Source tracking:**
  - `paste` is set in `parse()` (`:869`).
  - `storyforge` becomes `edited` on a recheck merge (`:968`) and on a per-line speaker edit (`:2783`).
  - Both refs are persisted (`:715`) and restored (`:1460-1462`).
- **Host pause:**
  - The effect sets `hostPaused` and pauses if playing (`:1572-1577`).
  - The loop parks before `new Audio` (`~1717-1724`).
  - `play()` (`:1671`), `stop()` (`:1860`) and `resume()` (`:1836-1842`) all release the gate.
  - The `runId` check handles a run that has been superseded. Correct.

### 4. Highlight select
- **What `hlMode` reaches:** only the `hlState` array in `renderWords` (`:2195-2214`) and the derived `highlight` boolean (`:369`).
  - The rAF loop (`highlightRef`, `:544-559`), `starts`, `seekToWord` and the per-token click handlers (`:2241-2257`) do not reference `hlMode`. Their logic reads unchanged.
  - With no git baseline, I cannot prove byte-for-byte that the audio timing code is unchanged. It reads clean.
- **Word mode:** `wi <= spokenTo`, the same cumulative fill as before when hide-ahead is off. With hide-ahead plus sentence reveal it changed (finding 9).
- **Sentence mode** is correct.
  - It is cumulative: a word lights when its sentence is at or before the current one, and whitespace inherits from the word before it, so the fill is one continuous block.
  - `spokenTo = -1` lights nothing, and the index is clamped.
  - It reuses the existing `wordSentence` heuristic, so abbreviations like "Mr." end a sentence, the same as the fog mode already does.
- **Performance:** fine. Each render makes one or two extra O(tokens) passes per segment.
- **Migration:** `true` becomes word, `false` becomes off, and missing becomes word (`:293-297`). Saves are written back as a string (`:716`).
- **Both selects** are wired: the main controls (`:2043-2053`) and the cinematic view (`:3114-3124`).

### 5. LinePlayer pause, `safeHashId`
- **LinePlayer:**
  - The `pauseSeq` effect skips the initial value through `lastPauseSeq` (`LinePlayer.tsx:112-119`), so a remount when switching tabs does not pause.
  - `App.tsx:196` passes `pauseSeq` (state at `:41`). The message handling was not changed. See finding 10.
- **`safeHashId`:**
  - `open-details-on-hash.tsx:10-17` wraps `decodeURIComponent` in try/catch and returns `''`, and the effect ignores an empty id.
  - The test covers decode, `''` and `'#'`, and malformed `#%` and `#%E0%A4%A`. Good.

## Checks (real output)

From `apps/web`: `npx vitest run "src/app/stories/[storyId]" src/lib/voice-lab-render.test.ts`
```
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  29 passed (29)
      Tests  219 passed (219)
   Start at  21:40:15
   Duration  1.35s (transform 3.17s, setup 0ms, import 8.52s, tests 376ms, environment 2ms)

vitest_exit=0
```

From `apps/web`: `npm run typecheck`
```
> web@0.1.0 typecheck
> tsc --noEmit

typecheck_exit=0
```

From `experiments/voice-lab/web`: `npx tsc -b; echo exit=$?`
```
exit=0
```

**Image-route builder:** no errors appeared in `media-gateway.ts`, `chapter-illustration.ts`, `chapter-card.tsx`, settings or `roles.ts` in this run.

**Test coverage:** none of these checks exercises the turn-panel or ChapterPlayer behaviour. It has no automated tests, as both done notes say.

## Suggested next handoff (Builder)
- **Must fix:** finding 1 (reset drafts on turn change) and finding 4 (trimmed compare).
- **Separate privacy job:** findings 2 (export) and 3 (search fallback).
- **Owner decisions:** findings 5, 7 and 9.
