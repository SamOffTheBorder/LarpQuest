# Done: Voice Lab sentence highlight, LinePlayer pause, hash crash

## Changes
- `experiments/voice-lab/web/src/screens/ChapterPlayer.tsx`
  - New `HighlightMode` (off/word/sentence) + `normalizeHighlight` (~l.292): old saved boolean true -> word, false -> off, missing -> word.
  - State `hlMode` (~l.366); `highlight` is now derived (`hlMode !== "off"`), so refs, rAF loop, audio timing and click-to-seek are untouched. Persisted under the same `highlight` key (now a string).
  - Controls (~l.2043): "word highlight" checkbox replaced by an always-visible `highlight` select. "hide ahead" got a title noting the reveal choice appears when on; reveal select unchanged.
  - Cinematic view (~l.3114): its own highlight checkbox replaced with the same select (it called the removed setter).
  - `renderWords` (~l.2195): separate per-token highlight state (`hlState`). Word mode = words up to the current one (as before). Sentence mode = every sentence the voice has started, via `wordSentence`, as one continuous block with the existing `run-spoken` class. Non-interactive runs now split on (spoken, hl).
- `screens/LinePlayer.tsx`: new optional `pauseSeq` prop; effect pauses `audioRef` and sets `stopFlag` when it changes (initial value ignored).
- `App.tsx`: one-line change passing `pauseSeq` to LinePlayer. Message checks untouched.
- `apps/web/src/app/stories/[storyId]/open-details-on-hash.tsx`: extracted pure `safeHashId` (try/catch, returns '' on bad hash); effect uses it. Test: `open-details-on-hash.test.ts`.
- `apps/web/src/lib/engine/world-authoring.ts:30`: comment only.

## Checks
- `experiments/voice-lab/web`: `npx tsc -b` -> `exit=0`
- `apps/web`: vitest `src/lib "src/app/stories/[storyId]"` -> Test Files 179 passed (179), Tests 2445 passed (2445)
- `apps/web`: `npm run typecheck` -> `tsc --noEmit`, exit=0

## Not verified
- No browser run: sentence highlighting visuals, the select UI, old-save migration and LinePlayer pause on frame hide were not exercised.
- Behaviour nuance: in word mode with hide-ahead set to "sentence" reveal, the highlight used to follow the sentence-reveal state; it is now strictly per word. Identical when hide-ahead is off.
- Sentence mode highlights cumulatively (all sentences started so far in the segment), matching word mode's cumulative fill. If only the current sentence should light, that is a small change in `renderWords`.
