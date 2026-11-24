# Done note: dice Phase C7 binding facts and context review

**By:** Codex (Reviewer; independent of Builder Codex Terra)  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-reviewer-dice-phase-c7-binding-facts-context.md`

## Result
Done: reviewed the scoped module, context integration, tests and specifications. **CHANGES NEEDED** for objective wording, equal-key determinism and the missing trimming baseline fixture. No implementation files changed.

What this change does: it gives context assembly an optional list of decided and unavailable checks. Decided checks become required prompt material, ordered and fenced, and consume the required token budget.

## What was done
- Read the Builder brief and done note, Phase C plan section 5 and C7 row, design D6/D7 and Phase C amendments (especially 4 and 8), binding/hidden-roll spec scenarios, context implementation and tests, snapshots, untrusted fencing, outcome tuple, project rules and Vitest configuration.
- Inspected the context diff against HEAD and searched production callers. No caller supplies dice yet. Read task 4.5: it remains `[ ]`.
- Ran focused tests, full suite, typecheck, and in-memory probes. Compared current assembly with HEAD using TypeScript transpilation and read-only `git show`; no source or probe file was written.
- Wrote only this review note. The handoff's explicit write-only-one-note scope takes precedence over the template's project-log append and the general claim-row workflow; neither log nor claims nor task files were edited.

## Review
**Reviewer:** Codex, different from the Builder (Terra).

### Must fix

1. **Automatic checks present the shortened label as the binding objective** — **fix-now, P2**, `apps/web/src/lib/engine/dice-binding.ts:55` (also the instruction at line 52).
   - The automatic check's binding objective is its full frozen proposal, per Phase C amendment 4. Its stored objective label is only a display label, cut to 200 characters. The renderer calls that label `Objective:` while calling the full text `Action:`, and tells the narrator to apply critical results only to the named objective. It never identifies the automatic label as abbreviated display text.
   - Concrete case: a long automatic proposal whose purpose appears after character 200 has its full purpose in `Action`, but an ellipsis-cut prefix under `Objective`. A critical outcome is then explicitly scoped to the truncated prefix, leaving two different apparent scopes for one fact. All fields survive, but the prompt does not say which scope controls.
   - Root cause: the same objective formatting is used for automatic display labels and manual explicit objectives, despite their different authority. Smallest correction: explicitly tell the narrator that an automatic check binds the entire frozen action and that its shortened label is display-only, or render its full action as the authoritative objective. Preserve manual objective scope. Add a long automatic-action regression test with decisive text beyond the label cutoff.
   - Without correction, later wiring can deliver every byte and still steer narration toward the wrong objective. This is a prompt ambiguity established by inspection, not a claim that a model was observed failing.

2. **Equal sort keys preserve caller order instead of determining one order** — **fix-now, P2**, `apps/web/src/lib/engine/dice-binding.ts:39`, `:42`.
   - For two facts with equal submission order, submission id and roll id but different contents, the comparator returns zero. JavaScript's stable sort retains their input order. The in-memory probe with one success fact and one failure fact sharing the same keys prints `Equal-key permutation invariant: false`. Unattached facts sharing a roll id have the same issue.
   - Root cause: the implementation assumes identity keys uniquely determine a fact; the exported type and function do not establish that precondition. This is an edge of the promised total deterministic contract, not evidence of duplicate persisted receipts. There is no wired caller yet to enforce uniqueness.
   - Have the Manager specify and enforce handling for conflicting duplicate identities (for example, reject inconsistent duplicate facts), or provide an approved deterministic tie rule. Exact duplicate values are harmless. Add equal-key coverage; the six existing permutations all have distinct final keys and do not catch this.

### Should fix

3. **The baseline snapshots never exercise trimming** — **fix-now, P2**, `apps/web/src/lib/engine/context.test.ts:539`.
   - Every fixture uses the default large budget. Snapshot 0 has no history, snapshot 1 keeps its sole short chapter, and snapshot 2 has no history. All three record zero dropped chapters and zero dropped retrieved summaries. Thus the requested differing shape with trimming active is absent.
   - Root cause: the fixtures vary optional-section presence but never budget pressure. The separate dice budget test is not a pre-change no-dice baseline.
   - Add a pinned HEAD/pre-change fixture with actual history trimming and assert every returned field for absent dice and two empty lists. My independent comparison found no current regression under trimming; this finding is missing durable acceptance coverage, not a discovered context-output regression.

## Answers to the review questions

1. **No-dice compatibility:** the code path is unchanged. Empty rendering yields null, filtered out in both arrays; no strings, separators, blank lines, accounting inputs or return fields change. Existing snapshots use fixtures without `dice`, and the empty-list output is compared to those same outputs. They cover present/absent tone, scene, entities, submissions and retained recent history, but not trimming. In-memory comparisons against HEAD passed for absent and empty dice across 24 inputs (48 exact returned-object comparisons), with 12 inputs actually trimming history. Snapshot chronology cannot be independently established from an untracked file; Builder reports pre-change capture, and the diff plus HEAD comparisons support its contents. Normal `vitest run` has no update flag or update configuration and does not silently rewrite an existing mismatching snapshot. Vitest can create a missing snapshot outside CI, so preserving the file matters.
2. **Required/counted:** section follows the complete turn block (including Player Choices This Turn) and precedes Constraints. Both requiredParts and orderedParts contain it. Its exact separately estimated cost enters requiredTokens before optional-history allocation. Overflow throws the existing ContextBudgetError; the focused budget test verifies its message and expected numbers. No slicing, summary, truncation or optional-tail path exists. One shared `fence` closure supplies the same nonce as all other sections. Existing context accounting estimates required parts separately rather than charging all joined separators; this predates C7 and is not a C7 regression.
3. **Ordering:** attached facts sort numerically by submission order, then lexically by submission id and roll id. Unattached facts follow, by roll id. Renderer invokes orderBindingFacts itself, so callers cannot defeat ordering merely by passing a shuffled list. Input arrays are copied; probe confirmed no mutation. Equal-key behavior is finding 2. Attached null orders are possible by the non-discriminated type and are explicitly treated as zero (`?? 0`), including a tie with a real zero; later keys resolve distinct identities. Probe returned `null,one` for attached null versus order 1. No tests cover null orders or equal keys. Nonfinite numbers are not excluded by this TypeScript type either; persisted-input construction must supply valid orders.
4. **Narrator text:** automatic/manual source and overridden status do not otherwise change wording. Original/effective success override renders success only. Manual unattached renders `Action: (unattached)` and its explicit objective, which supplies its purpose. Each trusted outcome immediately precedes one fenced action/objective block; the next outcome starts only after the real closing fence. That establishes ordinary sequential pairing, without a per-fact identifier. I found no structural cross-pairing outside a fence; this is not a proof of model interpretation. The automatic label issue is finding 1. All five outcome wordings are present and critical/partial constraints match D7. Hidden gm_only and all_members facts both say `This fact is hidden.` This is sufficient in context of the preceding mechanics-disclosure prohibition: all_members permits receipt inspection, not mechanical story prose. The narrator does not need receipt-access instructions. The wording forbids announcing mechanics; its use of grades in trusted instructions is internal, not permission to repeat grades in prose.
5. **Excluded material:** no mechanical numeric fields, tier, check key, modifier, field snapshot or override reason exists on BindingFact or is emitted. IDs and source/visibility metadata are not rendered. OriginalOutcome is intentionally present on the shared internal type for later validator work and never read by the renderer. EffectiveOutcome alone selects trusted wording. User-authored text may itself contain numbers; this module neither has nor prints captured mechanical values. The comment above the type records the no-mechanics contract.
6. **Fencing:** action, label, limits and cost are in untrusted sections; outcome wording and rules are trusted. In-memory hostile probes placed the guessed closing nonce, fake Decided action heading, an ignore-outcome instruction and a fake Objective field in every untrusted field. Each output had exactly one real opening/closing fence; the guessed nonce was neutralized. Newline limits, empty strings and a 10,000-character action also stayed inside; the long action was intact. Empty action/label/cost strings remain empty (no fallback for those); an empty limit list or joined empty limit becomes `(none)`. Embedded headings and field-like text remain visible inside the fence; fencing does not prove a model will ignore them. This is the existing documented security limit, not a new escape.
7. **memberReadableFacts:** all four combinations verified: nonhidden gm_only and all_members pass, hidden all_members passes, hidden gm_only is excluded. Filter returns a new array containing the original objects; reference identity probe passed. No input fields are modified.
8. **Constraint 1:** a single `Record<Outcome,string>` covers the tuple-derived Outcome type. Only effective outcome lookup and ordinary hidden/attachment tests occur; no genre, universe, model, media or story branch. No captured dice numbers appear.
9. **Mutation/test mapping:**
   - Moving facts to the optional tail after Constraints: `places binding facts before constraints` fails. Moving them to optional history accounting while preserving position: `requires binding facts in the budget and trims optional chapters` fails (exact required cost and survival assertions).
   - Omitting required token accounting: `requires binding facts in the budget and trims optional chapters` fails its exact required-token assertion.
   - Rendering original instead of effective outcome: `renders every effective outcome and excludes the overridden original` fails. Its explicit exclusion only inspects the trusted Decided action paragraph for success versus original failure. Appending the original in a different section would not necessarily fail; there is no whole-render original-leak assertion.
   - Passing hidden gm_only to members: `filters all visibility combinations` fails.
   - Depending on input order for distinct identity keys: `orders facts across six permutations` fails. Depending on input order for equal keys does not fail it (finding 2).
   - The existing tests do not pin a no-dice trimmed baseline, nor test long automatic objective authority (findings 3 and 1).
10. **Scope:** the additional snapshot file is acceptable as the artifact needed to meet explicit decision 5's baseline-pinning requirement; it adds no product scope. Its fixture coverage still needs finding 3 fixed. Context diff against HEAD contains only this job's import, optional input, section rendering and two array insertions. The working tree has extensive unrelated concurrent edits; without a clean Builder-specific diff, authorship of every dirty path cannot be independently certified. Nothing in the C7 done note claims those other changes. Task 4.5 remains unticked, correctly: receipt wiring and free-roll exclusion are not implemented by this standalone module.

## Rendered text judged

Exact matrix output from the in-memory probe below. Fixtures: automatic critical failure; attached manual failure; attached overridden hidden gm_only success (original failure); attached overridden hidden all_members critical success (original failure); unattached manual partial; unavailable action. Numeric suffixes here identify synthetic action/objective strings, not dice values. The unattached fact sorted last among bindings.

```text
## Binding outcomes
These outcomes are already decided and bind the chapter. Narrate each action to match its outcome and stay within its limits. A partial outcome carries a cost or complication. A critical outcome applies only to the named objective and grants no more than was attempted. Never present mechanics as prose. For any fact marked hidden, never state or hint at dice, numbers, difficulty, targets, modifiers, or that a roll happened. For an unavailable check, do not decide success or failure: bring the scene to the point of the attempt and leave the result open.

## Decided action
Critical failure: the objective fails with a serious complication.

## Action and limits
<untrusted label="Action and limits" id="testnonce">
Action: Action 0
Objective: Objective 0
Limits: (none)
Narrative cost: (none)
</untrusted id="testnonce">

## Decided action
Failure: the objective is not achieved.

## Action and limits
<untrusted label="Action and limits" id="testnonce">
Action: Action 1
Objective: Objective 1
Limits: (none)
Narrative cost: (none)
</untrusted id="testnonce">

## Decided action
Success: the objective is achieved within the stated limits. This fact is hidden.

## Action and limits
<untrusted label="Action and limits" id="testnonce">
Action: Action 3
Objective: Objective 3
Limits: (none)
Narrative cost: (none)
</untrusted id="testnonce">

## Decided action
Critical success: the objective succeeds exceptionally within the stated limits. This fact is hidden.

## Action and limits
<untrusted label="Action and limits" id="testnonce">
Action: Action 4
Objective: Objective 4
Limits: (none)
Narrative cost: (none)
</untrusted id="testnonce">

## Decided action
Partial: the objective is achieved only with a cost or complication.

## Action and limits
<untrusted label="Action and limits" id="testnonce">
Action: (unattached)
Objective: Objective 2
Limits: (none)
Narrative cost: (none)
</untrusted id="testnonce">

## Unavailable check
Leave the result of this attempt open.

## Unresolved action and limits
<untrusted label="Unresolved action and limits" id="testnonce">
Action: Try door
Limits: (none)
Narrative cost: (none)
</untrusted id="testnonce">
```

Also read the Builder's rendered example with `Open the door`, `Get inside`, `No damage` and unavailable `Try the door`; it matches implementation. Probe facts deliberately vary outcomes independently of original to verify renderer selection; this is not a receipt-construction test.

## Checks

All commands below ran from `apps/web` except repository reads. No snapshot-update flag was used.

| Check | Result | Real output/evidence |
|---|---|---|
| `npx vitest run src/lib/engine/dice-binding.test.ts src/lib/engine/context.test.ts --configLoader native --pool threads` | pass, exit 0 | `Test Files 2 passed (2)`; `Tests 43 passed (43)`; `Start at 00:19:43`; `Duration 233ms` |
| `npm test -- --configLoader native --pool threads` | pass, exit 0 | `Test Files 168 passed (168)`; `Tests 2126 passed (2126)`; `Start at 00:20:05`; `Duration 4.76s` |
| `npm run typecheck` | pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics |
| In-memory HEAD comparison | pass | `HEAD comparison: 48 exact returned-object matches; 12 fixtures trimmed history.` |
| Hostile, empty, long-text probes | pass | `Hostile/empty/10000-character probes: passed; fake headings remain inside a real fence.` |
| Equal-key ordering probe | fail contract | `Equal-key permutation invariant: false` |
| Null-order probe | observed | `Attached null order IDs: null,one` |
| Immutability/reference probe | pass | `Input immutability and visibility reference preservation: passed` |

## Failed or skipped

- First in-memory comparison attempt failed before comparisons because Node could not spawn git: `Error: spawnSync git EPERM`, `errno: -4048`, `code: 'EPERM'`, `syscall: 'spawnSync git'`. Recovered by running read-only git show in PowerShell and passing source in an environment variable to Node; the complete probe then passed except the reported equal-key contract failure.
- An initial attempt to select the Manager amendment section matched multiple headings and printed `Method invocation failed because [System.Object[]] does not contain a method named 'op_Subtraction'`. Read the final 28 lines instead; the required section was read completely.
- No builds, database commands, dev server, network/model calls, implementation edits or snapshot updates were run, as scoped. OpenSpec validation was read from Builder evidence, not rerun (not a requested Reviewer check). No live or production writes, deletes, promotion or commits.
- Real model compliance and future integration remain untested, as explicitly deferred. The full suite includes concurrent work and therefore has five more tests and one more file than the Builder's reported suite; no claim is made that all concurrent edits were reviewed.

## Questions for the owner

None. The Manager can resolve duplicate-identity handling and dispatch the scoped fixes; no owner gate was cleared.

## Next

Manager: send the three findings to a Builder in a new handoff, then request independent re-review. Keep task 4.5 open until integration and free-roll exclusion are verified.

**Verdict: CHANGES NEEDED.**
