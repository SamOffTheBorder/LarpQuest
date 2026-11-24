# Done note: creator polls part 3 (services)

**By:** Builder subagent (Claude Sonnet 5.5)  **Date:** 2026-11-22  **Handoff:** handoffs/2026-11-22-builder-creator-polls-part3-services.md

## Result
Done: tasks 3.1, 3.3 and 3.4 (server side only) plus the database functions they need; nothing committed to the database.

## What was done
- Migration `supabase/migrations/20261123000018_creator_poll_services.sql`: security definer functions, fixed search_path, service_role-only execute. `create_creator_poll_draft`, `open_creator_poll`, `cast_creator_poll_vote`, `close_creator_poll`, `cancel_creator_poll`, `read_creator_poll_for_creator`, `read_creator_poll_snapshot`, `rotate_creator_link_token`, `revoke_creator_link_token`, `resolve_creator_link_token`. Vote, close and snapshot lock the row and close lazily. Tally and winner match `confirm_creator_poll`. No new table.
- SQL test `supabase/tests/creator_poll_services.sql`.
- `apps/web/src/lib/creator/audience.ts` + test (14 tests), `public-view.ts` + test, `polls.ts` + test.
- `apps/web/src/lib/supabase/database.types.ts` hand-edited for the new RPCs.
- `apps/web/.env.example`: `CREATOR_SESSION_SECRET=` (empty) with a comment. Setting it on a deployed environment is the owner's step.
- `openspec/.../tasks.md`: 3.1, 3.3, 3.4 ticked.

## Checks
| Check | Result | Output |
|---|---|---|
| Focused `src/lib/creator` tests | pass | 4 files, 80 tests |
| Full suite `npm test -- --configLoader native --pool threads` | pass | 129 files, 1597 tests |
| `npm run typecheck` | pass | no output |
| `npx openspec validate creator-mode-and-viewer-polls` | pass | valid, exit 0 |
| Rolled-back SQL probe (migration + test) | pass | no errors; only psql transaction warnings |
| Nothing persisted | pass | after the probe, `creator_polls` has 0 rows; the only pg_proc matches are `guard_creator_poll` and `confirm_creator_poll` from earlier parts; none of the new functions exist |

## Failed or skipped
- Tasks.md 3.1 wording mentions `env.ts` and `env.test.ts`, but the scope allowed only `.env.example`, so `env.ts` was not touched.
- Rotate, revoke and resolve have no TypeScript wrapper (link management is not this task).
- Not run: `supabase db reset`, `migration up`, `db push`, build, any commit.

## Decisions I made where the brief was open
- Title and option text and edited confirm text: 1 to 200 characters after trim. Options compared case-insensitively for distinctness. Option ids are `o_` plus random base64url.
- Duration 15 to 1800 whole seconds; default and sign-in mode come from the member's poll settings, falling back to plugin defaults.
- `confirmPoll`: with a unique winner, a different `optionId` gives `invalid_choice`. On a tie or zero votes an `optionId` is required (`choice_required`; unknown id is `invalid_choice`). Cancelled gives `cancelled`; draft or open gives `not_closed`; unknown poll gives `refused_poll`; `invalid_content` for bad edited text. Other outcomes pass through from `confirmCreatorPoll`.
- The poll plugin is found by `'defaultDurationSeconds' in defaults`, so no plugin slug literal appears outside the registry.
- The snapshot without a poll id returns the creator's latest open poll, else the latest closed one.
- Cancel needs poll ownership only. The first rotate stores a revoked filler hash for the other kind. A stale or unknown hash resolves to `{outcome:'unknown', current:false}`.

## Actor id rule
Every service and settings function takes the actor id as a parameter. It must be the verified signed-in user's id from the caller, never request data.

## What the next part (routes and pages) should call
- `audience.ts`: `issueLinkToken`, `hashLinkToken`, `newBrowserId`, `parseBrowserId`, `signAudienceCookie`, `verifyAudienceCookie`, `voterDigest`, `audienceCookieOptions`, `isAudienceAvailable`, cookie names `sf_viewer_id` and `sf_audience`. These take and return cookie values only; routes do the cookie I/O.
- `polls.ts`: `createPollDraft`, `startPoll`, `closePoll`, `cancelPoll(actorId, pollId)`, `readPollForCreator(actorId, pollId)`, `castVote(pollId, storyId, creatorId, digest, optionId)`, `readPollSnapshot(storyId, creatorId, pollId?)`, `confirmPoll`.
- Public output only via `buildPublicPoll(await readPollSnapshot(...))` from `public-view.ts`.
- Rotate, revoke and resolve: call the SQL RPCs directly or add a wrapper in the link-management task.

## SQL commands for the Manager
Verify (rolls back):
`(echo "begin;"; cat supabase/migrations/20261123000018_creator_poll_services.sql; cat supabase/tests/creator_poll_services.sql; echo "rollback;") | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres -q`
Applying the migration is the Manager's or owner's step (`supabase migration up`).

## Questions for the owner
- None blocking.

## Review
Pending, by a different agent than the author.

## Next
Review, apply the migration, then the routes and pages part.

## Round 2

New migration `supabase/migrations/20261123000019_creator_poll_service_fixes.sql` (018 untouched). Old overloads of the six changed functions are dropped by it; the live DB still has the old ones because nothing was applied.

| Finding | Change | Proving test |
|---|---|---|
| F1 | `polls.ts`: `dbPublicPollSchema` (8 keys) and `castResultSchema`; `castVote` never throws after a save, returns `unconfirmed` on an unparsable result | polls.test.ts "F1: parses the exact JSON...", "F1: handles outcomes that carry no poll..."; SQL key-set checks in creator_poll_services.sql Round 2 block |
| F2 | Open, close, cancel, creator read take `p_story_id` in SQL and TS; confirm reads story-scoped first | "F2: every poll action carries the story id"; SQL cross-story and null-story refusals |
| F3 | `cast_creator_poll_vote(..., p_signed_in)` refuses `sign_in_required`; `castVote` digests user id in sign-in mode | "F3: open mode digests...", "F3: sign-in mode refuses..."; SQL sign-in refusal |
| F4 | `castVote` and `readPollSnapshot` run `checkAccess` first | "F4: without the creator polls access...", "F4: returns no poll..." |
| F5 | `open_creator_poll` settles expired sibling polls before the conflict check | SQL expired and live siblings case |
| F6 | `turn_id`, `entity_id` nullable; `confirmPoll` refuses when entity null | "F6: ..." tests; SQL null turn read and cancel |
| F7 | Snapshot reads unlocked, locks only when `creator_poll_needs_change` | SQL xmin/xmax no-write case |
| F8 | unique_violation on vote insert answered from stored row (repeat or conflict) | SQL vote repeat and conflict case; "F8 pass-through" |
| F9 | revoked hash resolves `{"outcome":"unknown","current":false}` | SQL revoked-hash case |
| F10 | `audience.ts`: v2 cookie `v2.<expiry>.<mac>` binding story, creator, token hash, browser, expiry; name `sf_audience_<8 hex>` | audience.test.ts "F10: ..." (4 tests) |
| F11 | `revoke_creator_link_token(p_story_id,p_creator_id,p_kind,p_actor_id)` needs the owning creator, not an active one | SQL revoke by another actor and after flag loss |
| F12 | optional `CREATOR_SESSION_SECRET` in env.ts | env.test.ts optional test |
| F13 | SQL test runs as service_role, exact confirm outcomes, grants and search_path per function, ends with notice | creator_poll_services.sql |
| 14 | `registry.ts` exports `VIEWER_LINKS_PLUGIN`, `VIEWER_POLLS_PLUGIN`, `STREAM_OVERLAY_PLUGIN`; polls.ts uses `getCreatorPlugin(VIEWER_POLLS_PLUGIN)` | settings.test.ts structural test passes |

Also: `database.types.ts` hand-edited for the changed signatures only; `docs/docs/architecture/cloudflare-deployment.md` gained a `CREATOR_SESSION_SECRET` row (coordinator scope addition, fixes cf-safety.test.ts).

### Signatures for the routes part
- Cookie: `audienceCookieName(storyId, creatorId)`; `signAudienceCookie(binding, nowMs)`; `verifyAudienceCookie(value, binding, nowMs)`; binding = `{storyId, creatorId, viewerTokenHash, browserId}`; browser cookie `sf_viewer_id`.
- `castVote(pollId, storyId, creatorId, voter: {browserId: string|null; userId: string|null}, optionId): Promise<{outcome: string; poll: PublicPoll|null}>` (poll is the 4-key view).
- `readPollSnapshot(storyId, creatorId, pollId?)`; `cancelPoll(storyId, actorId, pollId)`; `readPollForCreator(storyId, actorId, pollId)`; `startPoll`/`closePoll` already took story id.

### Checks (real)
- SQL, rolled back: creator_poll_services.sql prints "all checks passed"; creator_viewer_polls.sql and rls_coverage.sql print their OK notices. After: creator_polls, creator_poll_votes, creator_viewer_links all 0 rows; old signatures still in pg_proc.
- `npm test -- --configLoader native --pool threads`: 129 files, 1614 tests passed. `npm run typecheck`: clean. `npx openspec validate creator-mode-and-viewer-polls`: valid, exit 0.

### Not done as decided
- Mutation runs (F1, F2, F3, F5, F8) were not executed; the tests were written to assert the specific behaviour but I have no failing-without-fix output. Manager may ask for these.
- Setting `CREATOR_SESSION_SECRET` on a deployed environment is the owner's step.
- One test of mine initially failed (flipping the last base64url char of a MAC changes only padding bits); fixed by flipping the first char.

## Round 3 (tests only; no function or other file changed)
- N1: the no-write check in `supabase/tests/creator_poll_services.sql` now runs on a fresh draft (`pd`, created by creator 2) that nothing in the transaction locked or wrote since creation, and calls the snapshot with and without the poll id. Real migration 019 rolled back: "all checks passed". Scratch mutant (snapshot always calls `creator_settle_poll`, rolled back, not kept): `ERROR: snapshot wrote to the poll row`.
- N3: polls.test.ts "N3: a vote result with an extra top-level key is unconfirmed". With the top-level `.strict()` removed from `castResultSchema`: 1 failed, 96 passed (this test). Restored: `src/lib/creator` 4 files, 97 tests pass.
- Full suite 129 files, 1634 tests pass; typecheck clean; creator tables empty after the rolled-back run (0, 0, 0). N2: no change, as decided.
