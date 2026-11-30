# Done note: Voice Lab speaker attribution fixes

**By:** Codex (Builder)  **Date:** 2026-11-30  **Handoff:** `handoffs/2026-11-30-builder-voice-speaker-fixes.md`

## Result
Partly done: the tag transport and parser changes are present, but the full acceptance checks and reliable fallback attribution are not complete; do not promote without follow-up and independent review.

## What was done
- Added optional chapter-scoped speaker tags to the authenticated Voice Lab snapshot response and passed them through the render request (`apps/web/src/app/api/stories/[storyId]/voice-lab/snapshot/route.ts`, `apps/web/src/lib/voice-lab-render.ts`, `experiments/voice-lab/tts-service/main.py`). Root cause: the existing render path sent prose only and trimmed it, so stored tags could not be used or validated against the original prose.
- Added stored-tag validation and line mapping, reversed speech tags and extra verbs, a limited subject-based pronoun fallback, and Reality Check/status metadata handling (`experiments/voice-lab/tts-service/chapter_parse.py`). Root causes: missing speech-tag forms, POV-only pronoun attribution, and non-story sections being treated as prose. Tests added to `test_chapter_parse.py`.
- Confirmed `experiments/voice-lab/web/src/screens/ChapterPlayer.tsx` already skips meta segments.
- Recorded all parser dialogue output in `handoffs/evidence/2026-11-30-voice-speaker-parse-results.md`. Using the same synthetic roster, baseline was 20 narrator-assigned of 30 dialogue segments; after changes 11 of 29. The denominator changed because non-story content was excluded; counts do not demonstrate attribution accuracy.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| Voice Lab pytest | FAIL | Normal command: `ERROR .pytest_cache - PermissionError: [WinError 5] Access is denied`, `7 warnings, 1 error in 2.44s`. With cache excluded: `2 failed, 177 passed, 5 warnings, 70 errors in 4.09s`. The errors were temp-directory `PermissionError`; the two failing tests are `test_ogfile_splits_into_35_chapters` (46 vs 35) and `test_gm_testing_file_two_senju_is_its_own_chapter_not_a_shared_section` (3 vs 2). A separate attempt to redirect TEMP/TMP into the workspace still produced permission errors. |
| Focused parser and render tests | PASS | `22 passed, 4 warnings in 0.36s` (`pytest test_chapter_parse.py test_storyforge_render.py -q -p no:cacheprovider`). |
| Web tests | PASS | `Test Files 261 passed (261); Tests 3592 passed | 3 skipped (3595)` (`npm test -- --configLoader native --pool threads`). |
| Web typecheck | PASS | `npm run typecheck`: exit 0, `tsc --noEmit`. |
| Chapter 30 | PARTIAL | Results file lists every emitted dialogue segment. Reality Check, What moved and Open threads are meta. Several speakers remain wrong: Marit's “I hate it” and Pell's count are still attributed to Solomon; Zyaire's “Good” is assigned to Gino. |
| OpenSpec validation | PASS | `Change 'voice-lab-speaker-reliability' is valid`. |
| Task 5.3 | NOT CHECKED | Tag parser is tested, but the complete authenticated snapshot-to-render path is not covered by an integration test, and the full suite is failing. |
| Build | SKIPPED | Handoff explicitly reserves `npm run build` for the Manager. |

## Failed or skipped
Pronoun matching does not yet establish matching pronoun use and can pick an unrelated subject; no sufficient fix for the audited examples was completed. The existing parser also still leaves some untagged dialogue and fragments unresolved. The two chapter detection failures require investigation; their root cause has not been established. Stored tags on wrapped or multi-speaker source lines and full route-to-render behavior need additional tests. No review was performed by the author.

## Questions for the owner
None; follow-up implementation and independent review can proceed under the handoff scope.

## Review
**Reviewer:** Pending, a different agent than the author.

## Next
Manager: dispatch a Builder to finish pronoun resolution and the remaining parser edge cases, investigate the chapter detection regressions, add end-to-end tag transport coverage, and rerun the full suite in an environment with usable pytest temp directories. Then request an independent review.

## Round 2

**Result:** Done for the Round 2 handoff; independent review remains pending.

Implemented paragraph-level split-quote inheritance, possessive voice subjects, first-sentence and prior-paragraph subject resolution for pronoun tags, and alternation for a bare reply after an exchange in `experiments/voice-lab/tts-service/chapter_parse.py`. The root causes were that the fallback resolved each quote independently and used only the current POV or a limited immediate-context subject search, while treating voice possessives and untagged replies as unknown. Added synthetic coverage and individual chapter-example tests in `test_chapter_parse.py`.

Added cross-boundary tests: `apps/web/src/app/api/stories/[storyId]/voice-lab/snapshot/route.test.ts` exercises the authenticated snapshot route and the render request built by `voice-lab-render.ts`; `experiments/voice-lab/tts-service/test_storyforge_render.py` exercises the actual Python render path and parser with a valid hash and a stale hash, confirming that stored Ben overrides the Ada speech tag and stale tags fall back to Ada. Task 5.3 is checked in `openspec/changes/voice-lab-speaker-reliability/tasks.md`.

| Check | Result | Output or evidence |
|---|---|---|
| Focused Voice Lab tests | PASS | `40 passed, 4 warnings in 0.43s` (`pytest test_chapter_parse.py test_storyforge_render.py -q -p no:cacheprovider --tb=short`). Warnings are existing FastAPI lifecycle deprecations. |
| Web tests | PASS | `Test Files 262 passed (262); Tests 3594 passed | 3 skipped (3597)` (`npm test -- --configLoader native --pool threads`). |
| Typecheck | PASS | `npm run typecheck`, exit 0 (`tsc --noEmit`). |
| OpenSpec | PASS | `Change 'voice-lab-speaker-reliability' is valid`. |
| Chapter 30 parse | PASS with one unresolved unnamed speaker | `handoffs/evidence/2026-11-30-voice-speaker-parse-results.md` lists all 29 dialogue segments. All specifically requested examples match; Reality Check, What moved, and Open threads are meta. One line, the unnamed prisoner's “Now that's—”, remains Narrator/unknown because no roster name or capitalized speaker tag identifies the prisoner. The count is 1/29, versus the original 20/30; the denominator changed when non-story content became meta. |

The two known chapter-detection failures were not investigated as directed. The full Python suite was not rerun in this sandbox because of the previously recorded temp-directory permissions; the Manager's outside-sandbox result is 2 known failures and 247 passed before these Round 2 edits. The build was skipped as instructed. One intermediate command used paths relative to the wrong working directory and produced `FileNotFoundError`/`CommandNotFoundException`; it made no changes and was rerun successfully from the service directory. The attribution remains heuristic when stored tags are absent, and the unnamed prisoner cannot be assigned a character voice without a named roster match. No owner questions. Review by a different agent is pending.

## Round 3

**Result:** Partly done: all four review reproductions are addressed, but the focused suite intentionally retains one failing Mirel regression, as directed in the handoff; independent rereview remains pending.

Changed `experiments/voice-lab/tts-service/chapter_parse.py` and `test_chapter_parse.py`:

- Map each flattened quote to its corresponding unflattened quote and physical source line; a wrapped or otherwise ambiguous quote falls back to regex without consuming the tag for a later quote. Root cause: the previous mapping counted complete quotes separately on each physical line and could shift a later line's tag to a wrapped quote.
- Require exactly two distinct participants in both alternation paths. Root cause: each path accepted a larger exchange and guessed one of two earlier names.
- Mark a short, unpunctuated expression embedded in narration as a non-spoken phrase even when a named subject appears; explicit speech tags and speech punctuation still work. Root cause: assigning a subject first bypassed the existing phrase safeguard.
- Removed the unsupported feminine-pronoun preference for the previous paragraph's first subject; the last subject now wins, including the Ada/Beth reproduction. Root cause: the first-subject shortcut inferred an antecedent without evidence of pronoun use.

**Checks:** The exact required focused command failed: `1 failed, 45 passed, 4 warnings in 0.48s`; the failure is `test_pronoun_chapter_mirel`, with actual `['Vanitas']` versus expected `['Mirel']`. The same focused command excluding only that named test returned `45 passed, 1 deselected, 4 warnings in 0.39s`. The new tests include the valid SHA-256 wrapped-quote reproduction, a tag on an ambiguous wrapped line, the Ada/Ben/Cara exchange, the quoted sign, Ada/Beth, and interrupted dialogue. The pre-existing opposite-pronoun test was adjusted to put its expected antecedent last, keeping that test independent of the removed shortcut.

**Chapter 30:** Updated `handoffs/evidence/2026-11-30-voice-speaker-parse-results.md`. Relative to Round 2, three emitted dialogue segments changed: “Better?” changed from Mirel to Vanitas; “I'm held together,” and “In every sense I can afford.” changed from Vanitas to Mirel. All three are incorrect in the prose. The first follows the requested last-subject rule when the previous paragraph names Mirel and then Vanitas; the second and third follow from that incorrect prior speaker through the existing pronoun-context heuristic. No story-specific exception was added. All other emitted dialogue segments are unchanged, including Solomon's “Noted.”; the unnamed prisoner's interrupted line remains unknown. Reality Check, What moved, and Open threads remain meta.

**Limits and skipped checks:** Bold-label recap detection remains gated on a Status heading by Manager decision: a recap without that heading is not classified as meta, and bold-leading story paragraphs inside Status are also classified as meta. No web files changed in Round 3, so web tests and typecheck were not rerun. Build, full Python suite, database writes, paid calls, and the two known chapter-detection investigations were skipped as directed. The existing `5.3` checkbox was not changed; the broader verification task remains open. No owner question; Manager should arrange independent rereview and decide the next generic approach to the unresolved pronoun attribution.

## Round 4

**Result:** Done for the Round 4 handoff; independent review remains pending.

Added generic pronoun-agreement evidence and filtering in `experiments/voice-lab/tts-service/chapter_parse.py`. The root cause of the Round 3 errors was that the last-subject fallback treated known incompatible pronoun use as no evidence, then propagated the resulting incorrect speaker into the reply. The parser now records conservative subject-pronoun and possessive evidence from narration seen so far, treats conflicting classes as unknown, filters incompatible known candidates before selecting an antecedent, falls back to the unfiltered candidates if none remain, and prefers another candidate for a direct reply under the stated conditions. Possessive evidence is deliberately limited to direct subject-verb-possessive or leading next-sentence possessive forms to avoid associating an object's possessive with the wrong subject. Existing Round 3 rules remain in place.

Added synthetic tests for learned classes, conflicting evidence and unknown filtering, agreement changing a selection, fallback when every candidate conflicts, and a pronoun-tagged reply. Restored the Mirel test with the nearby male-pronoun evidence present in the actual prose and added a synthetic two-line chapter example. `test_chapter_parse.py` also retains the Round 3 review reproductions, including Ada/Beth without pronoun evidence.

**Checks:** The required command `.venv/Scripts/python -m pytest -q -p no:cacheprovider test_chapter_parse.py test_storyforge_render.py` passed: `52 passed, 4 warnings in 0.46s`. The four warnings are FastAPI lifecycle deprecations. No web files changed in this round, so web tests and typecheck were not rerun. Full Python suite, build, database writes, paid calls, and known chapter-detection investigations were skipped under the handoff and prior scope.

**Chapter 30:** Updated `handoffs/evidence/2026-11-30-voice-speaker-parse-results.md`. Exactly three dialogue segments changed from Round 3: “Better?” Vanitas to Mirel; “I'm held together,” Mirel to Vanitas; “In every sense I can afford.” Mirel to Vanitas. All audited named examples now match. The unnamed prisoner's interrupted line remains narrator/unknown, for 1 of 29 narrator-assigned dialogue segments. Reality Check, What moved, and Open threads remain meta. No other emitted dialogue segment changed.

**Limits:** Agreement is heuristic and only learns the conservative grammatical patterns described above; unrecognized or conflicting evidence does not filter candidates. Bold-label recap detection still requires a Status heading, per the Manager's Round 3 decision. No owner questions. Manager should obtain independent rereview before promotion.

## Round 5

**Result:** Done for the Round 5 handoff; independent rereview remains pending.

Updated `experiments/voice-lab/tts-service/chapter_parse.py` and `test_chapter_parse.py` for both re-review findings:

- Removed verb-following possessive/object pronouns as subject-class evidence. A subject pronoun at the start of a sentence or clause can still provide evidence if no other rostered or aliased character is named between it and the subject; a leading possessive in the next sentence can provide evidence. Root cause: the prior verb-then-pronoun shortcut treated someone else's hand or an object pronoun as evidence about the subject. Regression tests exercise both `Ben held her hand.` and `Ben found her.` directly in `_learn_pronouns` and in a complete parse, including preservation of existing evidence. The earlier direct possessive test now uses `Ben walked. His hands shook.` to match the approved rule.
- Prevented reply preference from overriding a compatible named subject in the current paragraph. Root cause: the previous reply shortcut removed the prior speaker from a multi-candidate pool even when the current sentence explicitly named that speaker. Added the Ada/Ada continuation and Ada/Beth bare-reply reproductions, plus a direct class-learning check for the continuation context.

**Checks:** The exact required command `.venv/Scripts/python -m pytest -q -p no:cacheprovider test_chapter_parse.py test_storyforge_render.py` passed: `58 passed, 4 warnings in 0.45s`. The warnings are existing FastAPI lifecycle deprecations. The focused set includes the four original review reproductions. The chapter was reparsed and `handoffs/evidence/2026-11-30-voice-speaker-parse-results.md` updated: all 29 speaker, guess, and text entries are identical to Round 4; only the round number in the heading changed. Reality Check and the two status recaps remain meta, and the unnamed prisoner's line remains narrator/unknown. The parser still learns the relevant class from the chapter's subject-pronoun clause and assigns the Mirel and Vanitas lines correctly.

**Limits and skipped checks:** Pronoun learning remains a conservative heuristic, and the accepted Status-heading limitation for recaps remains. No web files changed, so web tests and typecheck were not rerun. Build, full Python suite, database operations, git commands, and paid calls were not performed. No owner questions; Manager should obtain independent rereview before promotion.

## Round 6

**Result:** Done for the Round 6 handoff; independent rereview remains pending.

Updated `experiments/voice-lab/tts-service/chapter_parse.py` so a named subject is not carried into the next sentence when another rostered name or alias follows that subject in the current sentence. This invalidates the pending antecedent for both sentence-initial subject pronouns and leading possessives. Root cause: the previous pending state retained the subject but lost the later named object, so the next sentence could incorrectly teach that subject another character's pronoun class. The same name-checking helper also continues to guard same-sentence clauses.

Added direct-learning and complete-parser regression tests for `Ben looked at Ada. She stood.` and `Ben looked at Ada. Her hands shook.`, with separate calls across the sentence boundary and alias coverage. Positive controls `Ben walked and he stood.` and `Ben walked. His hands shook.` are checked at both levels.

**Checks:** The required command `.venv/Scripts/python -m pytest -q -p no:cacheprovider test_chapter_parse.py test_storyforge_render.py` passed: `61 passed, 4 warnings in 0.47s`. The warnings are FastAPI lifecycle deprecations. The chapter was reparsed and `handoffs/evidence/2026-11-30-voice-speaker-parse-results.md` updated: all 29 speaker, guess, and text entries remain identical to Round 5; only the round number in the heading changed. Reality Check and both status recaps remain meta. The unnamed prisoner's interrupted line remains narrator/unknown.

**Skipped and limits:** No web files changed, so web tests and typecheck were not rerun. Full Python suite, build, database operations, git commands, new packages, and paid calls were not performed. The parser remains heuristic, and recap detection remains gated on a Status heading under the Manager's earlier decision. No owner questions; Manager should obtain independent rereview before promotion.
