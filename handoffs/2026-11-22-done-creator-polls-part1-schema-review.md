# Done: review of creator mode and viewer polls, part 1 (schema and poll-to-action boundary)

**From:** Reviewer (Claude subagent, independent of the author, Codex)  **To:** Manager  **Date:** 2026-11-22
**Brief:** `handoffs/2026-11-22-reviewer-creator-polls-part1-schema.md`
**Reviewed:** `supabase/migrations/20261123000014_creator_viewer_polls.sql`, `20261123000015_creator_poll_source_deferred.sql`, `supabase/tests/creator_viewer_polls.sql`, the Manager's edit to `supabase/tests/rls_coverage.sql`, `apps/web/src/lib/engine/turns.ts` and `turns.test.ts`, and `apps/web/src/lib/supabase/database.types.ts`. Context: migrations 000010 to 000013, the design, and the specs.
**Out of scope and ignored:** the creator part 2 files (`apps/web/src/lib/creator`, `rate-limit.ts`, `engine/profiles.ts`) and `20261123000016_creator_settings_functions.sql`.

**Verdict: CHANGES NEEDED.** There are two small fix-now items. The privileged detach-then-edit hole breaks a stated database invariant. Late votes decide the lazy-close tally, which contradicts the design. Everything else is sound, and the 000015 deferral is correct.

## Findings (ranked)

### 1. fix-now: a privileged writer can detach the source while the poll still exists, then edit the action
`supabase/migrations/20261123000014_creator_viewer_polls.sql:146-152` (guard_poll_submission, detach branch)
- The branch accepts any update that only sets `user_id`, `entity_id` or `source_creator_poll_id` to null. It does not check that the poll is actually gone.
- So a role that can write `submissions` can do this on an open turn:
  1. Run `update ... set source_creator_poll_id = null`.
  2. Edit `content` and `proposals` freely.
- Afterwards, `creator_polls.submission_id` still points at the rewritten row. The viewers' confirmed choice is silently changed, which defeats the "poll-origin rows are immutable" invariant.
- I ran this in probe E (output below).
- Signed-in clients cannot do this. The submissions policies call `is_story_member`, which `authenticated` cannot execute (probe D: 42501). `updateSubmission` also refuses rows that have a source. The hole is therefore reachable only by service-role code or a future bug.
- On a frozen turn, the edit after the detach is still blocked by `guard_frozen_submission`.
- Suggested fix: allow `source_creator_poll_id` to go to null only when `not exists (select 1 from creator_polls where id = old.source_creator_poll_id)`.
  - In the ON DELETE SET NULL cascade the poll row is already gone, so every delete path still passes.
  - Add one test assertion for this.

### 2. fix-now (or explicitly defer to task 3.6 with a test): late votes and unknown options are accepted, and late votes count in the tally
- `20261123000014_creator_viewer_polls.sql:57-63`: `creator_poll_votes` has no trigger and no check on poll status, deadline or option id.
- `:198-254`: the lazy-close tally in `confirm_creator_poll` counts every vote and has no `created_at < closes_at` filter.
- The design (`design.md` L44) says "late votes are always rejected by DB time". Brief Q8 also asks for "a late vote refused".
- In probe C, one on-time vote for `a` and two votes after `closes_at` for `b` produced `winning_option b`.
- Unknown option ids are correctly left out of the counts.
- Writes today are service-only, and the vote RPC (task 3.6) is meant to validate. Even so, the tally itself should filter on `created_at < closes_at`, so that a delayed close cannot be decided by late votes.
- Suggested fix:
  - Filter the tally on `created_at < closes_at`.
  - Optionally add a BEFORE INSERT trigger on votes that requires status `open`, `now() < closes_at` (when set), and an option id that exists in `options`.
  - Add a database-level assertion for both.

### 3. owner-decision (informational): the creator, owner and GMs can read token hashes
`20261123000014_creator_viewer_polls.sql:79-80`
- `creator_viewer_links` is readable through `can_read_creator_data`, so `viewer_token_hash` and `overlay_token_hash` are visible to the creator, the owner and GMs. This matches design L17.
- The hashes are unsalted SHA-256 of 32-byte random tokens, so they cannot practically be reversed.
- If the design did not mean to expose them, keep them service-only and expose only the timestamps.
- Voter digests (`creator_poll_votes`) have no policy and are service-only (verified).

### 4. informational: the unique open-poll index does not cover NULL turn or entity
`20261123000014_creator_viewer_polls.sql:50`
- In a unique index, NULLs are distinct, so two open polls with a NULL `turn_id` or `entity_id` can coexist.
- This is harmless today, because confirmation requires both to be set. It becomes relevant only if NULL-target polls are ever opened.

### 5. informational: account users can set their own `creator_enabled`
- Probe F returned row_count=1. The creator-plugins spec intends this ("Only the account user SHALL change capability").
- `profiles_update` is `id = auth.uid()`, so no one can set it for another user.
- The flag alone grants nothing: confirmation also requires story membership and control of the entity.

### Manager's `rls_coverage.sql` edit
- It adds `'creator_poll_votes'` to the service-only exception list, with a comment. This is correct: the table has RLS and deliberately no policy.
- The test passes (output below).

## Answers

**Q1. Who can read and write what.**
- The read policies on `creator_viewer_links`, `creator_polls` and `creator_settings` use `can_read_creator_data`. That function is security definer and executable by `authenticated`, so the policies work even though `is_story_member` and `is_story_owner` are not executable by `authenticated` (probe: both `f`).
- The creator, the owner and GMs can read. Players, spectators, outsiders and anon cannot. The test's RLS read matrix confirms this using real roles.
- The new tables have no insert, update or delete policies, so no signed-in user can write a vote, a poll, a link or a `creator_settings` row directly.
- Another user's `creator_enabled` cannot be written (`profiles_update` is `id = auth.uid()`). Your own can be set, as intended (finding 5).
- Token hashes are readable by the creator, the owner and GMs (finding 3). Voter digests are service-only.

**Q2. Functions.**
- `can_read_creator_data`:
  - Security definer with a fixed search_path.
  - Returns a boolean: whether the caller is the creator, the owner or a GM of the story.
  - It leaks only that boolean for the caller's own access.
- `confirm_creator_poll`:
  - Security definer with a fixed search_path. Granted to service_role only; not to anon or authenticated (the test asserts the grants).
  - It verifies:
    - the poll exists and the actor is its creator
    - the poll's story and turn match
    - the actor controls the entity and the entity matches the poll's entity
    - the turn state
  - A nonexistent poll or a foreign poll returns `{"outcome":"refused_actor"}` with no other detail (probe A). No data about other stories is returned.
- Trigger functions: `guard_creator_poll`, `guard_poll_submission` and `guard_frozen_submission` have fixed search paths.

**Q3. Confirmation, by reading and from the test's assertions.**

| Turn state | Result |
|---|---|
| open | Inserts the action. |
| failed, no live moderation claim | Inserts the action and clears the recorded result, like any new action (test notice 2). |
| failed, live claim | Refused (test). |
| locked, generating, validating, published | Refused as not open. A repeat with the same content after the turn locks is idempotent and returns the existing submission. |

- The insert and the update of `creator_polls.submission_id` happen in one function body, so they are atomic.
- A repeat with different content is a conflict and changes nothing (test).
- Races:
  - The function locks the poll row before it checks `submission_id`.
  - `creator_polls_submission_fkey` is one-to-one, through a unique key on `(story_id, submission_id)`.
  - So two confirmations cannot create two submissions.
  - Not tested: the test's two-session concurrency section is manual, and I did not run it.
- An action cannot be added for an entity the creator does not control, or in another story. Composite FKs on `(story_id, …)` and the explicit control check prevent both (test scope assertions).

**Q4. Immutability and detach.**
- `submissions_poll_immutable` refuses changes to content, proposals, `take_as_fact`, turn or source on a poll-origin row, and refuses attaching a source to an ordinary row. The test covers this, including as the service role.
- The replaced `guard_frozen_submission` (L162-195) is identical to the 000012 version except that `source_creator_poll_id` going to null is added to the maintenance (detach) predicate. I checked this by reading the two side by side. The diff is minimal.
- Detach then edit:
  - On a frozen turn, the edit is still blocked by the freeze trigger, so that case is safe.
  - On an open turn, a privileged writer can do it (finding 1). Clients cannot.

**Q5. Moderation.**
- A poll-origin action on a failed turn goes through the ordinary submissions insert path. The moderation migrations' triggers therefore clear the recorded result as they do for any new action (test notice 2).
- The hash definition from 000010-012 is untouched; 000014 does not redefine it.
- Nothing lets a poll-origin action skip moderation: it is an ordinary submission row, and confirmation refuses non-open turns, including failed turns that have a live claim.
- `moderation_completion` passes (5 notices).

**Q6. Delete flows.**
- The test runs real deletes for each case and calls `set constraints all immediate` after each:
  - the account
  - the entity
  - the story
  - an orphan turn
  - `archive_chapter` followed by `delete_chapter`
- It covers turns that are open, failed, locked and published (test notice 3).
- Each delete succeeds, surviving submissions keep their text, and the recorded moderation result on a published turn is unchanged.
- Polls reach `submissions` and `turns` only through SET NULL. Story ownership cascades only from the story. No new `restrict`.

**Q6 addition: is the deferral sound?**
- **Can a dangling reference commit?** No. Deferred checks still run at commit. Probe B disabled the immutability trigger, inserted a dangling source, then ran `set constraints all immediate`, which raised 23503 on `submissions_source_creator_poll_id_fkey`.
- **Is a nonexistent poll still refused?** Yes. `confirm_creator_poll` checks for the poll row explicitly before it inserts and returns `refused_actor` (probe A). The insert trigger also refuses a missing source (the test expects check_violation).
- **Does any app code rely on an immediate violation?** No. `confirmCreatorPoll` in `turns.ts` only parses the RPC's result through Zod, and throws on an RPC error. No path catches 23503 from these keys.
  - PostgREST runs each request as its own transaction, so a deferred violation still comes back as an error on that request.
- **Production rows or same-transaction rows?** Same-transaction rows only.
  - Postgres queues the RI re-check on an update that leaves the key unchanged only when the old tuple was written by the current transaction (xmin = current xid). Rows committed earlier skip that check.
  - So the 000014 failure affected only test fixtures, or a single transaction that writes a poll submission and then deletes its creator or poll.
  - The deferral is still harmless and correct for those cases.
  - Catalog check: only the `check_ins`, `check_upd` and `noaction_upd` triggers became deferrable. The `setnull_del` action triggers did not, so the SET NULL actions themselves still run immediately.
  - I reasoned the production case from Postgres RI internals and did not run it, because testing it would require committing rows.

**Q7. Existing flows unchanged.**
- The submissions client policies were already unusable by signed-in clients, because they call the non-executable `is_story_member`. The app uses the service role, so nothing changed for clients.
- `updateSubmission` adds only the poll-origin refusal.
- Ordinary submit and edit, deadline placeholders, fight continuation, rollback, Gatekeeper rulings and their proposals rows: the relevant SQL tests and the full vitest suite pass.
- Account export: read only, not exercised beyond the suite.
- Trigger order on submissions is alphabetical: `submissions_freeze`, then `submissions_poll_immutable`, then `submissions_touch_updated_at`. The new trigger therefore sits between the existing two without changing what they do.

**Q8. Poll rules in the database.**

| Rule | Enforced in the database? |
|---|---|
| One vote per voter digest per poll | Yes, by the primary key `(poll_id, voter_digest)`. |
| Options and sign-in mode frozen once open | Yes, by `guard_creator_poll` (L87-128). |
| One open poll per creator, turn and entity | Yes, by the unique partial index (caveat: finding 4). |
| Lazy close at the deadline | Yes, in confirm, including the tie behaviour (test). |
| A late vote refused | **No.** Late votes are accepted and they count (finding 2). |

**Q9. Test sensitivity.**
- Removing the immutability trigger would fail the test, through the service-role edit refusals and the missing-source insert refusal.
- Removing the detach exemption for the source column would fail the delete matrix, because the SET NULL cascade would be refused.
- Making confirmation non-idempotent would fail the repeat assertions.
- Admitting players to the read policy would fail the RLS read matrix.
- No test would fail if late votes were counted: there is no database-level test of the late-vote rule. Nor would any test fail for finding 1, the privileged detach-then-edit.
- The SQL test uses real deletes and real roles (`set local role authenticated` / `anon` with JWT claims). The concurrency section is manual.

**Q10. Types and task notes.**
- `database.types.ts` has, matching the migration:
  - the three tables, with their Row, Insert and Update shapes
  - their FK relationships, including the one-to-one `creator_polls_submission_fkey`
  - `profiles.creator_enabled`, `creator_settings`, `submissions.source_creator_poll_id` and its relationship
  - the `can_read_creator_data` and `confirm_creator_poll` signatures
- (The `set_creator_member_*` entries in the same file belong to part 2, which I ignored.)
- `tasks.md` L11 carries the 1.4 superseded note, and tasks 1.1 and 1.2 name `20261123000014_creator_viewer_polls.sql`. Both are accurate.

## Checks run (real output)

Probe `handoffs/logs/2026-11-22-creator-polls-review-probe.sql`: `begin; … rollback;`, commits nothing, exit=0.
```
 helper_exec | is_story_member(uuid) | f
 helper_exec | is_story_owner(uuid)  | f
 profiles_update_grant | t            | t
 submissions_update_grant | t            | t          | t
 turns_select_policy | turns_select | is_story_member(story_id)
NOTICE:  A nonexistent poll -> {"outcome": "refused_actor"}
NOTICE:  B insert with dangling source accepted while deferred (expected)
NOTICE:  B set constraints all immediate raised 23503: insert or update on table "submissions" violates foreign key constraint "submissions_source_creator_poll_id_fkey"
NOTICE:  C late votes and an unknown option_id were accepted by the database
NOTICE:  C confirm -> outcome success, winning_option b (a=only on-time vote, b=late votes), counts {"a": 1, "b": 2}
NOTICE:  D confirm -> success
NOTICE:  D creator turn read error: 42501 permission denied for function is_story_member
NOTICE:  D creator detach error: 42501 permission denied for function is_story_member
NOTICE:  D creator edit error: 42501 permission denied for function is_story_member
NOTICE:  D after client attempts: content=Viewers chose to act., source=f91c82d3-…, poll.submission_id still=75e90bf6-…
NOTICE:  E privileged detach-then-edit on open turn SUCCEEDED; poll.submission_id=75e90bf6-… source now null
NOTICE:  F player self-update creator_enabled row_count=1
NOTICE:  F player creator_enabled now=t
exit=0
```
The same probe's FK-trigger query showed, for all four constraints:
- the `RI_FKey_check_ins`, `check_upd` and `noaction_upd` triggers are `tgdeferrable=t, tginitdeferred=t`
- the `RI_FKey_setnull_del` triggers are `tgdeferrable=f`

SQL tests (Git Bash: `docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres -q < <file>`):
```
creator_viewer_polls.sql  exit=0
NOTICE:  Creator schema, grants, RLS read matrix, scope, immutability and confirmation OK.
NOTICE:  Failed acceptance/invalidation, live moderation claim refusal and lazy close tie OK.
NOTICE:  Real account/entity/story/orphan/archive-delete matrix in open/failed/locked/published OK.
rls_coverage.sql  exit=0
NOTICE:  RLS coverage OK: every public table has RLS enabled and at least one policy.
NOTICE:  Append-only constraints OK.
```
- `moderation_completion.sql`: exit=0, 5 OK notices.
- These also ran with exit=0 and all assertions passing: `gatekeeper_rulings`, `gm_only_rule_visibility`, `delete_chapter`, `delete_orphan_turn`, `archive_restore_chapter`, `search_story_visibility`, `edit_chapter_prose`, `gm_canon_edit`, `rollback_conflict` and `take_as_fact_audit`.
- I checked that none of these files contains a top-level `commit`.

App (from `apps/web`):
- `npx vitest run src/lib/engine/turns.test.ts src/lib/engine/deadlines.test.ts --configLoader native --pool threads`: 2 files, **120 passed**.
- `npm test`: **126 files, 1555 tests passed**. That is more than the Manager's 1502 because part 2 test files are now in the tree.
- `npm run typecheck` (`tsc --noEmit`): exit 0, no errors.

## Skipped or not verifiable
- The manual two-session concurrency section of `creator_viewer_polls.sql` was not run. For races I relied on reading the row lock and the unique key.
- Behaviour on committed (production) rows was not tested, because that requires committing. Q6's production answer is reasoned from Postgres RI internals.
- `npm run build`, `supabase db reset`, `migration up`, `db push` and advisors were not run (forbidden by the brief).
- No source, spec, migration, test or config file was edited. The only writes are this note and the probe file under `handoffs/logs/`.

## Open questions for the owner
- Finding 3: should token hashes stay readable by the creator, owner and GMs (as designed), or become service-only?
- Finding 2: fix the tally and vote validation now, or explicitly in task 3.6 with a database test?

## Re-review 1 (round 3 fix, 2026-11-22)

**Verdict: APPROVE.** All three findings are fixed. No assertion was weakened and nothing new is broken. Two informational notes follow; neither blocks.

### Scope read
- `handoffs/2026-11-22-builder-creator-polls-part1-round3.md` (Manager decisions 1-4).
- The "Round 3" section of `handoffs/2026-11-22-done-creator-polls-part1-schema.md`.
- `supabase/migrations/20261123000017_creator_poll_review_fixes.sql`, in full, diffed against 000014.
- `supabase/tests/creator_viewer_polls.sql`. The file is untracked, so I diffed it against the copy of the old version I captured during the first review.
- Not reviewed: migration 000016 and the part 2 files.

### Findings

**Finding 1, privileged detach then edit: FIXED.**
- The fix is at `000017:5-33`, in `guard_poll_submission`. It allows `source_creator_poll_id` to change only in one case: the new value is null and the poll row no longer exists. Every other change raises 23514.
- That covers a null, a re-point, and a null combined with `user_id`/`entity_id`, for every role including the table owner.
- The SET NULL cascade still passes, because it runs after the poll row has been deleted.
- The insert branch is unchanged from 000014.
- Escape hatch: a superuser could still disable the trigger. That is out of scope.

**Finding 2, late votes and the tally: FIXED.**
- The new vote trigger is `000017:35-55`. Function and trigger:
  - `guard_creator_vote` is not security definer and has `search_path=public, pg_temp`.
  - Execute is revoked from public, anon and authenticated, and granted to service_role.
  - The trigger is `BEFORE INSERT OR UPDATE` and is enabled.
- It refuses every UPDATE.
- It locks the poll `FOR SHARE`, then refuses when any of these holds:
  - the poll is missing
  - the status is not `open`
  - `closes_at` is null
  - `clock_timestamp() >= closes_at`
  - the option id is unknown
- The tally fix is `000017:57-112`. `confirm_creator_poll` keeps its signature `(uuid,uuid,uuid,text)`, security definer and search_path. Its grants survive the `create or replace`, as the catalog shows: auth=f, anon=f, svc=t.
- Diffed against 000014, the only change is `and v.created_at < poll.closes_at` at `:89`.
- The known-option filter already existed, because the tally joins from `options`.
- There is only one tally writer in the migrations, `000017:94`. The 000014 copy is replaced.

**Finding 2, timing: not a problem.**
- An accepted vote has `created_at = now()`, which is at or before `clock_timestamp()`, which is before `closes_at`. So every accepted vote is counted.
- A vote and a close in one transaction behave consistently. This was run, see T below.
- Concurrency:
  - Confirm takes `FOR UPDATE`, which blocks behind a vote's in-flight `FOR SHARE`.
  - A vote that arrives after the close re-reads the row and sees `closed`.
  - Neither ordering lets a late vote into the tally. This was concluded by reading.

**Finding 3, token hashes: FIXED.**
- The fix is `000017:114-118`. It revokes the table-level SELECT from authenticated, then grants the 7 non-hash columns.
- service_role keeps `grant all` from 000014.
- The row policy is unchanged.
- I grepped `apps/web/src` and `apps/web/scripts`, excluding `database.types.ts`. Nothing references `creator_viewer_links`, `creator_polls`, `creator_poll_votes` or the token columns, and there is no dynamic `.from(table)`. So no signed-in code path selects the hashes or uses `select *` on that table.

**Fixture changes in `creator_viewer_polls.sql`: no assertion weakened.**
- `:104-111`: the guard is disabled only to seed the closed-poll duplicate. The assertion still requires `unique_violation`. Without the disable, the new trigger's 23514 would fire first.
- `:214-216`: the old privileged detach (now intentionally refused) is replaced by a direct poll delete. The test asserts the source is cleared. The source-in-hash check still runs afterwards, on the published turn.
- `:246-249`: the tie fixture now seeds rows before the deadline, with an explicit `created_at` at -90s against `closes_at` at -60s. Without that, `now()` rows would fall after the deadline and be dropped from the tally. The assertion is unchanged: `{"a":1,"b":1}`, no winner.
- `:290-292`: the guard is disabled only to seed a vote on a closed poll for the delete matrix. The delete assertions are unchanged.
- New block `:408-526` covers:
  - the detach rule, including the combined and owner cases
  - delete-poll text retention
  - draft, closed and cancelled polls, an unknown option, an update and a late vote
  - the deadline tally against rows seeded with the trigger off
  - the hash-column matrix for owner, creator and GM
  - zero rows for player, spectator and outsider, and anon denied

**Informational, no action required:**
- **I1.** `guard_creator_vote` does not pin `created_at`. A service writer that sets `created_at` explicitly in the future would have the vote accepted but not counted. That can only remove a vote, never let a late one win.
- **I2.** The builder's note says the individual refusal branches of the vote trigger were not mutation-tested one by one. My probe exercises each branch separately, which covers that gap behaviourally.

### Verified by running (each run rolled back)
Probe: `handoffs/logs/2026-11-22-creator-polls-rereview1-probe.sql` (begin…rollback, exit 0). Output, verbatim:

Detach (rerun of E):
```
E postgres detach refused: 23514 poll-origin submissions are immutable
E service_role detach refused: 23514 poll-origin submissions are immutable
E service_role combined detach refused: 23514 poll-origin submissions are immutable
E service_role content edit refused: 23514 poll-origin submissions are immutable
E repoint source refused: 23514 poll-origin submissions are immutable
DEL direct poll delete on open turn -> Viewers chose to act. | {"text": "Viewers chose to act."} | source=null
```

Votes and tally (rerun of C):
```
C late vote refused: 23514 poll is not accepting votes
C confirm -> success, winning_option a, counts {"a": 1, "b": 0}   (on-time a; b at closes_at and b after; 'zzz', all seeded with the trigger off)
C draft vote refused / C closed vote refused / C cancelled vote refused: 23514 poll is not accepting votes
```

Same-transaction timing (T):
```
T vote update refused: 23514 votes cannot be changed   (also a no-op update)
T before deadline: confirm -> refused_poll
T vote after deadline (same tx) refused: 23514
T confirm after deadline -> success, counts {"a": 1, "b": 0}   (the earlier same-tx vote counted)
T service delete of votes row_count=1
```

Hash columns (H):
```
H owner/creator/gm -> non-hash rows=1, viewer_token_hash=42501, overlay_token_hash=42501, *=42501
H player -> non-hash rows=0, all hash selects 42501
H service_role reads hashes: rows=1
```

Catalog checks:
- `has_column_privilege`: authenticated has SELECT on the 7 non-hash columns and not on the 2 hash columns. service_role has SELECT on all 9.
- authenticated has no table SELECT, INSERT or UPDATE on `creator_viewer_links`, and no INSERT on votes.
- Test files, each `exit=0`:
  - `creator_viewer_polls`: 4 OK notices, including "Round 3: source detach rule, vote validation, deadline tally and hash column privileges OK."
  - `rls_coverage`: 2 notices.
  - `creator_settings`.
  - `moderation_completion`: 5 notices.
  - `delete_chapter`, `delete_orphan_turn` and `archive_restore_chapter`: all assertions passed.
- The delete paths for creator account, entity, story, orphan turn, and archive-then-delete chapter are covered by the block 3 matrix, which passes. The direct poll delete was covered by the probe as well as by block 4.

### Concluded by reading, not run by me
- The concurrency argument: `FOR SHARE` in the vote trigger against `FOR UPDATE` in confirm. I did not run two sessions.
- That `confirm_creator_poll` is otherwise unchanged. This comes from a textual diff against 000014.
- That no app code reads the hash columns. This comes from grep.
- Not rerun by me: the app suite (1555/1555), typecheck, advisors, and the other SQL tests in the Manager's list. Those are the Manager's evidence.

### Writes
- This section, and the probe file under `handoffs/logs/`.
- No source, migration, test or config file was edited.
- No reset, migration up, push or build was run.

Verdict: APPROVE
