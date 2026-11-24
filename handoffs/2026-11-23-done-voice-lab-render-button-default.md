# Done: Voice Lab render button default

## Root cause
- `getVoiceLabRenderMode()` defaulted to `off` and `VoiceLabRenderButton` returns null unless mode is `manual`, so the owner never saw the button.
- Embedded Chapter tab (`ChapterPlayer.tsx`) hid the paste box whenever a story id existed, so with no render there was nothing to do.

## Changes
- `apps/web/src/lib/voice-lab-render.ts`: new `DEFAULT_VOICE_LAB_RENDER_MODE = 'manual'`; `getVoiceLabRenderMode` returns it when nothing (or an unknown value) is stored, respects stored `off`/`auto`, and tolerates blocked storage.
- `apps/web/src/app/stories/[storyId]/voice-lab-render-controls.tsx`: hook initial state uses the default (no flash). Status span now `w-full break-words text-foreground role="status"` so errors from `startVoiceLabRender` (already caught and set as status) are visible and wrap. `chapter-card.tsx` untouched; it renders the button with no role gate (existing behaviour kept; the turn-panel auto path keeps its `isGM` gate).
- `apps/web/src/lib/voice-lab-render.test.ts`: default-is-manual test, stored off/auto, unknown value falls back to manual.
- `experiments/voice-lab/web/src/screens/ChapterPlayer.tsx`: paste box and parse flow now also show in embedded mode when `storyForgeLoad` is `empty` or `error`, with a line "A pasted chapter can be used instead of a StoryForge render."; empty/error hints updated; mojibake replaced with `...` (two spots). Auto-load and parse/playback logic unchanged.
- `apps/web/src/app/stories/[storyId]/voice-lab/workspace.tsx`: one sentence now says "on the Play page's latest chapter or on the Chapters page."

## Checks
- `npx vitest run src/lib` (apps/web): 151 files, 2226 tests passed.
- `npm run typecheck` (apps/web): exit 0, no errors.
- `npx tsc -b` (experiments/voice-lab/web): exit 0, no output.

## Not verified
- No browser check of the button or the embedded paste box. Existing browsers with a stored `off` keep it off (by design).
- chapter-card has no GM gate on the button; I did not add one.
