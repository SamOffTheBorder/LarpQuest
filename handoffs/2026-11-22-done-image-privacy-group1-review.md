# Done note: image privacy group 1 review

**By:** Codex, Reviewer lane (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-image-privacy-group1.md`

## Result
Done: independent source review and required checks completed; **CHANGES NEEDED**. The fresh chapter-image projection repairs the original direct-input leak, but accounting and other media paths do not satisfy the handoff's every-path/every-attempt claims.

## What was done
- Read the shared/project rules, Builder handoff/done note, original F2, image design D1 and binding amendments, image-prompts spec, scoped implementation/tests, callers, media/input/storage paths and relevant SQL policies.
- Ran the five-file image suite, typecheck, full suite, and actual-module probes with synthetic HTTP responses. No source changes, network, provider calls, database commands, build, deletion or promotion.
- Review claim: this handoff's read-only review and the note/log files below; completed and returned to Manager. `STATUS.md` was left untouched because this handoff permits only the done note and logs.

## Review
**Reviewer:** Codex Reviewer, independent session from the Builder. Findings below are review results, not implemented fixes.

### F1 — P1, fix-now: prompt-writing attempts still lose usage and billed HTTP costs

`apps/web/src/lib/engine/image-prompts.ts:187` uses `callStructured`, whose request at `apps/web/src/lib/ai/gateway.ts:512` and response decoding at `:551` are outside any attempt-level accounting catch. Transport rejection and invalid HTTP JSON therefore escape with **zero usage entries**. The HTTP-error branch at `:537` writes an entry but hardcodes all billing values to zero, even when the returned body has usage. This predates the patch in the shared gateway, but task 1.2 explicitly requires repair for every image text attempt; switching to summarizer alone does not meet that requirement.

Actual-module probes: transport = 1 request/0 entries; invalid JSON = 1 request/0 entries; HTTP 400 with 9 input tokens, 2 output tokens and $0.04 = 1 entry with 0/0/$0. Renderer transport/invalid JSON correctly produce one failed illustrator entry; billed remote URL/missing image/HTTP error pass the focused tests. Request an attempt-accounting fix coordinated with the gateway owner, plus these missing image-text regressions. Preserve exactly one recorder invocation per submitted request.

### F2 — P1, fix-now: video remains an unprojected raw-prose and null-payer bypass

`apps/web/src/inngest/functions/generate-chapter-video.ts:104` passes raw `chapterResult.data.prose` to `generateVideo`, bypassing `image-context.ts`; a recognized GM-note paragraph goes straight to the external provider. At `:94`, `:97` and `:98` it also uses the GM-first story-key resolver and null payer for usage/budget, without loading/refusing a missing owner. Request and retry routes both reach this job. The source image can additionally be a legacy illustration whose prompt was unsafe.

`apps/web/src/lib/ai/media-gateway.ts:204`, `:232` and `:252` leave video submit/JSON/result-fetch transport errors outside accounting; failure charges are always recorded as zero. This is existing code, outside the Builder's enumerated edit files, but is an explicit Reviewer question and prevents claiming all media inputs/attribution are repaired. Manager should dispatch a separately scoped video repair or explicitly narrow the closure claim; this review did not edit video code.

### F3 — P2, fix-now: structured retry spends without another budget check

`apps/web/src/lib/ai/gateway.ts:499` checks budget once before the retry loop at `:511`. A billed malformed first response may exhaust the owner's/story's cap, but `:512` submits the second attempt without checking again. Probe: 2 submitted requests, 2 failed usage entries, **1 budget check**. This is not the later concurrent-reservation problem: a sequential second request can already be refused using the recorded spend. Image prompt attempts need a budget check per physical attempt. The current tests assert budget-factory attribution, not retry admission.

### F4 — P2, fix-now: disabled prompt work clears existing stored prompts

`apps/web/src/lib/engine/image-prompts.ts:164` returns `[]` on illustration-off, but `:115` unconditionally writes that value to `chapters.image_prompts`. A stale/reclaimed prompt job with existing prompts therefore clears them merely because the flag was disabled. Completed image rows survive, but later manual regeneration reads this cleared array (`chapter-illustration.ts:167`) and refuses. Return a skipped outcome distinct from a successful generated result and preserve existing prompts. Add a disabled-job test seeded with nonempty prompts; the current disabled composition fixture starts at null and blesses `[]`, so misses this loss.

### F5 — P1, owner-decision: legacy prompt reuse remains unsafe until provenance handling lands

`apps/web/src/lib/engine/chapter-illustration.ts:167`, `:174` and `:218` reuse stored prompt strings after only recognized-note stripping. A legacy generated string such as `The masked visitor is secretly SYNTHETIC_SECRET.` passes unchanged, is copied into new member-readable rows on regeneration, and reaches the renderer. The Builder accurately reports this; it is not repaired by moving the stripping call into a shared helper. Existing `chapter_images.prompt` is not updated when its cleaned variant is rendered, either.

The Builder was explicitly told to report existing rows rather than rewrite them, and provenance migration belongs to task 2.4. No cleanup or migration is requested within this completed dispatch. Manager must decide how to keep these paths from rendering unverified legacy strings before later provenance handling, or record that group 1 closes only **new prompt generation**, not every F2 reuse path. Keep legacy inventory/review private; do not bulk regenerate. No new owner permission for source fixes is requested here.

## Answers to the review questions

### 1. Input and prompt-storage inventory

| Path | Projection / remaining exposure |
| --- | --- |
| `runOneImagePromptGeneration` -> private `generatePrompts` -> summarizer `callStructured` | Uses `buildImagePromptUserPrompt` -> `projectImageContext`. Includes old queued/claimed prompt jobs because they reread chapter prose. No production caller/draining route found; the implementation remains dormant unless invoked. |
| New prompt output -> `chapters.image_prompts` -> inline `queueChapterIllustration` -> `chapter_images.prompt` -> `generateChapterImage` | Output and render strings pass `projectImageRenderPrompt`; original private inputs are excluded for fresh generation. Stored prompts remain member-readable under chapter/image RLS. |
| `regenerateChapterImages` and direct `generateChapterImage` | Shared string stripping only; no safe-source provenance for legacy strings (F5). These are exported engine functions; no additional production caller/UI retry endpoint found. |
| `requestChapterVideo` / `retryChapterVideo` -> Inngest worker -> `generateVideo` | Raw chapter prose, no projection (F2). No separate text prompt writer. |
| `scripts/model-bakeoff.ts:309` -> `generateImage` | Bypasses projection, story id null, script key, evaluation usage and runner-specific admission; gateway budget injection is a no-op. Inputs come from original synthetic artist fixtures, not campaign/story data. This is an explicit consent-gated evaluation path, not an owner-attributed production story call. Never run here. |
| Entity reference images / imported portraits | Upload, signed read and campaign sync only; no image-generation call found. `entities/actions.ts:65` calls `character_designer` with sheet/canon/request/reference URLs and Zod output; this writes character advice/appearance, not an image prompt or rendered image. It bypasses this projection but is a different model task. |
| Voice Lab | `voice-lab-render.ts:63` sends roster data to localhost, and `:91` sends supplied Markdown to localhost for audio rendering. Snapshot route restricts owner/GM, includes entity names/descriptions; it does not call an image/video gateway or build image prompts. External Voice Lab internals were not supplied/inspected; no claim about its own providers. |

No other `generateImage`/`generateVideo` production call sites were found in `apps/web/src` or scripts. Legacy completed prompts/assets remain readable; this code does not sanitize them retroactively.

### 2. Projection and public names

The entity query itself selects only `id, story_id, type, name`, with both `.eq('story_id', storyId)` and `.in('id', touchedIds)` (`image-prompts.ts:171`); empty touched ids skip the query. The pure projection checks story/id again. All `data` is excluded, including visual fields; current schema has no authoritative audience metadata. This conservative fallback is authorized by the Builder handoff.

Names/types are already public to all story members: `entities.ts:138` lists all story entities after membership check, and the entity list displays names/types without reveal-status filtering. No distinct hidden/unrevealed-name entitlement was found. A secret-looking name is already member-visible under this app's current rules; the patch creates no additional name permission.

The parser recognizes only paragraphs beginning with bold `**GM note ...:**` (`gm-notes.ts:33`). Plain `GM note:`, other markup, and a continuation after a blank paragraph survive. Probes demonstrate this. The member chapter reader uses the same parser, so these formats also survive the existing public reader; this is a parser/privacy-contract limitation, not evidence of a new mismatch between the reader and the image projection. Chapter title and summary are not queried or passed, so neither is an additional image-text source. Design explicitly excludes semantic secrecy of otherwise published fiction.

### 3. Output, stored rows and errors

Fresh output is Zod-validated and stripped before storage; with only projected public input there is no source path for current private tables/fields to be copied. A malicious model can invent a secret but is not supplied those excluded sources. Retry context includes the rejected model response and validation error, not a separately loaded private source. `usage_log` contains accounting metadata, not prompt text. Prompt queue `last_error` and image `error` store error messages; HTTP text errors may include provider body text and the queue is member-readable. Do not treat this as sanitized diagnostics or log provider/private payloads; the current patch does not supply private input to that fresh text call.

F5 covers prior strings. No database inspection was authorized: actual stored contents are **unknown**. Manager can use the Builder's two read-only inventory queries (all nonempty `chapters.image_prompts`, all non-null `chapter_images.prompt`, ids/story/status/timestamps only), then review candidates in an authorized private session. No date/marker search proves provenance; paraphrased secrets lack the note marker.

### 4–5. Payer, keys, budgets and usage

Fresh image text and every chapter render load a nonempty current owner, resolve `resolveUserApiKey(ownerId)`, refuse an empty returned key, and inject that real id into budget and usage. Renderer checks budget before its fetch; text checks before its first fetch, with F3 on retry. A changed owner before invocation is reloaded and charged; current tests simulate that, not an ownership change during awaits or between text attempts. There is no captured-payer snapshot or atomic owner/key recheck; that is explicitly deferred to later jobs/admission work. Null no longer bypasses either scoped image call site, but video still does (F2).

Compared with HEAD, image calls change from GM -> owner -> platform key selection to owner -> platform. If GM and owner both have keys, billing moves from GM to owner; if only GM has a key, it moves to platform (or refuses if absent). Recorded user spend changes from unattributed to owner even when platform pays the provider. This is deliberate payer repair, not equivalent provider billing behavior. A missing owner-specific key alone does not refuse when platform fallback exists; an unreadable encrypted owner key also falls back via the existing resolver.

Exactly one renderer recorder invocation occurs on observed success/billed failure and probed transport/invalid JSON paths; renderer role is illustrator. Text role is summarizer; schema-invalid outputs record both attempts, but F1 remains. Video uses videographer with the gaps in F2. Actual durable exactly-once rows are **not established**: `usage.ts:26` inserts without an attempt id and logs/swallow DB errors; ledger/idempotency are later tasks. The tests prove recorder calls, not reliable DB persistence.

### 6–7. Behavior and publication

Narrowing fields loses entity-only appearance, gear, species, identities, status and other descriptive facts unless stated in prose, plus untouched-entity background. The system prompt still asks for entity-data traits despite receiving none; no additional private data is read to satisfy it. Summarizer selection changes the configured text model from the old illustrator role, intentionally. Key/payer changes and missing-owner/key refusals are additional intended functional changes. F4 is an unintended stored-prompt loss.

Existing test changes match the Builder's list: Phase 8 disabled expectation generated prompts -> `[]`; illustration success/regeneration fixtures explicitly opt in; owner/key fixtures added; malformed-output expectation `unparseable` -> typed gateway `failed validation`. Role in the malformed mock changes illustrator -> summarizer. No old success-content assertion was weakened to allow secret input. The disabled no-call behavior is justified, but the null-start fixture cannot justify clearing existing prompts (F4).

No new refusal/error blocks, fails or rolls back publication: no new publication caller/import was added, and these workers operate after chapter creation. Image errors update their own queue/image status only, except successful/disabled prompt handling updates `image_prompts`. The prompt worker still marks complete before unchecked chapter persistence; durable finalization/producer activation are explicitly later scope, not claimed fixed. No group-1 migration or publication-function change exists.

### 8–9. Test strength and constraints

The end-to-end sentinel test echoes actual intercepted text input into stored and rendered strings, and would catch bypassing prose/entity projection on that path. Pure projection tests independently catch exact sample notes, data, touched ids and foreign-story ids. They do not prove every caller uses the helper. Payer/key/disabled/usage tests would generally still pass if privacy projection were bypassed, because they test other contracts. The DB mock's `.in()` ignores filters: defensive projection is tested, query-level touched filtering is established by source review, not those tests.

No tests cover legacy paraphrased secrets, raw video notes, text transport/HTTP JSON accounting, per-retry admission, disabling with existing prompts, or mid-attempt ownership changes. The baseline log is credible evidence for its one selected original-code sentinel regression: exit 1, one failure/15 skipped, received raw note and private/unknown/foreign sentinels. It does not establish failures for all new tests or prove a real provider copied secrets. Source replacement/restoration was reported by Builder, not repeated here because source writes were forbidden.

No new genre/universe/media-type branch or hardcoded call-site model id was found. Existing manga/anime style instructions and image/video transports predate this repair. Prompt structured output uses Zod and one error-appended retry. Provider media envelopes remain TypeScript casts, not Zod schemas; their existing binary/URL transport validation is separate from the prompt-writer structured-output schema. V2 descriptors, cap-zero, references and new lifecycle/accounting remain explicitly deferred, not accepted by these 52 tests.

## Checks

All app checks ran from `apps/web`; log paths below are relative to `handoffs/logs/`.

| Check | Result | Real output / evidence |
| --- | --- | --- |
| Required five-file `npx vitest run ... --configLoader native --pool threads` | PASS, exit 0 | `Test Files 5 passed (5)`; `Tests 52 passed (52)`; `2026-11-22-image-privacy-review-focused.log`. |
| `npm run typecheck` | PASS, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics; `2026-11-22-image-privacy-review-typecheck.log`. |
| `npm test -- --configLoader native --pool threads` | FAIL, exit 1 | `Test Files 1 failed / 122 passed (123)`; `Tests 27 failed / 1254 passed (1281)`. Failures in `src/lib/ai/model-bakeoff.test.ts` (imports script tests): `Invalid known-answer scoring: summarizer-1` and `expected ... length of 24 but got 25`; `2026-11-22-image-privacy-review-full.log`. Other jobs are mid-edit; no attribution to this patch or fix attempted. |
| Actual-module mocked probes | PASS as diagnostic execution, exit 0; confirms failures F1/F3 | `node handoffs/logs/2026-11-22-image-privacy-review-probes.cjs`; output in matching `.log`. Exact request/entry/budget counts and stripping examples recorded above. No network/database. |
| Original-code baseline | Existing evidence inspected, not rerun | `2026-11-22-image-privacy-baseline.log`: exit 1, one failed/15 skipped; recognized note/private field/foreign sentinels in intercepted prompt. |
| OpenSpec validation | Not rerun | Builder reports valid; reviewer dispatch requested tests/typecheck/full suite only. Tasks 1.1/1.2 remain unchecked. |
| Build, SQL/RLS/advisors, stored-row inspection, real rendering | SKIPPED as prohibited | Static SQL/source inspection only; no live state or provider billing verified. |
| Graphify index | SKIPPED | No `graphify-out/graph.json`; building an index would exceed allowed note/log writes. Direct source tracing used. |

## Failed or skipped

Full suite fails as recorded above; no rerun without a new change or resolved cause. Runtime privacy/accounting probes intentionally expose current shortcomings; their exit 0 means diagnostic execution succeeded, not acceptance. Exploratory path lookups initially used nonexistent portrait/voice-lab engine files and PowerShell-incompatible wildcard paths; repository-wide `rg` and the actual located files resolved those searches. No app/source/spec/config files were changed. No gates cleared.

Files written: this note, the three check logs, and `handoffs/logs/2026-11-22-image-privacy-review-probes.cjs` plus its `.log`; done-note log append only.

## Questions for the owner

Through the Manager only: F5's legacy dispatch/provenance decision remains open. Manager should also decide the explicit video repair scope before describing F2 as closed across all media. No interactive approval was requested in this unattended review.

## Next

Manager: dispatch F1/F3 to the shared gateway owner, F4 to the image Builder, and separately scope F2 video work. Preserve F5 as an explicit deferred exposure with an activation decision, rather than asserting legacy strings are safe. Resolve unrelated bake-off failures before full-suite acceptance. Obtain independent re-review; do not mark tasks 1.1/1.2 accepted or promote this patch on this note.

**Verdict: CHANGES NEEDED.**

## Re-review 1 — 2026-11-22

**Verdict: CHANGES NEEDED.** F1–F4 are closed for the binding round-2 scope. F5's normal regeneration and direct-row refusal are repaired, but the in-memory proof does not establish fresh projected generation in the same call.

Read the binding Manager handoff `2026-11-22-builder-image-privacy-group1-round2.md`, the round-2 done note, all listed production/test changes, structured/streaming caller inventory, and the bake-off's hook call sites. This section supersedes the earlier per-finding status; earlier evidence is retained intact. No source/spec/config edits, network, database, provider calls, build or promotion.

### Per-finding status

| Finding | Status | Independent evidence / current lines |
| --- | --- | --- |
| F1: structured-attempt usage | **Closed** for `callStructured` | `apps/web/src/lib/ai/gateway.ts:513` wraps the actual fetch to track submission; `:543` reads HTTP-error usage, `:551` decodes successful responses, and `:555` records failed submitted requests once before rethrowing. Schema-failure and success recording remain separate at `:574` and `:604`. Original probes now give one request/one failed entry for transport and invalid JSON, and HTTP 400 preserves 9/2/$0.04. Ninety additional role/scenario probes find no double recording. |
| F2: video input/payer/accounting | **Closed** under Manager decision 2 | `apps/web/src/inngest/functions/generate-chapter-video.ts:80` refuses missing owner, `:82` resolves owner's OpenRouter key, `:83`/`:85` refuse missing resolved/direct-provider keys before generation, `:105`/`:106` attribute usage and budget to owner, and `:112` projects only cleaned prose with no entity data. Only illustration storage path is selected, never its prompt. `apps/web/src/lib/ai/media-gateway.ts:211` submits after budget admission, `:224` reads billing, `:233` downloads the result, and `:240`/`:247` are mutually exclusive failed/success usage paths. Worker tests and independent actual-gateway video probes pass. The actual video Authorization credential remains the existing deployment video key, as the binding decision/Builder note explain; the OpenRouter owner key is resolved/refused but is not a direct-video-provider credential. |
| F3: retry admission | **Closed** | `apps/web/src/lib/ai/gateway.ts:508` runs budget admission inside each structured attempt. Original probe observes two requests/two checks/two entries for exhausted schema retries. Focused cap regression observes two checks but only one submitted request/one billed entry when the retry is refused. |
| F4: disabled prompt preservation | **Closed** | `apps/web/src/lib/engine/image-prompts.ts:116` returns `skipped: true` before the chapter write at `:117`; disabled generation returns null. Existing nonempty stored prompts survive and chapterWrites remains empty in the regression at `image-prompts.test.ts:420`. Phase 8 preserves its original null instead of replacing it with `[]`. |
| F5: old stored strings / fresh provenance | **Not closed** | Normal regeneration (`apps/web/src/lib/engine/chapter-illustration.ts:154`–`:161`) no longer loads stored prompts and calls the real projected generator. Exported direct rendering (`:170`) cannot pass a fresh string to private `renderChapterImage`; `:198` refuses it. However the exported arbitrary-string mint at `apps/web/src/lib/engine/image-context.ts:61` can certify any caller-supplied legacy string, and `chapter-illustration.ts:131` trusts that certificate. See the remaining finding below. |

### Remaining finding — F5, P2, fix-now: proof can be minted without generation and reused

`apps/web/src/lib/engine/image-context.ts:61` exports `projectGeneratedImagePrompts(chapterId, storyId, prompts)`. It strips recognizable note paragraphs, freezes the supplied array, and registers it at `:63`; it neither runs nor verifies a projected text generation. `hasProjectedPromptProvenance` at `:67` checks only identity/chapter/story, without consuming or expiring the proof. Thus this proof can be satisfied by **anything invoking this exported helper**, not just fresh projected generation. An unmarked private string from a legacy row remains unchanged.

Independent actual-module probe called the mint with `LEGACY_UNMARKED_SECRET copied from an old stored prompt`, then called real `queueChapterIllustration` twice with that same proof. The real queue/renderer orchestration inserted two new rows and supplied that string twice to the mocked provider boundary, with **zero fresh text-generation calls**. All database/storage/provider operations were fakes. Evidence: `handoffs/logs/2026-11-22-image-privacy-rereview1-extra.cjs` and matching `.log`.

This is a module-contract hole, not a demonstrated unauthenticated endpoint exploit: source search finds `generatePrompts` is the only current production issuer. The current normal pipeline is safe, and ordinary stored arrays are rejected. Nevertheless the binding same-call provenance claim and the user's explicit proof question cannot be answered affirmatively. Encapsulate issuance with actual generation and keep arbitrary-string certification unavailable to dispatch callers; tie the handoff to one dispatch if claiming same-call use. Do not treat this as a need for a migration or change unrelated files. Add a regression for arbitrary legacy certification and proof reuse, rather than only testing copied-array identity. No source fix was made in this review.

### Shared gateway effects on other callers

The shared `callStructured` change is independent of role. Reviewed its callers for Gatekeeper, validator, extractor, moderation, memory generation/arc compaction, universe compression, research/advisor, world pitch/schema edit, arc planning, beats, premise and character design. They keep their supplied role/config/system/user/schema/reference arguments. No call-site body or schema was changed by these accounting edits. The gateway's first request still has the same role-resolved model, messages/reference-image parts, temperature 0.1, 8,000-token ceiling, schema response format and routing. `MAX_STRUCTURED_ATTEMPTS` remains 2 (`gateway.ts:133`); parsing/extractJson, Zod validation, validation-error/previous-response retry framing and final `StructuredOutputError` remain in place. Transport/invalid HTTP JSON still rethrow their existing error; HTTP errors still use `errorForProviderResponse`, now after retaining their billing data. Existing typed HTTP-error and schema-retry tests pass.

The additional probe runs `callStructured` for **all 15 declared role values**, six scenarios each: success, invalid-schema then success, schema exhaustion, transport rejection, invalid HTTP JSON and billed HTTP error. All **90 scenarios pass** exact request/entry/budget/hook-count assertions; retry success records failed then successful entries, schema exhaustion stays at two attempts with `StructuredOutputError`, and billed errors retain their charge. This verifies the shared transport independently of each caller's business schema; it is not a claim that image/video/embedder/narrator roles normally use this structured API.

For a call that remains within budget, the extra admission check changes only the number of budget reads before a retry: it does not alter request content, model, output or retry count. It intentionally refuses a retry when spend reaches cap; a failed budget lookup also fails closed. Budget/hook refusal before fetch records zero attempts. A schema-success call still checks once.

The optional evaluation hooks remain present and forwarded through the new dependency wrapper. `beforeAttempt` still executes at `gateway.ts:332` before the physical fetch, once per attempted dispatch; strict-routing fields at `:375`/`:378` are retained. The role matrix verifies both admitted retries and strict request fields; focused tests verify hook refusal produces no fetch/usage entry. Bake-off continues passing `beforeAttempt: reserve, strictRouting: true` for structured calls (`scripts/model-bakeoff.ts:318`) and narration (`:323`), with its no-op general budget; its own reserve still admits each physical request. Full-suite bake-off tests pass in this observed run.

Actual narration in `turns.ts:774`, `baseline.ts:118` and `chapter-revision.ts:180` uses **streamNarration**, not `callStructured`; embeddings use **embedText**. Neither implementation is changed by this round's structured accounting work. Therefore it does not newly guarantee every streaming/embedding transport failure is recorded: their pre-existing request/decode accounting gaps from the first review are not repaired by this patch. No new regression in those paths was found. The 90-scenario structured-role matrix must not be represented as testing real SSE narration or embedding transport. Likewise “one usage row” here means one recorder invocation: existing `usage.ts` still swallows insertion failures and has no durable attempt id; later accounting work remains necessary for reliable exactly-once persistence.

### Video, legacy lifecycle and publication limits

Video tests intercept the worker to verify clean public prose, no stored illustration prompt selection, owner attribution and all three missing-owner/key refusals. Actual video gateway probes independently verify one usage entry for success, submission transport, invalid JSON, billed HTTP error and billed result-download failure. Asset download is part of one submitted generation, not another model attempt; returned generation usage is retained if download fails. The focused suite additionally covers incomplete/billed generation and failed result HTTP/body reads. No provider call is made after budget refusal.

Ordinary existing stored strings are no longer dispatched by the discovered regeneration/direct-row paths, nor copied by regeneration. Historical rows/assets remain readable and untouched. The counterexample above concerns the exported proof issuer and replay. After simulated module reload (WeakMap loss), an old batch is rejected and direct rendering of a queued row returns `failed` with `Image prompt provenance is unverified; regenerate from current public prose.` with zero additional renders. A legitimate fresh render interrupted by process restart also loses its proof and cannot resume from the stored string; explicit regeneration must create fresh text and a new dispatch. This availability loss is the documented fail-closed interim behavior accepted by the Manager's no-migration decision; durable provenance/recovery remains tasks 2.4/4.2. A crash after provider submission still needs later accounting/reconciliation, not blind rerender.

No new image/video work is added to publication or its response path. Image worker/regeneration and Inngest video paths remain separate; their new refusals update their own statuses and cannot roll back chapter publication. Shared gateway budget failures still propagate through their existing callers (including generation before publication), intentionally as the existing spend-stop contract requires; these edits introduce no downstream media wait into publication. New exception branches do not delete/modify submissions or published prose. Phase 8 publication-isolation tests pass. No new genre/universe/media-type conditional or hardcoded model id was found.

### Independent checks

Logs are under `handoffs/logs/`, prefix `2026-11-22-image-privacy-rereview1-`.

| Check | Observed result |
| --- | --- |
| Focused: gateway, media-gateway, image-context, image-prompts, chapter-illustration, phase-8-exit-criterion, generate-chapter-video and chapter-video tests; native loader/threads | **PASS**, exit 0: `Test Files 8 passed (8)`; `Tests 117 passed (117)`; `focused.log`. |
| `npm run typecheck` | **PASS**, exit 0: `> tsc --noEmit`, no diagnostics; `typecheck.log`. Builder's earlier bake-off type failures are not present in this run. |
| `npm test -- --configLoader native --pool threads` | **PASS**, exit 0: `Test Files 124 passed (124)`; `Tests 1350 passed (1350)`; `full.log`. No failing files observed. Tree contains concurrent jobs; these are the actual current totals. |
| Original reviewer probes, rerun unchanged | **PASS diagnostic execution**, exit 0; `probes.log`. F1/F3 request/usage/budget counts are repaired. Recognized-note-only string stripping still has its documented limitations. |
| Additional actual-module role/video/provenance/restart probes | **PASS diagnostic execution**, exit 0; `extra.log`. Ninety structured scenarios and five video cases pass; provenance probe reproduces the remaining F5 weakness, and restart probe confirms refusal. Exit 0 is not approval of the reproduced weakness. |
| Build, network, database inspection, paid calls, source edits | **SKIPPED** as instructed. No hosted/local stored rows inspected. Manager's local empty-row report is noted, not independently verified here. |

All requested review checks completed; no check failed operationally. F5 remains a source-contract finding despite the green suites. Existing tests deliberately mint sample batches directly, so they cannot demonstrate that proof issuance requires a real fresh generation.

**Next:** Manager should route the remaining F5 proof-issuance/dispatch-lifetime issue to the Builder, retain tasks 1.1/1.2 pending acceptance, and request a bounded re-review. No new owner question, gate clearance or promotion. **CHANGES NEEDED.**

## Re-review 2 — 2026-11-22 — F5 only

**Verdict: APPROVE.** F5 is closed. F1–F4 remain closed and their reviewed implementations are unchanged by this round. Approval is for this bounded privacy repair; unrelated suite/typecheck failures below remain observed failures, not a clean-tree or promotion claim.

Read the Round 3 section of `2026-11-22-done-image-privacy-group1-round2.md`, the three changed implementation files and their tests; rechecked gateway/media/video and disabled-job protections. No source/spec/config edits, network, database commands, real model calls, build or promotion. Only this section and review evidence/logs were written.

### F5 closure and exported surface

- **Issuance is private to actual generation:** `apps/web/src/lib/engine/image-prompts.ts:151` owns an unexported WeakMap. The only `.set` is `:217`, after projected input construction, owner/key checks and `callStructured` at `:199`, using `imagePromptResultSchema`. The output is cleaned and frozen at `:216`. `generatePrompts` (`:160`) accepts chapter/story ids, not caller-supplied text, output, a provider dependency or a certificate. An extra third legacy-array argument is ignored and still triggers fresh projected generation. Its disabled path returns null without issuing proof.
- **No arbitrary-string mint remains:** `apps/web/src/lib/engine/image-context.ts:25`, `:35`, `:50` export only the three projection helpers. The generation module's other runtime exports are the system prompt, Zod schema, builder re-export, worker, generator and consuming check. None registers caller-supplied strings. `consumeProjectedPromptProvenance` (`image-prompts.ts:154`) can only remove a matching existing entry; ordinary arrays cannot obtain a proof through it. Projection helpers return strings/plain contexts, never registered batches. No exported rendering argument forwards a caller's fresh string into the private renderer.
- **Consumption is synchronous and single-use:** `image-prompts.ts:155`–`:157` checks array identity and chapter/story then deletes the entry without an await. `apps/web/src/lib/engine/chapter-illustration.ts:115`–`:120` performs this operation before creating the DB client at `:122`, reading settings, inserting a row or calling the renderer. Concurrent calls may both reach the dynamic import, but after it resolves their synchronous check/delete operations cannot both succeed in one process. The second refuses before side effects.
- **Normal flow still works:** `image-prompts.ts:113` generates, the worker stores a copy for display at `:117`, and dispatches the original registered array at `:125`. Regeneration (`chapter-illustration.ts:155`–`:165`) loads only story identity, regenerates from current public prose and passes the original fresh array. Private `renderChapterImage` is called with its fresh string only by the verified queue at `:150`. Public `generateChapterImage` (`:173`–`:174`) supplies no string; private renderer refuses it at `:201` rather than reading the old stored prompt for provider input.

Independent probe results: legacy array rejected with zero rows/renders; wrong chapter, wrong story and copied array rejected; one legitimate fresh batch generated with an extra legacy argument contains only fresh public output; two concurrent dispatches yield **one fulfilled / one rejected**, one row and one provider-boundary invocation; sequential replay refuses with no added row/call; a second independent fresh generation renders once normally. Adding a second legacy-string argument to public direct-row rendering does not bypass its refusal. Both fresh generation calls used the real structured gateway with fake HTTP, while image/storage/database boundaries were fakes. Intercepted text input contains neither synthetic GM-note nor legacy-secret sentinels. No real provider was contacted.

The original re-review-1 attack was rerun **unchanged**. Its 90 structured-role cases and five video-accounting cases pass, then it exits 1 at `TypeError: context.projectGeneratedImagePrompts is not a function`. This is the expected old-attack failure because the mint was removed, not an operationally passing script. The replacement exported-surface/concurrency probe exits 0 and asserts the repaired behavior instead of treating a TypeError alone as sufficient proof.

Focused tests also verify that failed rendering consumes proof and replay remains refused after illustration is disabled. A mismatch/copy attempt does not consume the legitimate original batch; it can subsequently render once. Any process restart loses remaining proof, so legitimate interrupted renders still fail closed and need fresh regeneration; durable recovery/provenance stays in tasks 2.4/4.2. This limitation is unchanged and accepted by the binding no-migration scope. No bulk regeneration, historical-row rewrite or durable exactly-once billing claim is implied.

### F1–F4 and publication

| Finding | Confirmation |
| --- | --- |
| F1 | **Still closed, unchanged:** `gateway.ts:513`–`:559` tracks submitted structured requests, reads HTTP billing, records failed submitted attempts once; schema/success accounting at `:574`/`:604` remains separate. Original accounting probes and all 90 role/scenario probes pass again. |
| F2 | **Still closed, unchanged:** video worker owner/key refusal and attribution at `generate-chapter-video.ts:80`–`:106`, projected prose at `:112`; video gateway accounting paths at `media-gateway.ts:210`–`:250`. Worker/media tests and five independent actual-gateway video cases pass again. |
| F3 | **Still closed, unchanged:** per-attempt budget check at `gateway.ts:508`; probes show two checks/two requests/two entries for permitted retries. Focused exhausted-cap retry refusal still passes. Evaluation hooks/strict routing assertions also pass. |
| F4 | **Still closed, unchanged:** `image-prompts.ts:116` returns skipped before the write at `:117`, preserving nonempty stored prompts. Its existing regression and Phase 8 disabled/publication-isolation tests pass. |

No new publication caller or media wait was added. The worker catches queue refusal at `image-prompts.ts:126`; only image queue/image-row outcomes change. Explicit regeneration can report a refusal to its own requester, but cannot roll back or fail an already published chapter. Proof refusal logs only ids and a fixed reason, with no raw prompt. Publication does not await these dispatch functions, so refusing legacy/used batches cannot delay publication. Source caller search and Phase 8 composition tests confirm this. Shared gateway behavior/previous durable-accounting limitations are unchanged from Re-review 1.

### Checks and actual failures

Log prefix: `handoffs/logs/2026-11-22-image-privacy-rereview2-`.

| Check | Result / evidence |
| --- | --- |
| Focused eight files: gateway, media-gateway, image-context, image-prompts, chapter-illustration, phase-8-exit-criterion, generate-chapter-video, chapter-video; native loader/threads | **PASS**, exit 0: `Test Files 8 passed (8)`; `Tests 123 passed (123)`; `focused.log`. |
| `npm run typecheck` | **FAIL**, exit 2; `typecheck.log`. All seven diagnostics are in excluded `scripts/model-bakeoff.test.ts`: missing `Metric.agreement` at 178:73, 184:73, 224:79 and 431:33 (TS2339); unknown `requiredFacts` at 217:152 (TS2353) and 257:40 (TS2339); `number` not assignable to `Score` at 220:249 (TS2322). No focused image/gateway/video diagnostic. |
| `npm test -- --configLoader native --pool threads` | **FAIL**, exit 1: `Test Files 3 failed / 121 passed (124)`; `Tests 38 failed / 1336 passed (1374)`; `full.log`. Failing files: `src/lib/ai/model-bakeoff.test.ts`, `src/lib/engine/deadlines.test.ts`, `src/lib/engine/exit-criterion.test.ts`. Bake-off examples: score object `expected ... to be 1` / `to be +0`; deadline/exit examples: `expected +0 to be 1` for locked count. These are the concurrent jobs' areas; no fixes attempted. All focused files pass. |
| Original accounting probes | **PASS**, exit 0; `accounting.log`. HTTP 400 retains 9/2/$0.04 in one entry; transport/invalid JSON record once; retry makes two budget checks. |
| Earlier re-review-1 extended script unchanged | **Expected old-attack failure**, exit 1; `old-attack.log`. Role/video checks pass first; obsolete mint call then throws as described above. |
| New actual-module exported-surface/proof/concurrency probe | **PASS**, exit 0; `proof.cjs` and `proof.log`. Normal fresh generation/one render, exact concurrent winner count and refusal cases asserted. Console warnings are expected fixed-reason refusal diagnostics; PowerShell labels stderr with `NativeCommandError` despite the successful final exit. |
| Build, network, database, paid calls, source edits | **SKIPPED** as required. No gate or activation approved. |

The out-of-scope typecheck/full-suite failures do not reopen F5 under the user's stated review criterion. No outstanding finding or owner question remains for this bounded F5 repair. Manager should close the review/claims under the normal workflow and keep unrelated checks with their respective authors; publication/hosting promotion and later durable recovery work remain separate.

**APPROVE.**
