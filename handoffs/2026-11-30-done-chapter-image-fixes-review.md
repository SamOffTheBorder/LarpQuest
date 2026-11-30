# Done note: chapter image fixes review

**By:** Codex, Reviewer lane (GPT-6)  **Date:** 2026-11-30  **Handoff:** `handoffs/2026-11-30-reviewer-chapter-image-fixes.md`

## Result

Done: independent review completed. **Verdict: CHANGES NEEDED.** Application code was not changed.

## What was done

- [x] Reviewed the Builder handoff, done note, scoped diffs, connected callers, reference upload/loader, entity detail view, and privacy projection.
- [x] Ran the requested full tests and typecheck.
- [x] Ran read-only, in-memory probes of image header parsing and the real media gateway with synthetic responses. No provider or database calls.
- [x] Recorded ranked findings below. Only this review note was written.

What this change does: it filters cached reference images from the bridge fallback, stops queued chapter renders after a quota error, requests landscape 3:2 images, and supplies cleaned public appearance text to the prompt writer. The main paths work, but supported inputs and several failure paths remain incorrect.

## Checks

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `npm test -- --configLoader native --pool threads` from `apps/web` | pass, exit 0 | `Test Files  261 passed (261)`; `Tests  3592 passed \| 3 skipped (3595)`; `Duration  11.04s`. |
| `npm run typecheck` from `apps/web` | pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics. |
| PNG/JPEG dimensions | partial | PNG IHDR offsets are correct. JPEG SOF width/height offsets and SOF2 support are correct; APP segments are skipped correctly. EXIF orientation is ignored: finding 2. |
| Reference exclusion and supported input formats | fail | WebP is accepted and passed through by the upload, loader and bridge, but always disables brain fallback: finding 1. Rotated copies can evade dimension matching: finding 2. |
| Quota stop and settlement | partial | Normal JSON-object and malformed-JSON 429 responses preserve status, stop new workers and settle skipped rows. Null JSON loses status: finding 3. Settlement errors are ignored: finding 4. |
| Usage recording | pass at call-path level | Every submitted image attempt reaches a success/failure `usage.record` path, including the synthetic 429 cases below. Skipped rows make no attempt and need no usage row. Budget refusal precedes dispatch. No database persistence was exercised. |
| One aspect ratio / no genre or media-type branch | pass in scoped source | `image-style.ts:11` declares `CHAPTER_IMAGE_ASPECT_RATIO`; `withImageStyle` uses it, and `chapter-illustration.ts:419` sends it to the gateway. The standalone bridge also asks for literal landscape 3:2 at line 124. No new genre/media-type conditional. |
| OpenRouter parameter compatibility | unverified | The request is `image_config: { aspect_ratio: '3:2' }` on `/chat/completions`; repository default is `google/gemini-2.5-flash-image` (`roles.ts:180`). Current official docs redirected to the newer Images API and did not establish this legacy parameter shape for that default. The mock test proves serialization only. See source below. |
| Appearance/privacy precondition | pass | `getEntity` checks membership and returns data without per-field GM filtering (`entities.ts:154` onward). Entity page unconditionally renders `EntityStateView` with `entity.data` (`page.tsx:86`); that component enumerates all entries without a GM-only filter. The Manager's stated precondition holds. |
| Appearance projection | pass | Only string `data.appearance` is extracted, passed through `stripGmNotes`, capped at 400 characters, trimmed and omitted if empty (`image-context.ts:28-30`). Other data fields have no path into the projected entity section. The query now selects `data`; the system rule reuses supplied descriptions. |

OpenRouter source checked on 2026-11-30: [official image generation documentation](https://openrouter.ai/docs/guides/overview/multimodal/image-generation). It currently documents a dedicated `/api/v1/images` endpoint and top-level aspect parameters. This does not prove the existing chat route is unsupported; compatibility remains unverified, as allowed by the review handoff. No paid request was made.

## Review

**Reviewer:** Codex, independently reviewing the Manager-identified Builder model gpt-6.1-terra.

### Must fix

1. **P2 — A supported WebP reference disables successful brain output collection** — **fix-now** (`apps/web/scripts/agy-image-bridge.mjs:361`, parser at `:239`).
   - **Problem/root cause:** The bridge accepts WebP, and `character-refs-loader.ts` sends its bytes unchanged. `imageDimensions` understands only PNG/JPEG. Consequently, one valid WebP reference makes `dimensions.every(Boolean)` false, and the bridge never even examines a freshly generated brain image. When agy uses its normal brain output location, this returns 502 after generation instead of returning the new image. The new guard introduces this regression for an advertised input format. Whether WebP is common in stored references was not inspected: database reads were prohibited.
   - **Evidence:** Read-only probe output: `WebP accepted: true dimensions: null`. References are not transcoded by upload or download. The Builder's note acknowledges the fail-closed behavior, but it breaks supported successful renders.
   - **Smallest fix:** Read dimensions for the supported WebP header variants before invoking generation, preserving safe exclusion. Do not simply remove the guard. Add a mocked `runJob` regression with a valid WebP reference and a distinct new brain image.
   - **If skipped:** Every brain-only render involving a WebP reference continues to fail, including retries.

2. **P2 — Orientation-normalized reference copies can still be returned as scenes** — **fix-now** (`apps/web/scripts/agy-image-bridge.mjs:252`, comparison at `:289`).
   - **Problem/root cause:** The dimensions check compares encoded width/height without accounting for EXIF rotation. A JPEG reference stored as 10x20 with orientation 6 can be re-encoded as a displayed 20x10 JPEG with orientation baked into its pixels. Its hash and ordered dimensions both differ, so a copy outside `.system_generated` passes the fallback. Dimension matching already exists precisely to cover reference copies outside that directory.
   - **Evidence:** An in-memory progressive SOF2 reference with a valid EXIF orientation-6 entry produced: `Progressive EXIF orientation=6 reference: 10x20 rotated cached copy: 20x10 rejected: false`. The JPEG offsets themselves are correct; the missing normalization is the issue. This demonstrates the comparison gap, not an observed stored false row.
   - **Smallest fix:** Conservatively reject swapped reference dimensions as well, or normalize dimensions using EXIF orientation. Add a rotated re-encode regression outside `.system_generated`.
   - **If skipped:** A cached rotated portrait can still become a false complete chapter scene.

3. **P2 — Valid JSON `null` on HTTP 429 loses the quota status** — **fix-now** (`apps/web/src/lib/ai/media-gateway.ts:204`).
   - **Problem/root cause:** After JSON parsing, `payload.usage` is accessed before checking `response.ok`. A 429 body containing `null` throws a TypeError, which is wrapped in a `MediaGenerationError` without status. `renderChapterImage` therefore never calls `onQuota`, and workers continue submitting queued images. JSON parsing succeeds, so the existing malformed-JSON 429 handling does not help.
   - **Evidence:** In-memory execution of the actual TypeScript-transpiled gateway with only dependencies mocked returned the following. Each request recorded exactly one failed usage entry:

     ```text
     HTTP 429 body={} {"status":429,"message":"Image generation failed (429).","usageRows":1}
     HTTP 429 body=not JSON {"status":429,"message":"Image generation failed (429).","usageRows":1}
     HTTP 429 body=null {"status":null,"message":"Image generation returned no usable inline image.","usageRows":1}
     ```

   - **Smallest fix:** Safely read optional billing metadata from a validated object and preserve the HTTP failure status independently of body shape. Add a null-body 429 test asserting status and usage; exercise its batch stop too.
   - **If skipped:** Some quota responses still cause the provider to be hammered by the remaining batch.

4. **P2 — Failed quota-skip updates silently leave rows queued** — **fix-now** (`apps/web/src/lib/engine/chapter-illustration.ts:200`).
   - **Problem/root cause:** The new skip branch awaits a Supabase update but ignores its returned `error`. A normal `{ error: ... }` update failure leaves the row queued while the worker continues and the batch can resolve successfully. If the operation rejects instead, it sits outside the worker's try/catch and can terminate that worker before it settles its remaining rows. A later stale-row mechanism is recovery, not successful quota settlement, and can trigger a fresh automatic batch.
   - **Evidence:** Source trace; no database fault was injected. The successful branch writes the exact required message, but neither failure form is handled there. Contrast the checked settlement update at lines 260-264.
   - **Smallest fix:** Check returned errors and isolate each skip update so a rejection does not abandon the remaining skipped rows. Surface unresolved settlements instead of reporting success. Add returned-error and rejected-update regressions.
   - **If skipped:** The UI can keep showing queued work after quota exhaustion, and later retry behavior differs from the required quota-failed state.

### Test assessment

- The new tests do fail under whole-fix reversion: the bridge test detects same-size copies, the quota test detects continued dispatch, appearance detects missing projection, and style/gateway tests detect missing ratio strings/parameters. This is source-based assessment; no application mutation or mutation-test run was performed.
- The bridge fixture at `agy-image-bridge.test.ts:420` gives both the cached-media JPEG and the outside re-encode the same reference dimensions. Reverting only the `.system_generated` exclusion would still pass because dimension matching masks that regression. Use a different-sized cached-media fixture to test directory exclusion independently. Its small buffers test header recognition rather than full image decoding. It covers no-match returning null, but not a truly empty folder, WebP or orientation.
- The quota test at `chapter-illustration.test.ts:306` mocks an error carrying status 429 and checks dispatch count plus one error string. It does not assert that the skipped row's status is failed, all rows are settled, gateway status survives unexpected body shapes, or a non-429 failure permits the rest of a larger batch to run. Existing single-row non-429 behavior is unchanged by inspection.
- The appearance test checks inclusion, stripping, cap and exclusion together. It exercises the pure projection only: reverting the new `generatePrompts` select to omit `data` would not fail it. Add an integration assertion that the prompt-writing call receives appearance from the entity query.
- The style and provider serialization tests are meaningful, but there is no assertion of the actual chapter worker's `aspectRatio` argument. Removing only `chapter-illustration.ts:419` would retain passing serializer/style tests while losing the provider parameter in chapter renders.

## Failed or skipped

- No requested executable check failed. Three tests were skipped by the suite itself, as reported in its summary.
- Build was deliberately skipped per handoff. No database inspection/writes, paid generation, live writes, git writes or deletes were performed.
- No real provider compliance, stored-reference format frequency or durable `usage_log` insert was verified. Compatibility of the legacy OpenRouter ratio parameter remains unverified.
- Two exploratory reads used nonexistent guessed paths, producing `Cannot find path ... character-references.ts` and `rg: ... image-references.ts: The system cannot find the file specified. (os error 2)`. Located and read the actual `character-refs.ts` and `character-refs-loader.ts`; no review scope remained blocked.
- No claim/status/history-log mutation was made: the dispatch explicitly authorizes writing only the review note. Task completion is checked off in this note.

## Questions for the owner

- None. These are repair findings for the Manager to hand back to the Builder. No gate was cleared or promotion approved.

## Next

Manager: hand findings 1-4 and the associated regression gaps to the Builder, then obtain another independent review. Keep the combined build with the Manager as planned. Resolve the OpenRouter compatibility evidence before claiming that provider parameter is verified.

## Re-review

**Date:** 2026-11-30  **Reviewer:** Codex, Reviewer lane (GPT-6)

**Result: Done. Verdict: APPROVE.** Findings 1-4 are fixed, and the requested regression gaps are closed. This verdict supersedes the first review's CHANGES NEEDED for the scoped chapter-image changes. No application code was changed during review.

Reviewed `2026-11-30-builder-chapter-image-fixes-round2.md`, the Builder's Round 2 done-note section, the corrected implementation, and the test setup and assertions. Voice-lab files were excluded from source review and edits. The required full web suite still includes all repository tests.

### Finding verification

| Original finding | Status | Independent evidence |
|---|---|---|
| 1. WebP disables brain fallback | Fixed | `imageDimensions` now reads VP8, VP8L and VP8X headers at their correct offsets. The unknown-format fail-closed guard remains. The new bridge regression checks all three header formats and uses a WebP reference in mocked `runJob`, returning a distinct brain image. Repeating my original WebP probe now prints `Round-1 WebP probe dimensions: 1x1`, rather than null. |
| 2. Rotated copies evade dimensions | Fixed | The brain collector compares both encoded dimensions and swapped dimensions. The outside-cache rotated-reference regression has no hash exclusion to mask that check and expects null. This is the conservative repair explicitly chosen in the Round 2 handoff; EXIF decoding is unnecessary for that policy. |
| 3. Null JSON loses HTTP 429 | Fixed | The gateway accepts parsed response metadata only from a non-null, non-array object before reading usage. HTTP error status survives null, scalar, array and malformed JSON bodies. The focused test asserts status 429 and exactly one failed usage entry. The chapter batch regression calls the actual gateway through the mock wrapper, receives a null-body 429, asserts two already-started requests/two usage records, and checks the remaining two rows are failed with the exact skip message. |
| 4. Skip-update errors are ignored | Fixed | Each quota settlement checks the returned error inside its own try/catch. Failures are collected while workers continue settling other rows; after workers finish, unresolved rows cause a batch error. Parameterized tests inject a returned error and a rejected update on the first skip, assert three settlement attempts, two successful failed-row settlements, and a rejected batch. The mock leaves the failed update's row unchanged, rather than pretending persistence succeeded. |

### Regression quality

- `agy-image-bridge.test.ts`: cached media is now 41x42 while the reference is 10x20. Removing directory exclusion would return that candidate and fail the null assertion. Same-size exclusion, swapped-size exclusion and WebP header handling each have observable assertions. Header-only buffers are appropriate to the parser tests; they do not claim to verify image decoding or provider behavior.
- `chapter-illustration.test.ts`: quota tests assert skipped rows have both failed status and the exact required message. The actual-gateway null-response test catches the former status-loss bug end to end through batch dispatch. Returned-error/rejected-update tests detect both silent success and premature worker termination. A four-image non-quota test asserts every render is attempted and every row records the original failure.
- `image-prompts.test.ts`: the entity mock now honors selected columns. `passes selected public appearance from entity query to prompt writer` would lose `Silver hair` if `data` were removed from the real select; it also checks that another data field remains excluded.
- `chapter-illustration.test.ts`: the normal two-row successful render test now asserts every actual gateway argument has `aspectRatio === '3:2'`. Removing the chapter worker argument would fail it independently of the gateway serializer and prompt-style tests.
- These assertions distinguish the repaired behavior from its prior implementation. The Builder reports temporary-reversion checks for all ten targeted cases. I independently inspected that relationship and ran the final suite; I did not repeat source-mutating checks in this read-only review.

### Checks rerun

| Check | Result | Real output |
|---|---|---|
| `npm test -- --configLoader native --pool threads` from `apps/web` | Pass, exit 0 | `Test Files  262 passed (262)`; `Tests  3602 passed \| 3 skipped (3605)`; `Duration  10.71s`. |
| `npm run typecheck` from `apps/web` | Pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics. |
| Read-only in-memory gateway/header probes | Pass, exit 0 | WebP result above. HTTP 429 bodies `null`, `[]`, `42`, `"quota"`, `not JSON`, and `{}` each yielded `{"status":429,"usageRows":1,"succeeded":false}`. Actual gateway source was transpiled in memory with dependency stubs and synthetic HTTP responses; no external requests. |

### Remaining limits and next step

No new fix-now findings or owner questions. Three suite tests remain skipped. Build was skipped as instructed; no database, paid-provider, live-target or git writes were performed. Only this review note was appended.

OpenRouter chat-route aspect-parameter compatibility remains **unverified**, explicitly out of scope under the Round 2 handoff. Approval does not certify provider compliance or durable database usage insertion. The Manager can run the reserved combined build and close the review; any later provider verification must preserve the owner's per-use spending rule.
