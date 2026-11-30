# Builder handoff: image consistency and auto-image fixes (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-image-consistency.md

## Why

The owner says chapter images don't look like the characters, the art style changes from image to image, and images appear late. Causes found: the image-prompt summarizer writes its own style into every prompt ("black-and-white ink with screentone" vs "manga-style panel" vs "wide shot"); prompts describe characters without names ("a slim boy with long braids"), so name-based reference matching (`pickDepictedCharacters`) finds nobody; two Chapter 5 image rows have sat `queued` for hours with nothing to recover them. The automatic-images change was approved with four low findings (`handoffs/2026-11-25-done-auto-chapter-images-review.md`).

## Read first

- `apps/web/src/lib/engine/image-prompts.ts` (+test), `chapter-illustration.ts` (+test), `turns.ts` (`scheduleAutoIllustration`), `turns.test.ts`
- `apps/web/src/app/stories/[storyId]/chapter-images.tsx`, `illustration-actions.ts`, `settings-actions.ts`, `settings/page.tsx`, `model-settings.tsx`
- The review above and the auto-images done note `handoffs/2026-11-25-done-auto-chapter-images.md`

## Scope

1. **Fixed art style per story.** Store a style string in `stories.turn_config.media.style` (no migration; validate with Zod, max ~300 chars, trimmed). Default: the current house style, a manga-style black-and-white ink illustration with screentone shading. At render time put the story's style at the start of every image prompt. Tell the summarizer (system prompt) not to describe art style or medium at all, only the scene. Add a "Art style" text field next to the illustration switch in story settings, owner/GM only. No genre, universe or media-type branching anywhere: the default is one string, not a choice by genre.
2. **Names in prompts.** Tell the summarizer to name every depicted character by the exact name given in the chapter's character list, followed by their physical description (for example "Gon, a slim boy with spiky black hair..."). Only names that appear in public prose; nothing from GM notes.
3. **Stale queued recovery.** A `queued` image row older than 15 minutes with no progress is treated as abandoned: the next render pass for that chapter (automatic or manual) re-runs it once; if it is already a retry, mark it `failed` with a clear error so the existing retry/button path shows. Never delete rows. Also make the page show such rows as failed/retryable rather than "generating" forever.
4. **Review findings on auto-images:**
   - F1: the manual "Generate images" path must not start a second batch while an automatic one is in flight for that chapter (check the in-process set and any queued rows; return a clear "already generating" message).
   - F2: if the automatic path fails before any image row exists, write a `failed` row the same way the manual path does, so the GM sees the error.
   - F3: make the flag-off and hidden-chapter tests prove the new guard (assert zero `callStructured`/summarizer calls and that `generatePrompts` is never reached).
   - F4: mock `next/server` `after` and `autoIllustrateChapter` in `turns.test.ts`; add a small test of `scheduleAutoIllustration` (uses `after` inside a request, falls back when `after` throws, never throws itself).
5. Tests for 1-3: style prepended once, summarizer prompt contains the no-style and naming instructions, settings validation, stale row re-run once then failed.

## Out of scope

`character-refs-loader.ts`, `character-refs.ts`, `entity-images.ts`, `image-actions.ts`, `reference-images.tsx`, `supabase/migrations/`, `database.types`, `scripts/import-reference-images.mjs` (another Builder is working there), `agy-image-bridge*`, `media-gateway.ts`, voice lab, usage, world map.

## Rules

Project rules 1-8 (rule 2: nothing on the publish path may wait on or fail because of images). No `.env*` reads, no build, database or supabase commands, no real model calls, no new dependency, no git, never open campaign folders.

## Acceptance checks

From `apps/web`: `npm run typecheck` and `npm test`, real tails in the done note. Typecheck may fail only in `character-refs-loader.ts` while the other Builder finishes; say so if it does, and confirm your files are clean.

## If blocked

Write the done note saying what blocked you, then stop.
