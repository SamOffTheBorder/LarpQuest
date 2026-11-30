# Handoff: review chapter image fixes

**From:** Manager (Claude Opus)  **To:** Reviewer (Codex, a different model from the Builder, which was gpt-6.1-terra)  **Date:** 2026-11-30
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest

## Goal
Independently review the Builder's chapter image fixes against their handoff. Read-only for app code: write only your review note.

## Read
1. The handoff: `handoffs/2026-11-30-builder-chapter-image-fixes.md` (scope, decisions, acceptance checks).
2. The done note: `handoffs/2026-11-30-done-chapter-image-fixes.md`.
3. The changed files, with `git diff` (read-only git is fine):
   - `apps/web/scripts/agy-image-bridge.mjs` and `.d.mts`
   - `apps/web/src/lib/ai/media-gateway.ts`
   - `apps/web/src/lib/engine/chapter-illustration.ts`, `image-style.ts`, `image-context.ts`, `image-prompts.ts`
   - their tests
   Another job changed voice-lab files and `apps/web/src/app/api/stories/[storyId]/voice-lab/`, plus `src/lib/voice-lab-render.ts`. Those are out of scope here.

## Questions to answer
1. Can `collectFromBrain` still return a re-encoded or cached reference? Does failing closed on unreadable reference dimensions break normal renders? For example, are references commonly WebP, and does every fallback then return null? Check the PNG/JPEG header parsing for wrong offsets: JPEG SOF markers, progressive SOF2, EXIF orientation.
2. The 429 stop:
   - Are the remaining queued rows marked failed with `Skipped: image quota reached.`?
   - Does any path leave a row stuck in `queued`?
   - Is a non-429 failure still treated as before?
   - Is a `usage_log` row still written for every attempt (constraint 8)?
3. Aspect ratio:
   - Is it one engine constant?
   - Is there no genre or media-type branch?
   - Is the OpenRouter parameter shape valid for the image models configured in `stories.model_config` defaults? If it is unverifiable, say so.
4. Privacy:
   - Does only `appearance` cross into the prompt, through `stripGmNotes` and capped at 400 characters?
   - Is any other `data` field reachable?
   - Is the Builder's precondition claim true, that the entity page shows `appearance` to every member, not only the GM? Check `apps/web/src/app/stories/[storyId]/entities/[entityId]/page.tsx` and `EntityStateView`, including any GM-only filtering of fields.
5. Are the tests meaningful? Would each new test fail if its fix were reverted?

## Checks
From `apps/web`, run `npm test -- --configLoader native --pool threads` and `npm run typecheck`, and paste the summaries. Do not run `npm run build`. No database, no paid calls, no git writes.

## Return format
Write `handoffs/2026-11-30-done-chapter-image-fixes-review.md`. Give a verdict, APPROVE or CHANGES NEEDED, then ranked findings with file:line, each marked fix-now or owner-decision.

## If blocked
Write the question in the review note and stop.
