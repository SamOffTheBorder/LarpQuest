# Done note: creator polls part 4b, creator screens

**By:** Claude Sonnet 5.5 (Builder helper)  **Date:** 2026-11-22  **Handoff:** handoffs/2026-11-22-builder-creator-polls-part4b-creator-screens.md

## Result
Done: account switch page, story Creator mode panel, link controls and poll controls are built, tested and tick-ready (tasks 2.3, 2.4, 3.8 ticked).

## What was done
All paths under `apps/web/src/`.
- Account page `app/settings/creator/{page.tsx, creator-switch.tsx, actions.ts, actions.test.ts}`; user menu link "Creator mode" (`components/user-menu.tsx`).
- Story panel in `app/stories/[storyId]/`: `creator-panel.tsx` (server, `<details>`), `creator-panel-data.ts`, `creator-forms.tsx`, `creator-links.tsx`, `creator-polls.tsx`, `creator-actions.ts`, `creator-link-calls.ts` (only caller of `lib/creator/links.ts`), `creator-messages.ts`, `creator-form.ts`, `creator-settings-form.ts`, `creator-plugin-info.ts`, `creator-poll-view.ts`, `creator-visibility.ts`, `creator-use-action.ts`.
- Tests: `creator-actions.test.ts`, `creator-view.test.ts`, `settings/creator/actions.test.ts`.
- `app/stories/[storyId]/page.tsx`: only my lines (4 imports, panel data computation, one render line).
- Tasks 2.3, 2.4, 3.8 ticked in the change's `tasks.md`.

## Checks
| Check | Result | Output |
|---|---|---|
| Full suite `npm test -- --configLoader native --pool threads` | pass | Test Files 138 passed (138); Tests 1770 passed (1770) |
| `npm run typecheck` | pass | no errors (earlier errors in `sentry-scrub.test.ts` were Codex's and are gone) |
| `openspec validate creator-mode-and-viewer-polls` | pass | valid |
| Slug test `lib/creator/settings.test.ts` | pass | within the full suite |

Tests by name area: actor is always signed-in user; signed-out refused; malformed ids and extra fields rejected before any service call; approvals call only `saveCreatorApprovals` and own settings only `saveOwnPluginSettings`; token appears only in the created-link result; unknown outcome and error give the generic message; confirm passes edited text; start on locked turn gives the locked message; tie needs choice; cancelled poll has no confirm; confirmed read-only; panel visible for owner/gm/player only when switch on, never spectator/non-member.

## Failed or skipped
Two test bugs of mine (wrong error constructor args) and three `exactOptionalPropertyTypes` typecheck errors in `creator-actions.ts` were found and fixed. Nothing skipped, except what needs a browser (below).

## Choices where the brief was open
- No service lists a creator's current poll, so `creator-panel-data.ts` reads `creator_polls` through the RLS session client (latest by story, creator, turn, entity) and then calls `readPollForCreator`. Owner decision: add a list service later.
- Plain `(formData)` actions via `useTransition`, not `useActionState`, so the one-time link is never posted back as state; link returned as a relative path and the origin is added in the browser.
- Wording lives in `creator-plugin-info.ts`; plugin forms iterate `CREATOR_PLUGINS`, no slug literals.
- If start fails after the draft is saved, the message says it is a draft; Start and Cancel are offered.
- Only the user's first controlled character (`myCharacters[0]`) gets poll controls.
- Cancel offered for draft and open polls only; confirmed polls are read-only.
- Open polls refresh every 5000 ms.
- The account switch is one toggle button with a hidden field.

## Needs a browser to test
Clipboard copy, `window.location.origin` composition, the refresh interval, phone layout, the `<details>` panel behaviour.

## Questions for the owner
- Add a "current poll for creator" service to replace the RLS read?
- Multi-character creators (only the first character is supported now)?

## Review
Not yet reviewed. Needs a different agent.

## Next
Review by Codex B; browser walk by the owner.

## Round 2 — Builder (Codex, GPT-6), 2026-11-22

- F1: `creator-panel-data.ts` `loadCreatorPanelData` includes eligible self in the approval roster; `creator-forms.tsx` labels the row “(you)”. Tests `includes owner self approval`, `includes gm self approval`, and `hides approval rows from players`. Root cause: self was filtered out of the privileged roster.
- F2: `creator-actions.ts` `confirmPollAction` omits whitespace-only content and preserves nonempty edits. Test `omits blank confirmation text while retaining the selected option` submits actual FormData to the action with the service mocked. Root cause: empty HTML textarea was forwarded as defined content.
- F3: `creator-links.tsx` `LinkControl` gates creation but retains switch off. Test `retains switch off while creation is unavailable`. Root cause: a shared early return hid both operations.
- F4: `creator-panel-data.ts` `findCurrentPoll` and `loadCreatorPanelData` distinguish query errors, refused reads and exceptions from absence; `creator-polls.tsx` `PollControls` shows retry and suppresses creation on failure. Tests `distinguishes failed reads from absence` and `offers retry instead of poll creation after a read failure`. Root cause: read failure was mapped to null.
- F5: `creator-actions.ts` and `creator-messages.ts` treat repeat close and revoke as normal, with a fixed closed message. Test `treats repeated close and revoke as normal`. Root cause: idempotent outcomes were classified as failures.
- Decision 6: `page.tsx` reads the promised `creatorCharacter` search parameter; `creator-panel.tsx` offers a selector for multiple controlled characters; `loadCreatorPanelData` validates it against the supplied controlled list and falls back to the first. Test `selects controlled characters only`.
- Decision 7: `creator-actions.ts` `panelAvailable` checks account flag and eligible membership before each story action except revoke and cancel. Test `refuses gated actions for spectator but permits withdrawals` and its account-off counterpart call every action. Root cause: direct actions had no common visibility boundary.
- Decision 8: `loadCreatorPanelData` constructs the poll and nested arrays field by field. Test `projects only rendered poll fields` plants extra fields.

Regression evidence: each line shows a temporary mutation disabling the relevant fix, the focused test result, and byte-for-byte restoration verified true before the next case. F1: 2 failed, 4 passed; F2: 1 failed, 18 passed; F3: 1 failed, 1 passed; F4: 1 failed, 5 passed; F5: 1 failed, 18 passed; decision 6: 1 failed, 5 passed; decision 7: 2 failed, 17 passed; decision 8: 1 failed, 5 passed. All mutations exited 1 as expected; all restored true. The post-restoration focused run passed 5 files, 48 tests.

Checks after restoration: full suite `Test Files 140 passed (140); Tests 1786 passed (1786)`; `npm run typecheck` exited 0 with `tsc --noEmit` and no diagnostics; `npx --no-install openspec validate creator-mode-and-viewer-polls` returned `Change 'creator-mode-and-viewer-polls' is valid`.

Earlier checks: initial full suite had 11 creator-action failures because the new access checks lacked test mocks, corrected in the test setup. An intermediate full run had 3 failures in concurrent `poll-routes.test.ts` (expected 200 got 403; expected true got false; expected false got true), and typecheck showed errors in concurrent `universes.test.ts`, `campaign-importer.ts` and `publish.ts` involving missing `resolutionModel` and `resolutionConfig`; these out-of-scope files were not edited and the subsequent full run and typecheck passed. The first loader-test write used an incorrect relative path, so Vitest reported `No test files found`; corrected. The first render test failed because its mock omitted `rotateLinkAction`; corrected. First mutation harness hit a Windows cp1252 decoding error; the `finally` restored its file, and the UTF-8 rerun produced the evidence above.

Browser work remains: selector navigation and query preservation, retry interaction, clipboard, token lifecycle, phone layout, details and refresh timing. No browser, build, database commands, registry access, dev server, branch or commit was run. Independent review is still required; no owner decision is requested.

## Round 3

Removed unused `closes_at` from the client poll projection and `PollViewPoll`; updated the typed view-test fixture. Root cause: the projection included a service field no creator component renders. The projection test now asserts the exact poll, option and tally key sets, with extra fields planted in the service response.

With `closes_at` temporarily put back in the projection, the targeted test failed: `Test Files 1 failed (1); Tests 1 failed | 5 skipped (6)`, exit 1. The assertion showed the unexpected `closes_at` key. The file was restored byte-for-byte; the targeted test then passed: `Test Files 1 passed (1); Tests 1 passed | 5 skipped (6)`.

Creator tests: `Test Files 5 passed (5); Tests 48 passed (48)`. Full suite: `Test Files 142 passed (142); Tests 1846 passed (1846)`. `npm run typecheck`: `tsc --noEmit`, exit 0, no diagnostics. An initial attempt to edit the test used an incorrect relative path and raised `FileNotFoundError`; the subsequent test in that command ran the old assertion and passed. The path was corrected before the documented regression check.
