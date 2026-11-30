# Builder handoff: small review follow-ups (2026-11-25)

To: Builder (Claude Haiku). Reviewer afterwards: Claude Sonnet.
Done note at handoffs/2026-11-25-done-small-followups.md

## Scope (each from an approved review; read the finding first)

1. `apps/web/src/app/stories/[storyId]/voice-lab/workspace.tsx:101`: `AbortSignal.any` is missing in older browsers Next 16 supports. Use it only when `typeof AbortSignal.any === 'function'`; otherwise a `setTimeout` that calls `controller.abort()` after 15 s, cleared in `finally`. Wrap the `keptRef.current.map` write in `if (!cancelled)`. (`handoffs/2026-11-25-done-voice-lab-image-urls-review-2.md` findings 1 and 3.)
2. `apps/web/src/app/settings/usage/page.tsx:41-43`: add `.order('id', { ascending: false })` after the `created_at` order. `page.tsx:132-141`: when `tokensReported` is false, show "-" instead of 0 in the token columns. (`handoffs/2026-11-25-done-usage-meter-review-2.md` findings 1 and 2.)

Nothing else. Other Builders are editing chapter images, reference images and the agy bridge.

## Rules

No build, database or supabase commands, no real model calls, no `.env*` reads, no git. Never open campaign folders.

## Acceptance checks

From `apps/web`: `npm run typecheck` and `npm test`, real tails in the done note.
