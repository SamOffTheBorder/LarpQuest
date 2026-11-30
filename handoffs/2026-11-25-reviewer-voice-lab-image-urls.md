# Reviewer handoff: Voice Lab image URL churn and duplicate fetches (2026-11-25)

To: Reviewer (Claude Opus). The Builder was Claude Sonnet.
Done note at handoffs/2026-11-25-done-voice-lab-image-urls-review.md

## Read first

- The brief: `handoffs/2026-11-25-builder-voice-lab-image-urls.md`
- The Builder's done note: `handoffs/2026-11-25-done-voice-lab-image-urls.md`
- Changed files: `apps/web/src/lib/voice-lab-render.ts`, `voice-lab-render.test.ts`, `apps/web/src/app/stories/[storyId]/voice-lab/workspace.tsx`, `experiments/voice-lab/web/src/App.tsx`

## Questions to answer

1. URL keeping: is a kept URL always replaced before its 1 hour expiry, including when the tab sleeps or polling pauses for a long time? Is an image whose storage object changed (regenerated in place, same id) ever shown with a stale URL? What happens to the kept map across a remount?
2. Frame equality: does the JSON compare stop the `img` src swap, and can it ever drop a real change (key order, a changed status or progress field)?
3. In-flight guard: does it release on throw and on abort or unmount, and can it swallow a refresh the user expects (a focus event arriving while a stale fetch is in flight)?
4. Do the 5 tests fail without their fixes? The Builder did not run them against the old code; check by reading or by running.
5. Leaks: timers, listeners or the kept map on unmount.
6. Visibility unchanged: the route is still owner/GM only.

## Rules

- Read-only review: write only your done note.
- No build, database or supabase commands, no real model calls, no `.env*` reads. Never open campaign folders.
- Other Builders may be editing `character-refs*`, settings pages and `src/lib/world-map/`. If a test fails there, say so and judge this change on its own diff.
- Run `npm run typecheck` and `npm test` from `apps/web`, and `npx tsc --noEmit -p tsconfig.app.json` from `experiments/voice-lab/web`. Paste the real tails.

## Return

Verdict (APPROVE or REQUEST CHANGES), then ranked findings with file and line, each marked fix-now or owner-decision.
