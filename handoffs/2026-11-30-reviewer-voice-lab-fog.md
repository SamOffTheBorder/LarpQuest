# Handoff: review the Voice Lab hide-ahead fog and scene line (fight-chapter-structure task 5)

**From:** Manager (Claude Opus)  **To:** Reviewer (Codex, Sol)  **Date:** 2026-11-30
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest

## Context
A Codex Terra Builder implemented tasks 5.1-5.4 of `openspec/changes/fight-chapter-structure/`. You did not write this code. Review it against the spec and report findings. **Read-only for code:** do not edit any file except your done note.

`experiments/voice-lab/` is gitignored, so there is no git diff. Ripgrep skips it by default: use `rg --no-ignore`, or open the files directly.

## Read
The standard to judge against:
- `openspec/changes/fight-chapter-structure/specs/voice-lab-read-along/spec.md`
- `openspec/changes/fight-chapter-structure/design.md`, sections D8 and D9
- `openspec/changes/fight-chapter-structure/tasks.md`, section 5
- The Builder's brief, `handoffs/2026-11-30-builder-voice-lab-fog.md`, and its done note, `handoffs/2026-11-30-done-voice-lab-fog.md`

The changed files:
- `experiments/voice-lab/web/src/shouldFog.ts` (new)
- `experiments/voice-lab/web/src/shouldFog.test.ts` (new)
- `experiments/voice-lab/web/src/screens/ChapterPlayer.tsx`
- `experiments/voice-lab/web/src/App.css`
- `experiments/voice-lab/tts-service/chapter_parse.py`
- `experiments/voice-lab/tts-service/test_chapter_parse.py`

## Questions to answer
1. **One rule everywhere.** Do the list view and every cinematic view (focus, teleprompter, reader) take their fog decision from `shouldFog`, so the tested rule is the one that renders? Does any render path still decide fog on its own, such as an old `isTele` check or a heading branch that skips the helper?
2. **The rule itself.** With hide-ahead on: is everything hidden before playback starts (active index below 0), played segments shown, and segments after the active one hidden, for headings and prose alike? With hide-ahead off, is nothing fogged? Does the active segment keep its word-by-word reveal, unchanged?
3. **CSS reach.** Does the new CSS actually blur heading elements in both the list view and the cinematic views? Check the selectors against the class names the JSX renders. Does any new selector also catch elements it should not, such as played lines or the active line?
4. **Scene line parsing.** Is a `*<place> | <event> | <moment>*` line at the top of a chapter a non-spoken `meta` segment? Does it require the line to be the chapter's first content line, so that an italic line with pipes in the middle of the prose is not swallowed? Is narration directly after it, with or without a blank line, still spoken and still tagged with the correct POV? Do phase headings like `## 1. The Rooftop Opening` stay non-spoken?
5. **Regressions.** Could the parser change alter any existing chapter's segments, for example a chapter whose first line is an italic epigraph with no pipes, or a STATUS or Reality Check block? Do the tests cover these cases or only the new ones?
6. **Test quality.** Would the `shouldFog` tests fail if the rule regressed to the old `fog && !isActive && isTele`? Would the pytest cases fail if the scene line were spoken again?

## Checks you may run (read-only)
- From `experiments/voice-lab/web`: `node --test --test-isolation=none src/quirkPlayer.test.ts src/shouldFog.test.ts`
- From `experiments/voice-lab/tts-service`: `.venv/Scripts/python -m pytest -q -p no:cacheprovider test_chapter_parse.py`
- Do not run `npm run build`. It fails in your sandbox with `spawn EPERM`. The Manager already ran it outside the sandbox: exit 0.

Do not edit code, add packages, use git, start servers or touch anything under `apps/web/` or `docs/` (a separate job owns them).

## Return
Write `handoffs/2026-11-30-done-review-voice-lab-fog.md` with:
- a verdict: APPROVE or CHANGES NEEDED;
- ranked findings, each with file and line, a concrete failure scenario, and a mark of fix-now or owner-decision;
- the checks you ran, with their real trailing output;
- anything you could not verify, such as the visual blur, which needs a browser.

## When blocked
If a question cannot be settled from the code and spec, say so in that finding and mark it owner-decision. Do not guess.
