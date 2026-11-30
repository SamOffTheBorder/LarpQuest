# Done: agy image bridge uses reference images (2026-11-25)

Handoff: 2026-11-25-builder-agy-reference-images.md. Builder: Claude Sonnet. Review: pending (Opus).

## What was done
- `agy --help` (read-only) shows no image-input flag (`--add-dir`, `--input-format stream-json` exist but are not image input). So the file route was used.
- `runJob` now writes each validated reference image into the job temp folder as `ref-1.png` / `ref-2.jpg` / `ref-N.webp` (fixed names from index and content type; never the character name). They go away with the job folder.
- `hostPrompt(prompt, referenceFiles)` adds an instruction naming each file once, telling agy to open them and match face, hair, build and outfit, using the scene description to tell which character is which, and not to edit or return them. No images: prompt, args and settings are identical to before.
- Permission change (please review): the policy denied `read_file(*)`, so agy could not open the files. With references, `buildSettings(true)` drops only `read_file(*)` from the deny list. command, write_file, urls and mcp stay denied. This means agy can read files outside the job folder in those jobs, limited only by the `--sandbox` flag and the prompt. Owner decision whether acceptable.
- `collectImage` now skips `ref-N.*` files so a reference is never returned as the result (also covered by a test).
- Limitation comment and `agy-image-bridge.d.mts` updated.

## Files changed
- apps/web/scripts/agy-image-bridge.mjs
- apps/web/scripts/agy-image-bridge.d.mts
- apps/web/src/lib/ai/agy-image-bridge.test.ts
(`media-gateway.ts` untouched.)

## Checks (from apps/web)
- `npm run typecheck`: clean (tsc --noEmit, no output).
- `npm test`: Test Files 233 passed (233); Tests 3033 passed | 1 skipped (3034).

New tests: safe names written and removed, prompt lists each file once, read_file lifted only with refs; no images leaves the request unchanged; reference not returned as result. The existing test for rejecting bad, remote, mislabelled or too many images still passes.

## Not verified
Whether agy actually opens and uses the files is untested until the owner tries a render. The bridge must be restarted by the owner to pick this up. No model calls, builds, git or DB commands were run.

## Open questions for the owner
- The gateway sends no per-image character label, only bytes, so the prompt cannot name which file is which character; it relies on the scene text naming the characters (and reference order). Adding labels would need a request-shape change in `media-gateway.ts`.
- Accept the read_file relaxation for jobs with references?
