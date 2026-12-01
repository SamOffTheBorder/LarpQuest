# Done note: review fight-chapter structure

**By:** Codex, Reviewer (GPT-6)  **Date:** 2026-11-30  **Handoff:** `handoffs/2026-11-30-reviewer-fight-chapter-structure.md`

## Result

Done: independent review completed; verdict **CHANGES NEEDED** for an unknown-value fallback defect and missing required negative test coverage. No implementation files were edited.

## What was done

- Read the project/shared instructions, Builder brief and done note, design D1-D10, scoped tasks, and all three engine/chapter-format delta specs. Reviewed the complete `apps/web` and `docs` diff against those requirements.
- Traced previous-chapter input, prompt composition, eligibility enforcement, settings and import validation, and parser compatibility.
- Ran the three permitted checks and additional read-only, in-memory probes. Source was transpiled with the installed TypeScript compiler and evaluated in a VM; the two imported prompt/config modules were stubbed. Mutants existed only in memory; no source or test files were changed.

## Review

**Reviewer:** Codex, independent of the Codex Terra Builder.

1. **P2 — fix-now: inherited object keys bypass the unregistered-value fallback.** `apps/web/src/lib/engine/turn-modes.ts:218` (also the new budget lookup at line 397; instruction lookup at line 390).

   The tables are ordinary objects and bracket access accepts inherited properties. For an unregistered stored value such as `constructor`, `toString`, or `__proto__`, `readCombatPause` preserves the string, the new `combatPauseAllowsAutoSplit` returns a function/object rather than boolean `true`, and the prompt does not get the default turning-point instruction or budget. `isTurningPointEligible` also returns that nonboolean; the action prompt's strict `turningPointEligible === true` check then suppresses the marker instruction in the normal pipeline. This violates D4 and tasks 1.3/2.4: every unregistered value must resolve as `turning_point`. Normal settings/import validators reject these values, so this affects malformed/legacy stored configuration or direct callers, not ordinary selections. The old instruction lookup already had the inherited-key weakness; the new boolean and budget dispatch propagate it into the newly specified behavior. Use own-property membership or prototype-free tables consistently for these lookups, and add inherited-key regression cases.

2. **P2 — fix-now: the no-resource test does not reject an invented resource instruction.** `apps/web/src/lib/engine/turn-modes.test.ts:52`.

   Task 1.6 explicitly requires the untracked exertion line to name no resource. The only assertion for that line checks that the prompt contains `tiredness and injury bands`. In memory, changing the untracked line to `Show exertion through the tiredness and injury bands the story already uses. Spend exertion from Mana.` leaves this assertion true. The code currently selects the correct untracked line; the defect is missing required regression coverage. Assert the complete selected exertion line and the absence of a tracked-resource instruction for null/omitted resource labels. Keep this check distinct from campaign STATUS instructions, which legitimately mention resource columns when configured.

### Answers to the handoff questions

1. **Injection safety:** the new system-prompt path passes only `readPreviousFightStop(context.previousChapterProse)` at `turns.ts:815`; there is no new copying of previous fight-line text. Recent prose remains in fenced context. The helper searches after the last exact `## STATUS`, then takes the last line beginning `**Fight:**`. CRLF works. A heading with trailing spaces is deliberately not exact and returns null when there is no other exact heading; this matches the specified exact-line rule. Null, nonstring, malformed, and huge-count probes did not throw. A malformed final fight line overrides an earlier valid line with null.
2. **Auto-split:** both player-steered settings disable the marker instruction and eligibility. Ordinary unknown `sudden_death` correctly falls back in both places; inherited-key values fail as finding 1 describes. Existing continuation and distinct-submitter checks retain their order. The call passes `context.combatPause`, populated by `readCombatPause(story.turn_config)` at `turns.ts:1578`; this is equivalent to the requested direct call. The resulting eligibility is also passed to `extractTurningPoint`, so an ineligible trailing marker is stripped without splitting.
3. **Registry:** all three dispatch tables have the same four own keys, tested against `registeredCombatPauseValues()`. The settings UI maps the registry to label/help metadata. Both validators use registry membership; the two new acceptance tests cover `opening_call`. No campaign config value was changed.
4. **Generic behavior:** no new genre/universe/media branch or named power system appears in the prompt diff. Pause behavior uses value tables; exertion uses tracked/untracked lookup; campaign structure remains in the existing format-gated tail. The fixed craft text is permitted by D6. `power-up` is the generic prohibition explicitly required by the spec, not a named system.
5. **Prompt placement/content:** all six mode prompts include `policyAndRulingLines`; the fight rules and campaign block precede the final `UNTRUSTED_CONTENT_PREAMBLE`. Campaign contains the scene line, fifth-of-chapter budget, precedence statement, pre-fight setup, phases, Character-first standings with optional schema resource, seven standings, both fight-line formats, non-fighting-PC exception, closing call after the coda in the final phase, and outcome-free heading rule. Standard excludes that campaign block. Options retains `2–4`. The diff leaves Reality Check answers unchanged. I did not locate a dedicated existing turn-mode preamble-ordering assertion; placement is verified by source inspection, not inferred from the full-suite pass.
6. **Compatibility:** `chapter-parser.ts` is unchanged (`git diff --name-only -- apps/web/src/lib/import/chapter-parser.ts` returned no output). Both new fixtures exercise scene/setup/phase/standings/fight-line/tail/Options parsing and pass; they are minimal synthetic chapters, not full realistic prose chapters, and are not literally the same fixture. The import test covers two combatant names; the option test covers Ada's two choices. Neither demonstrates a full echo/Reality Check or a non-fighting PC; no parser failure was found.
7. **Test sensitivity:** removing the helper's STATUS scope in memory makes the existing forged-line assertion fail. Enabling `opening_call` in the split table makes the existing false assertion fail. Appending an invented resource to the untracked line leaves its assertion passing (finding 2). These are targeted assertion probes, not a complete mutation-testing run.
8. **Docs:** the added docs accurately describe normal registered values, carry-forward parsing and campaign structure. Their universal unknown-value fallback claim is subject to finding 1. The existing campaign overview remains abbreviated; the appended section describes the fight exception. No other code/docs discrepancy requiring a fix was found.

## Checks

| Check | Result | Real trailing output / evidence |
|---|---|---|
| `npm test -- --configLoader native --pool threads` from `apps/web` | Pass, exit 0 | `Test Files  262 passed (262)`; `Tests  3617 passed \| 3 skipped (3620)`; `Start at 19:48:18`; `Duration 19.31s (transform 23.18s, setup 0ms, import 93.41s, tests 94.67s, environment 29ms)` |
| `npm run typecheck` from `apps/web` | Pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics. |
| `npx openspec validate fight-chapter-structure` from root | Pass, exit 0 | `Change 'fight-chapter-structure' is valid` |
| Read-only VM parser and regression probes, via PowerShell here-string piped to `node` from `apps/web` | Pass, exit 0; defects reproduced | See actual output below. |
| Scoped diff/source inspection | Complete | No parser implementation diff; eligibility order unchanged; Reality Check answers unchanged. Git emitted LF-to-CRLF warnings on several diff reads; no git write commands were used. |

Actual VM output:

```text
PASS parser: CRLF
PASS parser: trailing spaces are not an exact heading
PASS parser: last exact heading wins
PASS parser: malformed final fight overrides earlier stop
PASS parser: huge count clamps
PASS parser: nonstring guard
forged-line assertion: original=true, remove STATUS scope mutant=false
opening_call assertion: original=true, enable gate mutant=false
untracked assertion: original=true, invented resource mutant=true
fallback sudden_death: lookup type=boolean, strictly true=true, eligible strictly true=true, default instruction=true, default budget=true
fallback constructor: lookup type=function, strictly true=false, eligible strictly true=false, default instruction=false, default budget=false
fallback toString: lookup type=function, strictly true=false, eligible strictly true=false, default instruction=false, default budget=false
fallback __proto__: lookup type=object, strictly true=false, eligible strictly true=false, default instruction=false, default budget=false
```

## Failed or skipped

- No required executed check failed. Vitest reported three skipped tests, as shown above.
- App and docs builds were not run: the Reviewer handoff expressly reserves them for the Manager. The Builder's recorded app-build `spawn EPERM` is not cleared by this review.
- No paid calls, generated chapters, servers, database operations, production writes, or Voice Lab inspection. Narrator adherence to the soft prompt rules was not empirically evaluated.
- Graphify has no existing `graphify-out/graph.json`. Its generation workflow was skipped because the handoff permits only this done-note write. Claims, task checkboxes and the template's suggested done-note log append were likewise not edited under that explicit scope.
- Exploratory searches against guessed paths failed before correction: `context*` produced `The filename, directory name, or volume label syntax is incorrect. (os error 123)`; guessed `ai/narrator.ts`, `ai/context.ts`, and `engine/prompt-safety.test.ts` produced `The system cannot find the file specified. (os error 2)`. File discovery and searches of the actual engine context and test tree resolved the relevant questions; no check failure was hidden.

## Questions for the owner

- None introduced by this review. Existing Reality Check wording, untracked-resource regeneration wording, and campaign-setting decisions remain outside this handoff; no gate was cleared.

## Next

Manager: dispatch the two fix-now items to the Builder, then obtain independent review of the fixes. Run the reserved builds before closing or promoting. This review does not authorize promotion.
