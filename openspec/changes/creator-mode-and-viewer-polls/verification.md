# Verification record: creator mode and viewer polls (phases A and B)

Recorded by the Manager on 2026-11-22. Every result below is a real run or a real search; anything not run is listed as skipped. Nothing here was run against the hosted database or a deployed site. No Twitch is configured (phase C is not started).

## 1. Automated checks (task 4.2)

| Check | Who ran it, when | Result |
|---|---|---|
| Web test suite, `npm test` from `apps/web` | Independent reviewers, three separate runs between 7:41 PM and 7:44 PM (creator docs re-review, Jev option review, dice services review) | `Test Files 142 passed (142)`, `Tests 1858 passed (1858)`, exit 0 in each |
| Typecheck, `npm run typecheck` | Same three runs | `tsc --noEmit`, no diagnostics, exit 0 |
| Web production build, `npm run build` from `apps/web` | Manager, 7:45:48 PM to 7:46:06 PM | exit 0, `Compiled successfully in 4.0s`; route list includes `/viewers`, `/viewers/[token]`, `/overlay/[token]`, `/api/creator/polls/[pollId]`, `/api/creator/polls/[pollId]/vote`, `/api/creator/overlay/[token]`, `/settings/creator` |
| Docs build, `npm run build` from `docs` | Reviewer (Codex), about 7:43 PM | `[SUCCESS] Generated static files in "build"`, exit 0 (broken internal links fail this build) |
| SQL tests against the local database, all 17 files in `supabase/tests/` | Manager, about 7:35 PM, each file through `psql -v ON_ERROR_STOP=1` | every file exit 0, including `creator_viewer_polls.sql`, `creator_settings.sql`, `creator_poll_services.sql` and `rls_coverage.sql` |
| Database advisors, `supabase db advisors --local` | Manager, about 7:35 PM | `No issues found` |
| OpenSpec, `openspec validate creator-mode-and-viewer-polls` | Builders, each round | valid |

Local database state at the time: migrations through `20261123000022` applied; no creator poll, vote or link rows exist (the SQL tests roll back).

## 2. Structural checks (task 4.2), searches run by the Manager at 7:47 PM over `apps/web/src`, test files excluded

| Claim | Search | Result |
|---|---|---|
| No plugin slug literal outside the registry | the three slugs as quoted strings, excluding `lib/creator/registry.ts` | no match |
| No genre, universe or media-type branch in creator code | `genre`, `media_type`, `mediaType`, `universe` in `lib/creator`, `app/viewers`, `app/overlay`, `app/api/creator` | no match |
| No model call added by creator mode | `callStructured`, `callText`, `streamText`, `resolveModel`, `gateway` in `lib/creator`, the public routes, the creator screens and `app/settings/creator` | no match |
| No direct write to the creator tables from app code | `.from('creator_polls' / 'creator_poll_votes' / 'creator_viewer_links')` | two matches, both reads (`creator-panel-data.ts:82` selects ids with the user's own client; `links.ts:172` selects the link hash); every write goes through the service-only database functions |
| A poll-made action is written only by the confirmation function | `source_creator_poll_id` | only read in `lib/engine/turns.ts` (the refusal to edit a poll-made action); never set by app code |

## 3. Where each rule is tested

- Votes: late votes, unknown options, one ballot per voter digest, the vote table unreadable by any client role: `supabase/tests/creator_viewer_polls.sql`, `creator_poll_services.sql`.
- Confirmation is one database step, repeatable with the same payload, refused with a different one; the resulting submission cannot be edited by any role: `supabase/tests/creator_viewer_polls.sql`; `apps/web/src/lib/engine/turns.test.ts`, block "creator poll acceptance boundary" (five roles refused, `success` and `repeat` map to the ordinary submission shape, five refusal outcomes kept distinct).
- Access (account switch, plugin settings, approval, dependencies, story scope): `creator_settings.sql`; `apps/web/src/lib/creator/settings.test.ts`, `polls.test.ts`, `links.test.ts`.
- Public routes (identical not-found answers, same-origin vote, body limit, rate-limit order and keys, headers, four-key public shape): `apps/web/src/lib/creator/poll-routes.test.ts`, `overlay.test.ts`, `public-view.test.ts`, `apps/web/src/lib/rate-limit.test.ts`.
- Creator screens (self-approval, tie confirmation, switch-off always available, failed read is not "no poll", character selector, visibility rule on every action, exact client projection): the four `creator-*.test.ts` files under `apps/web/src/app/stories/[storyId]/`.
- Link tokens never reach error reports: `apps/web/src/lib/sentry-scrub.test.ts` (20 tests).
- Independent reviews with deliberate break-it checks: part 3 (Codex), part 4a (Claude Opus, 20 of 21 mutations caught), part 4b (Codex), docs and follow-ups (Codex). Trail: `handoffs/history/done-notes-log.md`, the seven "Manager close: creator mode" entries of 2026-11-22.

## 4. Gaps and skipped checks

- **The Gatekeeper seeing a poll-made action: no end-to-end test yet.** Task 4.2 asks for an app test showing that a confirmed poll's action reaches the Gatekeeper with its proposal and that no model call is added. What exists: the confirmation returns an ordinary submission (tested), the database writes its proposal (tested in SQL), and creator code contains no model call (searched). What does not exist: one generation test that starts from a poll-origin submission and asserts the Gatekeeper receives it like any other, with the same number of model calls. Queued as a small test job; task 4.2 stays open until it exists.
- **Two-session lock races** (two confirmations at once, a vote during close) were not run with two real database sessions; they are covered by single-session SQL tests and by reading. Skipped.
- **Browser walkthrough (task 4.3): skipped, not done by anyone.** Signed-in creator, player and spectator; anonymous and account viewers; the overlay in OBS; rotate and rejoin; tie and empty poll; block and reopen; repeat confirmation; clipboard, phone layout and refresh timing. These need a person at a browser and are listed for the owner in the vault (`Storyforge/Decisions Needed.md`, "Things only I can do").
- **Deployed-proxy checks: skipped.** The vote route's same-origin rule and the per-address limit depend on what the hosting proxy sends (`x-forwarded-host`, `x-forwarded-for`); they can only be confirmed on a deployed site.
- **Live Sentry capture: skipped.** Scrubbing is tested on the hook functions, not on a real report.
- **Known limits accepted for this release** (design, Manager amendments for part 4, item 8): trust in the first `x-forwarded-for` value; `rate_limit_counters` never pruned; database cost of the 2-second refresh for large audiences; anonymous voting stops casual repeats only; poll text reaches the audience unscreened.

## Addendum: poll-origin generation tests (2026-11-22)

`apps/web/src/lib/engine/turns.test.ts`, block ?creator poll action generation?, covers moderation, Gatekeeper proposal and saved ruling, narrator input, identical model-call sequences with and without poll provenance, mixed actions and poll ID exclusion from model prompts, and blocked-turn reopening with immutable submission. The four focused tests passed. Injecting a fake extra poll-only model call caused the sequence comparison to fail; the injection was removed. The full suite did not pass: an unrelated model bake-off test failed on both runs (144 files passed, 1 failed; 1874 tests passed, 1 failed). Typecheck passed. Task 4.2 remains open for Manager review.
