# Builder handoff: generate chapter images automatically (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-auto-chapter-images.md

## Owner request

"I shouldn't have to click generate images. they should just generate automatically if I have the setting on"

## Root cause (Manager's reading; confirm it)

The automatic path is dormant. `runOneImagePromptGeneration` (`apps/web/src/lib/engine/image-prompts.ts:115`) drains `image_prompt_queue`, but nothing puts jobs in that queue (publish_chapter stopped inserting them, see `supabase/migrations/20260826000003_publish_chapter_continues.sql:65`), and no worker route calls it. Only the manual button (`illustration-actions.ts` -> `regenerateChapterImages`, `chapter-illustration.ts:188`) generates images.

## Read first

- `apps/web/src/lib/engine/chapter-illustration.ts` (`queueChapterIllustration`, `regenerateChapterImages`, `isIllustrationEnabled`)
- `apps/web/src/lib/engine/image-prompts.ts` (`generatePrompts`, provenance, hidden-chapter guard)
- `apps/web/src/lib/engine/turns.ts` around lines 860-960 (post-publish steps: duration, `continueFight`, `runBeatCheck`)
- `apps/web/src/app/stories/[storyId]/illustration-actions.ts`
- `node_modules/next/dist/docs/` on `after()` (Next.js 16 differs from what you know)

## Scope

1. Add an engine function, for example `autoIllustrateChapter(chapterId, storyId)`, in `chapter-illustration.ts`. It returns without doing anything unless the story's illustration flag is on. Otherwise it does what `regenerateChapterImages` does without the role check: fresh prompts from public prose (`generatePrompts`), write `chapters.image_prompts`, then `queueChapterIllustration`. Share code with `regenerateChapterImages` rather than copying it.
2. Call it after every published chapter, including fight-continuation chapters, without blocking or changing publication (project rule 2). It must not delay the turn response for minutes: use Next's `after()` if the call site runs in a request scope, otherwise start it detached with its own catch and log. A failure only logs; it never touches the chapter, the turn or the submissions.
3. Don't start a second batch for a chapter that already has queued or complete images (guards a double call, such as a retry of the post-publish step). The manual Regenerate button keeps working as now.
4. UI: while a chapter has no images but illustration is on and auto-generation is running, the button area should say images are being generated instead of only offering "Generate images". Keep the button as a manual fallback. Minimal change in `chapter-images.tsx`; Voice Lab and other Builders' files are off limits.
5. Tests: the flag off does nothing; the flag on queues once; a hidden chapter generates nothing; a failure doesn't throw into publication; the double-call guard. Each fails without its fix.

## Out of scope

- No migration, no new dependency, no worker route or cron (the local stack has none running).
- Don't touch `src/lib/world-map/`, usage meter files, `voice-lab*`, or `character-refs*` (other agents).
- Privacy unchanged: prompts only from GM-stripped public prose, exactly as the manual path.

## Rules

Project rules 1-8; no conditionals on genre, universe or media type. No `.env*` reads, no build, database or supabase commands, no real model calls, don't restart the owner's processes, never open campaign folders.

## Acceptance checks

From `apps/web`: `npm run typecheck` and `npm test`, real tails in the done note. If a test fails in another agent's files, say so.

## If blocked

Write the done note saying what blocked you, then stop.
