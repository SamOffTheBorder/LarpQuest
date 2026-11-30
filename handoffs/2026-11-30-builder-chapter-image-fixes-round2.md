# Handoff: chapter image fixes, round 2 (review findings)

**From:** Manager (Claude Opus)  **To:** Builder (Codex, same session as round 1)  **Date:** 2026-11-30
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest

## Context
- Round 1 handoff: `handoffs/2026-11-30-builder-chapter-image-fixes.md`. Its scope, do-not-touch list and decisions still apply.
- Independent review: `handoffs/2026-11-30-done-chapter-image-fixes-review.md`. The verdict was CHANGES NEEDED. Read it in full; its findings and evidence are the brief for this round.

## Do
Fix review findings 1 to 4 with the smallest fix each finding names:
1. **WebP references.** Read WebP dimensions from the header: VP8, VP8L and VP8X. Keep the fail-closed guard for formats that really can't be read. Add a mocked `runJob` regression: one valid WebP reference plus a distinct new brain image, and the new image is returned.
2. **Rotation.** Also reject a candidate whose width and height are the reference's swapped. This is the conservative option; EXIF normalization is not needed. Add a regression: a rotated re-encode outside `.system_generated` is skipped.
3. **429 with a null or non-object body.** The HTTP failure status must survive whatever shape the body has. Read billing metadata only from a validated object. Add a test for a 429 with a `null` body: it asserts the status, asserts exactly one usage row, and asserts the batch stops.
4. **Quota-skip settlement.** Check the `error` returned by each skip update, and isolate each update so that one rejection doesn't abandon the remaining rows. Unresolved settlements must surface instead of the batch reporting success. Add regressions for a returned error and for a rejected update.

Close the test gaps the review lists:
- The cached-media fixture is a different size from the reference, so that the `.system_generated` exclusion is tested on its own.
- The quota test asserts that every skipped row is `failed` with `Skipped: image quota reached.`, and that a non-429 failure lets the rest of a larger batch run.
- An integration-level assertion that `generatePrompts` passes appearance from the entity query to the prompt writer.
- An assertion that the chapter worker passes `aspectRatio` to the gateway.

## Not in scope
OpenRouter parameter compatibility. It stays unverified: no paid calls, no endpoint migration. Note it as open in the done note.

## Acceptance
- From `apps/web`: `npm test -- --configLoader native --pool threads` and `npm run typecheck` pass. Paste the summaries.
- Each new regression fails if its fix is reverted. State how you checked this.
- Do not run `npm run build`. No database writes, no git commands, no new packages. The voice job is still running in this tree: do not touch `experiments/voice-lab/`, `voice-lab-render.ts` or the voice-lab route.

## Return
Append a `## Round 2` section to `handoffs/2026-11-30-done-chapter-image-fixes.md`.
