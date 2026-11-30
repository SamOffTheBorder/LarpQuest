# Handoff: Voice Lab speaker fixes, round 2

**From:** Manager (Claude Opus)  **To:** Builder (Codex, same session as round 1)  **Date:** 2026-11-30
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest

## Context
Round 1 handoff: `handoffs/2026-11-30-builder-voice-speaker-fixes.md`. Its scope, do-not-touch list and decisions still apply. The round 1 done note is `handoffs/2026-11-30-done-voice-speaker-fixes.md`.

Manager check of the full Voice Lab suite outside the sandbox, from `experiments/voice-lab/tts-service`, using `.venv/Scripts/python -m pytest -q -p no:cacheprovider`: **2 failed, 247 passed**.
- The two failures, `test_ogfile_splits_into_35_chapters` and `test_gm_testing_file_two_senju...`, were already recorded as known failures on 2026-11-29. They are not yours; do not investigate them.
- Your 70 errors were caused by sandbox temp-directory permissions only.

## Goal
Chapter 30 dialogue goes to the right speaker in the regex fallback, using the generic rules below, and the tags-first path gets an end-to-end test.

The real prose is `handoffs/evidence/2026-11-30-hxh-ch30-prose.md`; line numbers below refer to it.

## Do
Add the rules to `chapter_parse.py`, in this priority order:
1. **Split quote, same speaker.** In `"A," said Name, "B."`, both A and B are Name. This applies to every tag form. More generally, an untagged quote in the same paragraph as a tagged quote inherits that speaker. Examples: line 22, both halves Vanitas; line 128, `"Come down."` Solomon; line 136, `"That was well done."` Solomon.
2. **Possessive or voice subject.** `Name's voice came down ... "X"` gives Name. Example: line 126, Marit.
3. **Pronoun tag** (`he said`, `she whispered`):
   - Resolve to the subject named in the first sentence of the same paragraph. Examples: line 134, `Pell came after her ... "Forty-one," he whispered` gives Pell; line 28, Mirel.
   - If the paragraph opens with a bare pronoun (`She came down ...`, line 130), follow back to the most recent named character who was a sentence subject or a speaker in the previous paragraphs, other than the character the paragraph addresses. Line 130 must come out Marit, the last named speaker or subject before it, at line 126. Do not pick Solomon from "his sleeve".
   - If the paragraph has no named subject, use the last sentence subject of the previous paragraph. Example: line 98, `"Good," he murmured` gives Zyaire, from line 96, `Zyaire stopped`. Gon is introduced only after the quote.
   - Use the POV character only when none of these find anyone.
4. **Alternation.** A bare quote paragraph with no tag and no named subject, directly after a two-person exchange, goes to the other participant. Example: line 132, `"Noted."` gives Solomon, because the previous speaker was Marit and the one before that was Solomon.

For each rule, add a synthetic test in `test_chapter_parse.py`, plus one test per audited example above. Keep every rule generic: no story or genre names in code.

Add an **end-to-end tags-first test**:
- Snapshot route, then the render request built by `voice-lab-render.ts`, then `main.py` and the parser.
- At least one test shows stored tags override the regex. One shows mismatched prose falls back.
- Use whichever test layer can cover the hop, vitest for the TS side and pytest for Python. Mocks at the HTTP boundary are fine.
- Then tick task 5.3 if it is covered.

## Acceptance
- Focused pytest on the parser and render tests passes.
- Re-run the ch30 parse and update `handoffs/evidence/2026-11-30-voice-speaker-parse-results.md`. Target: every line listed above correct, and Reality Check and the status recap still `meta`. Report any line still wrong, with the reason.
- `npm test -- --configLoader native --pool threads` and `npm run typecheck` from `apps/web` pass, if any web file changed.
- `openspec validate voice-lab-speaker-reliability` passes.
- Do not run `npm run build`. No database writes, no git commands, no new packages.

## Return
Append a `## Round 2` section to `handoffs/2026-11-30-done-voice-speaker-fixes.md`.
