# Handoff: review creator mode, part 4b (the creator's own screens)

**From:** Manager  **To:** Reviewer (Codex; a different model than the author, Claude Sonnet)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `creator-mode-and-viewer-polls` tasks 2.3, 2.4, 3.8, review 1

## Goal
Decide whether the signed-in creator screens are correct: every action acts as the signed-in user and nobody else, a member cannot grant themselves an approval or change another member's settings, a link token is shown once and stored or posted nowhere, a poll can only be run and confirmed for the creator's own character, and no internal error text or private data reaches the screen. This is a correctness review of our own application code and tests.

## Read first
- `handoffs/2026-11-22-builder-creator-polls-part4b-creator-screens.md` (the brief, nine binding Manager decisions) and `handoffs/2026-11-22-done-creator-polls-part4b-creator-screens.md` (including the builder's own choices)
- `openspec/changes/creator-mode-and-viewer-polls/design.md` sections 1, 3, 5, 6, 7 and both Manager amendment sections at its end; `specs/creator-plugins/spec.md`, `specs/creator-viewer-polls/spec.md`, `specs/creator-viewer-links/spec.md`; tasks 2.3, 2.4, 3.8
- New code under `apps/web/src`: `app/settings/creator/` (`page.tsx`, `creator-switch.tsx`, `actions.ts`, `actions.test.ts`); `app/stories/[storyId]/creator-panel.tsx`, `creator-panel-data.ts`, `creator-actions.ts`, `creator-link-calls.ts`, `creator-messages.ts`, `creator-form.ts`, `creator-settings-form.ts`, `creator-plugin-info.ts`, `creator-poll-view.ts`, `creator-visibility.ts`, `creator-forms.tsx`, `creator-links.tsx`, `creator-polls.tsx`, `creator-use-action.ts`, `creator-actions.test.ts`, `creator-view.test.ts`; the added lines in `app/stories/[storyId]/page.tsx` (4 imports, the panel data computation, one render line; the file carries other uncommitted work that is not part of this review) and in `components/user-menu.tsx`
- The services they call, approved earlier today: `lib/creator/registry.ts`, `settings.ts`, `polls.ts`, `links.ts` (under a separate fix round right now: its exported signatures are frozen), `lib/engine/profiles.ts`
- `apps/web/AGENTS.md` and `node_modules/next/dist/docs/` where a Next.js 16 behaviour matters (server actions, forms, what a server action's return value and arguments expose to the client)
- `CLAUDE.md` constraints 1 and 4

## Manager evidence (7:22 PM)
Builder reports 138 files / 1770 tests, typecheck clean, spec valid. Checked by the Manager against the local database: a signed-in story owner can read `creator_polls` directly (the select policy's helper `can_read_creator_data` is executable by signed-in users), so the builder's direct read in `creator-panel-data.ts` works in this database. Nobody has opened these screens in a browser.

## Questions to answer
1. **Identity.** Does every server action take the user from `requireUser()` and pass that id as the actor? Can any form field, bound argument or closure value supply a user id, creator id or role? Server actions are public endpoints: for each exported action, what can a signed-in user who is not entitled do by calling it directly with crafted input?
2. **Own settings versus approvals.** Can a member's save reach the approval service, or an approval reach the own-settings service? Can a player approve themselves, or anyone? Is what the screen shows as "approved" and "usable" taken from `getCreatorAccess`, not recomputed?
3. **Panel data.** `creator-panel-data.ts` reads `creator_polls` with the signed-in user's client and then calls `readPollForCreator`: is the query scoped to story and creator, can it return another member's poll to someone who should not see it, and what happens when the read fails? Does the panel data sent to the client contain anything it should not (other members' settings for a non-owner, token hashes, internal ids not needed, GM-only text)? What do owners and GMs see about other members, and is that what decision 3 allows?
4. **Links.** Where does the raw token travel after `rotateLink` returns? Is it ever in a URL of our own pages, a hidden field, React state that is posted back, a log, an error, or a server component render that could be cached? Is it really unrecoverable after the first display? The link is returned as a relative path and the origin is added in the browser: any problem with that?
5. **Polls.** Draft, start, close, cancel, confirm: correct service calls with story id and actor; only the user's own controlled character (the builder uses the first controlled character only: is that a defect when a user controls several, or an acceptable first version, and is it stated on screen?); start and confirm refused messages on a locked turn; tie and no-vote require a choice; edited text passed to confirm; no second confirm; the two honest notices of decision 5 present. The builder refreshes an open poll every 5 seconds: any way for the refresh to trigger a write or a repeated action?
6. **Validation and messages.** Strict schemas before any service call; unknown outcomes and thrown errors mapped to a generic message; no database or internal text returned; does any message tell a user something about another story, member or poll they should not learn?
7. **Visibility.** The panel entry for owner, GM, player with the account switch on, and for nobody else: enforced on the server (not only hidden in the UI), including the actions themselves?
8. **Constraint 1.** Any plugin slug literal outside `registry.ts`; any branch on genre, universe or media type. Does the widened slug test actually scan these new files?
9. **Rendering.** All creator and viewer text rendered as text. Any `dangerouslySetInnerHTML`, any link built from user text.
10. **Tests.** Do the action tests call the real action functions with mocked services and a mocked `requireUser`? Which tests fail if an action took the actor from the form, if the strict schema accepted extra fields, if the approval action called the own-settings service, if the token were included in a second result? Name any that would not. What is untested and needs a browser?
11. Tasks 2.3, 2.4, 3.8 accurately ticked against their text?

## Scope
- **Do:** read; from `apps/web` run `npm test -- --configLoader native --pool threads` and `npm run typecheck`. Write only the review note under `handoffs/`.
- **Do not:** edit any source, spec, test or config file; run database commands, `npm run build`, a dev server, model or network calls, git commands that change anything; read or print `.env.local` or `.env.development.local`. Other jobs are editing the public routes, `links.ts` internals, `rate-limit.ts`, the Sentry setup, `universes.ts`, the campaign importer and dice files right now: a failure located only in those files is not part of this review; report it and move on.

## Return format
Write `handoffs/2026-11-22-done-creator-polls-part4b-creator-screens-review.md`: ranked findings with `file:line`, each marked fix-now or owner-decision, real check output, what was verified by running versus by reading, and a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
