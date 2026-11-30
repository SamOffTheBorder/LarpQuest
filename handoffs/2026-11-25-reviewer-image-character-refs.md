# Reviewer handoff: character reference images on chapter renders (2026-11-25)

To: Reviewer (Claude Opus). The Builder was Claude Sonnet.
Done note at handoffs/2026-11-25-done-image-character-refs-review.md

## Read first

- The brief: `handoffs/2026-11-25-builder-image-character-refs.md`
- The Builder's done note: `handoffs/2026-11-25-done-image-character-refs.md`
- Changed files (all under `apps/web`): `src/lib/engine/character-refs.ts`, `character-refs-loader.ts`, `character-refs.test.ts`, `src/lib/ai/media-gateway.ts` and test, `src/lib/engine/chapter-illustration.ts` and test, `scripts/agy-image-bridge.mjs`, `agy-image-bridge.d.mts`, `src/lib/ai/agy-image-bridge.test.ts`

## Questions to answer

1. Privacy: can any GM-private text or GM-only entity reach the prompt or the request? Characters come only from `chapters.entity_ids`, matched against the GM-stripped prompt. Check that the match runs on the projected prompt, that `projectImageRenderPrompt` and `consumeProjectedPromptProvenance` are still in the path, and that the loader respects the story boundary and RLS.
2. Reference images have no GM-only flag, so any member-uploaded image for a depicted character is eligible. Is that a real leak path (for example a GM upload of a hidden form), or acceptable for now? Mark it fix-now or owner-decision.
3. Correctness: whole-word, case-insensitive matching (names with punctuation, overlapping names, regex escaping); the cap of 3; the 2 MiB and type checks; a loader failure falls back to today's request; with no references the request body is byte-for-byte unchanged on both routes.
4. Gateway: the OpenRouter multimodal content shape is right for image-capable models, and `usage_log` is still written on failure.
5. Bridge: input validation (sniffed type, size, remote URLs rejected), the 10 MiB body limit, and that the agy limitation is stated honestly and nothing is faked.
6. Tests: does each test fail without its fix? Name any weak ones.

## Rules

- Read-only review: write only your done note.
- No build, database or supabase commands, no real model calls, no `.env*` reads. Never open campaign folders.
- A Sonnet Builder is editing Voice Lab image files at the same time (`chapter-illustration.ts`, `workspace.tsx`, the viewer files, Voice Lab web). If a test fails outside the refs files, say so and judge the refs change on its own diff. Run `npm run typecheck` and `npm test` from `apps/web` and paste the real tails.

## Return

Verdict (APPROVE or REQUEST CHANGES), then ranked findings with file and line, each marked fix-now or owner-decision.
