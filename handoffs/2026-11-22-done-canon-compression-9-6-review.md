# Done note: canon compression 9.6 review

**By:** Codex, Reviewer (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-canon-compression-9-6.md`

## Result
Done: correctness review completed; CHANGES NEEDED for missing usage persistence at the configured import caller. No implementation was edited.

## What was done
- Read the Builder brief, seven binding decisions, Builder done note, D6, context-policy delta, scoped implementation/tests/docs, gateway retry/accounting code, config writers and Gatekeeper readers.
- Reviewed task 9.6 additions only. Git's aggregate uncommitted diff includes earlier private-canon, model-tier and settings-profile work; those were traced as dependencies, not attributed to this Builder. There is no isolated pre-9.6 snapshot establishing exact authorship of every line. Separate prompts/schemas match their Git baseline; their config threading was already required by the Builder brief.
- Review claim: task 9.6, read-only code review, completed in this note. The specific handoff permits only this review-note write, so STATUS, source, task checkboxes and the history log were left untouched.
- Only file intentionally created: this note.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| `npm test -- --configLoader native --pool threads` from `apps/web` | pass | Exit 0; Vitest v4.1.10; `Test Files 133 passed (133)`; `Tests 1676 passed (1676)`; duration 4.44s. |
| `npm run typecheck` from `apps/web` | fail | Exit 1; `tsc --noEmit`; three TS2379 errors in out-of-scope `creator-actions.ts`, reproduced below. |
| Defaults, strict schema, fallback, audience inputs/storage, config writers/readers | read | Detailed below; no real model, database or network calls. |

Actual typecheck diagnostics:

```text
src/app/stories/[storyId]/creator-actions.ts(163,70): error TS2379: Argument of type '{ durationSeconds: number | undefined; }' is not assignable to parameter of type '{ durationSeconds?: number; requireSignIn?: boolean; }' with 'exactOptionalPropertyTypes: true'. Consider adding 'undefined' to the types of the target's properties.
  Types of property 'durationSeconds' are incompatible.
    Type 'number | undefined' is not assignable to type 'number'.
      Type 'undefined' is not assignable to type 'number'.
src/app/stories/[storyId]/creator-actions.ts(196,76): error TS2379: Argument of type '{ durationSeconds: number | undefined; }' is not assignable to parameter of type '{ durationSeconds?: number; requireSignIn?: boolean; }' with 'exactOptionalPropertyTypes: true'. Consider adding 'undefined' to the types of the target's properties.
  Types of property 'durationSeconds' are incompatible.
    Type 'number | undefined' is not assignable to type 'number'.
      Type 'undefined' is not assignable to type 'number'.
src/app/stories/[storyId]/creator-actions.ts(250,78): error TS2379: Argument of type '{ optionId: string | undefined; content: string | undefined; }' is not assignable to parameter of type '{ optionId?: string; content?: string; }' with 'exactOptionalPropertyTypes: true'. Consider adding 'undefined' to the types of the target's properties.
  Types of property 'optionId' are incompatible.
    Type 'string | undefined' is not assignable to type 'string'.
      Type 'undefined' is not assignable to type 'string'.
```

## Review
**Reviewer:** Codex, different model from author Claude Sonnet.

1. **P1 — fix-now: the configured import path enables combined compression with a no-op usage recorder.** `apps/web/src/lib/import/campaign-importer.ts:247` calls `createUniverse(..., undefined, undefined, story.modelConfig)`. At `apps/web/src/lib/engine/universes.ts:264`, undefined usage selects `nullUsageRecorder`; `apps/web/src/lib/ai/usage.ts:47` defines that recorder as intentionally empty. A stored `passes.canon: 'combined'` therefore reaches the new branch, but every successful or failed attempt and every fallback records nothing in `usage_log`. This violates constraint 8 and binding decision 5. Root cause: passing a real config to the compression API was not accompanied by passing real accounting dependencies. The gateway correctly invokes the recorder; it cannot make a null recorder persist data. This omission also affects the inherited separate import path, so it is an integration dependency rather than a newly introduced gateway defect. Research publication correctly passes `createUsageRecorder(null, ownerId)` at `apps/web/src/lib/research/publish.ts:95`. Manager should scope a fix for the import call and a regression assertion that a real recorder, with the caller identity, reaches compression. Do not claim per-attempt database logging from the current universe mocks.

2. **P3 — owner-decision (optional follow-up): audience tests do not prove destination identity or retries end to end.** `apps/web/src/lib/engine/universes.test.ts:566` classifies calls by whichever sentinel they contain. It detects a mixed prompt, or replacing all public calls with private input, but a complete swap of public and private bibles still passes. The identical canned outputs at `universes.test.ts:549` also permit swapping storage destinations. Use different outputs derived from each sentinel and assert the public/private destination independently if strengthening these tests. Current implementation routes them correctly by inspection; this is not an observed leak.

### Answers to the review questions

1. **Default:** absent config, absent `passes.canon`, and explicit `separate` all bypass the combined branch (`universes.ts:167`). They retain the two independent schemas, prompts, parse-null behavior and stored wrappers. Omitted config remains null. Tests cover explicit separate and null config, plus no-config version publication; absent canon in an otherwise nonempty config follows the same branch by reading.
2. **Combined:** the exact D6 strict schema is used (`universes.ts:104`), with one helper invocation per supplied bible. Wrappers remain `{ summary }` and `{ rules }`. Only `StructuredOutputError` reaches separate fallback (`universes.ts:184`); each independent catch preserves the other variant. Transport/auth/timeout/budget errors propagate. No bible exits before resolving a key or calling the gateway. The generic gateway performs up to two actual attempts, so exhausted combined parsing plus two successful fallbacks means FOUR provider attempts, although the universe test counts THREE helper invocations.
3. **Audiences:** each invocation builds `canonText` solely from its supplied bible. Public and private calls are distinct (`universes.ts:273`, `276`, `321`, `324`); public wrappers enter version data, private wrappers enter `p_private_data` for `universe_version_private`. The gateway's retry prompt is local to that invocation and contains only its own original prompt, validation error and fenced rejected response (`gateway.ts:587`). No shared retry state transfers audience text.
4. **Constraints 6/7/8:** every branch declares `summarizer` and passes the supplied config; gateway `resolveModel` resolves it without a model literal at the compression call sites. Zod parsing occurs before return, one error-appended retry follows malformed output, and gateway records submitted failures and validation failures as well as success (`gateway.ts:555`, `574`, `604`). Budget refusal before submission is not a billed attempt. Actual persistence is conditional on a real recorder: finding 1 prevents unconditional compliance. Tests use canned recorder calls and do not prove a database row.
5. **Config compatibility:** optional gatekeeper/canon keys introduce no parse defaults. Previously accepted legacy objects preserve their shape and resolution; strict outer/pass objects and enums still reject unknown keys/values. Config tests cover canon-only, gatekeeper-only, both, empty passes, legacy role config and legacy batch config. Engine reader `turns.ts:1191` enters batch only for exact `batch`; absent falls through to per-action. UI reader `model-settings.tsx:179` explicitly defaults to `per_action`.
6. **Settings writers:** `settings-actions.ts:154` shallow-copies passes, changes only gatekeeper, and removes passes only when empty. Toggling preservation is tested at `settings-actions.test.ts:285`. Shared `applyProfile` preserves the entire passes map (`settings-actions.ts:40`); all four preset/profile actions use it. Individual model fallback and tier/role edits spread the existing config. Story creation uses `mergeModelPreset`, whose final spread retains supplied passes. No other source writer rebuilding passes was found.
7. **Test meaning:** tests run the real universe engine and count calls to mocked `callStructured`, not a stand-in for `compressCanonBible`; they do not count fetches or execute the combined Zod schema. Removing fallback fails `combined invalid twice falls back to the two separate calls` and `in the fallback one parse failure leaves the other variant stored`. Catching transport errors too fails `a transport error propagates with no fallback call`. Mixing both sentinels fails `never mixes audiences in either mode`; swapping whole audiences is missed as in finding 2. Retry removal or removing `.strict()` from the combined schema would not be caught by these universe tests. Generic gateway tests separately run the real helper with mocked fetch and cover error-appended retry, exhaustion with exactly two fetches, failed-attempt usage, HTTP/transport failures and retry budget refusal. These all ran in the passing full suite. No mutations were performed under this read-only handoff.
8. **Prompt/docs/task:** combined prompt requests both concise continuity summary and hard rules, uses the same untrusted preamble and fenced bible as separate prompts, and supplies the strict schema through the gateway. Docs accurately describe the switch, failure policy, audience separation and absent UI; its publish wording should be read with the binding limitation that `publishUniverseVersion` accepts no config and always stays separate. Only the config-capable create path can opt in today. Task 9.6 is ticked, but Manager acceptance should wait for finding 1; a Builder checkbox is not review approval.

## Failed or skipped
- Typecheck failed exactly as above in unrelated creator work; no fix attempted. Current suite totals exceed the Manager's earlier snapshot because the workspace contains concurrent changes.
- Build, database, network/model calls and source mutations were not run, as prohibited. OpenSpec validation was not rerun: it is Builder evidence, not a requested Reviewer command.
- No graphify graph exists; its skill was consulted, but generating a graph would exceed the explicit write scope. Review used direct source tracing instead.
- STATUS claim/checkoff and history append skipped because the handoff explicitly permits only the review note. Completion/claim is recorded here for Manager reconciliation.

## Questions for the owner
- None required. Manager can scope the accounting fix; optional test strengthening is identified above.

## Next
Manager: dispatch the usage-recorder integration fix with a regression test, route the unrelated creator typecheck failures to that job, then request a focused re-review. Keep task 9.6 unaccepted until the accounting finding is resolved.

**Verdict: CHANGES NEEDED.**

## Re-review 1

**By:** Codex, Reviewer  **Date:** 2026-11-22  **Scope:** Round 2 by the different Builder model identified in the dispatch (Codex Terra). Read the round-2 handoff, the appended Round 2 report and the separate round-2 done note. This section supersedes the initial verdict for the reviewed change.

### Finding status

- **P1 — CLOSED.** `apps/web/src/lib/import/campaign-importer.ts:249` now supplies `createUsageRecorder(targetStoryId, ownerId)` and `createBudgetGuard(targetStoryId, ownerId)` alongside `story.modelConfig`. The importer checks ownership before reaching this code (`campaign-importer.ts:211`). This uses the existing server-side factories, matching other story model callers, rather than introducing another accounting mechanism. The story being imported receives the usage attribution and its owner receives the payer attribution. Both factories use the service-role client; they do not require a browser/session-only API, so the CLI import path remains viable. The real recorder inserts the supplied story/user IDs into `usage_log`; the real budget guard reads spend and both story/user caps and refuses a failed check.
- **P1 repeat-prevention — CLOSED.** `apps/web/src/lib/engine/universes.ts:277` and `:328` check both public and private bible presence and reject the shared `nullUsageRecorder` with exported `MissingCanonUsageRecorderError` before compression or persistence. Omitted usage and explicit undefined both select that singleton; explicitly passing that singleton also fails. Empty bible objects count as supplied. No-bible calls remain permitted and make zero model calls. This enforces rejection of the known no-op dependency, not proof that any arbitrary caller-supplied object persists records; that is the ordinary injected-interface boundary. The chosen typed-error option was expressly authorized by the round-2 handoff. Budget remains optional in these APIs; the configured importer now supplies the real guard as required.
- **P3 — CLOSED.** `apps/web/src/lib/engine/universes.test.ts:577` derives different summary/rules outputs from the actual prompt sentinel. Assertions separately require PUBLIC outputs in the returned public version and PRIVATE outputs in mocked private persistence, in both separate and combined modes. A complete bible swap, or swapping either output destination, now contradicts these assertions. Existing checks still reject prompts containing both sentinels. Builder reports intentional failing mutations for bible swaps and summary-destination swaps, restored afterward. I verified the final assertions and ran them in the suite; I did not repeat mutations under this read-only scope.
- **Call-count wording — CLOSED.** `docs/docs/reference/model-roles.md:55` explicitly states two failed combined attempts plus two successful separate calls make **four provider requests**, and qualifies that both fallbacks succeed on their first attempts. `universes.test.ts:599` now describes separate fallback *helpers*, consistent with its three helper-invocation assertion. It no longer implies three provider requests.

### All callers and compatibility

Searched application source and scripts for both exported function names, including imports, not only call expressions. There are two production call sites for `createUniverse` and no production call sites for `publishUniverseVersion`:

| Caller | Dependencies passed | Effect of typed error |
|---|---|---|
| `apps/web/src/lib/import/campaign-importer.ts:240` | Owner, input including public bible and optional private bible; real usage recorder and budget guard, both `(targetStoryId, ownerId)`; current `story.modelConfig`. | Both audiences have a real recorder; no new rejection. This is the sole changed production caller. `apps/web/scripts/run-import.ts:45` invokes this importer rather than the universe API directly. |
| `apps/web/src/lib/research/publish.ts:95` | Owner, mapped draft input, `createUsageRecorder(null, ownerId)`; default budget guard and null model config. | Already has a real recorder. Current draft mapping supplies neither canon bible; no new rejection. Its existing default budget behavior was not changed by round 2. |
| `publishUniverseVersion` | No production callers found. `schema-editing.ts` mentions it in commentary but uses its own persistence path. | No production caller broken. |
| `apps/web/src/lib/engine/universes.test.ts` | Both APIs are invoked directly. Normal calls use the explicit `testUsage` fixture; the dedicated rejection test intentionally omits usage for each audience on both APIs. | Updated fixture calls pass; the missing-recorder test observes the typed error. Research publication tests mock `createUniverse`; importer tests exercise the real universe engine. |

### Regression-test evidence

`apps/web/src/lib/import/campaign-importer.test.ts:489` executes the real importer, universe engine and `createUsageRecorder`. The test does **not** mock the usage module or supply its own recorder to `createUniverse`. Mocked Supabase `insert` captures rows specifically for `usage_log` (`:128`); assertions require two rows with the imported story, owner and summarizer role. The budget factory is mocked, and its argument assertion verifies both IDs. `:496` exercises combined parse exhaustion plus the two fallbacks and expects four persisted entries with those IDs. Its mocked gateway deliberately emits two failed-attempt recorder events for the exhausted combined helper; this proves recorder-to-persistence wiring, while actual retry mechanics remain covered by the real gateway tests. It does not constitute a live database check or an independent provider-attempt count. The new universe rejection test (`universes.test.ts:311`) covers either bible on both APIs. These tests and the strengthened audience assertions all ran in the full suite.

### Checks and limitations

| Check | Result | Real output |
|---|---|---|
| `npm test -- --configLoader native --pool threads` from `apps/web` | PASS, exit 0 | `vitest run --configLoader native --pool threads`; Vitest v4.1.10; `Test Files 138 passed (138)`; `Tests 1770 passed (1770)`; start 19:16:59; duration 4.20s. |
| `npm run typecheck` from `apps/web` | PASS, exit 0 | `web@0.1.0 typecheck`; `tsc --noEmit`; no diagnostics. |

No new findings in round 2. The earlier out-of-scope creator typecheck failures did not occur in this run. Production budget/recorder implementation, caller completeness and guard placement were verified by reading; test behavior was verified by the commands above. No build, database, model/network calls or source mutations were performed. Only this review note was written; no STATUS/history edits. No owner questions. Manager may accept task 9.6 and reconcile its tracking records.

**Verdict: APPROVE.**
