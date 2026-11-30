# Handoff: Voice Lab speaker fixes, round 3 (review findings)

**From:** Manager (Claude Opus)  **To:** Builder (Codex, same session)  **Date:** 2026-11-30
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest

## Context
- The round 1 and round 2 handoffs still apply.
- The independent review is in `handoffs/2026-11-30-done-voice-speaker-fixes-review.md`. Its verdict is CHANGES NEEDED. Read all of it; its reproduction inputs are your regression tests.

## Do
Fix review findings 1 to 4 in `experiments/voice-lab/tts-service/chapter_parse.py`:
1. **Wrapped quotes.** Map stored-tag line indexes to quotes by the quote's source line in the original unflattened text. If a quote spans lines and cannot be mapped unambiguously, fall back to the regex for that quote. Never shift a tag onto another quote. Add the review's reproduction test with a valid SHA-256 envelope.
2. **Alternation needs two people.** Both alternation paths must apply only when the recent exchange has exactly two distinct speakers: the new rule near line 336 and the dialogue-run pass near line 558. If a third speaker has entered, leave the line unresolved, so it goes to the narrator. Test the review's Ada/Ben/Cara case. The chapter 30 "Noted." line must still be Solomon.
3. **Quoted words are not speech.** Keep the phrase safeguard when there is a named subject. A short quoted word or so-called expression with no speech verb and no speech punctuation context stays narration or `phrase`. Test `Ada looked at the sign marked "closed" and walked away.`.
4. **Remove the feminine-pronoun shortcut.** Remove the first-subject preference near line 224. For a paragraph with no named subject, use the last sentence subject of the previous paragraph, as round 2 specified. Test the review's Ada/Beth case, which must give Beth.
   - Keep all the round 2 chapter 30 examples passing.
   - If Mirel at line 28 no longer passes under the generic rule, leave it failing. Report why in the done note. Do not add a special case.

**Manager decision on recaps:** keep bold-label recap detection gated on a `Status` heading, as it is now. That avoids silencing story paragraphs that open in bold. Write the limit in the done note; no change is needed.

## Acceptance
- From `experiments/voice-lab/tts-service`: the focused tests pass, `.venv/Scripts/python -m pytest -q -p no:cacheprovider test_chapter_parse.py test_storyforge_render.py`.
- Re-run the chapter 30 parse and update `handoffs/evidence/2026-11-30-voice-speaker-parse-results.md`. List any line that changed.
- If a web file changed, run the web tests and typecheck.
- Do not run `npm run build`. No database writes, no git commands, no new packages. Do not touch the image-fix files.

## Return
Append a `## Round 3` section to `handoffs/2026-11-30-done-voice-speaker-fixes.md`.
