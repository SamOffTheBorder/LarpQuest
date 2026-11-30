# Builder handoff: character refs fixes, round 2 (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-image-character-refs-fixes-2.md

## Read first

- `handoffs/2026-11-25-done-image-character-refs-fixes-review.md` (findings 1, 2 and 4 are your scope)

## Scope

1. **Storage path check (finding 1, fix-now):** `apps/web/src/lib/engine/character-refs-loader.ts` around line 35. The prefix test alone lets `${storyId}/${entityId}/../../<otherStory>/...` through. Reject any path with `.` or `..` segments, empty segments (doubled slash), backslashes, `%`, or control characters, or require a strict pattern for the part after the prefix. Add tests for each, including the `..` escape.
2. **Same-name order (finding 2):** make the choice deterministic when two characters share a name or differ only by case: add `.order('created_at')` plus an id tie-break to the `entities` query (`character-refs.ts` around lines 46-52), or sort in code. Test that the result does not depend on row order.
3. **Test gap (finding 4):** add assertions so that removing the story filter on the `entities` or `entity_reference_images` query fails a test (for example, check the filters the fake client receives). Correct the done-note claim.

## Out of scope

- No migration (a job adding `entities.aliases` and `chapter_images.batch_id` comes next).
- Do not edit settings pages, `src/lib/world-map/`, `src/lib/voice-lab-render*` or Voice Lab files; other agents are working there.

## Rules

- Privacy unchanged: characters come only from `chapters.entity_ids` matched against the GM-stripped prompt. Project rules 1-8; no conditionals on genre, universe or media type.
- No new dependencies, no `.env*` reads, no build, database or supabase commands, no real model calls. Do not restart the owner's processes. Never open campaign folders.

## Acceptance checks

- Each new test fails without its fix (run it against the old code where practical and say which you did).
- From `apps/web`, run `npm run typecheck` and `npm test`. Paste the real tails. If a test fails in another agent's files, say so.

## If blocked

Write the done note saying what blocked you, then stop.
