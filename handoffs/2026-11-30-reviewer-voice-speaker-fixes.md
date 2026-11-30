# Handoff: review Voice Lab speaker fixes (rounds 1 and 2)

**From:** Manager (Claude Opus)  **To:** Reviewer (Codex Sol; the Builder was gpt-6.1-terra)  **Date:** 2026-11-30
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest

## Goal
Independently review the Voice Lab speaker work against its handoffs. App code is read-only: write only your review note.

## Read
1. Handoffs: `handoffs/2026-11-30-builder-voice-speaker-fixes.md` and `handoffs/2026-11-30-builder-voice-speaker-fixes-round2.md`.
2. Done note: `handoffs/2026-11-30-done-voice-speaker-fixes.md`, both the round 1 and round 2 sections.
3. Evidence: `handoffs/evidence/2026-11-30-voice-speaker-parse-results.md`, checked against the prose in `handoffs/evidence/2026-11-30-hxh-ch30-prose.md`.
4. Changed files, via read-only `git diff`. Include untracked new tests (`git status`).
   - `experiments/voice-lab/tts-service/`: `chapter_parse.py`, `main.py`, `test_chapter_parse.py`, `test_storyforge_render.py`
   - `apps/web/src/app/api/stories/[storyId]/voice-lab/snapshot/route.ts` and `route.test.ts`
   - `apps/web/src/lib/voice-lab-render.ts`
   - `openspec/changes/voice-lab-speaker-reliability/tasks.md`

   The image-fix files (`agy-image-bridge`, `media-gateway`, `chapter-illustration`, `image-*`) are out of scope.

## Questions to answer
1. **Privacy and auth.** Does the snapshot route keep its membership check? Does `speaker_tags` reach only members who could already read that chapter? Can any GM-only text leak through tags?
2. **Tags-first validity.** Are tags ignored when the prose changed, following the same rule as `parseStoredSpeakerTags`? Can a malformed or hostile `speaker_tags` value crash the render or misassign lines, instead of falling back?
3. **Parser rules.** Are the rules generic, with no story, genre or character names in code? Try a few synthetic paragraphs that are not chapter 30, and report regressions. Cases to try:
   - plain narration containing a quoted word, such as a sign or a "so-called" phrase;
   - three-person exchanges;
   - a pronoun with two same-gender names in the paragraph.

   Does the alternation rule misfire when a third party enters?
4. **Meta blocks.** Does Reality Check, at any heading level, and the bold-label recap become `meta` without swallowing story paragraphs that merely start with bold text?
5. **Tests.** Is the claimed end-to-end coverage real? Would the tests fail if the tags-first hop were removed? Is the 1/29 parse result accurate when you spot-check it against the prose?

## Checks
- From `experiments/voice-lab/tts-service`: `.venv/Scripts/python -m pytest -q -p no:cacheprovider test_chapter_parse.py test_storyforge_render.py`.
  - The Manager's full-suite result outside the sandbox: 2 known failures (`test_chapter_detect`, both pre-existing) and 265 passed.
  - Sandbox temp-directory errors are environmental.
- From `apps/web`: `npm test -- --configLoader native --pool threads` and `npm run typecheck`.
- Do not run `npm run build`. No database, no git writes, no paid calls.

## Return format
Write `handoffs/2026-11-30-done-voice-speaker-fixes-review.md`. Give a verdict, APPROVE or CHANGES NEEDED, then ranked findings with file:line, each marked fix-now or owner-decision.

## If blocked
Write the question in the review note and stop.
