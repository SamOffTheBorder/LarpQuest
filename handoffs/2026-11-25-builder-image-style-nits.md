# Builder handoff: image style follow-up nits (2026-11-25)

To: Builder (Claude Haiku). Reviewer afterwards: Claude Sonnet.
Done note at handoffs/2026-11-25-done-image-style-nits.md

## Why

The review `handoffs/2026-11-25-done-image-style-followups-review.md` approved, with F2 (loose test) and F5 (stale comment).

## Scope

1. **F2.** `apps/web/src/lib/engine/chapter-illustration.test.ts:645-654`: tighten the R2 test so it asserts the re-run batch carries `RETRY_MARKER` (and so a second stall ends as exhausted, not another re-run).
2. **F5.** `apps/web/src/lib/ai/media-gateway.ts:155`: the doc comment still says "manga-style"; make it style-neutral. Do not touch `generateVideo`.

## Out of scope

Everything else, including F1 (owner decision) and the video prompt.

## Rules

Project rules 1-8. No `.env*` reads, no build, database or supabase commands, no git (including stash), no new dependency, never open campaign folders. Another Builder is editing `import-reference-images`; failures there are not yours.

## Acceptance checks

From `apps/web`: `npx vitest run chapter-illustration media-gateway` and `npm run typecheck`; paste real tails.

## If blocked

Write the done note saying what blocked you, then stop.
