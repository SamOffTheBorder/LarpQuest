# Done: chapter image setup message (2026-11-25)

Builder: Claude Sonnet. Review: needed from a different model (Opus).

## What changed
1. Failure text (`apps/web/src/lib/ai/media-gateway.ts`): new exported `imageFailureMessage(status, viaBridge)`.
   - OpenRouter route, 401/402/403: "The image model needs OpenRouter credit or a key (error N). In Settings, Models, set illustrator to Antigravity on this computer, or add OpenRouter credit." Other statuses keep "Image generation failed (N)."
   - Antigravity bridge route: 401/403 gives a bridge-token message (does not mention OpenRouter); a fetch that throws (bridge down) gives "The Antigravity image bridge is not reachable. Start it on this computer, then press Retry."
   - No provider body, key, token or raw error text is placed in any message. Usage rows are still recorded on every failure (unchanged path).
2. Before the button: new `lib/ai/illustrator-note.ts` (`illustratorNote(config)`, uses `previewModel` and `modelCostKind`) and `app/stories/[storyId]/image-model-line.tsx` (`ImageModelLine`). It shows "Image model: <id> (<cost tag>)". When the route is paid or unknown it adds the credit/key note and a link to `/stories/<id>/settings#models`. Rendered in `IllustrationSwitch` (settings page) and in `ChapterImages` above both Generate images and Retry/Regenerate (owner/GM only; `ChapterCard` passes `imageNote` only when `isGM`). Threaded from `stories/[storyId]/page.tsx`, `chapters/page.tsx` (now keeps the story from the membership gate) and `settings/page.tsx`.
3. Tests: 4 new cases in `lib/ai/media-gateway.test.ts` (402/401/403 message and no leakage, other status unchanged, bridge unreachable, bridge 403) and `image-model-line.test.ts` (paid default with link, Antigravity without link, nothing for non GM).

## Files
Edited: media-gateway.ts, media-gateway.test.ts, chapter-card.tsx, chapter-images.tsx, illustration-switch.tsx, settings/page.tsx, stories/[storyId]/page.tsx, chapters/page.tsx.
New: lib/ai/illustrator-note.ts, image-model-line.tsx, image-model-line.test.ts.

## Checks (from apps/web)
- `npm run typecheck`: clean (tsc --noEmit, no output). Before I fixed test typing it failed on my new tests; fixed.
- `npm test`: final run 221 files passed, 2905 passed, 1 skipped. One intermediate run showed 1 file / 2 tests failing; I did not capture which, and an immediate rerun was fully green. Likely the other agent's concurrent edits in `private-content-check/`, but unconfirmed.
- No build, DB or model calls; no .env read.

## Skipped / notes
- The failed-row text in `illustration-actions.ts` (the fallback row when regenerate throws before a row exists) is untouched; it now carries the new messages through the 300-char slice (messages are under that).
- Paid default is unchanged, as scoped.

## Questions for the owner
None blocking. The note shows for "unknown" cost routes too (treated like paid); say if you want that narrower.
