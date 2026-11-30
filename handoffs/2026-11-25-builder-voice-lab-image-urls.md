# Builder handoff: Voice Lab image URL churn and duplicate fetches (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-voice-lab-image-urls.md

## Read first

- `handoffs/2026-11-25-done-voice-lab-chapter-images-fixes-review.md` (findings 1, 3 and 5 are your scope)

## Scope

1. **Signed-URL churn (finding 1):** each poll re-signs every image and the frame replaces the URLs, so images re-download and may flicker every 30 s (4 s while queued). Keep an image's existing URL until it is close to expiry (for example within 10 minutes of the 1 hour limit), on whichever side is simplest and correct: server (`apps/web/src/app/stories/[storyId]/chapter-images-data.ts`), host (`voice-lab/workspace.tsx`) or frame (`experiments/voice-lab/web/src/App.tsx`, `ChapterPlayer.tsx`). The frame must not swap an `img` src when the image is unchanged. Test the pure merge logic.
2. **Duplicate fetches (finding 5):** add an in-flight guard so focus, visibility and iframe messages arriving together start one fetch, not several. Test it.
3. **Stale cutoff (finding 3), only if simple:** if a row has a timestamp closer to render start than its queue time, measure the 15 minute cutoff from it. If not, leave it and say so.

## Out of scope

- No migration (a `batch_id` job comes next and will also touch `chapter-images-data.ts`; keep your change small there).
- Do not edit `src/lib/engine/character-refs*`, settings pages or `src/lib/world-map/`; other agents are working there.

## Rules

- Owner/GM visibility unchanged; project rules 1-8; no conditionals on genre, universe or media type.
- No new dependencies, no `.env*` reads, no build, database or supabase commands, no real model calls. Do not restart the owner's processes. Never open campaign folders.

## Acceptance checks

- Each fix has a test that fails without it. Say what remains for a manual check.
- From `apps/web`, run `npm run typecheck` and `npm test`; in `experiments/voice-lab/web`, run `npx tsc --noEmit -p tsconfig.app.json`. Paste the real tails.

## If blocked

Write the done note saying what blocked you, then stop.
