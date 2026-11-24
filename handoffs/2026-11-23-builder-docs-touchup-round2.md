# Handoff: docs touch-up, round 2 (two sentences)

**From:** Manager  **To:** Builder (the same Codex session that wrote the docs touch-up)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** follow-up to `model-tiers-and-pass-consolidation` task 6.1, round 2

## Goal
The review (`handoffs/2026-11-23-done-docs-touchup-usage-validator-video-review.md`, section "Review", findings 1 and 2) found two sentences that promise more than the code does. Correct exactly those two passages. No code changes.

## Manager decisions (binding)
1. `docs/docs/architecture/spend-caps.md` about line 27: the two-second bound and "cannot replace the call's error" apply only to failed attempts recorded through `recordFailedUsage` (embedding, narration, and the structured call's provider failure: `gateway.ts` about lines 139 to 150). State that, and state the exceptions plainly: a structured answer that fails parsing or validation, and image and video failures, await the recorder directly, so a stalled recorder delays the error on those paths and a recorder that throws can replace it (`gateway.ts` about lines 589 to 602; `media-gateway.ts` about lines 143 to 149 and 239 to 245). Verify each location before writing it.
2. `docs/docs/architecture/media-generation.md` about line 24: replace the absolute "a row on every attempt including failures" with what the code does: a recording attempt for every submitted request, best effort (an insert error is logged, not raised: `usage.ts` about lines 19 to 40), and none for a request refused before submission by the budget or the model check (`media-gateway.ts` about lines 99 to 109 and 199 to 211). Link to the spend caps page (root-relative, no `/docs` prefix).
3. Nothing else on any page changes.

## Scope
- **Do:** those two passages; append a `## Round 2` section to `handoffs/2026-11-22-done-docs-touchup-usage-validator-video.md` with the new sentences and the code lines checked.
- **Do not touch:** anything else.
- Check: from `docs`, `npm run build` with `NO_UPDATE_NOTIFIER=1` (paste the last lines and the exit code).

## If blocked
If the code contradicts a decision above, the code wins: write what the code does and say so.

## Gate
None.
