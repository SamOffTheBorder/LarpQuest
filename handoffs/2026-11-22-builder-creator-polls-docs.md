# Handoff: creator mode docs (task 4.1) and two small review follow-ups

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `creator-mode-and-viewer-polls` task 4.1, plus follow-ups N3 and N5 from the part 4a re-review

## Goal
Write the architecture page for creator mode and viewer polls as it was actually built, update the two pages it touches, and make two small fixes the last review left open. The docs describe the code in the tree, not the original design where the two differ.

## Read first
- `openspec/changes/creator-mode-and-viewer-polls/design.md`, all of it, **including the three Manager amendment sections at its end** (parts 1, 3 and 4): where they differ from the earlier text, the amendments are what was built. Task 4.1 in `tasks.md`.
- The code, to check every statement you write: migrations `supabase/migrations/20261123000014` to `…019`; `apps/web/src/lib/creator/` (all files); `apps/web/src/lib/rate-limit.ts`; `apps/web/src/lib/sentry-scrub.ts`; the routes under `apps/web/src/app/viewers`, `app/overlay`, `app/api/creator`; the creator screens under `app/settings/creator` and `app/stories/[storyId]/creator-*` (a re-review of the screens is in progress: describe behaviour, not file internals); `apps/web/src/lib/engine/turns.ts` (the confirmation wrapper and the refusal to edit a poll-made action).
- `handoffs/history/done-notes-log.md`: the five "Manager close: creator mode" entries of 2026-11-22 (what was accepted, known limits).
- Existing docs for style and structure: `docs/docs/architecture/multiplayer.md`, `rate-limiting.md`, `validation-gatekeeping.md`; the docs sidebar configuration; `CLAUDE.md` section "Gotchas" (links are root-relative without `/docs`, braces in prose must be in code spans, no custom heading ids, a broken internal link fails the build).

## What to write
1. **`docs/docs/architecture/creator-mode-and-viewer-polls.md` (new)**, added to the sidebar next to the other architecture pages. Sections, in plain technical prose:
   - What it is and what it is not: a creator runs a poll on their own character's next action; viewers without an account vote; the result is advisory until the creator confirms it; no viewer text ever reaches a model; no Twitch integration in this release.
   - Who can use it: the account switch, per-story plugin settings, owner or GM approval, plugin dependencies, the single access check; what a spectator can and cannot do.
   - Data: the three tables and the added columns, who can read what (the votes table has no read policy; token hashes are unreadable by signed-in users), and that everything is written through service-only functions.
   - Links and audience identity: viewer link and overlay link are independent; raw tokens are shown once and stored only as hashes; the two cookies and what the signed one binds; the voter digest and why rotating a link does not grant a second vote; what "one vote per browser" does and does not prevent; sign-in mode.
   - Poll lifecycle: draft, open, closed, cancelled; what is frozen at open; lazy close at the deadline with no scheduler; tie and zero votes; when a poll is cancelled on the next read and when it is only hidden and frozen; locked turns.
   - Confirmation: one database step turns a closed poll into the character's action with the normal proposal; it cannot be repeated or edited afterwards; the action goes through moderation and the Gatekeeper like any other; what happens if moderation blocks it.
   - The public surface: each route, what it accepts and returns, the exact four-key public shape, identical not-found answers, same-origin rule on the vote, headers, the refresh pacing of the two pages.
   - Rate limits: a table of the policies with number, window, key and where each runs; that they fail open on a counter error.
   - Operations: `CREATOR_SESSION_SECRET` (what breaks without it, what still works), the Sentry scrubber, and the known limits exactly as recorded (trust in the first `x-forwarded-for` value, no pruning of `rate_limit_counters`, database cost of 2-second refresh for large audiences, casual-repeat protection only, poll text shown to the audience unscreened).
   - Deferred: Twitch native polls (phase C), a countdown in the public view, a control in the UI for anything the design lists as later.
2. **`docs/docs/architecture/multiplayer.md`**: a short section linking to the new page, saying that a poll-made action is an ordinary submission with a provenance pointer and cannot be edited.
3. **`docs/docs/architecture/rate-limiting.md`**: add the seven creator policies and the explicit `failClosed` flag.
4. Where the code and the design disagree and no amendment explains it, do not pick one: list it under "Questions" in the done note.

## Two small code follow-ups (from `handoffs/2026-11-22-done-creator-polls-part4a-public-routes-review.md`, Re-review 1)
- **N3.** `isSameOrigin` in `apps/web/src/lib/creator/public-http.ts`: compare hosts case-insensitively and treat an explicit default port (`:443`, `:80`) the same as none on either side. Add the cases to its test table. It must still refuse everything it refused before.
- **N5.** The Sentry wiring test in `apps/web/src/lib/sentry-scrub.test.ts` is a source-text check that would not notice a later `beforeSend` override. Make the three initialisation files build their options through one exported helper in `sentry-scrub.ts` that guarantees the scrubber hooks are the final ones, and test that helper's output (an options object carrying its own `beforeSend` must still end up scrubbed).

## Scope
- **Do:** the three docs files and the sidebar entry; `public-http.ts` and its test (N3 only); `sentry-scrub.ts`, its test and the three Sentry initialisation files (N5 only); tick task 4.1 when the docs are complete; the done note.
- **Do not touch:** any other source file, migrations, SQL tests, `openspec` design or specs, dice files, `universes.ts`, the creator screens, `package.json`, `.env.local`, `.env.development.local`. Other jobs are active in dice files and the creator screens: a failure located only there is theirs.
- Checks: from `apps/web`, `npm test -- --configLoader native --pool threads` and `npm run typecheck`. Docs: from `docs`, `npm run build` if it works in your sandbox (it needs no network); if it cannot run there, say so plainly and the Manager will run it. Check by hand that every internal link you wrote points at an existing page and that no brace appears outside a code span. No database commands, no registry access, no `npm run build` in `apps/web`, no git branch or commit steps.

## Acceptance checks
- [ ] Every factual statement in the new page can be traced to the code or an amendment; numbers (limits, windows, durations, lengths) are the ones in the code.
- [ ] Docs build clean, or stated as not runnable with the manual link and brace check done.
- [ ] N3 and N5: a test that fails without each fix (show it once, restore).
- [ ] Full suite and typecheck pass (paste totals).

## Return format
Write `handoffs/2026-11-22-done-creator-polls-docs.md` from `~/.agents/templates/done-note.md`: files, what the page covers, real check output, the Questions list, anything not done as decided.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None.
