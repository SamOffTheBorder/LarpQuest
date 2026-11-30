# Handoff: voice-lab quirk sounds, web UI and overlay (tasks 3 and 4)

**From:** Manager (Claude)  **To:** Builder (Codex Terra)  **Date:** 2026-11-29
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** voice-lab-quirk-sounds tasks 3.1-3.2 and 4.1-4.4

**Vault node:** none

## Goal
In the voice lab web app the owner can generate, audition, keep and reject quirk clips per character in the Roster, and the Chapter Player plays planned quirk clips softly under the narration with a toggle, volume and density control. A separate builder is writing the Python backend at the same time; code against the API contract below. The backend may not be finished while you work, so your tests use fakes and you do not need a live service.

## Read first
- `experiments/voice-lab/openspec/changes/voice-lab-quirk-sounds/` : `design.md` (D5 and the Starter kinds table), `specs/quirk-sounds/spec.md` (the "Background overlay playback" and "Quirk management and controls" requirements), `tasks.md`
- `experiments/voice-lab/web/src/api.ts` (client style, `audioUrl`, `parseChapter`), `web/src/screens/Roster.tsx`, `web/src/screens/ChapterPlayer.tsx` (large: read the playback section: `new Audio`, GainNode volume boost, rAF word-highlight loop, `LOOKAHEAD` prewarm, `runId`/`sessionToken` guard, localStorage persistence), `web/package.json`

## Scope
- **Do:** tasks 3.1-3.2 and 4.1-4.4 in `tasks.md` under `experiments/voice-lab/web/` only. Tick the boxes you complete.
- **Do not touch:** `experiments/voice-lab/tts-service/`, `apps/web/`, git state (read-only `.git`; no branch/commit steps), `package.json` / lockfile (no new dependencies; a test runner is an owner decision), existing behaviour of narration playback (the quirk layer is purely additive and must never gate or delay narration).
- **Do not run `npm run build`.** The Manager runs one build to avoid tree collisions. Use `npx tsc -b --noEmit` (or `npx tsc --noEmit -p tsconfig.app.json`, whichever the project uses; state which) and `npm run lint`.

## Decisions already made (do not reopen)
- Quirk source is cloned from the cast voice; non-clone characters cannot generate and the UI shows the backend `reason`.
- Overlay design is D5: separate audio path (own GainNode into the player's existing AudioContext, or its own context if sharing is not feasible: say which in the done note); level = narration volume x `quirk_volume` (default 0.35, range 0-1); anchor time via word alignment when available else proportional to segment duration; never start with less than 300 ms of the segment left; pause holds pending and pauses active; stop/skip/runId change clear everything; live volume; clip choice seeded by (plan id, cue index) so replay is deterministic; load/play errors swallowed and logged once per clip.
- Plan is fetched during prewarm, off the audio path. Missing/failed plan means no quirks and no delay. Quirk toggle off means no plan request at all.
- Settings persisted in localStorage with try/catch around every read and write (the existing player already has a pattern).

## API contract (backend builder implements exactly this)
- `GET /quirk-kinds` -> `{kinds: [{kind, texts: string[]}]}`
- `GET /characters/{cid}/quirks` -> `{supported: boolean, reason: string|null, quirks: Quirk[]}`; `Quirk = {id, character_id, kind, text, duration_ms, status: "candidate"|"kept"|"rejected", created_at, audio_url}` (`audio_url` is a path like `/quirks/<id>/audio`; build the full URL with the same helper `audioUrl` uses for the service base)
- `POST /characters/{cid}/quirks/generate` body `{kind, takes?, text?}` -> `{created: Quirk[], discarded: {text, reason}[]}`; HTTP 409 with `detail = {code: "quirk_unavailable", character_id, character, reason}` when unsupported
- `POST /quirks/{id}/keep`, `POST /quirks/{id}/reject` -> Quirk
- `GET /quirks/{id}/audio` -> wav
- `POST /chapters/quirk-plan` body `{segments, roster, pov?, density: "off"|"low"|"normal"|"high", use_llm?, llm_model?, chapter_key?}` -> `{plan_id, cached, density, cues: [{segment_index, character_id, character, kind, anchor_char, confidence, reason, clip_ids: string[]}], warning?}`. `segments` is the same parsed array the player already holds; send it as is. `clip_ids` are the kept clips of that character+kind; the clip URL is `/quirks/<id>/audio`.

Add typed wrappers to `api.ts` in the existing style, including a typed error for the 409 so the Roster can show `reason`.

## Implementation notes
- **QuirkPlayer (4.1):** put it in its own module (e.g. `web/src/quirkPlayer.ts`) with no React imports and no direct DOM globals other than through injected factories (`createAudio(url)`, `now()`, `setTimeout`/`clearTimeout`), so it runs under plain Node. Interface roughly: `load(plan, clipUrlFor)`, `startSegment(segmentIndex, {durationMs, wordTimings?, charOffsetToMs?})`, `pause()`, `resume()`, `stopAll()`, `setLevel(narrationVolume, quirkVolume)`, `dispose()`. Deterministic pick: a small seeded PRNG (e.g. mulberry32 over a string hash of `planId:cueIndex`). Schedule each cue with a timer that is paused/resumed by tracking elapsed segment time, not wall time.
- **Tests (4.4):** the web package has no test runner and you may not add one. Write tests with Node's built-in runner (`node --test`) in a `*.test.ts` file next to the module; Node 24 runs TypeScript with type stripping, so keep the module free of enums, parameter properties and other non-erasable syntax, and use `import type` / explicit `.ts` import specifiers only if the existing tsconfig allows `allowImportingTsExtensions` (check; if it does not, make the player module import-free). Make sure `tsc` still passes with the test file present or exclude it from the app tsconfig with the least invasive change, and say what you did. Fake timers: implement a tiny manual fake clock in the test (no libraries). Add an npm script ONLY if you can do it without a dependency (`"test": "node --test"` is acceptable); otherwise document the command in the done note.
- **ChapterPlayer wiring (4.2/4.3):** minimal diff in the 3300-line file; keep new logic in the module plus a small hook/component for the controls. Segment start/pause/resume/stop/skip hooks should call the player at the same points the narration audio is controlled. Plan view: a collapsible list under the controls showing cue segment, character, kind, reason. Controls: on/off toggle (default on), quirk volume slider, density select (off/low/normal/high, default normal). Toggle off or density off means no plan request.
- **Roster (3.2):** per-character "Quirks" panel: kind picker (from `GET /quirk-kinds`, plus a custom-slug text field with optional text), Generate button (disabled with the backend `reason` shown when `supported` is false), candidate list with an audition button that plays at full level independent of the player's quirk volume (plain `Audio` element, volume 1), Keep and Reject buttons, status badges, list of kept clips grouped by kind, rejected hidden behind a "show rejected" toggle. Handle `discarded` results by showing a short note. Follow the existing Roster styling.

## Acceptance checks
- [ ] Typecheck passes (command stated in the done note, with real output and exit code) and `npm run lint` shows no new errors versus before (report the before/after counts).
- [ ] `node --test` over your QuirkPlayer test file passes and covers: schedules at the anchor time; proportional fallback without alignment; never starts when under 300 ms remain; pause holds pending and resumes with the remaining delay; stop and skip clear active and pending; live volume change updates level; identical plan played twice picks identical clips; a failing clip does not throw and is logged once.
- [ ] No change to narration behaviour when there is no plan, the toggle is off, or the plan request fails (explain in the done note how you verified this by reading the code paths).
- [ ] No new dependencies; `package.json` and the lockfile are unchanged unless a dependency-free test script was added (state it).

## Self-check before handing back (Builder)
Run the typecheck, lint and node tests and paste the real output and exit codes. Check every path you cite exists. Write files as UTF-8 and scan for stray `?` from encoding loss.

## Return format
Done note: `handoffs/2026-11-29-done-voice-lab-quirks-frontend.md` (template `~/.agents/templates/done-note.md`): what was done, files changed, check output, what failed or was skipped, how to run the tests, and any deviation from the API contract or any assumption about the backend.

## If blocked
Stop and write the question in the done note. Do not guess on design or owner decisions. A new dependency (for example vitest) is an owner decision.

## Gate
None. A different model (Sol) reviews after both builders finish.
