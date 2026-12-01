# Done note: review fight-chapter owner decisions

**By:** Codex (Reviewer, GPT-6)  **Date:** 2026-11-30  **Handoff:** `handoffs/2026-11-30-reviewer-fight-chapter-owner-decisions.md`

## Result
Done: independent review complete; verdict **CHANGES NEEDED** for one documentation omission. No runtime defect found in the scoped change.

## What was done
- Reviewed the Builder handoff and done note, project/shared rules, design D2/D3/D8/D11/D12, both delta specs, and the scoped working-tree diff against HEAD `8c216bc`.
- Read the affected prompt builder, tests, regeneration validators, docs and Manager's UI help edit. Ran the permitted checks and additional read-only, in-memory comparisons.
- Created only this done note. No implementation changes, deletions, production writes, paid calls or gate clearance.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `npm test -- --configLoader native --pool threads --maxWorkers 4` from `apps/web` | pass | Exit 0. `Test Files 262 passed (262)`; `Tests 3625 passed \| 3 skipped (3628)`; `Duration 21.39s`. |
| `npm run typecheck` from `apps/web` | pass | Exit 0. `> web@0.1.0 typecheck` / `> tsc --noEmit`. |
| Required prompt wording and tracked text against HEAD | pass | Opening-call wording changes only 2 to 1; its minimum entry is empty. Before-first-blow text and entry remain unchanged. Reality Check and Options replacements match the handoff, retaining the four answers, Gatekeeper sentence, and distinct-options sentence. PowerShell source-literal comparison: `PASS: 4 tracked source literals byte-identical to HEAD 8c216bc.` |
| Both regen lookups, inherited keys and registration | pass | Both lookups use `ownTableValue` (`turn-modes.ts:398–399`). Additional in-memory assertions: `PASS: 198 in-memory prompt comparisons across all six modes; inherited/unknown/absent regen and null/omitted/empty/whitespace labels; registered values unchanged.` Covered `constructor`, `__proto__`, `toString`, `hasOwnProperty`, unknown and omitted values. Registry equals `['none','slow','standard','fast']`. |
| Resource-presence dispatch and validator callers | pass | Regen selection at `turn-modes.ts:398` and exertion selection at `:426` use the same `resourceLabel?.trim()` test. No genre, universe or media conditional added. `setResourceRegen` (`mode-switching.ts:174`) still rejects via registry `.includes`; campaign import schema (`campaign-import-config.ts:45`) still refines via the same registry. Their accepted values remain unchanged. |
| Untracked text and pacing tests | pass | All three untracked full lines are checked with line equality for null and omitted labels; each is checked for absence of `%`, `maximum`, `pool`. None/unknown/constructor fallbacks are checked in both variants. Pacing tests retain before-first-blow's minimum at previous stop 1 and assert no opening-call minimum with omitted previous stop or stop 1. |
| Changed old assertions and campaign tests | pass | Opening-call assertions correctly change from 2–5 to 1–5 and reverse the minimum expectation. Percentage tests now supply a tracked label and expand into all-rate checks. Campaign tests assert the full replacement sentences and reject the old wording. Tracked tests use full-string containment rather than isolated rate fragments; direct source comparison independently confirms exact preservation. |
| Docs accuracy / MDX / links | fail | Pacing, regen and Reality Check descriptions are updated correctly. Options description is not updated; see finding 1. No new unsafe braces or `/docs/` link prefix in the diff; existing interface braces are in a fenced code block. |
| Manager UI edit | pass | `play-rules.tsx:40` says 1 to 5 and explains a duel can end after the opening; before-first-blow help remains 2 to 5. |
| Web/docs builds | skipped | Explicitly prohibited by this review handoff; remain Manager checks. |

## Failed or skipped
- Documentation check fails for finding 1 below.
- Three tests are skipped by the existing suite, as reported above.
- First optional comparison attempt failed before assertions because Node could not spawn Git: `Error: spawnSync git EPERM` (`errno: -4048`). A second attempt to pass the entire HEAD source through an environment variable failed: `Environment variable name or value is too long.`, followed by `AssertionError [ERR_ASSERTION]` on the missing source. Reworked the check to compare HEAD literals directly in PowerShell and run prompt assertions in-memory in Node; both passed with the output recorded above. No temporary files were created.
- Two exploratory ripgrep commands used unsupported/nonexistent paths: `campaign-import-config.test.ts: The system cannot find the file specified. (os error 2)` and `apps/web/src/lib/engine/*test*: The filename, directory name, or volume label syntax is incorrect. (os error 123)`. Corrected directory searches and direct validator reads supplied the evidence above.
- Builds and OpenSpec validation were not run by this reviewer; only the permitted test/typecheck commands and read-only comparisons were run. Builder reports OpenSpec validation passed; that result was not independently reproduced here.
- No claim/status, task or history-log edits: the review handoff expressly permits editing only this done note, overriding the template's append-log instruction. No existing graph was present; graph generation was outside the read-only scope.

## Questions for the owner
- None. The documentation correction implements an already settled decision.

## Review
**Reviewer:** Codex (independent of Builder Codex Terra and Manager Claude Opus).

### Finding 1 — P3, fix-now: Options documentation omits the settled rule

`docs/docs/architecture/turn-modes.md:54` still describes Options as “2–4 grounded, risk-bearing choices” and the page never states that options carry no risk labels or required per-option risk/cost clause. The Builder handoff scope 6 explicitly requires updating Options wording if the page describes it; this page does. Readers currently miss the newly settled rule, while the engine now says “No risk labels.” Update that bullet to describe concrete grounded actions, distinct approaches/targets/risks, and no risk labels or required risk/cost clause. This is a one-bullet documentation fix; no runtime changes are needed.

No other actionable findings in the scoped change. Persistent tests cover inherited regen keys without a label and `constructor` with a tracked label; the additional comparisons verified `__proto__` and the other inherited keys under both variants. This review evaluates prompt construction, not paid-model compliance with those prompts.

## Next
Manager to hand off the single docs correction, then obtain review of that correction and complete task 8.8's builds/checks. This verdict does not clear a gate or authorize promotion.
