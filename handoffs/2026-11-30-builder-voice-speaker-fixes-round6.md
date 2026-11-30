# Handoff: Voice Lab speaker fixes, round 6 (re-review 2 finding)

**From:** Manager (Claude Opus)  **To:** Builder (Codex, same session)  **Date:** 2026-11-30
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest

## Context
Read the `## Re-review 2` section of `handoffs/2026-11-30-done-voice-speaker-fixes-review.md`. Rounds 1 to 5 still apply.

## Do
Fix its one P2 in `experiments/voice-lab/tts-service/chapter_parse.py`. The same-sentence intervening-name guard must also hold across a sentence boundary:
- If any other rostered name or alias appears after the subject in a sentence, that sentence sets no pending subject (or marks it invalid).
- A leading possessive in the next sentence must go through the same guard.

`Ben looked at Ada. She stood.` and `Ben looked at Ada. Her hands shook.` teach nothing.

Add these as regressions, both direct-learning and full-parse:
- the reviewer's two cases;
- the positive controls `Ben walked and he stood.` and `Ben walked. His hands shook.`.

## Acceptance
- Zero failures from `.venv/Scripts/python -m pytest -q -p no:cacheprovider test_chapter_parse.py test_storyforge_render.py`.
- Re-run the chapter 30 parse and update the evidence: all 29 entries unchanged, or list each change with the reason.
- No build, no database, no git, no new packages.

## Return
Append `## Round 6` to `handoffs/2026-11-30-done-voice-speaker-fixes.md`.
