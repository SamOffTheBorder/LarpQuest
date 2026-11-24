# Handoff: creator mode, part 4b: the creator's own screens

**From:** Manager  **To:** Builder (Claude Sonnet helper)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `creator-mode-and-viewer-polls` tasks 2.3, 2.4, 3.8

## Goal
Give a signed-in creator the screens to use what parts 1 to 4a built: switch creator mode on for their account, turn plugins on per story, get and replace their viewer and overlay links, run a poll on their character's next action, and confirm the result as that action. Give owners and GMs the screen to approve a member's plugins. Server actions and components only: no database change, no change to the services.

## Read first
- `openspec/changes/creator-mode-and-viewer-polls/design.md` sections 1, 3, 5, 6, 7 and the two Manager amendment sections at its end; `specs/creator-plugins/spec.md`, `specs/creator-viewer-polls/spec.md`, `specs/creator-viewer-links/spec.md`; tasks 2.3, 2.4, 3.8
- The services you call, all approved or under review today, in `apps/web/src/lib/creator/`: `registry.ts` (plugin definitions and the three exported plugin constants), `settings.ts` (`getCreatorSettings`, `saveOwnPluginSettings`, `saveCreatorApprovals`, `getCreatorAccess`), `polls.ts` (`createPollDraft`, `startPoll`, `closePoll`, `cancelPoll`, `readPollForCreator`, `confirmPoll`), `links.ts` (`rotateLink`, `revokeLink`); `apps/web/src/lib/engine/profiles.ts` (`getCreatorEnabled`, `setCreatorEnabled`)
- `handoffs/2026-11-22-done-creator-polls-part4a-public-routes.md` (section on what the creator panel should call) and the Round 2 section of `handoffs/2026-11-22-done-creator-polls-part3-services.md` (signatures and outcomes)
- How this app writes pages and server actions: `apps/web/src/app/settings/appearance/` or `account/` (a settings page with actions), `apps/web/src/app/stories/[storyId]/page.tsx`, `turn-panel.tsx`, `settings-actions.ts` and its test, `members/`, `apps/web/src/components/user-menu.tsx`, `requireUser`
- `apps/web/AGENTS.md` and `node_modules/next/dist/docs/` for server actions, forms and client components in Next.js 16. Do not write from memory.
- `CLAUDE.md` constraints 1 and 4

## Manager decisions (binding)
1. **Identity.** Every server action gets the user from `requireUser()` and passes that id as the actor. No action accepts a user id, creator id or role from the form. Story id, poll id, entity id and member id from the form are treated as untrusted and are checked by the services; the action validates their shape with a strict Zod schema first.
2. **Account switch (2.3).** `/settings/creator`: explains in two or three plain sentences what creator mode is, shows the current state, one switch that calls `setCreatorEnabled` for the signed-in user only. Linked from the user menu. No Twitch section.
3. **Story panel (2.4).** A "Creator mode" entry on the story page, shown only when the account switch is on and the user is owner, GM or player in that story (never to spectators or non-members). The panel lists the plugins by iterating the registry (name, what it does, what it depends on), shows for each whether it is on, approved and usable, and the reason when it is not, taken from `getCreatorAccess`. The member can turn their own plugins on or off and set the poll defaults the registry defines (duration, require sign-in). Owners and GMs additionally see each member's requested plugins and can approve or withdraw approval. A member cannot approve themselves unless they are owner or GM; the services already enforce this, the screen must not suggest otherwise.
4. **Links (3.8).** For each of viewer link and overlay link: "Create or replace link" and "Switch off". The full URL is shown exactly once, right after creation, with a copy button and a plain statement that it cannot be shown again and that replacing it disconnects everyone using the old one. The token is never put in a URL of this app's own pages, in a hidden field that is posted back, in logs or in an error.
5. **Polls (3.8).** For the character the creator controls on the current open turn: write a title and 2 to 5 options, start with a duration, see the live tally, close early, cancel. When closed: show the result; the winning text can be edited before confirming; on a tie or no votes the creator must pick; confirming makes it the character's action and cannot be repeated or edited afterwards (say so before the button). A poll cannot be started or confirmed while the turn is locked or being generated: show why. Show two honest notices: poll text is shown to the audience as written, without automatic screening; and the confirmed action goes through the same checks as any action, so it can be sent back if moderation blocks it.
6. **Outcomes.** Every service outcome is mapped to a short plain message; no database or internal error text reaches the screen. Unknown outcomes get a generic failure message.
7. **Constraint 1.** No plugin slug string literal outside `registry.ts`: use the exported constants and registry iteration. No branch on genre, universe or media type.
8. Use the existing UI components and styles of the app; no new dependency. Works on a phone width. Text only for poll content (no HTML rendering of creator or viewer text).
9. `links.ts` is under review right now and a small signature change is possible; keep your calls to it in one place so a change is one edit.

## Scope
- **Do (new unless noted):** `apps/web/src/app/settings/creator/page.tsx`, `actions.ts`, `actions.test.ts`; link in `apps/web/src/components/user-menu.tsx` (existing); `apps/web/src/app/stories/[storyId]/creator-panel.tsx`, `creator-actions.ts`, `creator-actions.test.ts`; the entry point in `apps/web/src/app/stories/[storyId]/page.tsx` (existing; the smallest possible addition); small presentational components if needed under the same folder; task checkboxes 2.3, 2.4, 3.8.
- **Do not touch:** everything under `apps/web/src/lib/creator/` and `lib/engine/` except to report a defect; the public routes and pages from part 4a (`app/viewers`, `app/overlay`, `app/api/creator`); migrations, SQL tests, `database.types.ts`; `next.config.ts`, `proxy.ts`; `package.json`; `.env.local`, `.env.development.local`. Other jobs work in this repository at the same time (a review of part 4a, dice files): never rewrite a whole shared file, never revert what you did not write. `page.tsx` of the story carries other uncommitted changes: add only your lines.
- No database commands, no network, no model calls, no commits, no `npm run build`, no dev server. From `apps/web`: `npm test -- --configLoader native --pool threads`, `npm run typecheck`. From the repository root: `npx openspec validate creator-mode-and-viewer-polls`.

## Acceptance checks
- [ ] Action tests (real action functions, mocked services and `requireUser`): the actor is always the signed-in user even when the form carries another id; signed-out is refused; malformed ids and extra fields are rejected before any service call; each service outcome maps to its message; no token and no internal error text in any returned value except the one-time link result; approval actions call the approval service and never the own-settings service, and the reverse.
- [ ] Visibility tests for the panel entry: owner, GM, player with the switch on see it; the same with the switch off do not; spectator and non-member never do.
- [ ] Poll control tests: start refused message on a locked turn; tie requires a choice; confirm passes edited text; cancelled poll shows no confirm.
- [ ] The slug test in `src/lib/creator/settings.test.ts` (it scans `src/app`) still passes.
- [ ] Focused files, full suite, typecheck pass (paste totals); spec validates.

## Return format
Write `handoffs/2026-11-22-done-creator-polls-part4b-creator-screens.md` from `~/.agents/templates/done-note.md`: what changed and why, files, tests by name, real check output, each choice you made where this brief was open, what you could not test without a browser, anything not done as decided.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None for the build.
