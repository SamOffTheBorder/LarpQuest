# Done note: option-number replies review

**By:** Codex, Reviewer (Sol)  **Date:** 2026-11-29  **Handoff:** `handoffs/2026-11-29-codex-reviewer-option-number-replies.md`

## Result
Done: independent review completed; fix findings 1 and 2 before promotion.

## What was done
- What this change does: resolves bare option picks against the newest live chapter before Gatekeeper evaluation and Narrator ruling lines. Adds character-specific fallback context and campaign formatting instructions while keeping submission and take-as-fact audit text original.
- Read the implementation, callers, relevant tests, chapter-parser header, live-chapter filter, project rules and build-plan Gatekeeper section. Assumed the existing multiplayer turn workload; no new service or dependency is required by this feature.
- Ran the requested test command and additional in-memory parser probes using the installed TypeScript compiler and Node VM; wrote no test/source files.
- Only file written: this done note. No source edits, deletes, live writes, model calls, git, Docker or build commands.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `npm test -- --configLoader native --pool threads -- option-picks gatekeeper turn-modes` from `apps/web` | pass | Exit 0. `Test Files 261 passed (261)`; `Tests 3578 passed \| 3 skipped (3581)`; `Start at 19:14:31`; `Duration 11.89s`. The exact requested command ran all test files, rather than limiting execution to the named groups. |
| In-memory pick probes | pass | `3`, `3 n 2`, `1 and 2`, `1, 2`, `option 3`, `#3` produced the expected ordered picks. `3 goblins attack`, `I roll a 2`, `take the 3rd door` returned null. |
| In-memory extraction/resolution probes | mixed | Bold Gino/Ginola sections resolved Gino's option 3 to `Run`; Ginola-only options did not match Gino; plain `Gino:` headings and multiple picks resolved; missing option 3 remained unchanged. Ordinary multiline continuation worked. Standalone colon and bold continuations failed as described below. |
| Branching search | pass | `rg -n 'genre\|universe_id\|media' apps/web/src/lib/engine/option-picks.ts` (regex alternatives, executed with double-quoted equivalent) returned no matches, exit 1. No prohibited branching found by inspection. |
| Prompt compatibility | pass | Existing frozen single-action prompt/system-hash test in `gatekeeper.test.ts:491` passed; absent/blank previousOptions adds no section. New section uses `untrusted`, and batch prompt forwards it per action. |

## Failed or skipped
- Additional parser probes exposed a real failure despite the passing suite; details and actual returned values are below.
- Three existing suite tests were skipped (test runner summary above); their bodies were not independently executed.
- Build, separate typecheck, git/diff, Docker, database and live/provider checks were not run. Build/git/Docker were explicitly excluded. Builder's reported typecheck was not independently repeated.
- No exhaustive claim about unrelated working-tree edits or dependency changes: git was prohibited and the tree contains unrelated work. Reviewed the scoped implementation and declared file list; no new import dependency or outside-scope source edit was identified from those materials.
- No graphify index exists (`Test-Path graphify-out/graph.json` returned `False`); graph generation and history-log/claim writes were omitted because this handoff permits writing only this done note.

## Questions for the owner
- None. Both findings can return to the Builder through the Manager within the existing scope.

## Review
**Reviewer:** Codex Sol, independent of Builder Terra.

### Ranked findings

1. **P2 — fix-now: multiline option content is mistaken for a character heading** (`apps/web/src/lib/engine/option-picks.ts:30`).
   - What this is: every standalone colon-ended or fully bold line starts a new character section, even inside an option. Trimming first also discards indentation that could identify continuation text.
   - Problem/root cause: with `## Options\n### Gino\n1. Approach the guard.\nSay:\nTell him you need help.\n2. Hide`, resolving Gino's `1` actually returns `{"proposal":"Option 1 (the player replied \"1\"): Approach the guard.","resolved":true,"previousOptions":"1. Approach the guard."}`. The speech and option 2 move into a fictitious character named Say. Indenting `Say:` cannot avoid the issue because line 21 trims it. Replacing `Say:` with `**Ask for help**` produces the same truncation; a flat list with `Say:` returns unresolved/null options.
   - Fix: preserve continuation indentation and distinguish legacy character labels from option-body prose; add regressions for both continuation forms and ensure option 2 remains attached to Gino. Avoid silently claiming a successful complete resolution for truncated content.
   - If skipped: Gatekeeper and Narrator receive an incomplete chosen action; legitimate later picks can fail to resolve. This violates the brief's multiline-options requirement.

2. **P2 — fix-now: no regression test reaches the new turn-generation wiring** (`apps/web/src/lib/engine/option-picks.test.ts:32`; wiring at `apps/web/src/lib/engine/turns.ts:1270`).
   - What this is: the added resolution tests invoke only the pure helper; Gatekeeper tests check the optional section and turn-mode tests check prompt wording.
   - Problem: removing resolution from both turn paths or omitting `previousChapterProse` from context would leave these tests passing. The existing generation harness already covers per-action and batch Gatekeeper flows in `turns.test.ts:1820` and `turns.test.ts:2039`, but there is no option-pick fixture/assertion in that file (search for `option-picks`, `previousChapterProse`, `previousOptions`, `Option [123]`, `player replied`, `## Options` returned no matches).
   - Fix: extend that harness with a prior live chapter and bare pick for both modes; assert resolved Gatekeeper input and ruling text, original stored proposal and take-as-fact audit, and selection of the newest live chapter over hidden/archived/rolled-back alternatives.
   - If skipped: the original production failure can return while all newly added tests stay green. This gap is material because the Builder brief explicitly calls for extending existing evaluation-level coverage when available.

### Questions 1–7

1. **Partial pass:** requested bare phrasings, bold/Markdown/plain character labels, flat lists, normal multiline text, prefix-safe names and missing picks work; multiline heading-like prose fails (finding 1). Both batch and single code paths use the resolver and resolved ruling text by inspection; integration coverage is missing (finding 2).
2. **Pass for tested action inputs:** all three requested normal-action examples remain unchanged; parsing requires the entire string to fit the narrow pick grammar. No false positive found in those examples.
3. **Pass by inspection:** `ProposalSubmission.proposal` is never assigned by resolution; stored submissions are untouched; `recordTakeAsFactException` receives the original object and writes `exception_note: submission.proposal` (`turns.ts:1382`). Chapter query applies all three live filters, orders descending by turn number, limits five, and takes original `chapterResult.data[0]` (`turns.ts:1416`, `1564`); only the mapped recent-context array is reversed.
4. **Pass:** absent/blank previousOptions yields the same sections and existing frozen prompt expectations pass. New material is untrusted and remains per action in batches. No existing hash change when the optional input is absent.
5. **Pass:** campaign prompt retains the existing Player choices/Reality Check structure and adds `### <character name>` blocks under `## Options`; scoped turn-mode tests pass. The chapter parser header documents the retained Options heading shapes; its implementation is unchanged and does not extract per-character options.
6. **Gap:** new tests would not fail if resolution were removed from turns.ts. Existing generation harness is available to extend; see finding 2. No mutation test was performed on source.
7. **Pass within inspected scope:** no genre/universe/media conditional or new package import in the option module; existing role resolution, structured-output parsing and usage recording remain in place. Full working-tree scope/dependency-diff verification was skipped because git was prohibited.

## Next
Manager to send findings 1 and 2 to Builder, then request independent re-review and run the reserved build. Verdict: fix 1 and 2 first. This review does not clear any owner promotion gate.

