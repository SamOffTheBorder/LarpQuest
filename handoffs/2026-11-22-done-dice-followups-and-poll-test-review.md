# Done note: dice follow-ups and poll-action generation test review

**By:** Codex, Reviewer (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-dice-followups-and-poll-test.md`

## Result

Done: both reviews and all required executable checks completed. Part A needs one test-hardening correction; Part B is approved. No production-code defect was found in the scoped changes.

Part A: CHANGES NEEDED

Part B: APPROVE

## What was done

- [x] Reviewed the dice follow-up brief, Round 2, builder evidence, both preceding reviews, named implementation/tests, generated reference, relevant migrations, SQL fixture and task wording.
- [x] Reviewed the poll-test brief, builder evidence, four new tests, real turn-generation path, confirmation SQL and verification addendum.
- [x] Ran the focused suite, full suite and typecheck from `apps/web`.
- Reviewer claim: this dispatch covers these two reviews only; its sole written artifact is this note. Review work is complete and returned to the Manager. No implementation claim or owner gate is cleared.

Only file changed by this reviewer: `handoffs/2026-11-22-done-dice-followups-and-poll-test-review.md`.

## Review

**Reviewer:** Codex, Reviewer lane; implementations assigned by the Manager to a different author/model. Source and tests were not edited during this review.

### Part A: ranked findings

1. **R1 — P2, fix-now: the invalid-settings model-call assertion remains vacuous.** `apps/web/src/lib/engine/universes.test.ts:356-368`, especially inputs at lines 360, 361 and 366. Every invalid-settings input omits both `canonBible` and `privateCanonBible`. `compressCanonBible` immediately returns without a model call for absent canon (`apps/web/src/lib/engine/universes.ts:181-183`). Consequently, moving `validatedResolution(parsed)` below public/private compression but above RPC construction would still produce the expected typed error, zero model calls and zero RPCs in this test. The requested regression protection against paying for compression before discovering invalid settings is therefore missing. Root cause: adding a spy assertion without supplying input that would exercise the guarded operation. Add invalid create and publish cases with canon input and a real test recorder, retaining the typed-error/no-model/no-RPC assertions. Include private canon if protecting both compression paths. Production currently validates in the correct order at `universes.ts:304` and `:358`; this finding concerns the explicitly requested follow-up coverage. Sensitivity conclusion is from reading, not a mutation run.

2. **A2 — P3, owner-decision (optional coverage scheduling): the latest-version read still lacks a non-default dice assertion.** `apps/web/src/lib/engine/universes.test.ts:295-317`. The mock now honors selected columns, and the exact-version test at lines 342-344 catches omitted dice columns in `getUniverseVersion`. The only `getLatestUniverseVersion` test publishes default settings and asserts only `version`. Removing the dice columns from that reader alone (`universes.ts:483`) would pass these tests. Root cause: column-sensitive mocking was added, but the latest-reader fixture/assertion still exercises only version ordering. Consider asserting non-none model/config through that reader too. This is not a runtime blocker and does not independently block Part A.

### Part A: answers and acceptance evidence

**1. Batching and projection.** `dice.ts:68-94` remains the single client projection; both single and list paths call it. The single reader uses `projectStored`, while the list reads membership once, rolls once, events once and visible overrides once (`dice.ts:110-119`). Child queries carry both `story_id` and an `in('roll_id', ...)` bound. Events use all listed IDs; overrides use only listed IDs visible to that role. No roll from another story or outside the list is intentionally fetched by those child queries.

| Stored roll | owner / GM | player / spectator |
|---|---|---|
| Plain, visible | Receipt, original result, no override head | Same receipt |
| Visible with overrides | Receipt with chain, effective outcome and head | Same receipt |
| Hidden, gm_only | Full receipt | Marker containing only kind/id/createdAt/public events |
| Hidden and overridden, gm_only | Full receipt including override chain/effective outcome | Same marker shape; public override reason remains in public events |
| Hidden, all_members snapshot | Full receipt | Full receipt |

Skipping hidden-only override rows for unprivileged viewers cannot change their result: the projection returns their marker before examining the chain. Privileged roles retain every listed override. Events still pass through the explicit public-event mapping. Existing four-role hidden-overridden tests pin receipt versus marker and public reason (`dice.test.ts:204-217`); the new four-role hidden/visible-overridden/plain fixture compares list output to individual reads (`:219-228`). The five-roll test pins exactly `story_members`, `dice_rolls`, `dice_roll_events`, `dice_roll_overrides` (`:185-192`). Queries stay constant as rolls grow: four with visible rolls, three for a nonempty hidden-only unprivileged list, two for an empty list. The query-count test covers the five-visible-roll case, not every role/empty combination. Output equivalence is supported by projection inspection and these tests; no pre-change implementation was executed.

**2. Read IDs.** `getDiceRoll` parses its `rollId` before creating/querying the client (`dice.ts:98`); `listDiceRolls` parses a supplied `turnId` before its client/query (`:108`). These are the two IDs in F4, not a new requirement to parse story/actor IDs. The test at `dice.test.ts:180-183` really calls `listDiceRolls(S, A, 'bad')`, after the malformed-roll rejection succeeds, then asserts an empty read log. Removing just turn validation would allow a membership/roll read and resolve an empty list, failing the expected rejection. Its placement after the get assertion only limited the builder's original red-run evidence; it does not prevent exercising turnId in the passing current test.

**3. F6/F8 and actor binding.** The normal configured-check RPC assertion includes `p_binding: true` and `p_hidden: false` (`dice.test.ts:136`). The settings action obtains the actor exclusively from `requireUser`; a spoofed form actor is ignored. The tests at `settings-actions.test.ts:335-346` assert exact saved arguments: `none` remains `none` plus `{}`, empty model/config becomes null/null, and empty model with `{}` is rejected without another write. The action implements that mapping at `settings-actions.ts:355-361`.

**4. Types and cast removal.** Read the generated reference at the exact scratchpad path in the handoff. Its quoted, compact layout differs from the checked-in layout. All four generated RPC return objects contain `resolution_model: string` and `resolution_config: NonNullable<Json>`. Checked-in clone/create/publish now contain `resolution_model: string` and `resolution_config: Json` (`database.types.ts:2583`, `:2759`, `:2913`), as explicitly directed by the Manager; save aliases the universe_versions Row, which already has both. The existing file uses Json for other non-null JSON columns as well; this was a targeted repair, not a wholesale exact regeneration. Args retain the required/defaulted fields; save's deliberately nullable universe ID supports its create path. Migrations 020/022 confirm the columns and composite return contract. Both removed `as unknown as UniverseVersionRow` expressions are compile-time assertions only; both calls now pass `data` directly and typecheck passes. Git's current diff includes older universe/private-canon/model work as well as these changes; without an isolated pre-follow-up snapshot I cannot certify that only two lines changed in this particular job. I found no additional behavior attributable to the cast removal.

**5. Hardened tests and SQL.** The non-none plain publish asserts both model and config in outgoing RPC args (`universes.test.ts:339-341`), so dropping either is caught. Invalid settings assert `ResolutionConfigurationError` and no RPC; the no-model guarantee has R1's remaining gap. Column selection is honored for universe-version rows (`:107`), and the exact-version read asserts non-default settings. Latest-reader coverage has A2's limit.

The SQL fixture switches to authenticated and anon for actual create/publish/save calls, sets the owner subject claim before switching, catches only `insufficient_privilege`, and tests anon clone refusal (`dice_universe_config.sql:59-86`). These are actual role changes, not ACL-only assertions. The source latest version receives a private row before cloning; both copied resolution settings and absence of any fork private row are asserted (`:106-114`). Publish includes the 17,000-character oversized config and requires DR422. After comments, the first SQL statement is `begin;`, the sole DO block is inside it, and the final statement is `rollback;`; nothing executable sits outside. Fixture emails still end in `@dice-universe.invalid`. Its header correctly explains that its rollback also ends an outer transaction. The Manager's 7:53 PM successful SQL run and unchanged fixture-table counts are supplied handoff evidence, not a database run performed by this reviewer.

**6. Task wording.** Task 2.6's tick is justified for the targeted type repair authorized by Manager decision 5 and the existing persistence/read/copy work. It should not be described as a full-file regeneration; the done note accurately calls it an entry-by-entry comparison. The new immutable-020 parentheticals on 2.6, 2.8 and 3.5 resolve stale migration instructions without changing feature scope. Part A's test-hardening finding remains separate from that type-completion checkbox.

### Part B: ranked findings

No fix-now findings or owner decisions in the four added tests.

### Part B: answers and acceptance evidence

**7. Real path and exact assertions.** The tests call real `lockTurn` and `generateTurn`. Moderation, context assembly, proposal selection, Gatekeeper evaluation/persistence, narrator prompt assembly and validation execute through their production modules. The existing harness substitutes the database and gateway, and also peripheral dependencies (auth/cache/rate limits, environment/key/usage, retrieval and post-publication beat check). Thus “only model and database boundaries mocked” is not literally the whole harness inventory; importantly, none of the core passes being proved are mocked away.

- **Case 1, `turns.test.ts:2068-2081`:** moderator and Gatekeeper user prompts contain the confirmed content; the saved ruling is for `poll-action` and the expected entity, contains that exact proposal, and has the returned allow-with-limits verdict/reason. Narrator user prompt contains the action and its system prompt contains the ruling reason. Because confirmation writes proposal text equal to content, the prompt substring is identical for both; the persisted proposal assertion independently checks its propagation.
- **Case 2, `:2083-2102`:** run the ordinary action, record every captured structured-call role plus narrator role in order, restore the turn, clear chapters/rulings/proposals/captured calls, change only the submission's source pointer, and run again. Exact role-array equality pins order, count and roles, with explicit moderator/Gatekeeper/narrator presence. A poll-only extra captured gateway call fails this equality. Counters/claim numbering need not reset for the compared roles; saved rulings are cleared so the second run cannot skip Gatekeeper through cache reuse. The builder's temporary fake-extra-call failure is recorded evidence; I did not repeat the mutation because edits are prohibited here.
- **Case 3, `:2104-2120`:** two distinct characters have ordinary and poll-made actions; exactly two Gatekeeper prompts collectively contain both texts, both submission IDs appear in saved rulings, and narrator input contains both. `JSON.stringify(state.modelPrompts)` must exclude the unique poll sentinel. Adding that ID to a Gatekeeper or narrator system/user prompt fails this assertion. The mock does not honor select projection in this harness, so source IDs remain available in raw fake rows; this is conservative for detecting accidental raw-row provenance forwarding. This tests ID exclusion, not every conceivable generic label such as a newly invented “poll action” marker; none exists in the inspected production path.
- **Case 4, `:2122-2140`:** the moderator actually returns block during real locking; committed fake DB completion reopens the turn with moderation_status block. Generation then rejects its transition from open. No Gatekeeper, narrator, validator or chapter occurs. An update attempt reaches the existing immutable-poll guard and rejects; original submissions remain deeply equal and no submission write was recorded. This matches the ordinary blocked-turn test at `:1271-1282`, adding immutability checks. The block occurs at lock time, as designed, rather than after entering generation.

**8. Confirmation fidelity.** The fixture supplies story/turn/creator/entity attribution, `content`, `proposals: { text: content }`, `take_as_fact: false`, and `source_creator_poll_id`. Those match `confirm_creator_poll`'s insert in migration 014, lines 242-244. Confirmation's application wrapper intentionally maps the returned row to the ordinary Submission shape; generation reloads persisted rows instead. The fixture is therefore modeling persisted output correctly, not expecting the wrapper to expose the source pointer. Synthetic submission/poll IDs are not UUIDs and entity rows omit nonessential fields; these read paths do not validate those IDs, and the SQL confirmation contract is covered separately. Both characters use the same controlling user, which is compatible with the brief's requirement for different characters. These tests do not invoke real poll confirmation or database triggers and do not prove database races.

**9. Verification and task 4.2.** The addendum describes the four tests and builder-era failed full-suite runs faithfully; those failures are historical, not this review's result. This review now has a green full run. Section 4's original “no end-to-end test yet” bullet is superseded by the addendum and should be reconciled by the Manager when recording closure. These tests close the named app-generation gap and support ticking 4.2 alongside the existing build/SQL/structural record. Retain its explicit skipped two-session races and deployed/browser/Sentry checks; approval here does not turn those into completed work. Task 4.3 remains a separate walkthrough. I changed no task checkbox or verification record.

## Checks

All commands below ran from `C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web`.

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Focused four-file vitest command | pass, exit 0 | `Test Files 4 passed (4)`; `Tests 227 passed (227)`; start 19:54:53; duration 828ms |
| `npm test -- --configLoader native --pool threads` | pass, exit 0 | `Test Files 145 passed (145)`; `Tests 1877 passed (1877)`; start 19:55:02; duration 4.57s |
| `npm run typecheck` | pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics |
| Generated RPC reference and migrations 020/022 | read | Reference readable; inspected all four requested entries and resolution column/function contracts |
| Universe SQL fixture | read only | Transaction wrapper, role/JWT calls, nonvacuous fork privacy fixture and oversize publish assertion inspected; Manager execution reported in handoff |
| Regression sensitivity | read only | R1/A2 explain surviving regressions; no mutation/source/test edits authorized |

Exact focused command:

```text
npx vitest run src/lib/engine/dice.test.ts src/lib/engine/universes.test.ts src/lib/engine/turns.test.ts "src/app/stories/[storyId]/settings-actions.test.ts" --configLoader native --pool threads
```

## Failed or skipped

No required executable check failed in this run. The earlier model-bakeoff failure did not reproduce, so no rerun was needed. SQL/database commands, builds, dev server, network/model calls, browser work and mutation trials were skipped as instructed. No environment-secret files were read. The existing working tree contains extensive concurrent and preceding changes; this review does not certify an isolated historical patch beyond the scoped evidence above. No graph existed; generating one would exceed the handoff's write scope. STATUS and the template's append-only history log were not edited because the handoff permits writing only this review note.

## Questions for the owner

None required. The Manager can schedule A2's optional latest-reader coverage; no owner gate is cleared by this review.

## Next

Manager sends R1 back as a small test-only correction, then requests re-review of Part A. Part B can be closed using this passing check record, with skipped checks retained and the stale verification gap reconciled. No promotion, deployment, commit or database cleanup is authorized here.

## Re-review 1

**By:** Codex, Reviewer  **Date:** 2026-11-22. Scope: Part A, Round 3 test corrections only. Part B remains accepted and was not re-reviewed.

**R1: CLOSED.** `apps/web/src/lib/engine/universes.test.ts:360-373` now parameterizes create and publish. Each operation tests both an unknown model and an invalid single_die configuration, with public `canonBible` and `privateCanonBible` supplied at line 366. Both calls receive the existing non-null test usage recorder at line 369. The publish fixture is created before the call/RPC spies are cleared. Each invalid attempt must throw `ResolutionConfigurationError`, leave the RPC log empty, and make no `callStructured` call. The public and private compression paths therefore have actual input: delaying validation until after either compression would invoke the model spy and fail the no-call assertion. This closes the original root cause, absent canon making that assertion vacuous. The builder reports a temporary after-both-compressions mutation failing both operation cases with four model calls; I verified the current fixture and assertions by reading, without repeating a source mutation.

**A2: CLOSED.** `apps/web/src/lib/engine/universes.test.ts:308-320` publishes version 2 with `single_die` and an explicit config containing sides and a strength check. The latest-version read must return version 2, that model, and the supplied config fields. Because the mock honors selected columns, omitting the model column yields the default `none` and omitting the config yields `{}`; either fails the new assertions. The builder also records the removed-columns mutation failing with expected single_die / received none. Both fields now have meaningful non-default read assertions.

**New findings:** None.

**Change scope and production restoration:** Read the Round 3 done-note section and inspected the two revised test blocks against the versions read in the original review. The substantive test changes are the latest-reader input/assertions and replacement of the invalid-settings case with the create/publish matrix above. No production correction is needed. `universes.ts` retains the implementation reviewed earlier, including validation before compression, both selected resolution columns, and direct typed return mapping. Its independently computed current SHA-256 is `96100e85b6372dd455e69fe4c785f253999978aa0e30828eb1df7cea40225bb2`, matching the builder's recorded original/restored bytes. This supports successful restoration after its temporary mutations. No unexpected change was found in the scoped evidence. There is no isolated Round 3 branch/snapshot or complete before/after manifest in this shared working tree, so I cannot independently prove repository-wide attribution of every concurrent change to this job; the builder's tests-only account is consistent with the inspected changes and production hash. Existing git differences include preceding and concurrent jobs and are not all Round 3 changes.

All requested checks ran from `apps/web`:

| Command | Result | Real output |
|---|---|---|
| `npx vitest run src/lib/engine/universes.test.ts --configLoader native --pool threads` | pass, exit 0 | `Test Files 1 passed (1)`; `Tests 27 passed (27)`; start 20:00:49; duration 1.05s |
| `npm test -- --configLoader native --pool threads` | pass, exit 0 | `Test Files 152 passed (152)`; `Tests 1910 passed (1910)`; start 20:00:49; duration 5.25s |
| `npm run typecheck` | pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics |
| Production file SHA-256 | match | Computed with `Get-FileHash`; equals the Round 3 recorded pre-mutation/restored hash above |

No required check failed; no export/account-export failure occurred. SQL, builds, browser work, network/model calls and reviewer mutation trials were not run. This reviewer only appended this section to the existing review note. No source, test, spec, status or history file was edited, and no owner gate was cleared. No owner questions remain. Manager can close Part A; this section supersedes its earlier CHANGES NEEDED verdict and R1/A2 follow-up requests.

Part A: APPROVE
