# Builder handoff: image style follow-ups R1, R2 (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-image-style-followups.md

## Why

The image-consistency review `handoffs/2026-11-25-done-image-consistency-review.md` approved, with two follow-ups (R1, R2). The owner wants one consistent art style per story, set in story settings.

## Read first

- The review above, findings R1 and R2
- `apps/web/src/lib/ai/media-gateway.ts` (+`media-gateway.test.ts`), `apps/web/src/lib/engine/chapter-illustration.ts` (+test), `image-style.ts`

## Scope

1. **R1.** Remove the hard-coded "Manga-style panel illustration." prefix on the OpenRouter image route in `media-gateway.ts` (around line 150), so the story's style (prepended once at render time) is the only style text. Update `media-gateway.test.ts` and add a test asserting the prompt sent to the provider contains the story style exactly once and no hard-coded style.
2. **R2.** In `chapter-illustration.ts` (around 327-331), when the auto path marks a stalled row "Re-running once", the complete-row check must not stop the re-run. Make the re-run happen (preferred) so the message stays true. Add a test for a partly finished batch with one stalled row.

## Out of scope

Everything else, including the agy bridge, import script, entity pages, dice files, settings UI.

## Rules

Project rules 1-8. No `.env*` reads, no build, database or supabase commands, no real model calls, no git, no new dependency, never open campaign folders. Other Builders are editing the import script/entity page and dice files; failures there are theirs; say so.

## Acceptance checks

From `apps/web`: `npm run typecheck` and `npm test`, real tails. Show the new tests fail without their code.

## If blocked

Write the done note saying what blocked you, then stop.
