# Done note: Review Voice Lab fog and scene line

**By:** Codex (Reviewer)  **Date:** 2026-11-30  **Handoff:** `handoffs/2026-11-30-reviewer-voice-lab-fog.md`

## Result

Done: **APPROVE** the scoped implementation based on code review and passing automated checks. Browser verification remains pending; this verdict clears no owner gate or promotion.

## What was done

- Read the project/shared rules, review and Builder handoffs, Builder done note, read-along spec, design D8/D9, and task section 5.
- Reviewed all six named implementation/test files. Only this done note was written.
- Confirmed the shared fog rule, render integration, heading CSS selectors, scene-line guard, adjacent narration, and regression behavior.

## Checks

These are the actual results from the completed review before the interrupted note write; checks were not rerun during recovery.

| Check (working directory) | Result | Real trailing output |
|---|---|---|
| `node --test --test-isolation=none src/quirkPlayer.test.ts src/shouldFog.test.ts` (`experiments/voice-lab/web`) | pass, exit 0 | `tests 20`, `suites 0`, `pass 20`, `fail 0`, `cancelled 0`, `skipped 0`, `todo 0`, `duration_ms 48.7446` |
| `.venv/Scripts/python -m pytest -q -p no:cacheprovider test_chapter_parse.py` (`experiments/voice-lab/tts-service`) | pass, exit 0 | `............................................................. [100%]` followed by `61 passed in 0.14s` |
| Supplemental assertions via `.venv/Scripts/python -B -` (`tts-service`; stdin only) | pass, exit 0 | `PASS: scene followed by narration and Ada dialogue, with/without blank line` / `PASS: first-line italic epigraph and later italic pipe lines remain spoken` / `PASS: leading blanks accepted; adjacent dialogue retains source-line stored tag` |
| Web build | skipped as instructed | Handoff reports Manager already ran it outside the sandbox with exit 0; not independently rerun. |
| Browser verification | skipped | No visual or audible playback check performed. |

Supplemental assertions tested narration and Ada dialogue after a scene naming Ben, with both one newline and a blank line. An opening italic epigraph without pipes and later italic pipe lines, both in separate paragraphs and directly after prose, remained spoken narration. Leading blank lines plus adjacent dialogue preserved a stored speaker tag at original source line index 3.

## Failed or skipped

No executed check failed. Build and browser verification were skipped as above. The visible blur strength, transitions, and audible playback behavior could not be verified from static code. The Builder's recorded browser procedure remains to be performed by the Manager.

No git, packages, servers, live writes, or edits under `apps/web/` or `docs/` were used. No Graphify graph existed; graph generation was omitted to respect the handoff's write restriction. Claims, task checkboxes and history logs were not edited because only this done note is authorized for writes.

## Questions for the owner

None. Pending browser verification is a Manager follow-up, not an unresolved design choice.

## Review

**Reviewer:** Codex, independent of the Codex Terra Builder identified in the handoff.

**Ranked findings:** None requiring **fix-now** or **owner-decision**. No concrete implementation defect was found.

Review evidence answering the six handoff questions:

1. **One rule everywhere:** `experiments/voice-lab/web/src/screens/ChapterPlayer.tsx:2928` calls `shouldFog` before the list heading branch. The cinematic path calls it at `:2563`, before its heading branch. All three cinematic views share `cineLine` via `:3261` and `:3274`; no old `isTele` fog gate remains. Cinematic metadata retains the explicitly required skip, and focus retains its idle message before playback.
2. **Rule and active reveal:** `experiments/voice-lab/web/src/shouldFog.ts:3` returns `fog && (activeIndex < 0 || index > activeIndex)`. This covers before-start, upcoming, active and played states correctly, and disables whole-segment fog when the toggle is off. An additional `!isActive` is redundant because active indices are equal. Active list prose still uses `renderText` at `ChapterPlayer.tsx:2478`; active cinematic prose uses `renderWords` before the upcoming-fog alternative at `:2586`.
3. **CSS reach:** `experiments/voice-lab/web/src/App.css:385` directly targets `.seg-heading.heading-fogged` and `.cine-heading.heading-fogged`, matching JSX at `ChapterPlayer.tsx:2933` and `:2566`. No `.seg-text` child is needed for headings. The helper withholds these classes from active and played headings. Existing cinematic prose fog remains covered by `.cine-text .run-fog` at `App.css:614`. Actual appearance remains unverified.
4. **Scene parsing:** `experiments/voice-lab/tts-service/chapter_parse.py:518` requires no prior emitted segment, no preceding non-whitespace source content, and a single italic line with three pipe-separated fields. It emits non-spoken `meta` with `speaker: None`, removes only that line and advances the original source line number (`:519-524`). Adjacent narration survives with and without a blank line. Phase headings retain the non-spoken heading branch at `:548-568`. The scene line does not initialize POV.
5. **Regressions and coverage:** The guard cannot match an opening italic epigraph without pipes or a pipe line after earlier content; supplemental assertions confirmed both. Existing `test_reality_and_status_are_meta` at `experiments/voice-lab/tts-service/test_chapter_parse.py:248` passes and covers Reality Check and STATUS suppression. New cases at `:505-524` cover scene metadata, adjacent narration, phase headings and subsequent speaker attribution. Epigraph, later pipe-line, leading-blank and adjacent stored-tag scenarios are not permanent tests; they were checked through the supplemental assertions.
6. **Test quality:** The helper assertions fail if the rule regresses to focus leaving upcoming lines clear or teleprompter/reader hiding played lines. However, view and kind names at `experiments/voice-lab/web/src/shouldFog.test.ts:5` are labels around identical helper calls; these tests do not independently exercise JSX or CSS. Bypassing the helper in a render path would not fail them. Static review confirms the current integration, while the pending manual check covers rendering. Parser assertions at `test_chapter_parse.py:507`, `:510` and `:515-518` would fail if scene metadata became spoken narration again.

## Next

Manager: run and record the Builder done note's browser procedure across list, focus, teleprompter and reader. Check upcoming headings/prose, clear played lines, active reveal, hide-ahead off, silent scene metadata, and playback of immediately adjacent narration. No code fix handoff is required by this review.
