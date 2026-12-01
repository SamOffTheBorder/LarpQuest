# Handoff: Voice Lab hide-ahead fog and scene line (fight-chapter-structure task 5)

**From:** Manager (Claude Opus)  **To:** Builder (Codex, Terra)  **Date:** 2026-11-30
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest

## Context
The owner wants nothing in a fight chapter spoiled before it is read aloud. With "hide ahead" on, the Voice Lab player fogs upcoming prose. Today it leaves headings unfogged (`seg-heading` in the list view, `cine-heading` in the cinematic views). In the cinematic views, `upcomingFog = fog && !isActive && isTele` never compares a segment to the active index. So the focus view leaves the lines after the active one clear, and the teleprompter and reader views fog lines that were already played.

Read:
- `openspec/changes/fight-chapter-structure/specs/voice-lab-read-along/spec.md`
- `openspec/changes/fight-chapter-structure/design.md`, section D9
- `openspec/changes/fight-chapter-structure/tasks.md`, section 5
- `experiments/voice-lab/web/src/screens/ChapterPlayer.tsx`
- `experiments/voice-lab/tts-service/chapter_parse.py` and `test_chapter_parse.py`

`experiments/voice-lab/` is gitignored, so ripgrep skips it by default. Use `rg --no-ignore`, or open the files directly.

The new chapter format adds a scene line as the first line of a campaign chapter: `*<place> | <event> | <moment>*` (for example `*Old Quarry | Sparring Trial | First Light*`). Fight chapters use phase headings such as `## 1. The Rooftop Opening`.

## Do
Implement tasks **5.1, 5.2, 5.3 and 5.4** and tick them in `tasks.md`:
- **5.1:** list view. Fog upcoming `seg-heading` segments the same way as upcoming prose.
- **5.2:** cinematic views. Fog upcoming `cine-heading` items. Change `upcomingFog` to `fog && !isActive && (idx < 0 || i > idx)`, dropping `isTele`. Every view, list and cinematic, then uses one rule for headings and prose: fogged when hide-ahead is on and either playback has not started or the segment comes after the active one.
  - Played segments are shown in every view. Showing them in teleprompter and reader is a deliberate fix, not a regression.
  - The active segment keeps its word-by-word reveal.
  - With hide-ahead off, nothing is fogged.
  - Headings have no `.seg-text` child, so `.seg-fogged .seg-text` and `.cine-text .run-fog` in `App.css` do not reach them. Add CSS that fogs the heading element itself in both the list and cinematic views.
- **5.3:** `chapter_parse.py`. A scene line at the top of a chapter becomes a non-spoken `meta` segment, the same kind STATUS and the Reality Check already use. Phase headings stay non-spoken, and POV still comes from narration.
- **5.4:** tests.
  - pytest cases for 5.3: a scene line, a phase heading, and POV after a scene line.
  - For 5.1/5.2: the web app has no component test runner. It does run plain `node --test` files; see `src/quirkPlayer.test.ts`. Pull the fog decision into a small pure helper, for example `shouldFog({ fog, index, activeIndex, view, kind })`, and test it with `node --test`. Cover headings and prose in all four views, hide-ahead on and off, before playback starts, and the active, played and upcoming segments. Use the helper in both the list view and `cineLine`, so the tested rule is the one that renders. Add no test framework and no packages. Also write in the done note the exact manual check the Manager should run in the browser.

## Out of scope (do not touch)
- Anything under `apps/web/` or `docs/`, which belongs to a separate job running at the same time.
- Speaker tagging logic, TTS engines, and the service's HTTP API.
- No new npm or pip packages, no git, no Docker, no database.

## Acceptance
- From `experiments/voice-lab/tts-service`: `.venv/Scripts/python -m pytest -q -p no:cacheprovider test_chapter_parse.py` has zero new failures. Report the pass count.
- From `experiments/voice-lab/web`, these all pass, with counts reported:
  - `node --test --test-isolation=none src/quirkPlayer.test.ts <your new test file>`;
  - `npm run build`, which runs `tsc -b` and then `vite build`.
- Do not run any build under `apps/web`.

## Return
Write `handoffs/2026-11-30-done-voice-lab-fog.md` with:
- what you did, task by task;
- files changed;
- each check's command and its real trailing output;
- the manual check steps, if there are no component tests;
- anything failed or skipped;
- open questions.

## When blocked
If the fog would need a design choice the spec does not settle (for example, how a heading that is currently playing should look), keep the current look for that case and write it down as a question.
