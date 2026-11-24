# Handoff: Voice Lab tab shows "No characters yet" although the roster synced

**From:** Manager  **To:** Builder (Claude Sonnet)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `voice-lab-roster-empty-fix`

## Goal
In the story "Hunter x Hunter LARP" the Voice Lab tab shows "Sidecar: Ready, Roster sync: Synced, Embedded UI: Waiting" and the embedded roster says "No characters yet." Fix both faults.

## What the Manager already found (verify, do not assume)
- The voice service has the roster: `GET http://127.0.0.1:8000/characters?story_id=ce8d85ba-9c6f-4b99-9ddf-97fc21bcd216` returned 36 characters.
- Fault 1 (suspected root cause of the empty list): the embedded page (`experiments/voice-lab/web/src/App.tsx`, `refresh` around lines 55-66) loads the character list once when the iframe mounts. The parent (`apps/web/src/app/stories/[storyId]/voice-lab/workspace.tsx`, `run` around lines 18-31) starts the sync at the same moment, so on the first visit the list is fetched before the sync has written it, and nothing reloads it afterwards.
- Fault 2 (suspected cause of "Embedded UI: Waiting"): `run()` sets the frame state back to `waiting` on every run, including every window focus, but the iframe posts its ready message only once (App.tsx around lines 68-72). After 8 seconds this would turn into "Unavailable".

## What to do
1. Confirm each fault by reading the code. If the cause is different, fix the real cause and say so.
2. Make the embedded roster show the synced characters without a manual reload: after a successful sync the parent tells the iframe to reload its list (a postMessage that the embedded page checks for origin and story id), or an equivalent small mechanism. Keep the origin and source checks strict; do not use `*` as a target origin.
3. Make the "Embedded UI" status truthful: a re-sync must not reset a frame that already reported ready, or the frame must answer again.
4. Add tests where the code is testable without a browser (vitest in `apps/web`; whatever Voice Lab's web folder already uses, if anything). State plainly what could not be covered by a test.

## Scope
- **Do:** `apps/web/src/app/stories/[storyId]/voice-lab/workspace.tsx`, `apps/web/src/lib/voice-lab-render.ts` (only if needed), `experiments/voice-lab/web/src/App.tsx`, tests beside them, your done note.
- **Do not touch:** the look or layout of the page (a redesign is being specified separately), `tts-service` Python code, anything KittenTTS (another job is working in `experiments/voice-lab/tts-service`), migrations, `package.json`, `.env*` (do not read), the vaults, campaign folders.
- No new dependency, no deletes, no git commands that change anything, no database commands, never `supabase db reset`. Do not restart or kill the owner's running windows; the Next dev server and the Voice Lab web server hot-reload.
- No engine conditionals on genre, universe or media type.

## Acceptance checks
- [ ] From `apps/web`: `npx vitest run` for the files you touched, and `npm run typecheck`. Paste real output.
- [ ] Voice Lab web: its typecheck or build check if one exists in its `package.json` (do not run a full production build of `apps/web`).
- [ ] Explain in the done note, step by step, why the list now fills on a first visit and why the status reads Ready.
- [ ] Root cause recorded for each fault (project rule: every bug fix is logged with its root cause).

## Return format
Write `handoffs/2026-11-23-done-voice-lab-roster-empty-fix.md`: what was done, files and lines changed, checks with real output, what failed or was skipped, open questions.

## If blocked
Write what stopped you in the done note.

## Gate
REVIEW GATE: a different model reviews this.
