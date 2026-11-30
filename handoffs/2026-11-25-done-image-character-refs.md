# Done: character references on chapter image renders (2026-11-25)

Builder: Claude Sonnet 5.5. Brief: `handoffs/2026-11-25-builder-image-character-refs.md`. Needs review by a different agent.

## What was done
A chapter image render now sends, for up to 3 depicted characters, one reference image each plus a one-line text block ("Character reference: image 1 is X; image 2 is Y. Keep each of these characters' skin tone, hair, build and clothing exactly as shown...").
- Candidates are only character entities in `chapters.entity_ids` (the same set the prompt writer sees), same story, matched whole-word and case-insensitively against the already GM-stripped render prompt. Names under 2 characters never match.
- Cap: 3 characters, 1 image each, each image at most 2 MiB, png/jpeg/webp only. Oversized or non-image files are skipped.
- Loader never throws: any failure returns no references and the render proceeds exactly as before.
- `generateImage` puts references in the request on both routes (OpenRouter and agy) as OpenAI multimodal content: a text part plus `image_url` data-URL parts. With no references the request body is unchanged (plain string content).
- `projectImageRenderPrompt` and `consumeProjectedPromptProvenance` are untouched and still in the path.
- The agy bridge parses and validates input images (inline data URLs only; declared type must match sniffed type; max 3, 2 MiB each; remote URLs rejected). Body limit raised to 10 MiB.

## Files changed
- NEW `apps/web/src/lib/engine/character-refs.ts` (pure helpers)
- NEW `apps/web/src/lib/engine/character-refs-loader.ts` (server-only reads)
- NEW `apps/web/src/lib/engine/character-refs.test.ts`
- `apps/web/src/lib/ai/media-gateway.ts` and `.test.ts`
- `apps/web/src/lib/engine/chapter-illustration.ts` and `.test.ts`
- `apps/web/scripts/agy-image-bridge.mjs`, `agy-image-bridge.d.mts`
- `apps/web/src/lib/ai/agy-image-bridge.test.ts` (413 test now sends two 6 MiB chunks; two new tests)

No migration, no new dependencies, no build, no db commands, no real model calls.

## Checks (apps/web)
`npm run typecheck`: clean (tsc --noEmit, no output).

`npm test` tail:
```
 Test Files  228 passed (228)
      Tests  2959 passed | 1 skipped (2960)
```

## Limitations and skipped
- **agy cannot receive the images.** The agy CLI (`agy -p`) has no input-image option, so the bridge validates reference images but does not forward them. On the agy route only the text name line has effect. The OpenRouter route does send the images. Commented in the bridge.
- **No appearance text fields.** Entity fields carry no public/GM visibility marker, so none are sent. The "details" text is only the character name line. Sending appearance fields needs an owner decision.
- **No aliases.** Entities have no alias column, so only the entity name matches. A draft migration was not written.
- **No GM-only marker on reference images.** `entity_reference_images` has no such flag; any member-uploaded image for a depicted character is eligible.
- The bridge process must be restarted by the owner to pick up the new `agy-image-bridge.mjs` (I did not restart it).

## Owner questions
1. Add an `aliases` column on entities (migration) so nicknames match?
2. Add a visibility annotation on entity fields (and/or a GM-only flag on reference images) so appearance text can be sent safely?
3. Is the name-only text block on the agy route acceptable, or should agy renders wait for a CLI with image input?
