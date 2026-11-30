# Done note: chapter image fixes

**By:** Codex, Builder lane (GPT-6)  **Date:** 2026-11-30  **Handoff:** `handoffs/2026-11-30-builder-chapter-image-fixes.md`

## Result
Done in the working tree; independent review and the Manager's combined build remain pending.

## What was done
- Bridge fallback skips `.system_generated`, reference hashes, and matching PNG/JPEG dimensions; if any reference dimensions cannot be read (including WebP), fallback fails closed. Root cause: re-encoded reference media had a different hash and was selected as a generated image. (`apps/web/scripts/agy-image-bridge.mjs`, `.d.mts`)
- The media gateway preserves HTTP status on errors, including malformed 429 responses; chapter workers stop starting queued work after a 429 and settle remaining rows as failed. Already-started renders continue. Root cause: render failures were swallowed independently, leaving workers unaware of quota exhaustion. (`apps/web/src/lib/ai/media-gateway.ts`, `apps/web/src/lib/engine/chapter-illustration.ts`)
- Added fixed landscape 3:2 to styled chapter prompts, OpenRouter image configuration and the bridge instruction. Root cause: no shared aspect ratio was requested. (`apps/web/src/lib/engine/image-style.ts`, `chapter-illustration.ts`, `media-gateway.ts`, bridge script)
- Entity page unconditionally passes `entity.data` to `EntityStateView` for a story member; that view renders its entries. The approved appearance field now crosses the prompt projection after GM-note stripping and a 400-character cap; all other fields stay excluded. Root cause: the projection discarded all entity data, leaving the prompt writer no recorded appearance. (`apps/web/src/lib/engine/image-context.ts`, `image-prompts.ts`)
- Tests changed: `apps/web/src/lib/ai/agy-image-bridge.test.ts` — `skips cached media and same-size re-encodes while finding a new brain image`; `apps/web/src/lib/engine/chapter-illustration.test.ts` — `stops queued renders after quota failure and marks them retryable`; `apps/web/src/lib/engine/image-context.test.ts` — `includes only cleaned and capped appearance`; `apps/web/src/lib/engine/image-style.test.ts` — `prepends the style once, before the scene`; `apps/web/src/lib/ai/media-gateway.test.ts` — `sends chapter aspect ratio to the image provider`. Existing bridge fixtures and style expectations were updated.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| `npm test -- --configLoader native --pool threads` | pass, exit 0 | `Test Files  261 passed (261)`; `Tests  3592 passed \| 3 skipped (3595)`. Full output `handoffs/chapter-image-tests.log`. |
| `npm run typecheck` | pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics. |
| Search `genre\|media_type` in changed source files | pass | Four existing comments in `media-gateway.ts`, `image-style.ts`, `image-prompts.ts`; no new branch. |
| Build | skipped | Handoff reserves the combined build for Manager after both jobs finish. |
| Independent review | pending | Builder cannot review own changes. |

## Failed or skipped
Early full test runs failed while updating mocks, expectations, and synthetic dimensionless image fixtures; final full suite passed above. An intermediate typecheck failed at `media-gateway.test.ts(371,21): error TS2532: Object is possibly 'undefined'`; the fixture assertion was corrected and final typecheck passed. Three tests were skipped by the suite. No build, database operation, paid generation, git command, or independent review was performed. Bridge fallback intentionally returns no candidate when a reference has unreadable dimensions; a real image with identical dimensions to a reference is also conservatively rejected. Aspect ratio remains subject to provider compliance; no paid render was attempted.

## Questions for the owner
- None.

## Review
**Reviewer:** Pending independent Manager/Reviewer assignment.

## Next
Manager: obtain independent review and run the combined build. Mark the known false image rows separately as planned.

## Round 2

**Result:** Done; independent review remains pending. Handoff: `handoffs/2026-11-30-builder-chapter-image-fixes-round2.md`.

- WebP VP8, VP8L and VP8X dimensions are read from headers, retaining the unreadable-reference fail-closed guard. The regression uses a WebP reference and a new brain image. Rotated dimensions are also excluded. The cached-media fixture now has different dimensions so it independently checks the directory exclusion. Root causes were unsupported WebP header parsing and ordered-only dimension comparison. (`apps/web/scripts/agy-image-bridge.mjs`, `apps/web/src/lib/ai/agy-image-bridge.test.ts`)
- The gateway accepts billing metadata only from an object-shaped response and retains HTTP status for failed responses regardless of JSON shape, including malformed JSON. The null-body test checks status 429 and one failed usage record; the batch test checks the actual gateway's null-body response stops further work. Two requests may already be in flight and each records usage. Root cause was dereferencing null before the HTTP failure check. (`apps/web/src/lib/ai/media-gateway.ts`, `media-gateway.test.ts`, `apps/web/src/lib/engine/chapter-illustration.test.ts`)
- Quota-skip updates now check returned errors, isolate thrown failures, continue attempting remaining settlements, and throw a batch error listing unresolved rows. Tests cover returned errors, rejections, every skipped row's status and message, and continuation after non-quota errors. Root cause was ignoring update results and allowing rejected updates to exit a worker early. (`apps/web/src/lib/engine/chapter-illustration.ts`, `chapter-illustration.test.ts`)
- Added an entity-query projection integration test and a chapter-worker `aspectRatio` assertion. The entity mock now honors selected columns, so omitting `data` is detectable. (`apps/web/src/lib/engine/image-prompts.test.ts`, `chapter-illustration.test.ts`)

### Checks

- `npm test -- --configLoader native --pool threads`: exit 0; `Test Files  262 passed (262)`; `Tests  3602 passed | 3 skipped (3605)`. Full output: `handoffs/chapter-image-round2-tests.log`.
- `npm run typecheck`: exit 0; `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics.
- Mutation checks: temporarily reversed each targeted implementation, ran its named focused test, and restored the exact original bytes in a `finally` block. Each exited 1 as expected: WebP header handling, swapped dimensions, cached directory exclusion, null 429 status, null 429 batch stop, returned settlement error, rejected settlement error, non-429 continuation, appearance query select, and chapter worker ratio. The full suite above ran after restoration.
- An initial focused run failed four new tests because the mock supplied zero player characters, limiting prompts to three; the mock now supplies four and the final suite passes. The first attempt to add two tests used the wrong working directory and made no edits; the script was rerun from the project root.
- Build skipped as instructed. No database writes, git commands, new packages, paid calls or independent self-review. OpenRouter chat-route aspect parameter compatibility remains unverified; serialization tests do not establish provider support. Three suite tests remain skipped.

**Owner questions:** None. Manager should obtain independent review and run the combined build.
