# Done: voice-lab-roster-empty-fix (Builder)

## Root causes (both confirmed by reading code)
1. **Empty roster:** `App.tsx` `refresh` ran once on iframe mount; the parent `run()` starts the sync at the same moment, so on a first visit the list was fetched before the sync wrote it, and nothing reloaded it.
2. **"Embedded UI: Waiting":** `run()` set `frame` to `waiting` on every run (including each window focus), but the iframe posts its ready message only once, so the status never recovered and the 8 s timer would flip it to Unavailable.

## Changes
- `apps/web/src/app/stories/[storyId]/voice-lab/workspace.tsx`: `run()` no longer resets `frame`; added `iframeRef` and `syncedRef`; after a successful sync posts a refresh message to the iframe (exact origin `http://localhost:5173`); ready-message handler now uses `isVoiceLabReadyMessage` and, if the sync already finished, posts refresh again (covers the iframe loading after the sync).
- `apps/web/src/lib/voice-lab-render.ts` (appended): `isVoiceLabReadyMessage` (strict origin, source, type, storyId; null source rejected) and `postVoiceLabRefresh` (refuses `*`/missing target).
- `experiments/voice-lab/web/src/App.tsx` (the ready effect, ~lines 68-85): listens for `storyforge:voice-lab-refresh`, checks origin equals the parent origin, source is `window.parent`, and storyId matches; then calls `refresh()` and re-announces ready.
- New test: `apps/web/src/lib/voice-lab-messages.test.ts` (7 tests).

## Why it works on a first visit
1. Page mounts; iframe loads and fetches the (still empty) list; iframe posts ready.
2. Parent sync finishes and posts refresh to the iframe; iframe re-fetches `/characters?story_id=...` and now gets the roster.
3. If the iframe loads after the sync, its ready message reaches the parent, which sees `syncedRef` true and posts refresh. Either order ends with a reload after the sync.
4. Status: `frame` becomes `ready` from the iframe's ready message (and `onLoad`); focus re-syncs no longer reset it, and the iframe re-announces ready after each refresh.

## Checks (real output)
- `npx vitest run src/lib/voice-lab-messages.test.ts`: 1 file passed, 7 tests passed.
- `npm run typecheck` (apps/web): no errors.
- `experiments/voice-lab/web` `npx tsc -b`: exit 0, no output. No full build run.

## Not covered / skipped
- The iframe/postMessage interaction itself is not browser-tested (no browser test harness); only the pure origin/source/story checks and the no-wildcard post are unit-tested. Needs a manual visit to the Voice Lab tab.
- `App.tsx` is not shown by `git status` in this checkout (appears untracked/ignored), so there is no diff for it.
- Caveat: the iframe's parent origin comes from `document.referrer`, falling back to `http://localhost:3000`; if the referrer is stripped and the dev server runs on another port, the iframe will ignore refresh messages.

## Open questions
None.
