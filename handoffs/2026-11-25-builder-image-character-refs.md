# Builder handoff: send character reference images with chapter image generation (2026-11-25)

To: Builder (Claude Sonnet subagent). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-image-character-refs.md
Start only after the Voice Lab chapter images job (handoffs/2026-11-25-done-voice-lab-chapter-images.md) is done, because it edits the same files.

## Goal (owner, verbatim)

"when generating images make sure to send in the reference images of the relavent characters so that things like skin color or character design isn't mixed up. and proper character details"

Meaning: when a chapter image is rendered, the render request includes (a) the reference images of the characters who appear in that image and (b) a short text block of their public appearance details (skin tone, hair, build, signature clothing). This keeps each character's look consistent across images.

## Read first

- `apps/web/src/lib/engine/chapter-illustration.ts` (`renderChapterImage`), `apps/web/src/lib/engine/image-prompts.ts`, `apps/web/src/lib/engine/image-context.ts` (`projectImageRenderPrompt`)
- `apps/web/src/lib/ai/media-gateway.ts` (`generateImage`, `IMAGE_ROUTES`), `apps/web/scripts/agy-image-bridge.mjs` (no image input today)
- `apps/web/src/lib/engine/entity-images.ts` and its test (character images already stored in StoryForge), `apps/web/src/lib/engine/entities.ts`
- Voice Lab character reference images, for comparison only: `experiments/voice-lab/tts-service/main.py` (`/characters/{cid}/ref-image`, `/ref-image`) and `appearance_import.py`

## Suggested design

1. **Which characters:** decide which characters appear in each prompt. Preferred: `generatePrompts` returns, for each prompt, the ids of the character entities it depicts, matched from the story's character entities by name or alias, using names in the public prose only. Do not branch on genre, universe or media type.
2. **Reference images:** for each depicted character, take its stored reference image(s) from `entity-images` (the primary one first; at most 3 characters × 1 image per render, as a named constant). Only use images that are viewable by the audience the chapter is published to. Never use a GM-only image or GM-only entity fields.
3. **Character details:** take public appearance fields only, with the same audience rule as above. Put them into the render prompt as a compact "Character reference" block that names which image is whose. Keep `projectImageRenderPrompt` in the path.
4. **Gateway:** extend `generateImage` to accept optional reference images (bytes plus content type, or a signed URL), sent as image inputs on the request. For OpenRouter image models, use multimodal message content. For the agy route, extend `agy-image-bridge.mjs` to accept them and hand them to the agy CLI the way its documentation or `--help` says. If the agy CLI cannot take input images, still send the text details, record the limitation in the done note, and do not fake it.
5. **No references found:** the render works exactly as today.

## Rules

- Never send GM-private text or GM-only images. Keep the provenance check (`consumeProjectedPromptProvenance`) intact.
- Project rules 1–8. Every model call still writes `usage_log`.
- No new dependencies, no migration (if one is needed, write a draft SQL file and raise it as an owner question), no `.env*` reads.
- No build, no database or supabase commands, no real model or image calls. Do not restart the bridges or any of the owner's processes; say in the done note that the agy bridge window must be restarted to pick up the change.
- Never open or quote campaign folders; use invented fixtures.
- Do not edit `private-content-check/`.

## Acceptance checks

- Tests:
  - characters are picked from prompt text (names and aliases)
  - GM-only images and fields are excluded
  - the reference cap is applied
  - `generateImage` puts the reference images into the request on both routes
  - the bridge parses image inputs
  - with no references, the request is unchanged from today
- From `apps/web`, `npm run typecheck` and `npm test` pass. Paste the real output tails.

## Return

The done note at the path above: what was done, files changed, check results with real output, anything skipped or failed, and owner questions. If blocked, write the done note with what blocked you and stop.
