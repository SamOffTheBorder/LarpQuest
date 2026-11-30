# Done: character refs fixes (2026-11-25)

Builder: Claude Sonnet. Brief: `handoffs/2026-11-25-builder-image-character-refs-fixes.md`.

## What was done

1. Overlapping names: `pickDepictedCharacters` sorts by name length (longest first) and blanks each match (same length) before testing shorter names. "Mary Jane" no longer picks "Mary"; "Mary greets Mary Jane" picks both.
2. Storage path: loader skips any row whose `storage_path` does not start with `${storyId}/${entityId}/`.
3. Reference line now reads: "Character reference: image 1 is X; ... Use the reference images where provided to keep these characters' skin tone, hair, build and clothing consistent." The "image N is Name" part is unchanged.
4. Loader comment now says the cap applies before download and a failed, oversized or mismatched download has no fallback.
5. Content type: new `sniffReferenceImageType` (png, jpeg, webp signatures) in `character-refs.ts`; the loader skips an image whose bytes do not match the stored type. Done in the loader, not the gateway, so `media-gateway.ts` and its tests are untouched.
6. Tests:
   - Loader mock now enforces `eq`/`in` filters. New test fails if the story, character-type, chapter or touched-entity filter is removed.
   - New `apps/web/src/lib/engine/chapter-illustration-refs.test.ts`: wraps `projectImageRenderPrompt` with a marker and checks the loader receives the GM-stripped prompt with the render-time projection applied (two markers, no GM text).
   - Tests added for overlap, storage path, sniffing, byte/type mismatch, and wording.

Existing loader test fixtures changed to real PNG signature bytes and `${STORY}/...` paths.

## Files changed

- `apps/web/src/lib/engine/character-refs.ts`
- `apps/web/src/lib/engine/character-refs-loader.ts`
- `apps/web/src/lib/engine/character-refs.test.ts`
- `apps/web/src/lib/engine/chapter-illustration-refs.test.ts` (new)

Not touched: `chapter-illustration.ts`, `chapter-illustration.test.ts`, `workspace.tsx`, viewer files, Voice Lab web. The existing assertion in `chapter-illustration.test.ts` ("Character reference: image 1 is Mira Test.") still holds.

## Checks (apps/web)

`npm run typecheck`: exit 0.
`npm test`:
```
 Test Files  229 passed (229)
      Tests  2977 passed | 1 skipped (2978)
```
No failures, including in the other Builder's files. Not run: build, database, supabase, real model calls.

## Open questions for the owner

None new. Still open from the review: retry without references on a text-only model; which uploads count as a character's reference image; aliases column (separate job).
