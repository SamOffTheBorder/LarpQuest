# Handoff: Voice Lab speaker fixes, round 4 (pronoun agreement)

**From:** Manager (Claude Opus)  **To:** Builder (Codex, same session)  **Date:** 2026-11-30
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest

## Context
- The rounds 1 to 3 handoffs still apply.
- Your round 3 work stays: wrapped-quote mapping, the two-person alternation, the quoted-phrase rule, and last-subject instead of first-subject.
- What remains: chapter 30, prose lines 26 to 30 (`handoffs/evidence/2026-11-30-hxh-ch30-prose.md`).
  - Line 26 names Mirel, then Vanitas. Vanitas is then referred to as `his shirt` and `he cinched`.
  - Line 28, `"Better?" she whispered`, must be Mirel.
  - Line 30, `"I'm held together," he said`, must be Vanitas.

## Do
Add one generic rule to `chapter_parse.py`: **pronoun agreement**. No names, genres or story checks in code.
1. **Learn each character's pronoun class from the text so far.** A character gets `he` or `she` when, in the same sentence or the next one, a subject pronoun or possessive of that class (he/his/him, she/her/hers) follows a sentence where the name is the subject, and no other named character of a different, already known class sits between them. Keep it conservative.
   - One class wins.
   - If the evidence conflicts, the character's class is unknown.
   - Unknown never filters anyone out.
2. **Filter by agreement when resolving a pronoun tag** (`he said`, `she whispered`). Before every existing fallback (first-sentence subject, previous-paragraph last subject, recent speaker), drop candidates whose known class conflicts with the tag pronoun. If the filter removes everyone, use the existing result without the filter.
3. **Reply turn.** A pronoun-tagged quote paragraph that directly follows a quote paragraph by speaker X prefers a candidate other than X. Apply this only if the agreement filter has left more than one candidate, or X's class conflicts with the tag pronoun. Line 30 should come out Vanitas through agreement or the reply turn.

Tests:
- Synthetic tests for:
  - learning a class;
  - conflicting evidence, which gives unknown and no filtering;
  - the filter changing the result;
  - the filter leaving nobody, which falls back.
- Restore `test_pronoun_chapter_mirel` to expect Mirel, with no special casing.
- Add chapter tests for lines 28 and 30.
- Keep these round 3 tests passing: the four review reproductions, including Ada/Beth.
  - Ada/Beth has no pronoun evidence, so last-subject still gives Beth.

## Acceptance
- From `experiments/voice-lab/tts-service`, this passes with zero failures: `.venv/Scripts/python -m pytest -q -p no:cacheprovider test_chapter_parse.py test_storyforge_render.py`.
- Re-run the chapter 30 parse and update `handoffs/evidence/2026-11-30-voice-speaker-parse-results.md`.
  - Target: every audited line correct.
  - The unnamed prisoner's interrupted line may stay with the narrator.
  - The meta blocks are unchanged.
  - List each changed line.
- Do not run `npm run build`. No database writes, no git, no new packages. No web changes are expected.

## Return
Append `## Round 4` to `handoffs/2026-11-30-done-voice-speaker-fixes.md`. If you can't do it generically, say so and stop. Do not special-case.
