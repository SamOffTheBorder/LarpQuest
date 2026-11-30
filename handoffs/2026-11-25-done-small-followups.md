# Done: small review follow-ups (2026-11-25)

Builder: Claude Haiku. Handoff: handoffs/2026-11-25-builder-small-followups.md. Reviewer afterwards: Claude Sonnet.

## What was done

1. **voice-lab/workspace.tsx (review-2 findings 1 and 3)**
   - Finding 1: `AbortSignal.any` is now used only when `typeof AbortSignal.any === 'function'`. Otherwise a `window.setTimeout` aborts the request after 15 s. The timer is cleared in `finally`.
   - Deviation from the handoff, flagged for review: the handoff says the fallback timer calls `controller.abort()`. I did not do that. `controller` is the whole polling loop's controller, so aborting it after one hung request would stop all later polls (every later fetch would fail at once with an aborted signal). Each request now gets its own child `AbortController`, which the effect's controller aborts on unmount. The fallback timer aborts only that child. Same intent, no polling loss.
   - Finding 3: the `keptRef.current.map` write is now inside `if (!cancelled)`, together with the post.

2. **settings/usage/page.tsx (review-2 findings 1 and 2)**
   - Finding 1: added `.order('id', { ascending: false })` after the `created_at` order. I did not check that `usage_log` has an `id` column (no database commands were allowed).
   - Finding 2: when `c.connection.tokensReported` is false, the Prompt, Completion and Total cells show "-" instead of 0.

## Files changed

- `apps/web/src/app/stories/[storyId]/voice-lab/workspace.tsx`
- `apps/web/src/app/settings/usage/page.tsx`
- `handoffs/2026-11-25-done-small-followups.md` (this note)

## Checks (run from apps/web)

`npm run typecheck` (tsc --noEmit): exit 0, no output.

`npm test` (vitest run): exit 0.
```
Test Files  233 passed (233)
Tests  3030 passed | 1 skipped (3031)
```

## Not run or skipped

- No build, database, supabase, real model call, `.env*` read, git command, or campaign folder access, per the rules.
- No browser or runtime check of the voice-lab polling or the usage table.

## Open questions

- Confirm the `usage_log.id` column exists, since the new `id` order depends on it.
- Confirm the per-request controller deviation above is acceptable, or ask for the literal `controller.abort()` version knowing it stops polling after a hung request.
