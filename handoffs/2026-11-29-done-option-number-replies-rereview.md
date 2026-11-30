# Done note: option-number replies re-review

**By:** Codex, Reviewer (Sol)  **Date:** 2026-11-29  **Handoff:** `handoffs/2026-11-29-codex-reviewer-option-number-replies-rereview.md`

## Result
Done: both original fix-now findings are closed; one comment-encoding cleanup remains fix-now, and one legacy-format regression needs an owner decision before promotion.

## What was done
- What this change does: keeps heading-like continuation text inside options and adds generation-level checks for resolved Gatekeeper and Narrator input in both modes, while preserving submission and audit text.
- Read the scoped source, tests, turn wiring, campaign prompt, project rules, relevant build-plan section, previous review and Builder done note. Inspected the Builder execution log for the harness changes, mutations and encoding writes.
- Ran independent in-memory parser/resolver probes and both requested checks. Assumed the existing multiplayer turn workload; no new service is introduced.
- Only authored file: this done note. No source edits, deletes, paid/model calls or live writes. Claim, task, and history-log updates omitted because the handoff expressly permits only this file. Manager retains close/promotion responsibility.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `npm test -- --configLoader native --pool threads` from `apps/web` | pass | Exit 0. `Test Files 261 passed (261)`; `Tests 3588 passed \| 3 skipped (3591)`; `Start at 19:20:47`; `Duration 12.08s`. |
| `npm run typecheck` from `apps/web` | pass | Exit 0. `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics. |
| Independent in-memory probes, TypeScript transpilation targeting ES2022 and Node VM | pass for requested cases | `Independent expected cases passed: 19`. Indented/unindented `Say:` and bold-only continuation retain the complete option 1 and option 2; all four legacy labels work initially and after a blank; adjacent `###` character blocks stay separate; ordinary action text is unchanged. Blank plus indented continuation returned `[[1,"Approach Say: Help me"],[2,"Hide"]]`. |
| Adjacent bold character labels without a blank | regression reproduced | Gino's pick returned `{"proposal":"Option 1 (the player replied \"1\"): Ask","resolved":true,"previousOptions":"1. Ask\n2. Run"}`; Alice's pick returned `{"proposal":"1","resolved":false,"previousOptions":null}`. See finding 1. |
| Mutation evidence inspection | credible; not rerun | Builder log item 14: batch mutation exit 1, `1 failed \| 1 passed \| 138 skipped (140)`; per-action mutation exit 1, same counts; context mutation exit 1, `2 failed \| 138 skipped (140)`. Named failures are the new generation cases and assertions expect the resolved action. |
| Encoding and restoration inspection | partial pass | All three requested files decode strictly as UTF-8 and contain zero U+FFFD replacement characters. `turns.ts` evaluation excerpt exactly matches the pre-fix logged excerpt after reversing PowerShell display decoding. Ten comment dashes in `turns.test.ts` are garbled; see finding 2. |
| Prohibited branching/dependency inspection | pass within scope | `rg -n 'genre\|universe_id\|media' apps/web/src/lib/engine/option-picks.ts` (regex alternatives) produced no matches, exit 1. No new imports/dependencies or genre/universe/media branches in the scoped fixes. |

## Failed or skipped
- The first independent probe failed with `AssertionError [ERR_ASSERTION]: false !== true`. Its temporary transpiler used TypeScript's default old target, which mishandles iteration over Map iterators here. Repeated entirely in memory with ES2022: all 19 expected cases passed. No source change was involved.
- First log-inspection attempt failed with `JSONDecodeError: Unexpected UTF-8 BOM (decode using utf-8-sig)`. Repeated with `utf-8-sig` successfully.
- File inventory encountered `rg: handoffs\logs\pytest-tmp-quirks: Access is denied. (os error 5)`. That unrelated directory was unnecessary; the named Builder execution log was readable.
- Three suite tests remain skipped; they were not independently executed.
- Did not rerun source mutations because this review is read-only. Inspected the executed scripts, failure output and restored wiring instead.
- No build, git, Docker, SQL, provider/live checks or exhaustive dependency/history comparison. Build/git/Docker were explicitly excluded. No graphify index exists; generation was omitted under the write restriction.
- No pre-mutation byte hash or complete pristine snapshot was available without git. Cannot certify byte-for-byte identity of the entire working tree or every historical non-ASCII line. The available pre-fix log directly supports 8 of 40 current non-ASCII lines in `turns.ts` after undoing display decoding; the rest have no complete baseline here. The option parser's em/en-dash regex characters remain intact. The ten garbled test characters are comments, not test inputs or assertions.

## Questions for the owner
- Accept the requirement that legacy bold/colon character labels separating populated blocks need a blank line, or require adjacent legacy labels to remain supported? Recommendation: permit this limitation for the current `### <character name>` prompt, while recording that older adjacent-label chapters can resolve another character's action. No production frequency was measured.

## Review
**Reviewer:** Codex Sol, independent of Builder Terra. No implementation authored in this run.

### Ranked findings

1. **P2 — owner-decision: adjacent legacy character labels can select another character's option** (`apps/web/src/lib/engine/option-picks.ts:37`, overwrite at line 33).
   - What this is: once an option has begun, a bold/colon label is accepted as a new character only after a blank line. Markdown headings always delimit a character.
   - Problem/root cause: with `## Options\n**Gino**\n1. Go\n2. Hide\n**Alice**\n1. Ask\n2. Run`, `**Alice**` becomes continuation text and Alice's numbered items overwrite Gino's items. Gino's `1` successfully resolves to `Ask`; Alice's `1` is unresolved. This worked as two character blocks before the fix. It is more than losing a continuation line: a different player's action may be selected.
   - Smallest decision: explicitly accept blank-line separation for legacy labels, or return to Builder to distinguish known character boundaries without breaking bold continuation text. The review does not make that design decision.
   - Likelihood/impact: low for output obeying the current campaign prompt (`turn-modes.ts:315` requires `### <character name>`), but plausible in existing chapters or model output that uses legacy bold formatting. No rate can be established offline. Without a fix or an accepted limitation, these chapters can feed the wrong action to Gatekeeper and Narrator.

2. **P3 — fix-now: a whole-file PowerShell rewrite garbled ten existing comment dashes** (`apps/web/src/lib/engine/turns.test.ts:123`; also 141, 213, 690, 1280, 1320, 1334, 1378, 1399, 1432).
   - What this is: the comments contain U+00E2 U+20AC U+201D (`—`) where an em dash belongs. A UTF-8 BOM was also added; it is harmless to execution.
   - Problem/root cause: Builder log item 13 ran `(Get-Content -Raw ...).Replace(...) | Set-Content -NoNewline -Encoding utf8` without an explicit input encoding in Windows PowerShell. It decoded UTF-8 punctuation as Windows text and saved the damaged text as valid UTF-8. Pre-fix Get-Content output and the current actual UTF-8 code points support this diagnosis. Zero U+FFFD characters does not rule this damage out.
   - Fix: restore those ten comment dashes with an explicit UTF-8 read/write, keeping the fixture cast and new tests intact. Avoid recoding unrelated source wholesale. No behavior failure results from these comments, but the requested encoding-integrity check is not clean.
   - If skipped: unrelated source text damage remains in the patch and the Builder's restoration claim appears broader than the evidence supports.

### One-line verdicts for questions 1–4

1. **Original finding 1 closed for the requested continuation cases and legacy labels after blanks; current Markdown blocks work.** Adjacent legacy labels introduce the demonstrated owner-decision regression above.
2. **Original finding 2 closed.** Both per-action and genuine multi-action batch paths are exercised; mutation evidence is credible; no existing assertion weakening found in the inspected harness changes.
3. **Partial pass.** `turns.ts` wiring is restored and its inspected excerpt is unchanged; replacement decoding applied to subprocess output, not source. `turns.test.ts` has the separate PowerShell comment damage above; full byte-level historical identity is unverifiable.
4. **Pass within reviewed scope.** No new genre/universe/media branching or dependency.

### Test and mutation detail
- `turns.test.ts:2317` supplies two adjudicated actions plus one take-as-fact action, and requires one Gatekeeper prompt for batch versus two for per-action. It checks resolved proposal text, previous options, exclusion of all four unwanted chapter choices, Narrator ruling text, unchanged stored submissions, unchanged mapped proposals, and original audit `exception_note: '1'`.
- Harness changes at `turns.test.ts:444` return fixture entities and sort/slice recent chapters after applying null filters. Existing submission filtering, null-filter handling, writes and assertions are preserved in the inspected pre-fix comparison. Existing tests pass. The harness still hardcodes newest-first sorting/limit rather than interpreting `.order()` and `.limit()`, so these cases do not prove removal of those query calls would fail; that does not invalidate the three demonstrated wiring mutations.
- Inspected `handoffs/logs/20261129-191646-2026-11-29-codex-builder-option-number-replies-fixes-2b3fb8.jsonl`, items 13–14. Each script captures `turns.ts` with `read_bytes()`, strictly decodes UTF-8, mutates one site, and restores original bytes in `finally`. `errors='replace'` belongs only to `subprocess.run(... capture_output=True, text=True, encoding='utf-8', errors='replace')`; it does not rewrite source with replacement decoding. The earlier cp1252 `UnicodeDecodeError` and subsequent `TypeError` concerned captured output and still executed the restoration block.
- Verified the batch spread, single-action `resolved.proposal`/`previousOptions`, and `previousChapterProse: chapterResult.data[0]?.prose ?? null` remain present. The inspected 96 nonempty lines of the pre-fix evaluation excerpt match current source after undoing display encoding.

## Next
Manager to route the ten-comment cleanup to Builder and present the legacy-format limitation for the owner's decision. Both original findings are closed, but nothing-left approval would be inaccurate. The Manager's reserved build and all owner promotion gates remain pending; this review clears none of them.
