# Handoff: creator mode, part 4b, round 2: fixes from review 1

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `creator-mode-and-viewer-polls` tasks 2.3, 2.4, 3.8, round 2

## Goal
Close the findings of `handoffs/2026-11-22-done-creator-polls-part4b-creator-screens-review.md` (verdict CHANGES NEEDED). Read that note in full first: it has file and line references and a root cause per finding. You are a new builder taking this over from the round 1 author; read `handoffs/2026-11-22-builder-creator-polls-part4b-creator-screens.md` (the original brief, nine binding decisions) and `handoffs/2026-11-22-done-creator-polls-part4b-creator-screens.md` before editing. The reviewer found identity handling, the settings and approval separation, link token handling and visibility sound; these are the gaps.

## Manager decisions (binding)
1. **F1.** An owner or GM can approve their own plugins on the screen. Include the current user in the approval roster when they are owner or GM (their own row, clearly labelled as themselves), still through the approval action only. A sole owner of a new story must be able to get from nothing to a usable link and poll using only this panel. Tests: sole owner, GM self row, a player never sees an approval row for themselves.
2. **F2.** On a tie or no votes, choosing an option and leaving the text empty confirms that option's text. The action treats empty or whitespace-only text as "not provided" and omits it; non-empty text is passed as the edited action. Test with a form holding a valid option id and an empty text field, against the real action with the service mocked at its boundary, asserting the argument the service receives.
3. **F3.** "Switch off" for the user's own viewer or overlay link stays available whenever the panel is visible, even when the plugin is off or not approved. "Create or replace" keeps its access gate.
4. **F4.** A failed read of the current poll is "could not load", not "no poll": show a fixed message with a retry, and do not offer the new-poll form until a read has succeeded and found none. Cover a query error and a refused read.
5. **F5.** Closing a poll that is already closed (outcome `repeat`) shows the closed result as a normal state, not an error. Give revoke's `repeat` the same non-error status.
6. **D1, decided: a character selector.** When the user controls more than one character on the current open turn, the panel shows a selector; the chosen character is carried as a search parameter on the story page, validated on the server against the characters the user actually controls (an unknown or uncontrolled id falls back to the first one). Poll controls and the current-poll read are for the selected character only. With one character there is no selector.
7. **Spectators and switched-off accounts (decided).** The own-settings action and every other story action in this panel first apply the same server-side rule that decides whether the panel is shown (account switch on, and role owner, GM or player) and refuse otherwise with the generic not-available message, before calling any service. Two deliberate exceptions stay: switching off one's own link and cancelling one's own poll must keep working after access is lost. The service keeps its own contract; this is an additional check in the actions. Tests: a spectator and an account-off member calling each action directly are refused and no service is called (except the two exceptions).
8. **Poll data sent to the client** is an explicit projection built field by field (only what the components render), not the service object; add a test with planted extra fields that must not appear.
9. No change to anything under `apps/web/src/lib/creator/` or `lib/engine/`; no migration; no new dependency; no slug literal outside `registry.ts`.

## Scope
- **Do:** the round 1 files under `apps/web/src/app/settings/creator/` and `apps/web/src/app/stories/[storyId]/creator-*` and their tests; the creator lines in `apps/web/src/app/stories/[storyId]/page.tsx` (only what decision 6 needs; the file carries other uncommitted work); the done note.
- **Do not touch:** `apps/web/src/lib/creator/`, `lib/engine/`, the public routes (`app/viewers`, `app/overlay`, `app/api/creator`), `rate-limit.ts`, the Sentry setup, `next.config.ts`, `proxy.ts`, migrations, SQL tests, `database.types.ts`, `universes.ts`, dice files, `package.json`, `.env.local`, `.env.development.local`. Other jobs are active in several of those: a typecheck or test failure located only there is theirs, report it and do not fix it.
- Read `apps/web/AGENTS.md` and the Next.js 16 docs under `apps/web/node_modules/next/dist/docs/` where a framework behaviour matters (search params on a server page are a promise in this version).
- From `apps/web`: `npm test -- --configLoader native --pool threads` (plain `npm test` fails in the sandbox with `spawn EPERM`), `npm run typecheck`. From the repository root: `npx --no-install openspec validate creator-mode-and-viewer-polls`. No database commands, no registry access, no `npm run build`, no dev server, no git branch or commit steps.

## Acceptance checks
- [ ] For each of F1 to F5 and decisions 6, 7 and 8: a test that fails without the fix. Show it for each (temporarily revert the fix, run the test, restore, verify the file is restored) and paste one result line per item.
- [ ] Focused creator tests, the full suite and typecheck pass (paste totals); spec validates.

## Return format
Append a "Round 2" section to `handoffs/2026-11-22-done-creator-polls-part4b-creator-screens.md`: per finding what changed (file and function) and the test that proves it, the before and after results, real check output, anything not done as decided, what still needs a browser.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None.
