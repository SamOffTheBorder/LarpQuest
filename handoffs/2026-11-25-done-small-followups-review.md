# Review: small review follow-ups (2026-11-25)

Reviewer: Claude Sonnet. Author: Claude Haiku. Brief: handoffs/2026-11-25-reviewer-small-followups.md.

## Verdict: APPROVE

## Answers

1. **Brief items done correctly: yes.**
   - `voice-lab/workspace.tsx:103-107`: `AbortSignal.any` used only when `typeof AbortSignal.any === 'function'`; otherwise a 15 s `window.setTimeout` aborts, cleared in `finally` (line 122).
   - `workspace.tsx:114-117`: `keptRef.current.map` write is inside `if (!cancelled)`, with the post.
   - `settings/usage/page.tsx:43`: `.order('id', { ascending: false })` after the `created_at` order. The Manager confirmed `usage_log.id` exists (uuid); I did not check the schema.
   - `usage/page.tsx:138-140`: Prompt, Completion and Total cells show "-" when `tokensReported` is false.
2. **Per-request child controller: correct.** The shared `controller` is the polling loop's, so aborting it on one hung request would break every later poll. Aborting the child is the right deviation.
   - Cleanup is complete. The fallback timer is cleared in `finally` (122). The `forwardAbort` listener is removed from the shared signal in `finally` (123). Nothing leaks per tick. The in-flight guard still releases because `finally` runs on abort.
   - Unmount: the effect cleanup aborts `controller`, `forwardAbort` fires, and the child aborts, so the in-flight fetch ends.
   - `AbortSignal.any` path: the child and `AbortSignal.timeout(15_000)` are combined. The 15 s timeout also covers `response.json()`, as in the fallback. The browser owns that timeout, so there is no timer to clear. The two paths behave the same.
3. **Behaviour beyond the brief: none.** The only difference is the child controller, flagged by the Builder.

## Findings

1. (info, no action) Edge case: `forwardAbort` is attached after the shared controller could already be aborted, so it would not fire. `tick` is only reachable while the effect is live, and the cleanup removes the focus and visibility listeners, so this is not reachable in practice.
2. (info) `npm run typecheck` fails, but only in `src/lib/engine/character-refs-loader.ts`: `column 'is_primary' does not exist on 'entity_reference_images'`. That file belongs to the reference-image Builders, not this change. There are no type errors in the two files reviewed.

## Checks (apps/web)

`npm run typecheck`: exit 1. Files with errors: `src/lib/engine/character-refs-loader.ts` only (lines 49-50, `SelectQueryError` on `is_primary`).

`npm test`:
```
Test Files  233 passed (233)
     Tests  3043 passed | 1 skipped (3044)
```
