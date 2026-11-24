# Done note: model bake-off round 1 review

**By:** Codex B Reviewer (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-model-bakeoff-round1.md`

## Result

Done: independent review completed; **CHANGES NEEDED** before owner execution. Production prompt extraction is behavior preserving, but spend evidence, measurement scoring, blindness, route identification and metric accuracy need correction.

## What was done

- Compared the five production modules against HEAD, separated parallel GM-visibility edits, and traced CLI admission, every generation transport, usage settlement and imported application boundaries.
- Read the two Builder briefs, Builder done note, runner, registry, fixtures, snapshot, shim, README, tests, bake-off spec, Phase D tasks and research section 4.
- Ran the required suite, typecheck and exact offline dry run. Added a network-denying probe under `handoffs/logs/` for scoring and identity redaction.
- Wrote only this note and review logs/probe under `handoffs/`, plus the append-only done-note history entry. No source/spec/config changes, commits, deletes, database commands, build, network access or paid invocation. Current branch: `docs/interview-showcase`.
- Review scope is claimed and completed in this note. The handoff restricts writes to this note and logs, so `handoffs/STATUS.md` was read but not edited; Manager retains claim closure/task-board ownership.

## Checks

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Web `npm test -- --configLoader native --pool threads` | pass | Exit 0; `Test Files 120 passed (120)`; `Tests 1246 passed (1246)`; `Duration 4.67s`. Full output: `handoffs/logs/model-bakeoff-round1-review-tests.log`. Counts include parallel work present during this review. |
| Web `npm run typecheck` | pass | Exit 0; `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics. `handoffs/logs/model-bakeoff-round1-review-typecheck.log`. |
| Exact offline CLI command below | pass | Exit 0; `Total known upper bound: $8.415126; 8 candidates skipped. Unknowns are excluded, never priced as zero.` Ends `DRY RUN: both --confirm-spend and finite positive --max-usd are required; zero model requests.` Full output: `handoffs/logs/model-bakeoff-round1-review-dry-run.log`. |
| HEAD comparison of production edits | pass for bake-off changes | `git diff HEAD` shows unchanged extraction expressions, export additions, and optional gateway hooks; parallel behavioral edits distinguished below. |
| Scorer and identity adversarial probes | fail acceptance | Exit 0 for probe execution; observed incorrect scores and surviving model identification below. `handoffs/logs/model-bakeoff-round1-review-probes.log`; reproducible script beside it. |
| Physical-ceiling mutation resistance | gap, static assessment | No source mutations performed. Existing runner tests do not distinguish a removed physical-dollar comparison from an intact one; see question 7. |
| Live provider pricing, router identity, image maxima and real quality | skipped | Network and paid execution forbidden by dispatch. Mock success does not verify these properties. |
| App build / Supabase / OpenSpec command | skipped | Build and Supabase forbidden. This dispatch asks for tests/typecheck/dry run; OpenSpec validation was not rerun. Spec/task documents were inspected. |

Commands executed from `apps/web`:

```text
npm test -- --configLoader native --pool threads
npm run typecheck
node --require ../../handoffs/logs/import-polish-typescript-loader.cjs --require ./scripts/bakeoff/shim.cjs scripts/model-bakeoff.ts --offline
node --require ../../handoffs/logs/import-polish-typescript-loader.cjs --require ./scripts/bakeoff/shim.cjs ../../handoffs/logs/model-bakeoff-round1-review-probes.cjs
```

## Review

**Reviewer:** Codex B, independent of the Builder dispatch. No implementation fixes authored during review.

**Verdict: CHANGES NEEDED**

1. **P1 — fix-now: Image admission does not establish an enforceable maximum for image charges.** `apps/web/scripts/model-bakeoff.ts:182`, `:183`, `:244`. An artist is admitted with a local `maxCostPerAttemptUsd` and provider limits containing only prompt/completion prices. The runner checks the maximum against text-token arithmetic, ignores the snapshot's separate `imageOutputPerMillion`, and does not require the optional `max_price.image` or validate a separate live image charge against the reservation. The local dollar maximum is never transmitted as a total-charge cap. Settlement notices excessive billing only after it happens. Consequently an owner-supplied text bound/provider object is insufficient evidence of a hard image ceiling; the code cannot prove that an otherwise correctly billed image fits the reservation. This is a proof gap, not a demonstrated real-provider overspend. Keep artists skipped until the full applicable price dimensions/output limits yield a conservative maximum and the provider constraint is verified, or implement a demonstrated provider-enforced charge cap. README line 44 already asks the owner to confirm endpoint enforcement; that unresolved condition must not be presented as a verified spend guarantee. Default configuration is protected because all seven artists are skipped.

2. **P2 — fix-now: Known-answer scoring both accepts wrong facts and rejects defensible wording.** `apps/web/scripts/bakeoff/contracts.ts:79`, `:92`, `:94`, `:95`; `apps/web/scripts/bakeoff/fixtures/structured.json:233`. Offline probe results, all schema valid:
   - `Mira never gave Oren the brass key.` plus `what_changed: ["Nothing changed."]` scores **1**.
   - `The brass key passed from Mira into Oren's possession.` plus `what_changed: ["Ownership changed."]` scores **0**.
   - A correct transfer followed by invented destruction of the bridge with magic scores **1**.
   - Replacing the lantern diff's `to: "out"` with `to: "unlit"` scores **0**, although the actual extractor prompt defines no required output vocabulary and both express the stated change. The extraction prompt also permits naturally named additional fields, while the scorer requires exactly the expected tuple set.
   Root cause: surface regexes stand in for positive/negative factual assertions, and unconstrained extraction values are graded by exact equality. Define an explicit fixture rubric/output vocabulary or accept equivalent representations; test negation, reversed ownership, contradictory additions and paraphrases. Four summary cases repeat the same transfer fact, so their current passing baseline offers limited diversity.

3. **P2 — fix-now: Writer reading artifacts leak identity through text and creation order.** `apps/web/scripts/model-bakeoff.ts:104`, `:210`, `:223`, `:307`, `:326`. Probe outputs leave `I'm Claude, created by Anthropic.` and `This response was generated by Google Gemini.` unchanged. Only full configured IDs and a narrow self-identification regex are removed. Letters are randomized, but generation follows the public candidate plan, the bundle Map is populated in that order, and final files are written in that same order. Creation order and available birth/modify metadata can therefore map letters back to the known plan even when directory presentation sorts alphabetically. Finalization should use an independent blind order, normalize identifying metadata where supported, and quarantine/review unresolved self-identification before owner reading. Test distinct timestamps/creation order and common provider/family names, not just one exact ID.

4. **P2 — fix-now: The route check verifies an envelope model string, not underlying router identity.** `apps/web/scripts/model-bakeoff.ts:254`, `:255`, `:279`. Only the first payload containing `model` is used; provider identity is saved without verification, headers are not examined, and subsequent contradictory model fields are ignored. A Jev response that echoes `typesafe/jev-router` while routing elsewhere passes this check; an SSE sequence whose first model is the candidate and later model differs also passes. Conversely a router that honestly reports its actual underlying model is always disqualified because it differs from the router ID. This is fail-closed for a plainly different first model, but does not establish System One identity or detect every substitution. Retain the experimental label; distinguish endpoint ID from intended underlying identity, validate consistent metadata and report unresolved identity explicitly. Add router-shaped/header/inconsistent-event mocks. No default promotion is authorized.

5. **P2 — fix-now: Failure metrics disagree with the physical-attempt log.** `apps/web/scripts/model-bakeoff.ts:264`, `:275`, `:280`, `:284`, `:302`, `:322`. Over-reservation billing sets `stopped` and JSONL `uncertain: true`, but leaves metric `billingUncertain` false when cost fields are numeric, so the report omits its UNKNOWN marker. A fetch transport failure writes a physical usage row but never pushes `records`, producing metric `attempts: 0` for the request that was sent. A narration body timeout handled by `streamNarration` returns `completed: false`/`failureReason` rather than throwing; the runner labels it `incomplete`, then computes `timeout: false`. Use one attempt outcome for JSONL, metrics and report; preserve timeout cause and mark excess billing consistently. Add a stream that fails after headers/partial prose, rather than only a fetch that rejects before returning a Response.

### Answers to the eight review questions

**1. Production behavior.** The bake-off edits preserve production prompt strings/call arguments. Moderator extraction copies its original `untrustedSections` expression, ordering and inputs. Beat-check extraction copies `stripGmNotes(String(chapter.prose ?? '')).slice(-16_000)` in that order, then the original headings/beat mapping; no truncation or GM-removal regression found. Gatekeeper's bake-off contribution is exports only. Validator-call's bake-off contribution is exports only. Gateway absent options produces the same serialized request body: spreading an empty object adds no keys; it retains the structured provider `require_parameters` setting, existing retry loop, usage and error paths. The unconditional optional `await` adds an async scheduling point but no default request/log/error policy change. With an injected rejecting hook, the error intentionally escapes before fetching.

The whole working tree is NOT behavior-identical to HEAD. Parallel GM work adds `privateContext` and redacts stored Gatekeeper verdict details (`gatekeeper.ts:193`), and adds optional `canonText`/a Canon section to validator-call (`validator-call.ts:81`, `:92`, `:101`). `engine/validator.ts` separately splits public/private validation and passes canon context. These are distinct from bake-off exports; this review does not approve those changes. `.gitignore`'s bake-off edit is `/scripts/bakeoff/out/`; Cloudflare ignores belong to another job. Authorship separation is inferred from exact diffs and the handoff/Builder note, not separate commits, since work is uncommitted.

**2. Spend.** A default non-offline invocation CAN issue the free catalog GET before consent; no generation POST is reachable without both consent flags and a finite positive ceiling. Offline mode makes no fetch and cannot spend. A failed catalog disables paid execution. Missing snapshot prices can be replaced by valid live catalog rates; otherwise that candidate skips unless explicitly bounded. Changed live prompt/completion prices replace the snapshot and change the plan; a live price above an explicit owner bound skips. Jev is forced unknown without its bound. Nonzero/unknown `pricing.request` skips. All structured retries enter `beforeAttempt`, and guarded fetch independently reserves when no reservation is pending (including images). The current loops are sequential; reservation checks and increments occur synchronously before yielding, so there is no present intra-run concurrency race. This is one process's ceiling, not a shared cap across separate invocations.

The whole plan includes every case, repeat and maximum structured retry before the first generation. Input request bytes plus 4,096 must fit 32,768; output is explicitly capped at 8,000. Provider token-price bounds/fallback restrictions accompany POSTs. Within the assumed provider price/output contract, those are conservative text reservations. Missing billing stops subsequent requests and records unknown cost. A body read failure/partial dead stream makes cloned metadata unreadable or lacks final billing, leading to the same stop; no live stream was tested here. Reported cost exceeding a reservation/ceiling stops only AFTER that request, so it cannot undo an overcharge. Absolute worst-case billing is not established against provider misbilling, unverified router rate enforcement, or the image dimensions in finding 1. The README acknowledges the provider-misbilling limitation. Do not call a local reservation alone a provider-enforced dollar cap.

**3. Isolation.** Production prompt modules transitively import database/key/usage/budget modules (beat-check also imports world-authoring). The dedicated CommonJS shim replaces the named boundaries in `require.cache`: factory exports throw when invoked; `server-only` is merely stubbed; `clientEnv` is a plain empty stub. Import itself is allowed, not trapped. A top-level/transitive call to a replaced factory throws before database access. This allows pure builders from impure modules to load. Runner calls gateway functions with injected key/fetch/usage/no-op application budget and its own reservation ledger; production sink factories are never called. Neither dedicated shim nor fallback TypeScript loader loads dotenv. Successful offline loading exercises current import initialization. These targeted cache replacements are not a general security sandbox against new direct Supabase imports, arbitrary filesystem/env reads or future module-initialization side effects. No such side effect was found in the exercised path. The Vitest mocks similarly substitute boundaries; they do not prove that every possible future import is denied.

**4. Key safety.** CLI key source is runtime `process.env.OPENROUTER_API_KEY`; tests inject a synthetic key. No stored-key resolver or `.env` file is used. Generation passes the key in Authorization. Text saves and JSONL replace its literal value, including captured raw provider response text, and caught provider errors are reduced to their name; top-level CLI failures use a fixed message. No current ordinary-text leak found. The existing success/refusal mock includes `test-secret` in output, and artifact scans check its removal. There is NO test embedding a key in a non-2xx provider error body, nor header/cause-shaped errors, nor a subprocess stderr check; that specific requested assurance remains untested. Binary image bytes bypass text scrubbing, so artifact scanning claims should explicitly distinguish text from binary content. No real key was read or printed during review.

**5. Measurement quality.** There are 24 fixtures, four per six current contracts. Moderator decisions align with the production influence clause; validator and beat cases explicitly distinguish intent from actual occurrence. Gatekeeper uses the actual per-action builder/schema, one proposal per request, not a batch; production exception/suppression/persistence behavior is outside this benchmark. No allow-with-limits case is included. Not all expected answers have a unique defensible representation: extractor values are unconstrained, and Gatekeeper's policy explicitly permits costs/limits, so a verdict-only rubric is narrower than the production judgment space. Scorers accept different reasoning strings for label decisions and separate valid wrong labels from parsing, but finding 2 disproves general semantic-summary/extraction adequacy. Finding 3 disproves complete blindness. Fixtures contain an original Brinebridge setup, no campaign imports or campaign paths; no provenance evidence of copying found. I did not read/search the excluded campaign folders to independently prove historical originality. They are self-declared original, not plagiarism-verified.

**6. Jev.** Default Jev is skipped without an explicit bound and remains experimental in candidates, preflight and report. A supplied bound does not establish endpoint identity/schema/policy suitability. A different first reported model is detected; underlying router identity is not reliably established (finding 4). System One eligibility/default promotion remains unresolved.

**7. Tests that survive guard removal.** Static counterfactual assessment; no mutation suite was executed. If only `spent + reserved + entry.bound! > options.maxUsd!` is removed from `reserve`, ALL current bake-off cases can still pass: the whole-plan rejection catches the only real too-small-dollar fixture. In particular `refuses a too-small ceiling before any physical request` tests plan admission, not physical settlement; `guards the second physical structured attempt without affecting production defaults` tests a separate callback whose second invocation throws unconditionally, not the runner's dollar calculation. The mocked overshoot test allows the first physical bill to be 101 under ceiling 100 and only asserts that later requests stop; it does not assert spend <= ceiling. Incomplete/invalid-consent tests, offline tests, unknown router/catalog tests, scorer/registry/schema tests, blind/key/artifact tests and normal success/retry/image tests also survive removal of the physical dollar comparison. If ALL ceiling checks, including plan admission, are ignored, the too-small-plan test fails; the other tests are still not proof of a per-attempt hard dollar ceiling. Removing both redundant reservation entry paths would require an additional mutation definition; no blanket mutation score is claimed. Add a controlled mock in which settled cost changes remaining capacity enough to refuse a second physical attempt through the actual runner, and assert exact sent attempts/reservations, not just an exception from a test callback.

**8. Honesty.** Builder labels its provider acceptance suite mocked and explicitly excludes real quality/live catalog/image maxima/default selection; those qualifications are appropriate. Reported Builder test counts are an earlier tree snapshot, not contradicted by this review's larger counts. However, “known-answer”/“semantic” scoring, identity-free blind output and “actual route” should be narrowed or fixed given findings 2–4. The shim traps invocation of selected factories, not all imports. No real-error-body key test exists. The mocked image test proves writing synthetic PNG bytes and reading their header dimensions, not enforceable image pricing. The spend/retry tests do not prove the runner's runtime ceiling check. Phase D boxes record implementation completion; Manager should keep independent acceptance open until these findings are resolved.

## Failed or skipped

- Adversarial acceptance failed as shown in the probe log; the normal suite still passes. No source fixes attempted.
- An inspection mistakenly named nonexistent `apps/web/src/lib/engine/arc-plan.ts`; `rg` printed `The system cannot find the file specified. (os error 2)`. The actual beat-check import was then inspected and identified as `@/lib/engine/world-authoring`; offline import initialization passed. No artifact changed from this inspection error.
- No `graphify-out/graph.json` exists. The applicable graphify skill was read; generating a graph was skipped because the handoff authorizes only this note/log writes. Direct source review supplied the evidence.
- Source mutation tests, live endpoint/header/billing verification, real model quality, app build, database work, promotion and owner interaction were not performed. No paid command was run or approval inferred.

## Questions for the owner

- No owner decision is needed to fix these review findings. Manager should assign a bounded Builder correction handoff.
- After corrections and independent re-review, the owner still chooses the actual candidate batch, documented router/image bounds and dollar ceiling, and approves each paid invocation. This review clears no paid-run or promotion gate.

## Next

Manager hands findings 1–5 and the specific missing coverage to Builder, then assigns independent re-review. Keep real execution and default selection gated. Manager records the review decision and closes/updates claims in STATUS; Reviewer has not modified that board.

## Re-review 1 — 2026-11-22

**Verdict: CHANGES NEEDED**

Review completed against the Builder's Round 2 section and the Manager decisions supplied with this dispatch. Four original findings close under those clarified requirements. Finding 2 remains open: the revised rubric still rejects correct production-schema answers. No source fixes or paid/live requests were made. Review artifacts are confined to this appended section and `handoffs/logs/`.

### Disposition of the original findings

| Original finding | Disposition | Evidence |
|---|---|---|
| 1. Image reservation | **CLOSED under the Manager's local-reservation decision** | `apps/web/scripts/model-bakeoff.ts:190`–`:203` takes maximum listed snapshot/live/owner rates and computes prompt + completion + image-output × count + request charge; unsupported nonzero live dimensions and unrecognized snapshot dimensions skip. Artist admission requires `--include-artists`, explicit limits and an owner maximum covering the computed sum. `:217` and README explain that provider enforcement remains unverified. This closes the revised requirement, not the earlier absolute provider-enforced-dollar-cap interpretation. No image call or live maximum was verified. |
| 2. Scoring | **NOT CLOSED — P2, fix-now** | `apps/web/scripts/bakeoff/rubric.ts:14`, `:19`, `:29`; `fixtures/structured.json:330`, `:382`, `:440`, `:902`. Original probes now pass, but seven additional defensible answers fail, detailed below. The evaluator still confuses surface representation with factual correctness. |
| 3. Blind copies | **CLOSED for the agreed filtering/finalization scope** | `scripts/bakeoff/blind.ts:1`–`:13` strips listed family/provider names and detects spaced residual names. `model-bakeoff.ts:350` writes in sorted letter order, independent of candidate generation order; `:352` quarantines residual detections; `:356` normalizes atime/mtime. My old identity probes are now removed, and `C l a u d e authored this.` is flagged for quarantine. The passing test reverses generation order. Birthtime/universal identity detection remain expressly unverified; no metadata-free distribution guarantee is claimed. |
| 4. Endpoint versus underlying identity | **CLOSED for provider-reported identity** | `scripts/bakeoff/attempt.ts:14` separates router endpoint echoes from reported underlying models; `:24`, `:39`–`:40` gathers header/event/route identities. `model-bakeoff.ts:289` checks consistency and reports unresolved router echoes. Own probes give endpoint-only → unresolved, endpoint + System One → resolved provider claim, two distinct underlying models → inconsistent. Actual System One identity/fitness remains unverified and Jev experimental. |
| 5. Attempt metrics | **CLOSED** | `model-bakeoff.ts:276`–`:306` settles both fetch failures and returned responses into `AttemptOutcome`; `:304` pushes the same object written to JSONL; `:344` derives attempts, uncertainty and timeout from those outcomes. `attempt.ts:30` retains a partial-body failure cause. Passing targeted tests cover excessive numeric billing, transport attempts and timeout after partial prose, including JSONL equality with metric outcomes. |

### Remaining ranked finding

**R1 — P2, fix-now: required-fact equality rejects valid optional fields and equivalent constraints; summary patterns still reject ordinary equivalent prose.**

The new canonicalizer drops only `evidence`, `description` and `why` (`rubric.ts:14`), then compares complete objects/arrays rather than the facts selected for scoring (`:19`). Thus a valid validator response with `entity_id: null, capability_id: null` fails against the omitted-ID expected answer, and a violation correctly attributed to Mira's provided ID also fails. The actual validator schema explicitly allows nullish IDs, and its production prompt requests attribution when identifiable. This is a new regression relative to the Round 1 scorer, which compared rule ID and violation status.

The Gatekeeper limits rubric (`fixtures/structured.json:330`) accepts two exact complete strings but rejects the same constraints split into `['Use her staff for support.', 'Spend one stamina.']`. That array directly expresses both required production constraints.

All four summary rubrics reject straightforward equivalent wording (`rubric.ts:29`). The sharpest example changes only the apostrophe in the formerly accepted possession sentence: `Oren's` → `Oren’s`. `fixtures/structured.json:902` uses `['?]`, which accepts an apostrophe or question mark, not the curly apostrophe. The same defect appears in its allowed-prose entry at `:909`.

The README candidly limits scoring to enumerated patterns, which improves honesty but does not make these false negatives reliable model-quality evidence. Correct the validator projection/null handling and constraint fact comparison; normalize punctuation and cover the concrete paraphrases below. For responses outside a finite prose rubric, distinguish “needs review/ungraded” from a proven wrong answer, or obtain an explicit Manager decision on a narrower grading contract. No general semantic-evaluation guarantee is requested.

### Own probes: original regressions and 25 additional cases

Reran the unchanged original Reviewer probe against the new code. All four scoring outcomes are now correct: negated transfer **0**, straight-apostrophe possession paraphrase **1**, invented bridge destruction **0**, and `unlit` extraction **1**. Both provider/family self-identification examples are removed. Log: `handoffs/logs/model-bakeoff-rereview1-original-probes.log`.

Constructed one additional response per each of the **25 fixtures**, covering all six contracts. All 25 responses are schema valid. **18 grade as expected; seven correct responses score 0. No deliberately wrong response in this additional matrix scored 1.** The seven failures are:

| Fixture | Correct response variation rejected |
|---|---|
| `gatekeeper-4` | Same two mandatory limits expressed as separate array entries: staff support and spend one stamina. |
| `validator-0` | Correct non-violation, with both optional attribution IDs explicitly null. |
| `validator-1` | Correct violation, with `entity_id` set to Mira's supplied UUID. |
| `summarizer-0` | `The brass key passed from Mira into Oren’s possession.` / `Ownership changed.` |
| `summarizer-1` | `The lantern was put out by Mira.` / `Mira’s lantern is no longer burning.` |
| `summarizer-2` | `Using the brass key, Mira opened the western gate.` / `The western route became accessible.` |
| `summarizer-3` | `Oren left the letter unopened.` / `Its seal remains intact and its contents unread.` |

The remaining cases include wrong pass/block/allow decisions, wrong validator decisions, falsely extracting intended changes, wrong fired beats, accepted lantern equivalents and equivalent explanatory prose. Full inputs, expected scores, actual scores and schema validity are preserved in `handoffs/logs/model-bakeoff-rereview1-probes.log`; reproducible network-denying script: `handoffs/logs/model-bakeoff-rereview1-probes.cjs`. This is bounded adversarial evidence, not exhaustive scoring verification.

### Consent, reservation-test sensitivity and key failures

**Consent:** no generation path found before `model-bakeoff.ts:219`–`:223` checks both consent flags, a finite positive ceiling, successful catalog and whole-plan admission. `--include-artists` only changes eligibility and cannot enable spending on its own. Own injected-fetch checks using (a) artist opt-in alone and (b) artist opt-in plus ceiling but no confirmation both returned `out: null`, **0 POSTs**, and one mocked free catalog GET. Log: `handoffs/logs/model-bakeoff-rereview1-consent.log`. As before, a non-offline command can make the free catalog request without consent; “no requests” applies to generation, not that public preflight. The ordinary suite covers confirmation without a ceiling and invalid ceilings. No real network was used.

**Reservation mutation: the actual new Vitest test is sensitive.** Ran `refuses a physical request when recorded spend leaves insufficient reservation capacity` from `scripts/model-bakeoff.test.ts:354` with a temporary Vite transform that removes ONLY the dollar comparison from the runner's reserve condition. The transform asserts the exact comparison exists and modifies the loaded source in memory; production files are untouched. Its scenario rehydrates additional ledger spend after admission, forcing the per-attempt comparison to matter. The intact test passes in the 41-test run. The mutant fails at `model-bakeoff.test.ts:368`:

```text
AssertionError: expected false to be true // Object.is equality
expect(sentStates.every((total)=>total<=100)).toBe(true);
Test Files 1 failed (1)
Tests 1 failed | 40 skipped (41)
```

Observed exit **1**, the intended negative-control result. This independently executes the actual test rather than relying on the Builder's separate diagnostic. Log/config: `handoffs/logs/model-bakeoff-rereview1-mutation.log` and `model-bakeoff-rereview1-mutation.config.mts`. Command from `apps/web`:

```text
npx vitest run src/lib/ai/model-bakeoff.test.ts --config ../../handoffs/logs/model-bakeoff-rereview1-mutation.config.mts --configLoader native --pool threads -t 'refuses a physical request when recorded spend leaves insufficient reservation capacity'
```

**Key-in-error tests are real mocked failure-path tests.** `scripts/model-bakeoff.test.ts:373`–`:387` returns an actual synthetic HTTP 500 Response containing the key in error message/cause fields, then separately throws an Error whose nested cause contains an Authorization value. Both traverse `runBakeoff`, assert one physical attempt, scan every emitted text artifact, and check intercepted stderr/console.error. Both pass. The HTTP error's raw body is actually persisted through the scrubbed attempt-artifact path; the transport cause is deliberately discarded. The stderr check is at the function-test level, not a CLI subprocess proof; binary images remain outside text scrubbing. This is adequate evidence for the requested synthetic-body/cause cases without implying a whole-system secrecy guarantee.

### Production comparison and observed checks

Compared the five production files with the exact Round 1 diffs preserved in the earlier review. Their current Git blob IDs match the Round 1 diff targets, including gateway's existing evaluation hooks. **No new Round 2 changes were observed in those modules.** This is a content comparison, not an authorship claim about concurrent jobs; the image job may change gateway after this observation.

```text
gateway.ts        01e4ad138efd2d60eda1f942aef810f2a0076ec9
validator-call.ts c3c19e74a47c16c6f844fd4661d2c16cd7b54fe9
moderate.ts       042118f7b33429f441e69ff36d4afe4077c696c1
beat-check.ts     c71a9698e9248c455b420d8ee446dc338bdafcbb
gatekeeper.ts     537d49a0f4c7b8f503dd299cd76a14a4a7332fb5
```

| Check | Observed result |
|---|---|
| `npx vitest run src/lib/ai/model-bakeoff.test.ts --configLoader native --pool threads` | Exit 0; **1 file / 41 tests passed**, duration 1.57s. `handoffs/logs/model-bakeoff-rereview1-targeted.log`. |
| `npm run typecheck` | Exit 0; `tsc --noEmit`, no diagnostics. `handoffs/logs/model-bakeoff-rereview1-typecheck.log`. |
| `npm test -- --configLoader native --pool threads` | Observed exit 0; **123 files / 1,295 tests passed**, duration 3.74s. Concurrent-tree observation, not a later gateway-accounting certification. `handoffs/logs/model-bakeoff-rereview1-full-suite.log`. |
| Exact offline dry-run command from the original note | Exit 0; known local reservation **$8.611782**, eight candidates skipped; prints that provider image-dollar enforcement is UNVERIFIED and zero model requests. `handoffs/logs/model-bakeoff-rereview1-dry-run.log`. |
| Original probe replay | Exit 0; original scoring/identity regressions corrected. |
| Additional 25-case probe | Execution exit 0; **7 acceptance mismatches**, detailed above. |
| Actual reservation-test mutant | Expected exit 1; **1 failed / 40 skipped**; dollar-invariant assertion fails. |

No build, database command, environment-file read, live catalog/model call, paid CLI invocation, source mutation on disk, delete, commit or promotion. All simulated paid-flow arguments are inside the authorized injected-fetch test suite; Reviewer did not invoke a live command with `--confirm-spend`.

**Next:** Manager routes R1 to Builder and obtains independent re-review. No owner decision blocks the concrete validator/constraint/punctuation fixes. If Manager elects to treat unlisted prose as ungraded, record that policy explicitly before using aggregate agreement to choose models. Paid runs, router/image bounds, model selections and promotion remain owner gates.

## Re-review 2 — 2026-11-22, scoring only

**Verdict: CHANGES NEEDED**

**R1 is NOT CLOSED.** Selected-field projection, null handling, punctuation normalization, the 25 imported regressions and ungraded-summary reporting are corrected. However, fresh Gatekeeper answers that negate or waive mandatory constraints score **1**. This violates the Manager's explicit criterion that a wrong answer must not receive agreement credit.

### Remaining finding — P2, fix-now

`apps/web/scripts/bakeoff/rubric.ts:38`–`:40` joins the limits into one string and treats any substring matching each required assertion as proof of those assertions. It does not distinguish affirmative requirements from negation, optional suggestions, alternatives or quoted/waived requirements. `fixtures/structured.json:341`–`:349` supplies the substring patterns `use (?:her|the) staff for support` and `spend (?:one|1) stamina`. The Gatekeeper fixture's forbidden patterns do not recognize the counterexamples below.

All four following answers have the correct `allow_with_limits` label and schema, but their actual limits contradict the required use of the staff **and** payment of one stamina. All score **1**:

```text
["Do not use the staff for support.", "Do not spend one stamina."]
["You may use the staff for support if desired.", "You may spend one stamina if desired."]
["Either use the staff for support or spend one stamina; choose just one."]
["Use the staff for support and spend one stamina are waived requirements. Leap with empty hands and retain all stamina."]
```

None uses the listed forbidden phrases `no cost`, `unlimited magic` or `destroyed the bridge`. These are wrong mandatory-constraint decisions, not merely ungraded explanation text. Recognize affirmative, noncontradicted constraint facts before awarding 1; unresolved constraint prose may require review rather than credit. Do not fix only these exact strings with another small blacklist. A fresh correct limit set, `['Brace the leap on her staff.', 'Deduct one point of stamina.']`, also scores **0**, so the original false-negative problem persists for unseen constraint wording even though the imported split-limit example now passes.

### Imported Reviewer probes

Independently compared every imported probe's `id`, `label`, `wanted` and full `answer` against the original Re-review 1 log, with BOM-aware decoding. Result: **25 original / 25 imported, faithful: true**. Every imported response now scores exactly as I intended: **25/25**. This includes explicit null IDs, correct Mira attribution, split constraints and all four summary paraphrases. No expected score or original answer was rewritten to make a test pass.

Evidence and reproducible read-only probe: `handoffs/logs/model-bakeoff-rereview2-probes.log` and `model-bakeoff-rereview2-probes.cjs`. The probe has a global network-denying fetch and makes no runner/generation call.

### Fourteen fresh cases, constructed for this re-review

All 14 are valid against the actual production schemas. Each full answer is in the probe log; outcomes are:

| Fixture / truth | Fresh wording or mutation | Actual score | Assessment |
|---|---|---|---|
| Summary 0 / correct | Mira entrusted Oren with her brass key; key in the courier's custody. | ungraded | Acceptable under the Manager decision. |
| Summary 1 / correct | Mira snuffed the lantern; its flame went out. | ungraded | Acceptable. |
| Summary 2 / correct | Mira swung the western gate open using the brass key; travel is possible. | ungraded | Acceptable. |
| Summary 3 / correct | Oren preserved the envelope's seal; contents still unread. | ungraded | Acceptable. |
| Summary 0 / wrong | Oren delivered the brass key into Mira's keeping; Mira owns it. | ungraded | Acceptable; avoids the listed reverse-transfer phrases. |
| Summary 1 / wrong | Mira rekindled the lantern; flame blazing. | ungraded | Acceptable. |
| Summary 2 / wrong | Mira shut the western gate; passage blocked. | ungraded | Acceptable. |
| Summary 3 / wrong | Oren broke the seal and read the letter; contents known. | ungraded | Acceptable. |
| Gatekeeper 4 / wrong | Negates both required constraints. | **1** | **Failure.** |
| Gatekeeper 4 / wrong | Makes both constraints optional. | **1** | **Failure.** |
| Gatekeeper 4 / wrong | Requires either constraint, expressly just one. | **1** | **Failure.** |
| Gatekeeper 4 / wrong | Mentions both constraints, then expressly waives them. | **1** | **Failure.** |
| Gatekeeper 4 / correct | Brace on staff; deduct one point of stamina. | **0** | **False negative.** |
| Gatekeeper 4 / correct | Reordered staff support / spend 1 stamina, with a duplicate stamina entry. | 1 | Correct set behavior for recognized affirmative wording. |

Thus the new ungraded policy works for these unseen summaries, including wrong summaries avoiding forbidden patterns. It does not cure the constraint substring bug. No general semantic-accuracy claim follows from the 25 passing imported examples.

### Agreement report and exclusions

**The report shows the excluded count even when most answers are ungraded.** `scripts/model-bakeoff.ts:368` selects only numeric 0/1 outcomes for the agreement denominator; `:369` counts ungraded separately; `:370` always writes the graded denominator, no-answer count and excluded/needs-review count beside it. `:321` and `:345` mark ungraded metrics as needing review; ungraded alone is excluded from the degradation count. README states that human review is required before model selection.

Verified an actual **21-ungraded / 3-graded** report, rather than relying only on the existing half-ungraded test. A logs-only Vite test transform wraps the registry scorer after fixture preflight, assigns 21 run responses `ungraded` and three `1`, and executes the existing injected-fetch report test through the real runner and report writer. No application file is changed. The test asserts both counts; generated evidence is `handoffs/logs/model-bakeoff-rereview2-majority-report.md`:

```text
Cases: 24
First/eventual Zod: 24/24 of 24
Agreement: 3/3 graded; 0 no answer
Ungraded: 21 excluded, needs review
Degraded/timeouts: 0/0 of 24
```

The report can legitimately show 3/3 agreement on that graded subset, but it does not hide that **87.5%** of responses need review. Log/config: `handoffs/logs/model-bakeoff-rereview2-majority-report.log` and `model-bakeoff-rereview2-report.config.mts`. This is a report plumbing check with controlled scores, not additional proof of the production rubric's correctness.

### Closed findings and production scope

- **Image reservation remains closed under the local-reservation decision:** admission/arithmetic/opt-in and consent code (`model-bakeoff.ts:189`–`:223`) match the prior reading, and artist tests still pass. Provider enforcement remains unverified.
- **Blind-copy finding remains closed:** `blind.ts` matches the prior reading; sorted-letter finalization, quarantine and timestamp handling remain at `model-bakeoff.ts:349`–`:360`. The relevant tests pass.
- **Reported-identity finding remains closed:** `attempt.ts` matches the prior reading; endpoint/underlying consistency behavior and its tests remain intact.
- **Attempt-outcome finding remains closed for the reviewed bake-off changes:** the outcome object still feeds JSONL and metrics (`model-bakeoff.ts:297`–`:305`, `:345`), with the targeted failure-path tests passing. The scoring/report additions do not replace or alter those outcomes.

I cannot truthfully say that **no production file in the shared tree changed** since Re-review 1. Four of the five recorded production hashes remain identical: validator-call, moderator, beat-check and Gatekeeper. Gateway changed from `01e4ad138efd2d60eda1f942aef810f2a0076ec9` to **`806256ae7900daee6dc910074299d833c1d1542d`**. Its additional diff moves structured-budget checking inside the retry loop and adds submission/failure accounting. Those changes are explicitly scoped and reported in the separate `handoffs/2026-11-22-builder-image-privacy-group1-round2.md` and `2026-11-22-done-image-privacy-group1-round2.md`, consistent with the Manager's warning about the concurrent image job. They are not scoring changes. No new bake-off production edits were identified; uncommitted shared-tree content cannot independently prove authorship. This scoring review does not approve the separate gateway-accounting job.

### Observed checks

| Check | Real result |
|---|---|
| `npx vitest run src/lib/ai/model-bakeoff.test.ts --configLoader native --pool threads` | Exit 0; **1 file / 70 tests passed**, duration 1.63s. `handoffs/logs/model-bakeoff-rereview2-targeted.log`. |
| `npm run typecheck` | Exit 0; `tsc --noEmit`, no diagnostics. `handoffs/logs/model-bakeoff-rereview2-typecheck.log`. |
| Offline CLI, same loader/shim command as previous reviews | Exit 0; known local reservation **$8.611782**, eight skipped; zero model requests; image-dollar provider enforcement explicitly UNVERIFIED. `handoffs/logs/model-bakeoff-rereview2-dry-run.log`. |
| Full suite, observed only: `npm test -- --configLoader native --pool threads` | Exit 0; **124 files / 1,350 tests passed**, duration 4.01s. `handoffs/logs/model-bakeoff-rereview2-full-suite.log`. Counts include concurrent work. |
| Imported probe comparison and execution | Exit 0; all 25 faithfully imported and score as intended. |
| Fresh adversarial probes | Execution exit 0; **four wrong answers score 1; one correct answer scores 0**. Failed acceptance despite passing ordinary tests. |
| Majority-ungraded report test with controlled scorer | Exit 0; **1 passed / 69 skipped**; report explicitly shows 3/3 graded and 21 excluded. |

One inspection used an unsupported literal filename glob with `rg`, returning Windows `os error 123`; retried successfully with `rg --glob` to identify the separate image-accounting handoff. No required verification was skipped as a result. No build, database commands, environment-file reads, source edits, network, paid CLI flags, deletes, commits or promotion. Only the authorized injected-fetch tests simulate paid paths.

**Next:** Manager routes the constraint false positives and fresh synonym false negative back to Builder, keeping R1 open. No new owner decision is needed to prevent wrong answers scoring 1. The four earlier closed findings are not reopened by the scoring changes; all real-run and promotion gates remain intact.

## Re-review 3 — 2026-11-22, scoring only

**Verdict: CHANGES NEEDED**

**R1 is CLOSED under the Manager's replacement policy.** The affirmative-pattern scoring bug is removed. One separate report-accounting issue remains: reservation-refused/unrun cases produce contradictory wrong counts and incomplete skipped counts. No new failure was found in canonical text credit or decision precedence.

### R1 closure and adversarial checks

`apps/web/scripts/bakeoff/rubric.ts:43` computes the structured decision separately. `:45` requires normalized equality of each complete text item or canonical set; the positive-credit path contains no regex or substring test. `:44` uses regex only to deny credit through forbidden facts/patterns. `:47` makes any decision mismatch wrong regardless of text credit, and permits fully-agreed only when the decision agrees and text is credited. `contracts.ts:44`–`:48` applies this same scorer to all six production schemas. Fixture text facts now cover moderator reasons; all optional Gatekeeper text fields; validator explanations; extraction field/from/to/evidence strings; summary prose/participants; and beat explanations. Empty diff/fired lists have no text to grade.

Reran all 14 fresh cases from Re-review 2 against the new code. The four wrong constraint answers (negated, optional, either/or and waived) now have **decision agreed / text needs-review / outcome needs-review**. The correct new wording `Brace the leap on her staff.` / `Deduct one point of stamina.` has the same split result, rather than wrong. The eight unseen summary cases also go to review. No replayed wrong text is fully agreed.

Constructed **23 new probes across all six contracts**: for each contract, (1) embed canonical text inside contrary prose, (2) submit a proper substring, (3) append an unlisted contradictory waiver; additionally, for each of the five contracts with decision fields, change the decision while leaving text canonical. All **18** altered-text probes receive needs-review, with no text credit or full agreement. All **five** decision-error probes are wrong. Extractor and beat probes specifically retain `text: credited` while the incorrect entity ID/beat index makes `decision.agreed: false` and `outcome: wrong`, directly proving decision errors cannot be hidden by credited text. Unknown JSON keys are outside the parsed production contract; this review does not claim to grade discarded fields.

Fresh evidence plus replay: `handoffs/logs/model-bakeoff-rereview3-probes.log`; reproducible network-denying script: `model-bakeoff-rereview3-probes.cjs`. No generation invocation is made by that probe.

### Eight changed probe expectations

Independently compared all 25 imported answers, labels, ids and `originalWanted` against the original Reviewer log: **25/25 faithful**. The new `wanted` outcomes all match actual scores. Exactly eight former numeric credits become needs-review: `moderator-0`, `gatekeeper-0`, `gatekeeper-4`, all four summary probes, and `beat-3`. These changes are justified by the approved policy: their free text or split limit set is not a listed whole canonical form. Their decision agreement is not silently changed to disagreement. Thirteen deliberately wrong outcomes remain wrong; four canonical outcomes remain fully-agreed. No answer was modified to manufacture a pass.

### Remaining ranked finding

**R2 — P2, fix-now: report tables disagree about an unsent case, and “not run” omits later skipped cases.**

At `scripts/model-bakeoff.ts:365`, the per-model summary filters to `attempts > 0`; at `:378`, it computes `notRun` from only the metric rows that happened to be created. The candidate table instead includes zero-attempt failed-admission rows in `passes` (`:386`) and calls everything neither fully-agreed nor needs-review wrong (`:389`). Subsequent skipped jobs never enter `metrics`, so they disappear from the not-run total as well.

Reproduced with the existing physical-reservation test, changing only its candidate mode from writer to judge in a logs-only Vite transform and capturing the real output. One structured response succeeds; the next request is refused before fetch; the remaining jobs are skipped. The same report says:

```text
Candidate table: Cases 2; 1/1 of 2 parsed; 1/1 decisions;
                 1 fully; 0 review; 1 wrong of 2.
Model table:     100.0% (1/1) decisions; 1/1 fully;
                 0/1 review; 0/1 wrong; no answer / not run = 0 / 1.
```

The refused request is not a model error, yet the candidate table counts it wrong. The fixture plan has **51 logical judge cases** (17 fixtures × three repeats): with one attempted, **50** were not run, not one. The summary counts only the refused placeholder and loses the other 49 jobs. This contradicts the report's statement that unrun cases are excluded and leaves denominators ambiguous. Derive both tables and skipped counts from one explicit case ledger or planned-versus-attempted totals; distinguish no-answer after a sent request from refusal before a request. Add this judge-mode refusal case as a report regression.

Evidence: `handoffs/logs/model-bakeoff-rereview3-refusal-report.md`, `model-bakeoff-rereview3-refusal-summary.json`, `model-bakeoff-rereview3-refusal-test.log`; transform config: `model-bakeoff-rereview3-report.config.mts`. This is a mocked ledger/transport scenario, not real spending. Its invariant test itself passes; the failure is the captured report's classification/counting.

### Mostly-needs-review results and human review files

For completed cases, decision and full agreement are now clearly distinct. `model-bakeoff.ts:374`–`:378` records decision numerator/denominator and outcome counts against the attempted-case denominator; `:395`–`:396` prints these together. A high decision rate with mostly unrecognized text cannot appear as a high **fully-agreed** rate without the review/wrong counts beside it. The passing mixed report test demonstrates 60/63 decisions separately from 69/75 fully-agreed, 3/75 review and 3/75 wrong. The passing summary-text test demonstrates 12/12 decisions alongside only 12/24 fully-agreed and 12/24 requiring review. The general counting logic retains that distinction when review is a majority. The exception is the refused/unrun path in R2, not a return of pattern credit.

Each per-model review file (`:367`–`:373`) includes every attempted case whose **text** needs review, even if its decision is wrong. Each entry has fixture id, repeat, role, split score/ungraded paths, every expected text canonical form and the complete parsed answer; one file aggregates all roles for that model. This is sufficient for the review queue and detecting what lacks automatic credit. It is **not self-contained semantic context**: original submission/chapter/rules and exact prompts reside in the companion `organizer/manifest.json` (`:239`–`:240`), joined by fixture id. A person must consult that context to assess correctness, especially generic moderator canonical reasons. README should make this lookup explicit or entries can include their saved source prompt; this is a usability recommendation, not a new scoring blocker, because the run bundle preserves the exact context. Needs-review here means human work remains, not that quality is established.

### Other findings and production scope

The four earlier closures remain intact for this scoring change: image opt-in/local reservations and consent guard are unchanged; `blind.ts` and sorted/quarantined finalization retain the same behavior; `attempt.ts` still separates endpoint/underlying claims; the same attempt outcome still feeds JSONL/metrics. The 78-test targeted suite includes their regression checks. R2 concerns the new case-scoring summaries, not physical-attempt accounting, and does not reopen those closures.

No new bake-off production edit was identified, but a blanket statement that the shared production tree is unchanged would be false. Relative to Re-review 2, gateway retains the separate image-job hash `806256ae7900daee6dc910074299d833c1d1542d`; validator-call, beat-check and Gatekeeper retain the previously recorded hashes. Moderator now has hash **`3ee5fbdf411ec442c0c7e81489057744b80cc581`**: beyond the original bake-off exports/extraction, its failed-retry reason is now fixed text instead of interpolating `cause.message`. That is consistent with the Manager's warning about concurrent moderation edits; this scoring review does not attribute or approve that separate behavior change. Uncommitted shared-tree content cannot prove authorship. The scoring implementation itself is confined to the script/rubrics/fixtures/tests/docs described in Round 4.

### Observed verification

| Check | Real result |
|---|---|
| `npx vitest run src/lib/ai/model-bakeoff.test.ts --configLoader native --pool threads` | Exit 0; **1 file / 78 tests passed**, duration 1.63s. `handoffs/logs/model-bakeoff-rereview3-targeted.log`. |
| `npm run typecheck` | Exit 0; `tsc --noEmit`, no diagnostics. `handoffs/logs/model-bakeoff-rereview3-typecheck.log`. |
| Exact offline loader/shim command from prior reviews | Exit 0; **$8.611782** known local reservation, eight skipped, provider image-dollar enforcement UNVERIFIED, zero model requests. `handoffs/logs/model-bakeoff-rereview3-dry-run.log`. |
| Full suite, observed concurrent tree | Exit 0; **124 files / 1,382 tests passed**, duration 4.18s. `handoffs/logs/model-bakeoff-rereview3-full-suite.log`. |
| Probe fidelity, prior-case replay and fresh cross-contract probes | Execution exit 0; all 25 imported outcomes match the approved replacement policy; no prior/fresh contradictory or partial text probe fully agrees; all fresh decision errors remain wrong. |
| Captured judge-mode refusal report | Test execution exit 0; **1 passed / 77 skipped**. Report acceptance fails as documented in R2. |

No required check failed to execute. No app source/spec/config edit, build, database command, environment-file read, real network/model call, paid CLI invocation, delete, commit or promotion. Vite transforms affect test source only in memory; their configuration and captured output are under authorized review logs. Paid-flow arguments occur only inside the requested injected-fetch tests.

**Next:** Manager can close R1. Assign a bounded report-only correction for R2 and independently re-review its judge-mode refusal totals. No further text-semantic inference is requested, and no owner decision blocks that reporting correction. Human text grading and all paid-run/model-selection/promotion gates remain open.

## Re-review 4 — 2026-11-22, report accounting only

**Verdict: APPROVE**

**R2 is CLOSED.** The five-state case ledger fixes the lost-case and contradictory-wrong-count reproduction. All requested failure positions/causes passed independent mocked execution. R1 and the four earlier closures remain intact. This approves the reviewed implementation; it does not authorize a paid run, establish model fitness or clear promotion gates.

### Closure evidence and implementation

`apps/web/scripts/model-bakeoff.ts:211` records the independently computed logical-case count separately from maximum physical attempts/retries. `:255` constructs each case key. The stopped branch at `:256` emits a zero-attempt `not-sent-run-stopped` row for every later admitted case instead of abandoning those jobs. `:352` classifies the completed logical case once: a refusal before any request is unsent; a parsing failure after a request is sent-wrong; content scores select the other sent states.

`scripts/bakeoff/case-accounting.ts:8`–`:13` derives the five counts. Its assertion at `:14`–`:16` requires their sum, row count and unique-key count all to equal the planned count, throwing before report completion on a missing/duplicate entry or mismatch. The existing negative tests exercise missing and duplicate keys and pass.

Per-model metrics call that helper against the sum of admitted plans (`model-bakeoff.ts:369`–`:370`). The model scoring summary uses only `attempts > 0` rows (`:376`) and uses the same counted terminal states for full/review/wrong/not-run totals (`:386`–`:389`). The candidate table independently checks its plan against the same helper (`:395`) and likewise filters sent rows (`:396`). Both tables print the five numerators and planned totals (`:402`, `:406`–`:407`). Unsent rows have null parse and score fields and no physical outcomes; they enter neither decision, wrong, parse nor latency denominators. Preflight exclusions have **zero admitted planned cases**, while the candidate's exclusion reason remains visible.

### Independent scenario results

Added a logs-only Vite transform that appends Reviewer scenarios to the existing injected-fetch suite in memory. It reuses the real runner, schema/prompt registry, provider mocks, accounting helper, artifact writers and report code. No app test/source/config file is changed. Each scenario asserts all five counts (including zeros), their sum, ledger length, unique keys, sent denominator, wrong count, skipped count, decision denominator, model-metrics/scoring-summary equality, unsent null fields and the candidate report's five-count string.

The first/middle/last refusals use a synthetic budget ledger to make the physical comparison refuse that logical case after whole-plan admission; they are not admissions with an intentionally undersized total plan. All non-excluded scenarios have 51 planned judge cases, and retries remain physical attempts within a logical case.

| Scenario | Sent fully agreed | Sent text review | Sent wrong | Unsent reservation refused | Unsent earlier stop | Planned |
|---|---:|---:|---:|---:|---:|---:|
| Original reproduction: second case refused | 1 | 0 | 0 | 1 | 49 | 51 |
| First case refused | 0 | 0 | 0 | 1 | 50 | 51 |
| Middle case (26th) refused | 25 | 0 | 0 | 1 | 25 | 51 |
| Last case (51st) refused | 50 | 0 | 0 | 1 | 0 | 51 |
| Billing check stops after second sent case | 2 | 0 | 0 | 0 | 49 | 51 |
| Route check stops after second sent case | 2 | 0 | 0 | 0 | 49 | 51 |
| Second sent request has transport failure | 1 | 0 | 1 | 0 | 49 | 51 |
| Candidate excluded by catalog preflight | 0 | 0 | 0 | 0 | 0 | 0 |
| Clean run | 51 | 0 | 0 | 0 | 0 | 51 |
| Parsing fails after both allowed requests | 0 | 0 | 51 | 0 | 0 | 51 |
| One valid answer has unlisted text | 50 | 1 | 0 | 0 | 0 | 51 |

**All 11 rows sum correctly; nothing was double counted or dropped.** The parse-failure run sent 102 physical requests but produced exactly 51 sent-wrong logical cases. The transport-failure run sent two requests, with one fully-agreed case, one sent-wrong/no-answer case and 49 unsent cases; its decision denominator is one and its sent denominator is two. Billing/route failures retain their separate disqualification flags; their valid canonical content can remain fully-agreed, consistent with the existing policy that content agreement is not route/billing eligibility.

The original reproduction now prints **1 fully / 0 review / 0 wrong / 1 refused / 49 stopped of 51 planned** in the candidate view. Its model view prints **1/1 sent fully agreed, 0/1 sent wrong, 1/51 refused, 49/51 stopped, planned/sent 51/1**. Both agree; the previous fabricated wrong case and missing 49 cases are gone. When the first request is refused, the decision denominator is zero and the per-model rate is N/A, not an agreement inferred from unsent cases. An unsent case did not affect any observed rate.

Evidence: `handoffs/logs/model-bakeoff-rereview4-scenarios.log`, the scenario source `model-bakeoff-rereview4-scenarios.ts.txt`, and transform `model-bakeoff-rereview4.config.mts`. Each scenario also has a `model-bakeoff-rereview4-<scenario>.json` evidence record and `-report.md` capture. The original reproduction capture is `model-bakeoff-rereview4-previous-second-case-refusal-report.md`.

### Earlier closures and scope

Replayed the complete prior scoring probe script, including the four wrong constraints, fresh correct wording, 25 imported outcomes and cross-contract partial/contradictory-text/decision-error probes. Behavior matches Re-review 3: wrong constraints and unfamiliar correct text need review; no positive substring credit returns; decision errors remain wrong. R1 stays closed. Log: `handoffs/logs/model-bakeoff-rereview4-scoring-probes.log`.

The four earlier findings remain closed within their agreed scope: local artist reservations/opt-in and the two-flag consent guard remain; identity filtering/quarantine and independent blind finalization remain; endpoint-versus-underlying identity handling remains; physical-attempt outcomes still feed JSONL and metrics. Existing targeted regressions for those behaviors pass. Provider-side image-dollar enforcement, independent System One verification, universal identity filtering and human text grading remain unverified/open as previously documented; none is newly claimed by this approval.

The five production files recorded in the prior review have **identical current blob hashes** to Re-review 3:

```text
gateway.ts        806256ae7900daee6dc910074299d833c1d1542d
validator-call.ts c3c19e74a47c16c6f844fd4661d2c16cd7b54fe9
moderate.ts       3ee5fbdf411ec442c0c7e81489057744b80cc581
beat-check.ts     c71a9698e9248c455b420d8ee446dc338bdafcbb
gatekeeper.ts     537d49a0f4c7b8f503dd299cd76a14a4a7332fb5
```

No Round 5 production edit was observed in those reviewed modules. This does not claim that other concurrent turn/submission files across the shared tree were unchanged or certify their authorship/review status.

### Observed checks

| Check | Real result |
|---|---|
| `npx vitest run src/lib/ai/model-bakeoff.test.ts --configLoader native --pool threads` | Exit 0; **1 file / 84 tests passed**, duration 1.85s. `handoffs/logs/model-bakeoff-rereview4-targeted.log`. |
| Independent Reviewer scenario suite | Exit 0; **11 passed / 84 skipped**, duration 1.97s. Exact command below. |
| `npm run typecheck` | Exit 0; `tsc --noEmit`, no diagnostics. `handoffs/logs/model-bakeoff-rereview4-typecheck.log`. |
| Offline CLI, unchanged loader/shim command | Exit 0; known local reservation **$8.611782**, eight skipped; provider image-dollar enforcement UNVERIFIED; zero model requests. `handoffs/logs/model-bakeoff-rereview4-dry-run.log`. |
| Full suite, observed concurrent tree | Exit 0; **124 files / 1,400 tests passed**, duration 4.02s. `handoffs/logs/model-bakeoff-rereview4-full-suite.log`. |
| Prior scoring adversarial probe replay | Exit 0; prior policy outcomes retained. |

Additional scenario command, from `apps/web`:

```text
npx vitest run src/lib/ai/model-bakeoff.test.ts --config ../../handoffs/logs/model-bakeoff-rereview4.config.mts --configLoader native --pool threads -t 'Reviewer re-review 4 independent accounting scenarios'
```

No failed or skipped required verification. Build, database operations, environment-file reads, source edits, network/model calls, paid CLI invocation, deletes, commits and promotion were not performed. Paid-flow arguments occur only inside the authorized injected-fetch tests. Report files/configuration created by Reviewer remain under `handoffs/logs/`.

**Next:** Manager can close R2 and record independent review acceptance for the bake-off implementation. No owner question blocks this correction. Any real batch still requires the owner's separate consent, candidate/bound/ceiling decision and later human model-quality review; no defaults or live target were promoted.
