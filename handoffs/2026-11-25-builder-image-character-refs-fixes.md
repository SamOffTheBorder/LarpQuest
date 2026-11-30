# Builder handoff: character refs fixes from the Opus review (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-image-character-refs-fixes.md

## Read first

- `handoffs/2026-11-25-done-image-character-refs-review.md` (the review)
- `handoffs/2026-11-25-done-image-character-refs.md` (the Builder's done note)

## Scope

1. **Overlapping names** (`character-refs.ts:37-50`): match longer names first and mask their spans before testing shorter ones, so a prompt naming only "Mary Jane" does not also pick "Mary". Add a test.
2. **Storage path check** (`character-refs-loader.ts:29-38`): skip any row whose `storage_path` does not start with `${storyId}/${entityId}/`. Add a test.
3. **Reference line wording:** the line must stay true when the route drops the images (agy). Reword it, for example to "use the reference images where provided", rather than saying each character is "exactly as shown in their reference image". Keep the line naming which image is whose.
4. **Loader comment** (`character-refs-loader.ts:36`): fix it to say what the code does.
5. **OpenRouter content type:** before sending, check the bytes match the stored type (reuse the bridge's sniffing logic or an equivalent in the web code); skip an image that does not match.
6. **Weak tests:**
   - Make the loader's mock database enforce the story, character-type and chapter filters, so removing one fails a test.
   - Add a test that the loader receives the GM-stripped prompt from `projectImageRenderPrompt`. Put it in a new file `apps/web/src/lib/engine/chapter-illustration-refs.test.ts`.

## Out of scope

- Do not edit `chapter-illustration.ts`, `chapter-illustration.test.ts`, `workspace.tsx`, the viewer files or Voice Lab web; another Builder is editing them now. If a fix truly needs `chapter-illustration.ts`, stop and say so in the done note.
- Owner decisions: retrying without references on a text-only model; which uploads count as a character's reference image. The aliases column has been approved but is a separate job.

## Rules

- Project rules 1-8; no conditionals on genre, universe or media type; provenance and `projectImageRenderPrompt` stay in the path.
- No new dependencies, no migration, no `.env*` reads. No build, database or supabase commands, no real model calls. Do not restart the owner's processes. Never open campaign folders.

## Acceptance checks

- Each fix has a test that fails without it, where testable.
- From `apps/web`, run `npm run typecheck` and `npm test` and paste the real tails. If a test fails in the other Builder's files, say so.

## If blocked

Write the done note saying what blocked you, then stop.
