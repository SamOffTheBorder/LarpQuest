# Done: turn panel and Voice Lab fixes after the review

**Builder:** Claude Sonnet  **Date:** 2026-11-23
**Inputs:** `handoffs/2026-11-23-done-ui-redesign-turn-panel-review.md` plus the coordinator's mid-task additions to Part 3.
**Not touched:** server actions, `voice-lab/**` (apps/web), `src/lib/**`, `layout.tsx`, world/rules/settings/entities pages, `package.json`, `.env*`, database, git, builds, processes.
Paths are under `apps/web/src/app/stories/[storyId]/` unless stated.

## Part 1. B1 privacy (`chapter-card.tsx`)
- **Root cause:** `VoiceLabRenderButton` got `prose={chapter.prose}` for every role. `chapter.prose` is the raw row and still holds the GM-note paragraphs that `ChapterProse` strips only at render. A prop passed to a client component is serialized into the RSC payload whether or not it renders, so every player's page carried the notes.
- **Fix:** the button is wrapped in `{isGM && (...)}` (lines 83-92). `isGM` was already a prop supplied by `page.tsx:160` and `chapters/page.tsx:94`, so neither page was edited.
- **Checked for prose and GM-note exposure:**
  - `VoiceLabRenderButton` (client): was leaking, now GM only.
  - `ChapterEditPanel` (client, gets raw prose): already inside `isGM &&`.
  - `ChapterProse` (server): strips notes unless `showGmNotes={isGM}`.
  - `DiceRollLog` (server): no prose.
  - Client components that get only ids or entities, no prose: `HideChapterButton`, `RollbackButton`, `ArchiveChapterButton`, `ChapterQuickStatus`, `ReportChapterButton`.
  - `share/[token]/page.tsx`: `ChapterProse` without `showGmNotes`, so notes are stripped.
  - **Flag, not changed (out of scope, not verified):** `archive/page.tsx` renders raw `chapter.prose` in a server `<p>` (about line 81). It has `notFound()` guards, but I did not verify that it is owner-only.
- **Test:** none added. The gating is a server-component conditional; asserting it needs a React render of an async server tree, which this repo's vitest setup (node, no DOM) does not do. Not testable without a browser or a new test dependency.

## Part 2. `turn-panel.tsx`
- **A1 root cause:** the write forms unmount as soon as Lock and generate is clicked (`isStreaming` forces the waiting state). `SubmissionForm` is an uncontrolled `defaultValue` textarea, so unsaved text vanished and the waiting view showed only a count with a "nothing is lost" line that is only true of saved submissions.
- **A1 fix (without editing `SubmissionForm`):**
  - `panelStateKey` (line 122) computes the state before the null-turn return.
  - An `onInput` wrapper on the write view records every textarea into `drafts`, keyed by the `content-<key>` id.
  - An effect on `[panelStateKey]` (line 134) writes drafts back into the boxes when the writing or failed view mounts.
  - The waiting view lists the viewer's saved submissions, read-only (`visibleSaved`, line 332: the GM sees all, a player sees only `mine`, so other players' submissions are not exposed).
  - The copy now reads: "Saved submissions are kept if generation fails. Text you typed but did not submit stays in this page and returns to its box afterwards, unless you reload."
  - `requestLock` (line 295): if any box differs from its saved text, it blocks and shows an inline `role="alert"` message naming the characters, with "Save and generate" (`saveAndGenerate`, line 304, uses the existing `submitAction` with the live form's FormData so take-as-fact travels) and "Generate without them". No `confirm` or `alert`. The button label is constant, "Lock and generate".
  - Rule 4: nothing clears or alters a saved submission. Save only goes through the existing create/update action; "Generate without them" leaves the drafts in page state.
- **A2:** `canRecover` includes `validating` (line 278), citing `recoverStaleGeneration` (`src/lib/engine/turns.ts:324`). Still GM only; the server keeps its timeout guard.
- **A3:** `role="status"` on the state hint; `role="alert"` on the failed box and both error paragraphs.
- **A5:** the unreachable "Generating…" label is gone.
- **A4:** left as asked.

## Part 3. `experiments/voice-lab/web/src/screens/ChapterPlayer.tsx`
- **B2 root cause:** the mount load called `applyChapter` unconditionally for a completed render, overwriting a restored paste, and `segmentsSource` was an unpersisted ref (null after reload), so the paste origin was lost.
- **Fix:**
  - `Persisted` now stores `source` and `loadedKey` (types at lines 271-277). Both are written by the persist effect and restored into the refs (lines 1450, 1452).
  - `userContentOpen()` (line 1461): with segments open, user content means `segmentsSource !== "storyforge"` (so a null/legacy source counts as the user's, which is the safe side); with no segments, a non-example raw draft counts.
  - The mount load (line 1594) offers the completed render through `pendingChapter` when user content is open, unless it is the render the user already worked from (same `loadedKey`). It then leaves the `loading` state (`loaded` or `empty`) so the paste box is reachable. It sets the chapter label only when it actually applies or waits.
  - Hotfix-2 refresh logic is kept, with its checks now routed through the shared helper.
- **Edited signal (cheap and reliable, so done):** the per-line speaker `<select>` is the only user speaker edit. It, and the LLM recheck merge, flip a `storyforge` source to `edited`, so later renders are offered rather than loaded over the corrections. `paste` is never downgraded. The roster remap is automatic, so it is not counted as an edit.
- **Added item 1 (HIGH), polling re-check:**
  - Root cause: the refresh effect fetched once, so a newer render that was still queued or running was missed until the next host refresh.
  - Now `check()` reschedules itself every 1500 ms while the latest key differs and the status is queued or running, in both the loaded and the empty/error branches.
  - On completion it applies the render, or offers it when user content is open. It stops on failed, on completed-without-segments, and when the key matches.
  - Cancelled by the effect cleanup (unmount or the next `refreshSeq`) through the single `recheckTimer` ref, which is also cleared at the start of each run. No polling when nothing is pending.
- **Added item 2:** the persisted source is covered under B2 above. A restored paste in the empty or error state is not replaced.
- **Added item 3 (LOW), host pause:**
  - Root cause: `pause()` acted only on a playing audio element, so a hide during a TTS render or the gap between segments left the loop to start the next segment behind the hidden frame.
  - The pause effect now sets `hostPaused` unconditionally and pauses if status is playing. The play loop, just before creating each segment's `Audio` (line 1708), parks on `hostWaiter` while the flag is set, with status `paused`.
  - `resume()` wakes a parked loop, `play()` and `stop()` release the gate (unparking and clearing the flag), and the `runId` check after the wait handles supersession.
  - **`LinePlayer`: skipped.** It has no `pauseSeq` prop and `App.tsx` passes it nothing; fixing it means editing `App.tsx` and the props, which is outside the permitted files and more than a few lines. Its detached `new Audio()` (line 87) keeps playing if the frame is hidden while the Player tab is active.

## Checks (real output)
From `apps/web`: `npx vitest run`
```
 Test Files  194 passed (194)
      Tests  2510 passed (2510)
   Start at  21:29:58
   Duration  9.06s
```
From `apps/web`: `npm run typecheck` -> `typecheck_exit=0` (no errors).
From `experiments/voice-lab/web`: `npx tsc -b` -> `tsc_exit=0` (no output).

## Not verified
- No browser: none of the UI was run. Draft restore, the inline unsaved-text prompt, the saved-submissions list, the mount-load offer, the polling timer and the host-pause gate are checked by typecheck and reading only. No automated test covers them.
- The Retry (failed) view has no dirty-draft guard: drafts are restored there, but the retry action does not block on unsaved text.
- Draft restore is page-state only: a reload loses unsaved text, as the copy says.
- Legacy persisted state (no `source`) is treated as user content, so the first mount after this change offers rather than loads a differing render. This was not exercised.
- `archive/page.tsx` role gate not checked (see Part 1).
- The second `tsc`/typecheck pass above gave exit 0; the first `tsc -b` run was piped through `tail`, so its printed exit was `tail`'s.
