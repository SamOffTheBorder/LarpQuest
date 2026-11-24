# Done note: dice Phase C9 reserved binding rule review

**By:** Codex Reviewer (Sol lane; different from Builder Terra)  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-reviewer-dice-phase-c9-reserved-binding-rule.md`

## Result

Done: review completed; the C9 functions implement the five literal decisions, but source provenance remains an integration blocker to claiming that a story cannot mint the reserved engine rule.

**Verdict: CHANGES NEEDED.**

## What was done

- Read the Builder brief and done note, project/shared instructions, relevant build-plan rule sections, Phase C binding amendments, task 4.7, changed implementation/tests, supporting rule modules, and all production/test callers of `evaluateRules` and `applicableRules`.
- Traced research publication, universe-rule loading, validator contracts, visibility batches, exception handling, retry/failure handling, and flag publication/display.
- Ran the two requested test files, full suite, and typecheck. No implementation, test, spec, task, status, or database writes.
- Claim: read-only C9 review and this note only; review work complete. The handoff's explicit single-file write restriction takes precedence over the shared claim-row/log-append workflow, so neither STATUS nor the history log was edited.

## Checks

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Focused tests, from `apps/web` | Pass, exit 0 | `npm test -- --configLoader native --pool threads src/lib/engine/rule-engine.test.ts src/lib/engine/rules/reserved.test.ts`: `Test Files 2 passed (2)`; `Tests 20 passed (20)`; duration 191ms. |
| Full suite, from `apps/web` | Pass, exit 0 | `npm test -- --configLoader native --pool threads`: `Test Files 167 passed (167)`; `Tests 2121 passed (2121)`; duration 6.97s. |
| Typecheck, from `apps/web` | Pass, exit 0 | `npm run typecheck`: `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics. |
| Literal uniqueness and constraint 1 | Pass, read | `rg` across production `apps/web/src` finds `dice.outcome_binding` only at `rules/reserved.ts:1`. The registry test intentionally pins the literal independently. No new genre, universe, media-type, or model branch. |
| Task tick | Pass, read | `tasks.md:38` has `- [ ] 4.7`, matching the Manager's correction. |
| Before/after behavior and mutation coverage | Read, not executed as mutations | Compared `git diff` and current tests. The earlier accepted visibility spread was excluded from C9 regression attribution. See analysis below. |

All three executable acceptance commands passed. Totals are this run's observed working-tree totals, which differ from the Builder's earlier totals because other work is concurrent.

## Failed or skipped

- No requested executable check failed.
- Several exploratory `rg` calls used nonexistent guessed paths or Windows wildcard path arguments and printed `The system cannot find the file specified. (os error 2)` or `The filename, directory name, or volume label syntax is incorrect. (os error 123)`. Corrected searches used discovered paths (`engine/private-universe.ts`, research publication/schema files) and `-g` migration filters; these reads were completed.
- Graphify skill read; `Test-Path graphify-out/graph.json` returned `False`. Graph generation was skipped because it would write outside the single permitted review note. Source tracing used `rg` and direct reads.
- Source-spoof reproduction below is a code-path demonstration, not a new executed regression test. No mutation run, pre-change checkout, model/network call, database command, build, dev server, or spec validation was performed. The handoff did not authorize those checks; the Builder's pre-change failures/spec validation are reported evidence only, not independently rerun here.

## Questions for the owner

None. The Manager can route the integration correction without an owner design choice. No gate was cleared.

## Review

**Reviewer:** Codex Reviewer, independent of the Builder Terra author.

### Ranked finding

**F1 — P1, fix-now: external rule data can assert engine provenance and pass the reserved-id protection.** Locations: `apps/web/src/lib/engine/rule-engine.ts:33` and `:49`; input chain at `apps/web/src/lib/research/schemas.ts:110`, `apps/web/src/lib/research/publish.ts:65`, `apps/web/src/lib/engine/rule-visibility.ts:13`, `apps/web/src/lib/engine/turns.ts:1591` and `:1638`.

Root cause: `source` is an externally supplied enum value, yet the new predicates treat `source === 'engine'` as proof of trusted origin. Stage 7 permits `engine`; accepted or edited research rules are copied into `validationRules`; universe publication routes/persists them without source normalization (`universes.ts:309`, `:325`, `:363`, `:379`). Public loading parses `ruleSchema` without restricting source, and private loading only forces `visibility: 'gm'` (`rule-visibility.ts:6`). Thus this is not merely a hypothetical impossible `Rule` input.

Code-path reproduction: save a valid universe rule `{ id: DICE_OUTCOME_BINDING_RULE_ID, source: 'engine', severity: 'log', check: 'An external check' }`. `applicableRules([rule], 'none')` retains it, and `evaluateRules` with a violation naming that id emits a `log` flag even with no actual dynamic engine rule. A canon exception cannot suppress the forged flag. If a genuine engine rule and that external rule are later placed in the same batch, the last one supplies severity and visibility. None of the new tests covers externally asserted `engine` source.

The C9 predicates follow Decision 2 literally for correctly labelled research/user rules. The unmet invariant is the broader claim in that decision that a story cannot mint the engine rule. This requires a Manager-routed follow-up at the external-rule/trusted-engine assembly boundary, preferably in the validator integration job: discard reserved ids from externally loaded rules regardless of their self-declared source before adding the trusted dynamic rule; ensure the rules reference uses the same provenance policy. An alternative ingress normalization needs its own explicit scope. Preserve current non-reserved behavior. Add regressions with external `source: 'engine'`, with no genuine rule and with the genuine rule in either order and each visibility batch. Do not solve this by simply rejecting every engine-source input to the pure evaluator, which must still accept the real dynamic rule.

### Answers to the handoff questions

**1. Reserved ownership and ordering.** `evaluateRules` filters non-engine reserved rules before constructing its map (`rule-engine.ts:48–50`), so research/user collisions in either order cannot affect severity or visibility, and with only those sources no flag is made. `applicableRules` applies the same predicate before applicability (`:31–33`). It preserves engine entries and ordering; it does not deduplicate them. For two engine entries, the last wins in the evaluator, while applicability returns both if both apply. No tie policy was specified, so last-wins is consistent with the implementation brief, but it matters if their metadata conflicts. F1 explains why duplicate nominal-engine entries need attention at the real trust boundary.

**2. Exception immunity.** `rule-engine.ts:76` bypasses `isSuppressed` for a reserved flag, regardless of story/entity/capability scope, including combined scopes. `exceptions.ts` is unchanged. Given properly labelled inputs, the prior map filter proves that every reserved flag refers to an engine-source rule. This proves a source-field property, not actual trusted engine origin: F1 is the qualification. The flag cannot obtain a reserved id from the violation alone; a matching retained rule must exist.

**3. Unchanged non-reserved behavior.** For every rule set with no reserved id, both added source predicates are true, preserving original arrays/order and the original `applies` calls. Map construction therefore retains the same last duplicate; flag construction is unchanged by C9; for every resulting flag the reserved bypass is false, so suppression is exactly the prior call. This is a direct code-path equivalence proof for typed inputs. The visibility spread is earlier accepted work, as the brief states.

The new comparison test (`rule-engine.test.ts:170–180`) is not a comparison against itself. Applicability's expected side independently spells the previous concatenation/filter expression; evaluation pins the expected last duplicate's flag and selects suppression with the unchanged helper. It does not keep a complete old evaluator and shares `applies`/`isSuppressed`, so it cannot independently detect a bug introduced inside either helper. Those helpers were not edited here. Fixtures cover two progression models, duplicates with conflicting metadata, no exception, mismatched entity, and matched capability. The separate scope table independently requires ordinary suppression for all three scopes. This meets the permitted pinned-output approach, though it is not exhaustive.

Production callers are `validator.ts:90`, `:117–118` and the Rules page `app/stories/[storyId]/rules/page.tsx:75`; other hits are tests. No production constant/fixture currently creates a dynamic reserved rule. These callers load arbitrary persisted universe data: the filter changes their result today if such data contains a reserved research/user id. No database query was authorized, so actual stored instances cannot be asserted absent. The campaign importer assigns `source: 'user'` (`import/universe-builder.ts:171`); research/edited universe data has the wider provenance issue above.

**4. Other paths and their scope.**

| Path | Lookup/merge/severity/suppression behavior | Scope/consequence |
|---|---|---|
| `research/schemas.ts:110`; `research/publish.ts:65`; `engine/universes.ts:309`, `:363` | External sources permit engine labels; publication preserves rules. | F1; follow-up/validator boundary, outside C9's permitted edits. |
| `turns.ts:1591`, `:1638`; `rule-visibility.ts:6`, `:30–34` | Merge public/private rules and parse source without provenance enforcement; private rules get GM visibility. | F1 enters both generation and rules reference. |
| `validator.ts:90–96` | Calls applicability, splits member/private rules, and adds the public standard canon check to the private batch. No reserved injection or other deduplication. | Correctly labelled impostors are already gone; real binding-rule assembly belongs to validator job. |
| `ai/validator-call.ts:82–84`, `:145`, `:154–164` | Standard/compact prompts use supplied rules; response mappings keep violated entries. Model output supplies no severity. | No severity bypass after evaluation. Direct calls trust their rule arguments; integration must supply trusted batches. |
| `ai/validator-call.ts:107–129` | Compact schema deduplicates supplied IDs, requires one verdict per ID, and validates verdict/reason consistency. It does not choose rule metadata or resolve competing checks. | Cannot authenticate an engine-labelled external rule; validator job must eliminate that collision before constructing prompts/schema. |
| `validator.ts:117–131` | Both batches pass through evaluator; private flags are forced GM; highest severity and blocking IDs come from resulting flags. | No later canon suppression. Audience-aware binding facts/rule injection remain validator work. |
| `validator.ts:157–180` | Retry addendum includes full blocking descriptions; report serializer preserves full member descriptions and marks GM flags. | Reader diagnostic protection remains validator job, already acknowledged by Manager; public dice text must be fixed server text, including standard/compact model descriptions. |
| `rule-visibility.ts:43–50`, `:66–80`; `turns.ts:870–879` | GM flags become fixed public placeholders plus separately stored details; member flags retain full descriptions. Display uses stored severity, without suppression. | Existing GM redaction helps; it does not meet the new fixed-text requirement for member-visible dice flags. Validator/projection job. |
| `consistency-report.ts:59–71`; `canon-exceptions.ts:144–170` | Report reads stored flags, retrieves entitled private details; adding an exception does not rewrite historical reports. | No post-evaluator suppression bypass. No C9 edit needed. |
| `turns.ts:942–953` | Failure text names blocking rule IDs; retry consumes full internal addendum. | Validator/turn integration must retain private diagnostics and safe reader text. No severity rederivation. |
| `gatekeeper.ts:161–167` | Uses fixed `gatekeeper.proposal` candidate flag with unchanged `isSuppressed`. | Deliberately unaffected by C9; not a reserved validator-flag path. |
| Rules page `:76–80`, `:159` | Builds story-wide disabled IDs and labels matching rules disabled. | No runtime flag suppression. Future display of a genuine reserved dynamic rule must not imply a canon exception disables it; no genuine dynamic rule is currently supplied here. |

The publication wrapper was also read (`supabase/migrations/20261122000002_gm_only_rule_visibility.sql:88–96`): it delegates the report to `publish_chapter` and stores private flags, without recomputing severity or applying exceptions. No SQL was executed.

**5. Registry and literals.** Production literal occurs once at `rules/reserved.ts:1`; the constant, readonly set and predicate are exported. Rule/data predicates satisfy constraint 1. `ReadonlySet` is a TypeScript mutation restriction, not a frozen runtime collection; no mutating consumer was found, and runtime immutability was not required by this brief.

**6. Test sensitivity (read-derived; no source mutations performed).**

| Mutation | Tests expected to fail |
|---|---|
| Remove reserved suppression bypass | All three `keeps reserved flags and suppresses ordinary flags for scope %o` cases, first assertion at `rule-engine.test.ts:156`. |
| Remove applicability's reserved filter | Both `ignores research/user rules regardless of order and rejects them alone` cases, final assertion at `:168`. |
| Remove evaluator map filter | Both collision cases at `:163`, on order `[engine, impostor]`; in isolation the no-engine assertion at `:167` also detects it, but the earlier collision failure prevents that line from running in that test invocation. |
| Stop suppressing ordinary flags | The three scope cases at `:158`; original story-wide suppression test at `:94`; the pinned comparison's capability-match case at `:180`. |

The registry-only test fails for none of those mutations. Applicability tests do not detect removing only the evaluator filter, and the ordinary comparison cannot detect a reserved-only regression. The new collision tests do not prove source provenance (F1), two-engine tie handling, or engine-rule applicability retention. Builder's reported pre-change run reached five failures, not every new assertion: registry and ordinary tests should pass against the old engine, and missing-engine/filter assertions were behind the earlier collision failure. This is faithfully disclosed in the Builder note; no additional red-run evidence is claimed here.

**7. Task 4.7.** Reader diagnostics remain unimplemented as the Manager already identified: `validator.ts:170–180` currently serializes raw member descriptions, and compact mapping appends model detail (`validator-call.ts:162`). The pure engine's broad-exception semantics and existing nondice behavior are implemented. No further literal clause of task 4.7 is missing, but F1 must be closed to establish its real reserved-rule ownership premise. Dynamic rule/fact injection into both contracts/audiences and outcome binding are task 4.6/validator integration work, intentionally absent from C9. Keep 4.7 unchecked until diagnostic protection and integration regressions pass.

## Next

Manager: route F1 as a scoped validator/trusted-rule-boundary fix, retain the already planned reader-diagnostic work, and request independent review of that implementation. No C9 source edits were made by this Reviewer.
