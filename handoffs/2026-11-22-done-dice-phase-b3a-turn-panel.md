# Done note: dice Phase B3a turn panel

**By:** Codex, Builder (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-dice-phase-b3a-turn-panel.md`, including Manager answer to the block.

## Result
Done for tasks 3.1 and 3.2 and the turn-panel/component portion of 3.3; independent review and a browser walkthrough remain pending. Task 3.3 remains unticked because chapter-reader wiring belongs to part 3b.

## What was done
- Added `apps/web/src/app/stories/[storyId]/dice-actions.ts` and its tests: the session supplies the actor; each action applies the actor/story rate limit, checks membership role, parses an allowlisted input through Zod, and calls the existing service. Fixed messages cover every `DiceServiceError` kind; unexpected and unavailable results preserve uncertainty, while override conflicts ask for a log refresh. Direct role tests use mocked membership/services and assert exact arguments, including that spoofed actor, seed, face, target, outcome and modifier fields do not reach roll services.
- Added `dice-controls.tsx`, `dice-panel-data.ts`, `dice-panel-data.test.ts`, `dice-request-id.ts` and `dice-request-id.test.ts` in the story route. The server loader uses `getStoryDiceSettings` and `listDiceRolls`, calculates controls from role/status, projects receipts and sends only needed form choices. Forms keep request IDs across uncertain outcomes and rotate after definite outcomes; overrides use the current head and explain that the reason is public. Refresh after success/conflict uses `router.refresh`.
- Added `apps/web/src/components/dice-roll-view.ts`, `dice-roll-log.tsx` and `dice-roll-log.test.ts`. The pure projection explicitly narrows hidden receipts, and the static log displays stored faces and audit details. A 500 ms CSS animation applies only to the just-returned roll; final text is immediately in a polite live region and reduced-motion disables animation. The `.test.ts` extension is required by this repository's Vitest include pattern.
- Wired the server-loaded panel through `page.tsx` and `turn-panel.tsx`; existing entity-field roll controls are untouched. Added `dice_request` 60/minute fail-open policy and a policy test.
- Added only `DIFFICULTIES` and `OUTCOMES` runtime tuples and derived types in `resolution-models.ts`, substituted them in the two existing `dice.ts` schemas, and added a grader/list agreement test, as authorized by the Manager amendment. No grades, tiers, signatures or grading behavior changed.
- Checked tasks 3.1 and 3.2 in `openspec/changes/dice-roll-system/tasks.md`; 3.3 remains open.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Full suite | pass | `npm test -- --configLoader native --pool threads`: **Test Files 152 passed (152); Tests 1909 passed (1909)**; exit 0. |
| Typecheck | pass | `npm run typecheck`: `tsc --noEmit`, exit 0. |
| OpenSpec | pass | `npx --no-install openspec validate dice-roll-system`: `Change 'dice-roll-system' is valid`, exit 0 after checkmarks. |
| Action role/arguments, request IDs, projection and render | pass | Included in full suite. Role tests exercise owner, GM, player, spectator and nonmember with mocked role/service boundaries. Log tests exercise full, overridden and hidden projection for each named role using supplied projections, including a planted protected hidden field, live-region and reduced-motion markup. Service authorization and actual database integration are outside these mock tests. |
| Grade registry | pass | Tests exercise both grading functions over input ranges and compare the observed grades to the tuple. |
| Role mutation | pass | Temporarily bypassed action role check: focused test exit 1, **3 failed / 4 passed**, including player, spectator and nonmember. Original bytes restored. |
| Hidden branch mutation | pass | Temporarily disabled hidden projection branch: focused test exit 1, **4 failed / 1 passed** (undefined protected receipt field caused TypeError). Original bytes restored. |
| Model/tier literal search | pass | `rg -n 'single_die\|dice_pool\|critical_failure\|critical_success\|\beasy\b\|\bstandard\b\|\bhard\b\|\bextreme\b' 'apps/web/src/app/stories/[storyId]/dice-actions.ts' 'apps/web/src/app/stories/[storyId]/dice-controls.tsx' 'apps/web/src/app/stories/[storyId]/dice-panel-data.ts' apps/web/src/components/dice-roll-view.ts apps/web/src/components/dice-roll-log.tsx`: no matches, exit 1. No check or stat names are embedded in those production files; test fixtures necessarily contain sample keys and tiers. |

## Failed or skipped
- First full run: **1 failed / 151 passed files; 1900 tests passed**, exit 1. `turn-panel-progress.test.ts` loaded server authentication from the new control import and failed with missing `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Root cause was a client-panel import pulling server action dependencies into this unrelated unit test. Passed the server-created control as a React node to the panel; final suite passed without setting environment values.
- The first focused run reported 4 files / 40 tests because `.test.tsx` was outside the project's `src/**/*.test.ts` include. Moved the new test to `.test.ts`; the final suite includes it.
- First mutation harness attempt hit a Windows cp1252 decoding error and Python TypeError while printing output; its `finally` restored the source. Reran with UTF-8 and captured the results above.
- First literal search had a PowerShell quoting error (`The string is missing the terminator`); corrected search is above.
- No database commands, app build, dev server, registry/network access, production writes, commits or branch operations were run, per handoff. Browser verification was not run. A human should check: owner/GM/player/spectator controls and entity options; attached submission selection; stale override reload and hidden public reason; lost-response retry; 500 ms stored-face reveal, screen-reader announcement and reduced-motion; refresh/reload without a second roll. Independent review remains pending; the Builder has not approved the work.

## Questions for the owner
- None for this scoped work. Prior service review's F1 and F7 owner decisions remain with the Manager.

## Review
**Reviewer:** Pending a different author/model, assigned by Manager.

## Next
Manager: send this work for independent review. Part 3b can reuse `DiceRollLog`, `rollView`, the projected `RollView` shape, `listDiceRolls`, and the runtime difficulty/outcome lists for chapter and settings work. Task 3.3 remains open until chapter-reader wiring is complete.

## Round 2

**Handoff:** `handoffs/2026-11-22-builder-dice-phase-b3a-round2.md`. Result: scoped fixes implemented; independent re-review and browser verification remain pending.

- **Finding 1 — reload loses intent.** Root cause: request identity and inputs lived only in mounted component state. `dice-intent.ts` now stores the request ID, form and exact submitted strings under a user/story/turn/form-scoped `sessionStorage` key before dispatch, catches storage errors, restores on mount and reconstructs retry form data from the saved intent. The pending view displays frozen values with Retry and Check; no new roll form is offered while it is unresolved. Mount checks via the new `reconcileRollAction` and additive `getOwnDiceRollByRequest`; found clears and refreshes without reveal animation; missing permits explicit discard. The engine read checks membership and the caller's own request key, then uses the existing projection; the concurrent story/account export reads remain intact. Tests: `keeps a committed lost response through reload and a throttled retry, then replays the original`; `reconciles only own request and projects hidden according to current role`; `renders a frozen pending intent without editable inputs`; and `reconciles using only the session actor and reports no receipt data`. The lifecycle test mocks the service boundary and keeps one in-memory committed receipt; it is not a live database/browser test.
- **Finding 2 — throttled retry loses identity.** Root cause: all refusals were treated as proof of the whole intent's outcome even when the service had not seen the retry. Actions now return `pre_refused` for rate, role, and form validation before service; `intentResolved` has table-driven tests distinguishing this and unknown outcomes from service refusals and success. The lifecycle test confirms an unknown result followed by throttling retains the original request and retries the same fields. Authentication and transport throws leave the saved intent in place.
- **Finding 3 — public audit metadata missing.** Root cause: the view reduced events and overrides to reason strings, discarding actor and time. The loader now maps story member usernames (falling back to their role) and the projection explicitly retains event actor/time/reason, visible override actor/time/reason/grade and receipt creation time. The log renders machine-readable `time` elements. `renders distinct audit actors and timestamps while keeping hidden mechanics secret` covers two authors and times and a planted hidden field; `projects full and hidden receipts without passing planted service fields` tests the loader boundary. The shared text formatter retains its earlier export wording and adds audit details. `renders the refreshed override head` statically renders the form with the new head; it does not simulate a browser refresh.

**Regression proof:** temporary mutations were restored from original bytes after each run. Removing storage recovery: focused action test **1 failed / 13 passed**, exit 1. Treating rate limit as a service refusal: **1 failed / 13 passed**, exit 1. Removing resolved actor names: log test **1 failed / 6 passed**, exit 1. The tests then passed in the full suite.

**Final checks:** `npm test -- --configLoader native --pool threads`: **156 files passed; 1940 tests passed**, exit 0. `npm run typecheck`: `tsc --noEmit`, exit 0. `npx --no-install openspec validate dice-roll-system`: `Change 'dice-roll-system' is valid`, exit 0. No database commands, app build, dev server, registry access, environment-file reads, branch/commit or live writes were performed.

**Intermediate failures:** focused run before updating fixtures: 2 failed / 2 passed files, 10 failed / 67 passed tests; new audit fields were absent from the old synthetic fixture and action tests still expected the old refusal status. Updated the fixtures/expectations. Initial typecheck then failed TS2352 on the intentionally planted extra hidden field; changed its fixture cast through `unknown`. The first full run failed `export.test.ts` (1 failed / 155 passed files, 1 failed / 1938 passed tests) because the new text formatter changed wording consumed by the concurrent export; restored the existing wording while appending metadata, without editing export files. Final checks above passed.

**Browser still needed:** verify sessionStorage persistence across reload, frozen form fields and automatic check; committed/lost-response recovery, throttled retry and explicit discard after a missing result; storage-disabled behavior; name/role and timestamps for visible and hidden audit events; conflict refresh sends the new override head; role/status control matrix; reveal/reduced-motion and screen-reader announcements. No owner questions newly identified. Manager: request a different author's review of Round 2 and retain task 3.3 open for chapter wiring.
