# Done note: Voice Lab speaker fixes review

**By:** Codex (Reviewer, GPT-6.2 Sol)  **Date:** 2026-11-30  **Handoff:** `handoffs/2026-11-30-reviewer-voice-speaker-fixes.md`

## Result

Done: independent review completed; **CHANGES NEEDED** for four reproducible parser defects. Required checks pass, and chapter 30 matches the reported output, but those checks do not establish general attribution reliability.

## What was done

- Read both Builder handoffs, both done-note rounds, the evidence and original chapter prose, relevant OpenSpec artifacts, stored-tag producer/validator, and all scoped implementation/test files.
- Inspected the tracked web diff and untracked snapshot test. The root `.gitignore` ignores `/experiments/`; Python source has no available tracked diff in this checkout. Reviewed those current files directly. No separate experiment repository was found by `git -C experiments/voice-lab`.
- Ran required checks and read-only, in-memory synthetic parser probes. No synthesis, model calls, database operations, implementation edits, or git writes were performed.
- Created only this review note. Claim/task/history files were left untouched because the dispatch explicitly restricts writes to the review note.

## Checks

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Focused Python tests, from `experiments/voice-lab/tts-service`: `.venv/Scripts/python -m pytest -q -p no:cacheprovider test_chapter_parse.py test_storyforge_render.py` | PASS | `40 passed, 4 warnings in 1.01s`; exit 0. Warnings are FastAPI `on_event` deprecations. |
| Web tests, from `apps/web`: `npm test -- --configLoader native --pool threads` | PASS | `Test Files 262 passed (262)`; `Tests 3602 passed | 3 skipped (3605)`; duration `10.91s`; exit 0. These are the current run's counts. |
| Web typecheck: `npm run typecheck` | PASS | `tsc --noEmit`; exit 0. |
| Chapter 30 reparse with evidence roster | PASS for evidence reproduction | Exactly 29 dialogue segments, one with `speaker=None`: the unnamed prisoner's `Now that's—`. All 29 speaker/text/guess results reproduce the evidence list. Spot checks against prose confirm Mirel's `Better?`, Zyaire's `Good`, Marit's threat and `I hate it`, Pell's count, and Solomon's `Noted` and split quotes. |
| Reality Check and recap | PASS for supplied chapter | Reality Check, What moved, and Open threads are meta. Synthetic Reality Check headings at levels 1–6, mixed case, also become meta; a following heading of the same level restores story parsing. `**Dawn** came slowly. Ada walked outside.` remains narration outside Status. |
| Malformed/stale tags | PASS for tested inputs | Null, boolean, number, string, empty object, stale hash, `[{}]`, boolean line index, and non-string speaker all fall back to Ada for `"Hello," said Ada.` without exceptions. Current envelopes require exact SHA-256; legacy arrays remain accepted without drift detection, matching `parseStoredSpeakerTags`. |
| General fallback and source mapping | FAIL | Reproductions and actual outputs below. |
| Build | SKIPPED | Explicitly prohibited by handoff. |
| Full Python suite / database / paid calls | SKIPPED | Outside requested checks. Manager's reported known chapter-detection failures were not investigated or independently rerun. |

## Review

**Reviewer:** Codex, independent of the Builder identified in the dispatch as gpt-6.1-terra.

1. **P2 — fix-now: preserve source offsets for quotes spanning physical lines.** `experiments/voice-lab/tts-service/chapter_parse.py:498` builds tag slots by counting complete quotes independently on each source line, but `_emit_line` matches quotes after flattening the whole paragraph. These counts diverge for a wrapped quote, shifting a valid later tag onto the wrong dialogue. Reproduction (literal line breaks):

   ```text
   "First
   continued," said Ada.
   "Second," said Ben.
   ```

   Supply a current SHA-256 envelope containing `[{"line_index":2,"speaker":"Cara"}]`. Actual output is `First continued, → Cara/stored`, `Second, → Ben/tag`. Expected: the first quote falls back to Ada and the second uses Cara. Root cause: no per-line complete quote is found on lines 0 or 1, so line 2's tag occupies quote slot 0. Map flattened quote offsets back to original source lines, or conservatively fall back for an unmappable span; do not apply a tag to another line. Add a regression test covering this with a valid hash. This directly affects the tags-first guarantee even when the stored value is valid.

2. **P2 — fix-now: stop two-person alternation when a third participant enters.** `experiments/voice-lab/tts-service/chapter_parse.py:336` infers the latest different speaker from unbounded section history without verifying a two-person exchange. Reproduction:

   ```text
   "One," said Ada.

   "Two," said Ben.

   "Three," said Cara.

   "Who goes next?"
   ```

   Actual speakers: `Ada, Ben, Cara, Ben`, with the last marked `alt`. Three participants provide no basis for that choice; the last should remain unresolved unless other evidence identifies it. The final dialogue-run pass at `chapter_parse.py:558` also accepts `>= 2` distinct names and alternates the first two, so guarding only the new rule would leave another route to the same unsupported assignment. Limit both inference paths to a verified two-participant context and test a third-party entrance.

3. **P2 — fix-now: do not promote quoted narration to speech merely because a named subject precedes it.** `experiments/voice-lab/tts-service/chapter_parse.py:239` assigns a subject before deciding whether the quote is speech, while `chapter_parse.py:361` marks a short quoted word as `phrase` only when attribution stayed `unknown`. Input `Ada looked at the sign marked "closed" and walked away.` produces `closed → Ada/subject`. This is printed text, but both `_render_storyforge_chapter` and ChapterPlayer now treat it as speakable character dialogue. Root cause: the widened subject heuristic bypasses the existing phrase safeguard. Preserve narration/phrase handling for quoted words and so-called expressions without speech context; add a test with a named subject. Control input `The sign read "closed" beside the door.` still yields `None/phrase` and is skipped, demonstrating the subject-dependent error.

4. **P2 — fix-now: replace the feminine-pronoun first-subject shortcut with supported antecedent resolution.** `experiments/voice-lab/tts-service/chapter_parse.py:224` chooses the first previous-paragraph subject whenever the speech tag starts with `she` and multiple subjects exist. Input `Ada walked in. Beth stood nearby.\n\n"Ready," she said.` with roster Ada/Beth assigns Ada. The round 2 rule for a paragraph with no named subject says to use the last sentence subject of the previous paragraph (Beth); at minimum, ambiguous same-gender antecedents should not receive this first-subject preference. The code has no evidence about either character's pronoun usage. Root cause: a special feminine shortcut reproduces the Mirel example without establishing matching use. Preserve the requested chapter examples while adding a same-gender previous-paragraph regression. The same-paragraph first-sentence preference was explicitly requested in round 2; this finding concerns the previous-paragraph shortcut.

## Other review answers and limits

- **Privacy/auth:** `snapshot/route.ts:15` still requires owner or GM before chapter access. The tag lookup uses the caller-session Supabase client with RLS, filters both `story_id` and chapter `id`, and returns tags rather than chapter prose. No new player/spectator or cross-story read path was found. The producer masks GM-note paragraphs before tagging and sanitizes accepted line indexes. Since the snapshot is still owner/GM only, this change does not open a GM-text disclosure path to ordinary members. The new route tests cover anonymous denial but do not independently exercise rejected roles or actual RLS; this conclusion is from code inspection, not a database test.
- **Generic rules:** implementation rules contain no story, genre, or audited character-name branches. Audited names occur in tests, which is appropriate. Generic syntax alone does not prevent the heuristic errors above.
- **End-to-end claim:** coverage is real in two connected layers permitted by the handoff: `snapshot/route.test.ts:31` invokes the real route through mocked fetch and checks the real TS render body; `test_storyforge_render.py:53` calls the real Python render entry point and parser, with synthesis stubbed, proving Ben overrides regex Ada and stale tags restore Ada. Removing tag transport would fail the TS assertion; dropping tags in the Python entry point/render/parser would fail the Ben assertion. This is not one cross-process HTTP test or a live database test. No mutation was performed because app code is read-only. The multiline mapping defect is absent from this coverage.
- **Meta qualification:** bold recap recognition is gated by an exact `Status` heading. `**What moved:** The gate opened.\n\n**Open threads:** A key is missing.` without that heading remains spoken narration. This is narrower than the round 1 wording about named recap labels; the supplied chapter includes `## STATUS` and passes. Manager should retain this limitation in the next brief and clarify whether the explicitly named labels must work without a Status heading. Also, any bold-leading paragraph *inside* Status is skipped; the parser cannot distinguish a story paragraph there from recap solely by its lead.
- The 1/29 figure is accurately described as narrator assignment, not an accuracy metric. The supplied prose spot checks support the listed assignments; the synthetic failures show why the count cannot establish general correctness.

## Failed or skipped

Four synthetic reliability checks failed as detailed above despite the passing suites. Python implementation diff provenance was unavailable because the experiment is ignored by the root repository. Broad git status also warned about permission-denied existing pytest-temp directories; scoped source/test reads and required checks succeeded. Build, full Python suite, live authorization/database checks, paid calls, and app mutations were intentionally skipped. No OpenSpec or task checkbox changes were made.

## Questions for the owner

None required to proceed with the four fixes. Manager can clarify the recap-without-Status expectation in the next Builder brief if needed.

## Next

Manager: dispatch a bounded Builder follow-up for findings 1–4 with their reproduction inputs as regression cases, retain the chapter 30 examples, then request independent rereview. Keep verification task 6.1 open; passing existing tests alone does not clear these findings. No promotion approval is given.

## Re-review

**Date:** 2026-11-30  **Reviewer:** Codex (Reviewer lane)  **Verdict: CHANGES NEEDED.** Review completed against the Round 3 and Round 4 handoffs and corresponding Builder done-note sections. The four original reproductions are fixed. Two new Round 4 defects remain; this verdict supersedes the original review's next-step assessment while preserving its history.

### Ranked findings

1. **P2 — fix-now: object possessives and object pronouns corrupt subject-class evidence.** `experiments/voice-lab/tts-service/chapter_parse.py:211` treats any `his/him/her/hers` immediately after a recognized subject's verb as evidence about that subject. A direct object or its possessor need not be the subject. `_learn_pronouns('Ben held her hand.', ...)` produces `{'Ben': {'she'}}`; `_learn_pronouns('Ben found her.', ...)` does the same. The second case is unambiguously an object pronoun, not evidence that Ben uses she. Existing conflicting evidence becomes unknown, so this also destroys previously useful agreement filtering. Full parser reproduction:

   ```text
   Ben walked. He stood. Ada walked. She stood.

   Ben held her hand.

   "Ready," she said.
   ```

   Actual: `Ready, → Ben/subject`. Learned Ben evidence becomes `{'he', 'she'}`, allowing Ben through the unknown-class rule. Ben was established as he; Ada was established as she, and the intervening hand belongs to her. Expected: retain Ben's established class and resolve the quote to Ada. Replacing `Ben held her hand.` with `Ben found her.` reproduces the same wrong attribution. Root cause: adjacency after a verb does not establish coreference; the possessive branch also bypasses the intervening-known-character check used for subject-pronoun evidence. Keep object/possessor evidence from modifying the subject's class unless coreference is supported, and add both learning and full-parser regression cases. Do not change the required rule that genuinely conflicting evidence becomes unknown.

2. **P2 — fix-now: reply preference overrides a current paragraph's explicit named subject.** `experiments/voice-lab/tts-service/chapter_parse.py:275` checks only whether the previous paragraph contains a quote, then removes its speaker whenever multiple candidates agree. It applies this after collecting the current paragraph's subjects, discarding stronger local evidence. Reproduction with two learned she-class characters:

   ```text
   Ada walked. She stood. Beth walked. She stood.

   "Go," said Ada.

   Ada stepped forward. "I mean it," she said.
   ```

   Actual dialogue speakers: `Ada, Beth`. Expected: `Ada, Ada`; the first sentence of the current paragraph names Ada as subject and she agrees with Ada's learned class. Root cause: the reply shortcut treats a paragraph with a named action subject as an ambiguous quote-only reply and removes that subject solely because she spoke last. Restrict reply preference to unresolved reply contexts, preserving a compatible current named subject. Keep the approved bare-reply behavior and chapter 30 examples passing, and add this same-class continuation regression.

### Verification and requested probes

| Check | Result | Actual output / evidence |
|---|---|---|
| Required focused Python command, from `experiments/voice-lab/tts-service`: `.venv/Scripts/python -m pytest -q -p no:cacheprovider test_chapter_parse.py test_storyforge_render.py` | PASS | `52 passed, 4 warnings in 0.58s`; exit 0. Four existing FastAPI lifecycle deprecations. |
| Original wrapped-quote reproduction with valid current hash and line 2 tagged Cara | PASS | `First continued, → Ada/tag`; `Second, → Cara/stored`. No tag shifts across the wrapped quote. |
| Original Ada/Ben/Cara exchange and bare fourth quote | PASS | `Ada, Ben, Cara, None`; fourth quote stays `unknown`. Both alternation paths now require exactly two distinct speakers. |
| Original quoted-sign reproduction | PASS | `closed → None/phrase`; excluded from speech. |
| Original Ada/Beth previous-paragraph reproduction | PASS | `Ready, → Beth/subject`; no feminine first-subject shortcut. |
| Object-possessive and object-pronoun learning | FAIL | `Ben held her hand.` and `Ben found her.` each learn Ben as she; both produce Ben for the subsequent she-tagged quote in finding 1. |
| Two same-class names, previous-paragraph last subject | PASS | After establishing Ada/Beth as she, `Ada walked. Beth stood.` then `"Ready," she said.` yields Beth. |
| Two same-class names, bare reply | PASS for approved reply rule | After establishing Ada/Beth as she, `"Go," said Ada.` then `"Yes," she said.` yields Ada then Beth. |
| Two same-class names, locally named continuation | FAIL | Finding 2 yields Ada then Beth despite the current named subject Ada. |
| Unknown class remains eligible | PASS | No evidence: Ada/Beth last-subject reproduction yields Beth. Ben established he, Ada unknown, then `Ada walked. Ben stood.` and a she-tagged quote yields Ada. |
| All candidates conflict | PASS | Ada and Ben both established he, then `Ada walked. Ben stood.` and a she-tagged quote yields Ben, preserving the unfiltered fallback. |
| Conflicting evidence | PASS for representation | `Ada walked. She stood. Ada walked. He stood.` produces `{'Ada': {'he', 'she'}}`; the implementation treats this as unknown rather than filtering Ada out. Finding 1 concerns false evidence entering this mechanism. |
| Updated chapter 30 evidence | PASS | Reparsed the source with the listed roster and compared all 29 `(speaker, guess, text)` entries to the Round 4 evidence: exact match. One narrator/unknown, the unnamed prisoner's interrupted line. Reality Check, What moved, and Open threads all remain meta. |
| Story-specific executable rules | PASS | AST inspection found none of the audited story/character terms in runtime string constants in `chapter_parse.py`; source inspection found no name/story dispatch in the changed rules. Older comments still contain example names such as Gino and Kirigakure; these are comments, not attribution conditions. |

Spot checks against the chapter prose support the updated assignments: Mirel's `Better?`, Vanitas's two-part `I'm held together` reply, Zyaire's `Good`, Marit's `I hate it`, Pell's count, and Solomon's `Noted` and split quotes. The three lines restored in Round 4 match the supplied evidence. This confirms the chapter result, not correctness on the new synthetic cases above.

### Accepted limits, skipped work, and next step

Status-heading-gated recap detection is accepted under the Manager's decision and is not an outstanding finding. The original route/auth and two-layer tags-first coverage assessment remains unchanged; these rounds concern the Python parser. Web tests/typecheck were not rerun for the Python-only rounds. Build, git writes, app edits, database operations, and paid calls were not performed. The Manager's full-suite result, **277 passed and 2 known `test_chapter_detect` failures**, is reported evidence supplied with this dispatch, not independently rerun here. Only this review note was edited.

No owner questions are required. Manager should hand off the two ranked fixes with these synthetic cases, then request independent rereview. Keep verification task 6.1 open pending that result.

## Re-review 2

**Date:** 2026-11-30  **Reviewer:** Codex (Reviewer lane)  **Verdict: CHANGES NEEDED.** Round 5 fixes both preceding re-review reproductions and retains all four original fixes. One P2 defect in the narrowed learning rule blocks approval. No P1 findings; lower-priority follow-ups do not affect this verdict.

### Ranked findings

1. **P2 — fix-now: carry the intervening-name guard across sentence boundaries, including leading possessives.** `experiments/voice-lab/tts-service/chapter_parse.py:200` checks only the current sentence's prefix when using a pending subject from the previous sentence. That prefix is empty for a sentence-initial pronoun. The pending state saved at `chapter_parse.py:215` contains only the last named subject, losing later object mentions. The leading-possessive branch at `chapter_parse.py:211` also uses this pending subject without an intervening-name check. Consequently both of these inputs wrongly learn `{'Ben': {'she'}}`:

   ```text
   Ben looked at Ada. She stood.
   ```

   ```text
   Ben looked at Ada. Her hands shook.
   ```

   Ada is a rostered name between subject Ben and the pronoun/possessive. The Round 5 handoff explicitly requires no intervening named character; these inputs should teach Ben nothing. The same-sentence control `Ben looked at Ada and he stood.` correctly learns nothing, as does the semicolon-clause form `Ben looked at Ada; then she stood.`. The guard therefore works within a sentence but fails when sentence splitting discards the intervening span.

   This changes actual voice attribution, not just internal evidence. Full-parser reproduction:

   ```text
   Ben walked. He stood. Ada walked. She stood.

   Ben looked at Ada. Her hands shook.

   "Ready," she said.
   ```

   Actual: `Ready, → Ben/subject`. Expected: Ada; Ben's established he evidence should remain intact, leaving Ada as the compatible candidate. Replacing `Her hands shook.` with `She stood.` reproduces the same error. False evidence changes Ben's class to conflicting/unknown, so the required unknown-class rule stops filtering him out. Calling `_learn_pronouns` separately for `Ben looked at Ada.` and then `Her hands shook.` also reproduces the bad evidence through pending state.

   Root cause: pending antecedent state omits intervening named mentions from the previous sentence, and leading possessives bypass the guard entirely. Preserve enough context to reject unsafe carryover, or invalidate pending learning when another character intervenes. Add direct-learning and full-parse regressions for both sentence-initial subject pronouns and leading possessives. Retain positive controls such as `Ben walked and he stood.` and `Ben walked. His hands shook.`.

### Checks and reproduction results

| Check | Result | Actual output / evidence |
|---|---|---|
| Focused tests, from `experiments/voice-lab/tts-service`: `.venv/Scripts/python -m pytest -q -p no:cacheprovider test_chapter_parse.py test_storyforge_render.py` | PASS | `58 passed, 4 warnings in 0.62s`; exit 0. Existing FastAPI lifecycle deprecations. |
| Original wrapped quote with valid hash and line 2 tagged Cara | PASS | `First continued, → Ada/tag`; `Second, → Cara/stored`. |
| Original three-person exchange | PASS | `Ada, Ben, Cara, None`; bare fourth quote stays unknown. |
| Original quoted sign word | PASS | `closed → None/phrase`. |
| Original Ada/Beth previous-paragraph fallback | PASS | `Ready, → Beth/subject`. |
| Both prior object-pronoun/possessive cases | PASS | `Ben held her hand.` and `Ben found her.` each teach no class (`{}`); both complete parses now resolve the she-tagged quote to Ada. |
| Prior same-class named continuation | PASS | `Go, → Ada/tag`; `I mean it, → Ada/subject`. |
| Bare same-class reply | PASS | `Go, → Ada/tag`; `Yes, → Beth/subject`. |
| Same-class previous-paragraph fallback | PASS | After learning Ada/Beth as she, the last named subject Beth remains selected. |
| Unknown class / all-conflicting fallback | PASS | Unknown Ada remains eligible against known-he Ben; when Ada and Ben both conflict, the unfiltered last-subject fallback still selects Ben. |
| Clause-initial subject pronoun with intervening roster name or alias | PASS within one sentence | `Ben looked at Ada and he stood.` and alias form `Ben looked at Ally and he stood.` (`ally → Ada`) each teach nothing. |
| Positive subject-pronoun and leading-possessive controls | PASS | `Ben walked and he stood.` and `Ben walked. His hands shook.` each teach `{'Ben': {'he'}}`. |
| Intervening name before next-sentence subject pronoun or leading possessive | FAIL | Both inputs in finding 1 teach Ben as she and send the subsequent quote to Ben. |
| Chapter 30 evidence | PASS, unchanged | Reparsed source with the evidence roster; all 29 `(speaker, guess, text)` entries exactly match the updated Round 5 file, which retains the Round 4 entries. One narrator/unknown for the unnamed prisoner. Reality Check, What moved, and Open threads remain meta. |
| Story-specific executable rules | PASS | Repeated AST inspection of parser string constants found no audited story/character terms; no story-name conditions were introduced in the learning or reply rules. Historical example names remain only in comments. |

### Limits, follow-ups, and next step

No additional P3 or lower finding was identified in this pass. Status-heading-gated recap detection remains accepted by Manager decision. The parser remains a heuristic; this verdict is blocked specifically by the reproducible P2 wrong-speaker assignment above, rather than general ambiguity.

Only this review note was edited. App code stayed read-only; no build, git writes, database operations, packages, or paid calls. Web tests/typecheck were skipped for this Python-only follow-up. The Manager's reported full-suite result is **283 passed, 2 known `test_chapter_detect` failures**; it was not independently rerun here. No owner questions are required. Manager should dispatch the one P2 fix with both boundary cases and request independent rereview; verification task 6.1 remains open.

## Re-review 3

**Date:** 2026-11-30  **Reviewer:** Codex (Reviewer lane)  **Verdict: APPROVE.** Reviewed the Round 6 handoff, corresponding Builder done-note section, implementation and new tests. The Re-review 2 finding is resolved, earlier reproductions remain fixed, and chapter 30 output is unchanged. No P1/P2 defect introduced by Round 6 or changing chapter 30 output was found. This verdict supersedes the earlier blocking verdicts for this scoped review; promotion remains subject to the project's owner approval rules.

### Findings

No blocking findings. Round 6 invalidates the pending subject when a different roster name or alias appears after it, so both next-sentence subject pronouns and leading possessives lose the unsafe antecedent. The same helper retains the same-sentence guard. Positive subject-pronoun and possessive controls still learn a class.

### Checks

| Check | Result | Actual output / evidence |
|---|---|---|
| Required focused command, from `experiments/voice-lab/tts-service`: `.venv/Scripts/python -m pytest -q -p no:cacheprovider test_chapter_parse.py test_storyforge_render.py` | PASS | `61 passed, 4 warnings in 0.60s`; exit 0. Four existing FastAPI lifecycle deprecations. |
| Re-review 2 direct learning: `Ben looked at Ada. She stood.` and `Ben looked at Ada. Her hands shook.` | PASS | Each produces `{}`; neither teaches Ben a class. |
| Re-review 2 full parses after establishing Ben/he and Ada/she | PASS | Both variants now produce `Ready, → Ada/subject`. |
| Sentence-boundary carryover with separate `_learn_pronouns` calls | PASS | Existing `{'Ben': {'he'}}` remains unchanged for both next-sentence forms, using either Ada or alias Ally (`ally → Ada`). |
| Original valid-hash wrapped-quote reproduction | PASS | `First continued, → Ada/tag`; `Second, → Cara/stored`. |
| Original three-person exchange | PASS | `Ada, Ben, Cara, None`; bare fourth quote remains unknown. |
| Original quoted sign word | PASS | `closed → None/phrase`. |
| Original Ada/Beth last-subject reproduction | PASS | `Ready, → Beth/subject`. |
| Prior object-possessive and object-pronoun reproductions | PASS | `Ben held her hand.` and `Ben found her.` each learn `{}`; both full parses select Ada for the she-tagged quote. |
| Prior same-class named continuation and bare reply | PASS | Named continuation yields `Ada, Ada`; bare reply retains `Ada, Beth`. |
| Same-sentence intervening-name controls | PASS | `Ben looked at Ada and he stood.` and `Ben looked at Ada; then she stood.` each learn `{}`. |
| Positive learning controls | PASS | `Ben walked and he stood.` and `Ben walked. His hands shook.` each learn `{'Ben': {'he'}}`; focused tests also cover their full parses. |
| Same-class last-subject / unknown-class / all-conflicting controls | PASS | Last compatible subject Beth remains selected; unknown Ada remains eligible against known-he Ben; all-conflicting candidates preserve the unfiltered Ben fallback. |
| Chapter 30 evidence | PASS, unchanged | Reparsed source with the listed roster and compared all 29 `(speaker, guess, text)` entries to the updated Round 6 evidence: exact match. Still one narrator/unknown for the unnamed prisoner's interrupted line. Reality Check, What moved, and Open threads remain meta. |
| Generic implementation | PASS | Repeated parser AST inspection found no audited story/character terms in executable string constants. Round 6 uses roster/alias data rather than story-specific checks. |

The chapter comparison retains the correct Mirel/Vanitas exchange, Zyaire's `Good`, Marit's threat and `I hate it`, Pell's count, and Solomon's `Noted` and split quotes. The evidence heading advances to Round 6; the dialogue entries remain the same as Rounds 4 and 5.

### Follow-ups, limits, and next step

No additional actionable heuristic edge case was identified in this pass. Existing accepted limits remain: conservative grammatical patterns can leave a class unknown; unnamed dialogue can remain with the narrator; recap detection requires a Status heading. These do not block this scoped approval.

Only this review note was edited. App code remained read-only. Build, git writes, database operations, package installation, and paid calls were not performed. Web tests/typecheck were not rerun for this Python-only follow-up. Manager's outside-sandbox full-suite result is **286 passed, 2 known `test_chapter_detect` failures**; that result was supplied with the dispatch and was not independently rerun here.

No owner questions. Manager can record the review decision and reconcile verification task 6.1 against the full-suite evidence and known failures. This note approves the reviewed change under the stated criteria; it does not clear an owner promotion gate.
