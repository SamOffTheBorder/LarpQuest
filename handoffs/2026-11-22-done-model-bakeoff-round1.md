# Done note: model bake-off round 1

**By:** Codex Builder (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-model-bakeoff-round1.md`, plus the Manager’s subsequent prompt-extraction authorization in this dispatch.

## Result

Round 1 implementation was returned with passing ordinary checks; independent review requested changes. The Round 2 section below records the current corrections and evidence. Independent acceptance and every real-run owner gate remain open.

## What was done

- Added `apps/web/scripts/model-bakeoff.ts`: default dry-run preflight; free live catalog validation for paid runs; editable candidates/mode filters; explicit two-flag consent; conservative whole-plan estimate and per-physical-attempt reservations; unknown-price refusal and documented owner bounds; strict routing and provider price/output limits; stop after missing/excess billing, transport uncertainty or absent/different actual route.
- Added `apps/web/scripts/bakeoff/contracts.ts`: registry entries include name, role, group, production schema, actual prompt builder, known-answer fixtures and scorer. Dummy registration test adds an entry and fixture rows without runner changes. No merged lock/digest contracts were created.
- Added original teen-rated Brinebridge fixtures: three assembled writer scenes (dialogue, bounded staff/club fight and constrained-knowledge investigation), 24 known-answer cases (four per current contract), three artist text prompts, and a deterministic local reference PNG. No campaign folder or private story data is read. Judge cases repeat three times; bookkeeper cases also repeat three times. Preflight reserves one additional structured attempt per case.
- Added complete research-derived candidates: 13 writers, nine structured models reused for judge/bookkeeper, experimental Jev for judge, and seven artists; 39 candidate/mode entries. Added `prices.snapshot.json`, dated 2026-11-22, copied from research section 4 and labelled for Manager refresh. Known plan covers up to 1,335 physical requests; eight unknown-price/maximum entries are excluded and skipped, rather than valued at zero.
- Added randomized, seed-recorded writer letters and `blind/writer-A.md` bundles; separate organizer key, exact prompts, manifest hashes/settings/bounds/prices, checkpoint files, raw responses, JSONL physical-attempt usage and per-case metrics. Reports distinguish first/eventual Zod, agreement, refusals, degradation/timeouts, known cost versus uncertain billing, TTFT, latency, tokens and route disqualification. Image files include actual cost and decoded dimensions when recognized.
- Added `apps/web/scripts/bakeoff/shim.cjs`: standalone marker/alias support without `.env` loading, with traps for database, stored-key, production usage/budget and application environment boundaries. All paid-call credentials come from the process environment at execution; output redacts the supplied key. Existing import scripts/shim were not changed.
- Added `scripts/model-bakeoff.test.ts` and `src/lib/ai/model-bakeoff.test.ts` (normal-suite entry point), with 30 mocked acceptance cases. Added `scripts/bakeoff/README.md` with commands, bounds, fixture provenance, artifact layout and limitations.
- Added optional `beforeAttempt` and `strictRouting` evaluation dependencies to `src/lib/ai/gateway.ts`. The guard runs before each physical chat request, including a structured retry. Ordinary production behavior remains unchanged when neither option is supplied. The media gateway is unchanged; its injected fetch reserves every image attempt.
- Added `/scripts/bakeoff/out/` to `apps/web/.gitignore`. Updated only Phase D of the OpenSpec task file: completed current-round tasks, separated later-contract task 4.5b and later-reference task 4.6b, and recorded the build exclusion. Updated the Builder claim/status and appended history.

Production prompt extractions and exports:

| Module | Change | Behavior preservation evidence |
|---|---|---|
| `src/lib/moderation/moderate.ts` | Extracted/exported `buildModerationPrompt(contentRating, submissions)`; original caller invokes it. Exported unchanged `MODERATOR_SYSTEM_PROMPT`. | Byte equality against the original inline `untrustedSections` expression using fixed nonce bytes; unchanged system-string baseline. Same inputs, order, schema and model call. |
| `src/lib/engine/beat-check.ts` | Extracted/exported `buildBeatCheckPrompt(chapter, beats)`, including existing GM-note removal and final-16,000-character truncation; original caller invokes it. Exported unchanged `BEAT_CHECKER_PROMPT`, `beatCheckResultSchema` and `EligibleBeat` type. | Byte equality against the original inline expression, including GM notes and over-limit chapter text, plus unchanged system-string baseline. Same inputs, order, schema and model call. |
| `src/lib/engine/gatekeeper.ts` | Exported existing `buildGatekeeperPrompt` and `GATEKEEPER_SYSTEM_PROMPT`; no extraction or behavior change. | Existing production tests pass; registry reuses the existing function. |
| `src/lib/ai/validator-call.ts` | Exported existing `buildValidatorPrompt`, `VALIDATOR_SYSTEM_PROMPT` and `validatorResponseSchema`; no extraction or behavior change. | Existing production tests pass; registry reuses the existing function. |
| Extractor and summarizer modules | No edit: their builders, system prompts and schemas were already exported. | Registry imports existing production exports. |

Production bug fixes: none. The extraction changes only access to prompt construction. Existing unrelated edits in Gatekeeper/validator and other modules were preserved. `roles.ts`, tier/settings UI, package files, engine call sites, migrations, deployments and `.env*` were not edited by this job. No commits, deletes, database operations or live writes.

## Checks

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Root `npx openspec validate model-tiers-and-pass-consolidation` | pass | Exit 0: `Change 'model-tiers-and-pass-consolidation' is valid`. |
| Web `npm test -- --configLoader native --pool threads` | pass | Final exit 0: `Test Files 119 passed (119)`; `Tests 1235 passed (1235)`; duration 4.02s. Counts include concurrent work present in the tree at final verification. |
| Web `npm run typecheck` | pass | Final exit 0: `> tsc --noEmit`, no diagnostics. |
| Missing confirmation, missing ceiling, NaN/zero/negative ceiling, offline mode | pass | Mocked tests assert zero generation; offline dry run asserts zero fetch calls. |
| Whole-plan ceiling and second physical retry reservation | pass | Too-small ceiling rejects before requests. Retry guard test sends exactly one request, logs its billed invalid output, and refuses the second reservation. |
| Unknown-price candidate and explicit owner bound | pass | Jev skips without bound; mocked bounded Jev runs 48 decision cases, retaining experimental status. |
| Retired id, incompatible modality, missing/excess billing, wrong route, transport timeout | pass | Catalog rejections send zero generation; billing/route/transport uncertainty sends one attempt and stops subsequent requests with local evidence. |
| Blind files, mapping, identical per-fixture prompt bytes, key safety, collision refusal | pass | Two-model mocked run checks correct letters, configured-id-filtered reading files (expanded in Round 2), equal wire prompts and absence of injected credential from every output file; rerun refuses existing directory before another generation request. |
| Refusal and malformed structured output | pass | Both are recorded without crashing the run; 48 judge cases produce 96 billed attempts after exactly one retry each. |
| Six contracts, known-answer scores, finite summary assertions, forbidden diffs and valid wrong answers | pass | All 24 expected outputs score 1; all known wrong outputs score 0. Registry handles paraphrased required facts. Valid wrong answers pass Zod while agreement fails separately. First-fail/eventual-success test logs both attempts. |
| Dummy contract extension | pass | Register dummy entry + fixture data only; generic runner executes three dummy repetitions with agreement 1. |
| All six contracts with three repetitions | pass | Mocked judge/bookkeeper run produces 72 successful metrics with first/eventual Zod and known-answer agreement all passing. |
| Artist text-only cases | pass | Mocked bounded artist produces three PNGs, individual billed costs and 1x1 decoded dimensions. References explicitly unsupported. |
| No database side effects and reproducibility | pass | Tests trap database/key-store/usage/budget/environment boundaries. Seeded writer mapping, exact writer prompts and fixture/candidate/parameter hashes match across runs. Saved structured prompts retain actual nonce bytes for replay. |
| Offline CLI dry run | pass | Exit 0; complete output below. No network/model requests, database access or run output directory created. |
| App build | skipped | Explicitly forbidden by the handoff; not run. |

## Commands and dry-run estimate

From `apps/web`, exact offline command used successfully:

    node --require ../../handoffs/logs/import-polish-typescript-loader.cjs --require ./scripts/bakeoff/shim.cjs scripts/model-bakeoff.ts --offline

Exact owner-run paid command example, after supplying `OPENROUTER_API_KEY` in the process environment and approving that invocation:

    node --require ../../handoffs/logs/import-polish-typescript-loader.cjs --require ./scripts/bakeoff/shim.cjs scripts/model-bakeoff.ts --confirm-spend --max-usd 10 --seed owner-round-1

This paid command was NOT executed. It uses the live catalog before generation; changed prices or eligibility may require the owner to revise the plan/ceiling. Jev and artists remain skipped unless the candidate config includes explicit documented bounds (and an artist provider limit). `--max-usd 10` is an example ceiling, not spending authorization.

Equivalent installed-tsx dry command:

    npx tsx --require ./scripts/bakeoff/shim.cjs scripts/model-bakeoff.ts --offline

The generic import shim is deliberately not used because it loads `.env` files. Actual successful dry-run output (exit 0):

```text
Prices: snapshot 2026-11-22 (snapshot maintained by Manager).
Upper bounds use 32768 input + 8000 output tokens per physical request; structured cases repeat 3x and include one retry.
writer anthropic/claude-opus-5.5: $0.873216 (3 maximum attempts)
writer google/gemini-4-neon: $0.654912 (3 maximum attempts)
writer anthropic/claude-sonnet-5.5: $0.436608 (3 maximum attempts)
writer x-ai/grok-4.7: $0.340608 (3 maximum attempts)
writer openai/gpt-6.1-terra: $0.218304 (3 maximum attempts)
writer deepseek/deepseek-v4-pro-0813: $0.224801 (3 maximum attempts)
writer google/gemini-3.8-flash: $0.180101 (3 maximum attempts)
writer mistralai/mistral-large-4-0: $0.119213 (3 maximum attempts)
writer z-ai/glm-5.3: $0.040481 (3 maximum attempts)
writer deepseek/deepseek-v4.1-flash: $0.009691 (3 maximum attempts)
writer aion-labs/aion-2.0: $0.117043 (3 maximum attempts)
writer aion-labs/aion-3.5: $0.438912 (3 maximum attempts)
writer thedrummer/cydonia-24b-v4.1: $0.041491 (3 maximum attempts)
judge anthropic/claude-haiku-5.5: $0.698573 (96 maximum attempts)
judge openai/gpt-6-luna: $0.698573 (96 maximum attempts)
judge deepseek/deepseek-v4.1-flash: $0.310118 (96 maximum attempts)
judge nvidia/nemotron-3.5-lightning: $0.373801 (96 maximum attempts)
judge inference-net/schematron-v2-turbo: $0.209572 (96 maximum attempts)
judge z-ai/glm-5.3-flash: $0.855859 (96 maximum attempts)
judge inclusionai/ling-3.2-flash:free: $0.000000 (96 maximum attempts)
judge baidu/ernie-5.5-flash-preview:free: $0.000000 (96 maximum attempts)
judge particle-ai/particle-1:free: $0.000000 (96 maximum attempts)
bookkeeper anthropic/claude-haiku-5.5: $0.349286 (48 maximum attempts)
bookkeeper openai/gpt-6-luna: $0.349286 (48 maximum attempts)
bookkeeper deepseek/deepseek-v4.1-flash: $0.155059 (48 maximum attempts)
bookkeeper nvidia/nemotron-3.5-lightning: $0.186900 (48 maximum attempts)
bookkeeper inference-net/schematron-v2-turbo: $0.104786 (48 maximum attempts)
bookkeeper z-ai/glm-5.3-flash: $0.427930 (48 maximum attempts)
bookkeeper inclusionai/ling-3.2-flash:free: $0.000000 (48 maximum attempts)
bookkeeper baidu/ernie-5.5-flash-preview:free: $0.000000 (48 maximum attempts)
bookkeeper particle-ai/particle-1:free: $0.000000 (48 maximum attempts)
judge typesafe/jev-router: UNKNOWN / SKIP (96 maximum attempts) — UNKNOWN price; explicit conservative per-token bound required
artist google/gemini-2.5-flash-image: UNKNOWN / SKIP (3 maximum attempts) — UNKNOWN image maximum; owner per-attempt bound and provider limit required
artist google/gemini-3.1-flash-lite-image: UNKNOWN / SKIP (3 maximum attempts) — UNKNOWN image maximum; owner per-attempt bound and provider limit required
artist google/gemini-3.1-flash-image: UNKNOWN / SKIP (3 maximum attempts) — UNKNOWN image maximum; owner per-attempt bound and provider limit required
artist google/gemini-nano-banana-2.1: UNKNOWN / SKIP (3 maximum attempts) — UNKNOWN image maximum; owner per-attempt bound and provider limit required
artist google/gemini-3-pro-image: UNKNOWN / SKIP (3 maximum attempts) — UNKNOWN image maximum; owner per-attempt bound and provider limit required
artist openai/gpt-5.4-image-2: UNKNOWN / SKIP (3 maximum attempts) — UNKNOWN image maximum; owner per-attempt bound and provider limit required
artist openai/gpt-5-image-mini: UNKNOWN / SKIP (3 maximum attempts) — UNKNOWN image maximum; owner per-attempt bound and provider limit required
Total known upper bound: $8.415126; 8 candidates skipped. Unknowns are excluded, never priced as zero.
Reference-image cases: UNSUPPORTED by current generateImage; comparison waits for the image change. Jev remains experimental.
DRY RUN: both --confirm-spend and finite positive --max-usd are required; zero model requests.
```

## Failed or skipped

- No outstanding failed acceptance checks. Initial implementation typechecks failed with `TS2345` (optional `canonBibleText` included undefined), `TS2353` (`storyId` passed to narration args) and later `TS2493` (an untyped mock recorded a zero-length tuple). Root causes were incorrect script boundary types/mock typing; corrected in the new script/tests, with final typecheck exit 0.
- Initial tsx invocation failed: `npm error code ENOTCACHED`; `request to https://registry.npmjs.org/tsx failed: cache mode is 'only-if-cached' but no cached response is available.` Used the handoff-authorized in-process loader instead; no dependency was added.
- The first in-process CLI attempt failed on eager application env validation: `Invalid client environment configuration` for absent `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Root cause: importing real prompt modules also imports application boundaries. The dedicated evaluation shim now traps those boundaries without loading credentials; offline CLI and trapped tests pass.
- Fixture-baseline generation initially hit `SyntaxError: Unexpected token 'export'` while locating source expressions, caused by overbroad slicing and CRLF boundaries; corrected the local extraction script. The checked-in baselines contain the unchanged production system strings. One shell inspection/write attempt used a repository-relative path from the web working directory and returned `FileNotFoundError`; corrected the working directory. These setup failures did not alter production behavior.
- The previous blocked result in this note was superseded by the Manager’s explicit authorization. Both extractions are implemented and tested.
- App build, live catalog verification, real model/image execution, model quality measurement, default selection/promotion and deployment were not performed. Build is forbidden; every real run is an owner gate. Reference-image comparison and future approved contracts remain deferred exactly as the revised scope permits.

## Questions for the owner

- No implementation blocker or new scope question. Each real run still needs owner consent and a dollar ceiling; writer/artist/default selection follows the resulting evidence. Manager must refresh/verify catalog prices and obtain documented Jev/image bounds before including those candidates in paid execution.

## Review

**Reviewer:** Independent Manager/Reviewer review pending; Builder has not reviewed or approved its own code.
- Review the runner’s physical-request reservation, billing/route uncertainty stops, standalone boundary traps, prompt byte-equivalence evidence, scorer limits and artifact blindness before owner execution.

## Next

Manager assigns independent review of this round-1 implementation. After review, present the candidate plan and ceiling to the owner for a separately approved run. Do not promote defaults or imply that mocked scoring established real model fitness.


## Round 2 — review fixes (2026-11-22)

**Result:** Builder fixes implemented; the checks below pass. Independent re-review is pending. This section supersedes Round 1 claims of semantic adequacy, identity-free reading copies, verified actual routing, and complete runtime-ceiling evidence.

### Changes and root causes

- **Scoring:** the interrupted edit changed fixtures while leaving the old scorer in place. Added `scripts/bakeoff/rubric.ts` and wired all six contracts to explicit required/forbidden facts and accepted equivalents. The 25 cases include four different summary facts and a Gatekeeper allow-with-limits case. All four reviewer probes are now tests: negated transfer 0, correct possession paraphrase 1, invented bridge destruction 0, equivalent lantern value `unlit` 1. Reversed ownership also scores 0. These are finite fixture rubrics, not general semantic evaluation; explanatory fields are not comprehensively fact-checked.
- **Artist admission:** added `--include-artists` and explicit `artistLimits`. Reservation arithmetic includes prompt tokens, completion tokens, image-output tokens multiplied by image count, and per-request fees from snapshot/live/owner rates. Missing or unsupported dimensions skip the artist; the owner maximum must cover the computed sum. Tests cover the combined arithmetic and insufficient maximum. Artists remain disabled by default. This is a **local reservation; provider-side enforcement of an image dollar cap is UNVERIFIED**.
- **Blindness:** added `scripts/bakeoff/blind.ts`. Listed provider/family names and configured ids are filtered; unresolved detections are quarantined for organizer review. Reading files are written in letter order, independent of generation/plan order; atime/mtime are normalized where supported. Birthtime is not normalized by Node here. Tests reverse generation order and cover common names and an unresolved spaced family name. This is not a claim of universal identity detection or a metadata-free archive.
- **Routing:** added `scripts/bakeoff/attempt.ts`. Endpoint id and reported underlying identity are separate. Recognized model headers and every parsed event's model metadata contribute to consistency checks. A router can report a different underlying model; an endpoint-only echo is UNRESOLVED. Conflicting events/headers disqualify the attempt. Reports retain provider-reported identity claims; this does not establish Jev/System One identity, policy or suitability. Jev stays experimental.
- **Failure metrics:** one `AttemptOutcome` object feeds JSONL and each metric's outcomes, from which report totals are derived. Excess numeric billing is uncertain in all three; transport failures count as sent attempts. Stream inspection retains partial raw text and a sanitized timeout/incomplete cause even after headers. Tests cover a stream that emits prose then times out, and compare its JSONL row with the metric outcome.
- **Runtime ceiling and key errors:** a test rehydrates additional recorded spend after preflight and checks recorded spend plus reservations before each mocked request. It refuses the second physical request. A separate in-memory mutation diagnostic confirms the test scenario fails when only the dollar comparison is removed. Non-2xx error bodies and nested error causes containing a synthetic key are tested against all emitted text artifacts and intercepted stderr. Binary image bytes are not scrubbed; no real-key or whole-system secrecy guarantee is claimed.
- **Documentation:** narrowed README statements about selected factory traps, finite scoring, identity filtering, provider-reported routes and local reservations. The shim is not a general security sandbox.

Changed application-side files in this round: `scripts/model-bakeoff.ts`, `scripts/model-bakeoff.test.ts`, `scripts/bakeoff/contracts.ts`, `scripts/bakeoff/fixtures/structured.json`, `scripts/bakeoff/README.md`, and new `scripts/bakeoff/{rubric,blind,attempt}.ts`. Added evidence under `handoffs/logs/`. No Round 2 production-module edits: `gateway.ts`, roles/settings, image/import/validator production files, package/lockfiles and environment files were left to their authors. The inspected gateway hook signature remained compatible.

### Verification — observed current tree

From `apps/web`:

| Command / check | Observed result |
|---|---|
| `npx vitest run src/lib/ai/model-bakeoff.test.ts --configLoader native --pool threads` | Exit 0: `Test Files 1 passed (1)`; `Tests 41 passed (41)`; duration 3.08s. Log: `handoffs/logs/model-bakeoff-round2-tests.log`. |
| `npm run typecheck` | Exit 0: `> tsc --noEmit`, no diagnostics. Log: `handoffs/logs/model-bakeoff-round2-typecheck.log`. |
| `npm test -- --configLoader native --pool threads` | Exit 0: `Test Files 123 passed (123)`; `Tests 1295 passed (1295)`; duration 4.28s. Counts include other jobs' current edits. Log: `handoffs/logs/model-bakeoff-round2-full-suite.log`. |
| Offline CLI below | Exit 0; known local reservation estimate **$8.611782**, eight candidates skipped (unbounded Jev and seven default-disabled artists). Full output: `handoffs/logs/model-bakeoff-round2-dry-run.log`. |
| In-memory reservation diagnostic, intact comparison | Exit 0: `Physical reservation invariant: PASS; requests sent: 1; comparison intact`. |
| Same diagnostic with `--mutate` | Expected diagnostic failure, tool-observed exit 1: `Physical reservation invariant: FAIL; requests sent: 3; comparison removed in memory`. No disk source mutation; this verifies sensitivity to removing the dollar comparison. |

Exact offline command used:

    node --require ../../handoffs/logs/import-polish-typescript-loader.cjs --require ./scripts/bakeoff/shim.cjs scripts/model-bakeoff.ts --offline

Final dry-run lines:

```text
Total known upper bound: $8.611782; 8 candidates skipped. Unknowns are excluded, never priced as zero.
Reference-image cases: UNSUPPORTED by current generateImage; comparison waits for the image change. Jev remains experimental.
Artist reservations are local estimates; provider-side enforcement of an image dollar cap is UNVERIFIED.
DRY RUN: both --confirm-spend and finite positive --max-usd are required; zero model requests.
```

The estimate increased from $8.415126 because the extra Gatekeeper fixture runs three times, with one possible structured retry per repetition. The mutation diagnostic is `handoffs/logs/model-bakeoff-round2-reservation-mutation.cjs`; run it with the same two preload arguments, replacing the final script path with `../../handoffs/logs/model-bakeoff-round2-reservation-mutation.cjs`, optionally adding `--mutate`.

### Failed or skipped; return to Manager

The first resumed scoring-suite check reported **2 failed / 28 passed**: the mock matched a shorter extractor sentence inside the new lantern summary case, returning the wrong schema. Matching the longest fixture text first corrected this test-provider collision. The scorer/preflight and all 41 final bake-off tests now pass. No outstanding failed acceptance check is being hidden; the mutation run's failure is intentional evidence.

No network or paid call, build, dependency change, database operation, production promotion, deletion or commit was performed. Live price/identity/enforcement claims remain unverified; reference comparison is deferred. OpenSpec validation was not rerun in Round 2 because no spec/task file changed. No new owner question or implementation blocker. Manager: obtain independent re-review before any separately owner-approved real execution. Builder has not approved its own code.

## Round 3 — scoring only (2026-11-22)

**Result:** R1 scoring fixes implemented; independent re-review pending. No changes to the four closed findings or production code.

- Root cause: whole-object comparison graded optional representation details instead of selected facts. Validator rubrics now project rule id/status; null/omitted optional ids and extra attribution do not alter decision agreement. Attribution quality itself is not graded. Extractor and beat rubrics likewise declare their scored fields.
- Limits now match a set of required constraint assertions, accepting split/reordered items. Text matching normalizes Unicode apostrophes/quotes, dash variants, whitespace and case; both faulty `['?]` possession patterns were corrected. Added the four concrete summary paraphrases. Normalized extraction evidence and equivalent values are also tested.
- Prose outside the finite rubric without a recognized forbidden fact is `ungraded`, needs review, never wrong. Metrics expose `needsReview`; reports show ungraded exclusions separately from agreement and degradation. Parse failures remain separate no-answer counts. A report test observes 12 graded answers plus 12 ungraded exclusions, rather than treating the latter as disagreements. README documents this policy.
- Imported all 25 additional Reviewer probes into `scripts/bakeoff/fixtures/reviewer-probes.json` and parameterized tests. All match their intended scores: the seven formerly rejected correct answers score 1, and deliberately wrong probes remain 0. Earlier wrong-answer probes still pass. Added split/reordered constraints, optional attribution, punctuation/case normalization, unknown prose and report-denominator tests.

Scope: `scripts/bakeoff/{rubric,contracts}.ts`, scoring rubrics in `fixtures/structured.json`, the new probe fixture, `scripts/model-bakeoff.ts` scoring/report fields, script tests and README. No production edits, gateway/role/package changes, network or paid calls.

### Round 3 verification

From `apps/web`, all final commands exited 0:

| Command | Real output / evidence |
|---|---|
| `npx vitest run src/lib/ai/model-bakeoff.test.ts --configLoader native --pool threads` | `Test Files 1 passed (1)`; `Tests 70 passed (70)`; duration 1.50s. `handoffs/logs/model-bakeoff-round3-tests.log`. |
| `npm run typecheck` | `> tsc --noEmit`, no diagnostics. `handoffs/logs/model-bakeoff-round3-typecheck.log`. |
| Offline CLI with the same loader/shim as Round 2 | `Total known upper bound: $8.611782; 8 candidates skipped. Unknowns are excluded, never priced as zero.` Ends `DRY RUN: both --confirm-spend and finite positive --max-usd are required; zero model requests.` `handoffs/logs/model-bakeoff-round3-dry-run.log`. |

The estimate is unchanged; this round changes grading, not model-call counts or pricing. Exact offline command:

    node --require ../../handoffs/logs/import-polish-typescript-loader.cjs --require ./scripts/bakeoff/shim.cjs scripts/model-bakeoff.ts --offline

During implementation, typecheck first reported `TS2322: Type 'number' is not assignable to type 'Score'` in the dummy-contract test; changing its boolean-to-number conversion to explicit 0/1 resolved the new score-union mismatch. The Reviewer probe log was UTF-16; the initial UTF-8 read raised `UnicodeDecodeError`, then BOM-aware decoding imported all 25 cases. No outstanding failing check. Full-suite/build/OpenSpec checks were not run in this scoring-only dispatch; no spec change, live call, dependency, database operation, deletion or commit was made.

**Next:** Manager requests independent R1 re-review. No owner scope question or new implementation blocker. Ungraded answers require human review; finite rubric coverage is not general semantic verification. Builder has not approved its own changes.

## Round 4 — structured decisions and human text review (2026-11-22)

**Result:** Scoring-only fixes implemented; independent re-review pending. Root cause was treating affirmative substring matches as proof of mandatory constraints. Removed all affirmative pattern/substring credit rather than adding a blacklist.

Every score now contains structured `decision` agreement, independent `text` status (`credited`, `needs-review`, `wrong`), overall outcome and ungraded paths. Text credit requires normalized whole canonical strings or an exact listed canonical set. Existing forbidden facts/patterns may mark text wrong; other unmatched text needs a person. This applies to reasons, limits, summaries, evidence and free-form diff values. Structured projections retain rule flags, labels, numeric/boolean values and identifiers; they do not infer text meaning.

Per-model `organizer/scoring-summary.json` and the report print decision rates with numerator/denominator, fully agreed, text-review and wrong counts with case denominators. Text-only cases are outside the decision-rate denominator. Parse failures count in wrong and are also shown as no answer; unrun cases are excluded. Per-case metrics retain both score parts. Each model gets `organizer/text-review-<model-hash>.json` with case id, repeat/role, expected canonical forms and the answer. README directs a person to judge text quality from that file; automatic text matching is not a semantic-quality assessment.

The four wrong constraint answers (negated, optional, either/or and waived) keep agreeing labels but receive no text credit. Fresh correct “Brace the leap…” / “Deduct one point…” wording needs review rather than scoring wrong. Exact canonical forms, normalized strings and reordered complete canonical sets are credited; subsets/supersets and partial strings are not. A mixed mocked run verifies 60/63 decision agreement, 69/75 fully agreed, 3/75 text review and 3/75 wrong, with one review file for the model across roles.

### Imported probe expectations

All original answers are retained. `originalWanted` preserves the prior numeric expectation. Of the 25 probes, 13 wrong outcomes remain wrong and four exact canonical outcomes remain fully agreed. These eight former automatic credits now require text review:

| Probe | Why text is no longer automatically credited |
|---|---|
| `moderator-0` | Unlisted equivalent reason; decision still agrees. |
| `gatekeeper-0` | Unlisted equivalent reasoning; decision still agrees. |
| `gatekeeper-4` | Split limits are not a listed complete canonical set. |
| `summarizer-0` | Possession paraphrase/ownership-change text was accepted by patterns. |
| `summarizer-1` | Passive lantern paraphrase was accepted by patterns. |
| `summarizer-2` | Gate/route paraphrases were accepted by patterns. |
| `summarizer-3` | Unopened-letter/seal paraphrases were accepted by patterns. |
| `beat-3` | New free-text evidence wording is not a canonical reason. |

Older tests that credited the straight-apostrophe transfer paraphrase or arbitrary correct-attribution explanations now expect text review as well. Decision-only assertions remain separate. No new positive patterns or probe-specific canonical forms were introduced to regain those credits.

### Round 4 verification

From `apps/web`, all final commands exited 0:

| Command | Real output |
|---|---|
| `npx vitest run src/lib/ai/model-bakeoff.test.ts --configLoader native --pool threads` | `Test Files 1 passed (1)`; `Tests 78 passed (78)`; duration 1.61s. `handoffs/logs/model-bakeoff-round4-tests.log`. |
| `npm run typecheck` | `> tsc --noEmit`, no diagnostics. `handoffs/logs/model-bakeoff-round4-typecheck.log`. |
| Offline CLI with the existing loader/shim | `Total known upper bound: $8.611782; 8 candidates skipped. Unknowns are excluded, never priced as zero.` Ends `DRY RUN: both --confirm-spend and finite positive --max-usd are required; zero model requests.` `handoffs/logs/model-bakeoff-round4-dry-run.log`. |

Exact offline command:

    node --require ../../handoffs/logs/import-polish-typescript-loader.cjs --require ./scripts/bakeoff/shim.cjs scripts/model-bakeoff.ts --offline

The estimate is unchanged: scoring changes add no generation calls. The first transitional suite reported **4 failed / 66 passed** because older tests still expected automatic paraphrase/split-constraint credit; those expectations were updated to the Manager's new policy. Final 78-test suite passes, including all 25 imported expectations and the four wrong-constraint regressions.

Changed only scoring code/fields in `scripts/bakeoff/{rubric,contracts}.ts` and `scripts/model-bakeoff.ts`, structured/probe fixture rubrics, script tests, README and handoff evidence. No production, gateway, turns, image or package files changed by this round. No network/paid call, build, full-suite run, database operation, deletion or commit. No new owner scope question. Manager: request independent scoring re-review; human text grading and all real-run/promotion gates remain open. Builder has not approved its own changes.

## Round 5 — report accounting only (2026-11-22)

**Result:** Accounting fixes implemented; independent re-review pending. R1 scoring remains unchanged and closed.

Root cause: early loop exits discarded later planned jobs, while the candidate table treated zero-attempt placeholders as wrong. Added an explicit terminal state to every admitted planned case: `sent-fully-agreed`, `sent-text-review`, `sent-wrong`, `not-sent-reservation-refused`, or `not-sent-run-stopped`. A sent parse failure is sent-wrong; an unsent refusal has null parse/score fields. Later stopped jobs now receive unsent ledger entries instead of disappearing.

New `scripts/bakeoff/case-accounting.ts` derives the five counts and asserts their sum equals the independently planned logical-case count. It also rejects missing or duplicate case keys. A mismatch prevents report completion. Both report tables, `organizer/model-metrics.json` and `organizer/scoring-summary.json` use these counts; `organizer/metrics.json` retains each case's state. Only sent rows enter decision, parse, wrong and latency denominators. Preflight-excluded candidates explicitly have zero admitted planned cases and retain their exclusion reason. Existing content scores and separate billing/routing disqualification flags are unchanged.

Regression evidence (all five counts are asserted, including zeros):

| Scenario | Sent fully | Sent text review | Sent wrong | Unsent refusal | Unsent earlier stop | Planned |
|---|---:|---:|---:|---:|---:|---:|
| Ceiling refuses third judge case | 2 | 0 | 0 | 1 | 48 | 51 |
| Billing check stops after second sent case | 2 | 0 | 0 | 0 | 49 | 51 |
| Route check stops after second sent case | 2 | 0 | 0 | 0 | 49 | 51 |
| Clean judge run | 51 | 0 | 0 | 0 | 0 | 51 |
| Parsing exhausted after sent requests | 0 | 0 | 51 | 0 | 0 | 51 |

Tests compare case metrics, model metrics and scoring-summary totals, inspect both report views, and verify that missing/duplicate entries throw the accounting assertion.

### Round 5 verification

All final commands from `apps/web` exited 0:

| Command | Real output |
|---|---|
| `npx vitest run src/lib/ai/model-bakeoff.test.ts --configLoader native --pool threads` | `Test Files 1 passed (1)`; `Tests 84 passed (84)`; duration 2.00s. `handoffs/logs/model-bakeoff-round5-tests.log`. |
| `npm run typecheck` | `> tsc --noEmit`, no diagnostics. `handoffs/logs/model-bakeoff-round5-typecheck.log`. |
| Offline CLI below | `Total known upper bound: $8.611782; 8 candidates skipped. Unknowns are excluded, never priced as zero.` Ends `DRY RUN: both --confirm-spend and finite positive --max-usd are required; zero model requests.` `handoffs/logs/model-bakeoff-round5-dry-run.log`. |

    node --require ../../handoffs/logs/import-polish-typescript-loader.cjs --require ./scripts/bakeoff/shim.cjs scripts/model-bakeoff.ts --offline

No observed failing verification in this round. The unchanged estimate reflects no changes to fixtures, prices or call counts. Only the runner's case ledger/report aggregation, new accounting helper, script tests and handoff evidence changed. No scoring, production, gateway, turn, moderation, image or package files changed by this round. No network/paid call, full-suite/build run, database operation, deletion or commit. No new owner question. Manager: request independent accounting re-review; Builder has not approved its own changes.
