# Handoff: Voice Lab speaker fixes, round 5 (re-review findings)

**From:** Manager (Claude Opus)  **To:** Builder (Codex, same session)  **Date:** 2026-11-30
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest

## Context
Read the `## Re-review` section of `handoffs/2026-11-30-done-voice-speaker-fixes-review.md`. Rounds 1 to 4 still apply. All four original findings are fixed; keep them fixed.

## Do
Fix the two re-review findings in `experiments/voice-lab/tts-service/chapter_parse.py`. Use the reviewer's reproductions as regression tests at both levels: `_learn_pronouns` and a full parse.

1. **Object pronouns and possessives must not teach the subject's class.** `Ben held her hand.` and `Ben found her.` must teach Ben nothing.
   - Learn only from a subject pronoun (he/she) that starts the next sentence or clause, and only when no other named character comes in between.
   - Also learn from a possessive only when it comes before the verb in the next sentence, for example `His hands shook.`
   - Drop the verb-then-possessive branch.
   - Chapter 30 must still learn Vanitas as he from `he cinched`. If it no longer does, report which lines change and why. Do not special-case.
2. **Reply preference must not override a matching named subject in the current paragraph.**
   - Apply the reply preference only when the current paragraph has no named subject that matches the tag pronoun.
   - Ada/Ada continuation case: expect `Ada, Ada`.
   - Bare reply case: still `Ada, Beth`.

## Acceptance
- Zero failures from `.venv/Scripts/python -m pytest -q -p no:cacheprovider test_chapter_parse.py test_storyforge_render.py`.
- Re-run the chapter 30 parse and update the evidence file: all 29 entries as in round 4, or list each change.
- No build, no database, no git, no new packages.

## Return
Append `## Round 5` to `handoffs/2026-11-30-done-voice-speaker-fixes.md`.
