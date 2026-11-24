# Review: creator polls part 3 (services), review 1

**By:** Reviewer subagent (Claude Opus 5.5, not the author)  **Date:** 2026-11-22
**Handoff:** handoffs/2026-11-22-reviewer-creator-polls-part3-services.md  **Reviewed:** handoffs/2026-11-22-done-creator-polls-part3-services.md

**Verdict: CHANGES NEEDED.** Two defects are high severity. `castVote` throws on every real vote after the vote has already been committed. `startPoll`, `closePoll` and `confirmPoll` check access against the story id the caller passes, and that id is never sent to the database.

## Checks run (real output)

| Check | Command | Result |
|---|---|---|
| Focused tests | `npx vitest run src/lib/creator` from apps/web (PowerShell, using the CI placeholder env from `.github/workflows/ci.yml:26-34`; no .env file read) | 4 files, 80 tests passed, exit 0 |
| Full suite | `npm test` | `Test Files 129 passed (129)`, `Tests 1597 passed (1597)`, TESTEXIT=0 |
| Typecheck | `npm run typecheck` | `tsc --noEmit`, TCEXIT=0 |
| Pre-state | count of polls, links, votes, and the new functions | `0\|0\|0\|2`: the tables are empty and migration 018 is applied |
| SQL test as is | `psql ... < supabase/tests/creator_poll_services.sql` | exit 0, no output |
| M0: does the SQL test execute? | test with the first-vote assertion inverted | `ERROR: first vote`, exit 3. The block really runs its assertions. |
| M1: one-vote rule removed | `cast_creator_poll_vote` replaced with a copy that has no existing-vote check, then the test | `ERROR: duplicate key value violates unique constraint "creator_poll_votes_pkey"`, exit 3. It is caught, but by the PK raising an uncaught error, not by an assertion (see F8). |
| M2: deadline close removed from settle | `creator_settle_poll` without the `closes_at <= clock_timestamp()` branch | `ERROR: lazy close wrong: {... "status":"open" ...}`, exit 3. Caught. |
| M3: M2 plus the vote trigger disabled | | `ERROR: lazy close wrong`, exit 3. Caught. |
| M4: vote trigger (`creator_poll_votes_guard`) disabled alone | | exit 0, **not caught**. Settle closes the poll first, so the trigger is a second line of defence that no test exercises. Acceptable, noted. |
| Probe file (scratchpad `probe.sql`, begin…rollback) | see below | exit 0 |
| Shape parse | scratchpad `parse.mjs`: real cast output parsed with the schema copied verbatim from `polls.ts:107-129` | `parse ok: false`. creator_id, story_id, turn_id, entity_id, winning_option and submission_id are each `expected string, received undefined` |
| Post-state | counts | `0\|0\|0`: the three tables are still empty |

Probe output (verbatim notices, ids trimmed):
```
story2 member creator_settings: {}
P4 open with require_sign_in=true: success
P1 cast success: {"poll": {"id":…, "title":"Q","status":"open","options":[…],"tallies":[…],"closes_at":…,"server_time":…,"require_sign_in":true}, "outcome":"success"}
P4 arbitrary digest on require_sign_in poll: success
P1 repeat: repeat
P2 draft in story2 (no settings): success
P2 open story2 poll: success
P2 read_for_creator story2 poll (no story arg): ok
P3 open new while old expired-unsettled: conflict
P3 old status after: open
P5 revoke: {"kind":"viewer","outcome":"success"}
P5 resolve revoked: {"kind":"viewer","current":false,"outcome":"ok","story_id":…,"creator_id":…}
P5 resolve after re-rotate (old hash): {"current":false,"outcome":"unknown"}
P6 authenticated denied
P6 anon denied
P6 service_role ok
```

## Findings (ranked)

### F1. HIGH, fix-now: `castVote` throws on every real result that carries a poll, after the vote is committed
- **Where:** `apps/web/src/lib/creator/polls.ts:107-129, 235`; `supabase/migrations/20261123000018_creator_poll_services.sql:276, 283, 284, 291, 293`.
- **Problem:** `cast_creator_poll_vote` returns `creator_poll_json(p, true)`, the public form, for success, repeat, conflict and closed. `callRpc` parses that result with `pollSchema`, which requires creator_id, story_id, turn_id, entity_id, winning_option and submission_id.
  - **Verified by running:** the real cast output fails the parse on those six keys.
  - **Effect:** the RPC runs in its own transaction, so the vote row is already committed when the service throws. The route will report an error for every successful vote, and a retry returns `repeat` and throws again.
- **Why the tests missed it:** the `polls.test.ts:18` fake returns `{ outcome: 'success', poll: null }` by default, and no test supplies a real cast result. This is assertion-against-a-fake (brief Q9).
- **Fix:** parse cast with the outcome only, or with a public-poll schema.

### F2. HIGH, fix-now: cross-story access bypass in `startPoll`, `closePoll` and `confirmPoll`
- **Where:**
  - TS: `polls.ts:188, 192, 212, 291, 294`.
  - SQL: `migration:244, 301, 338` (each calls `creator_poll_lock(p_poll_id, null, p_actor_id)`).
  - `creator_is_active` at `migration:17` checks only the profile flag and a story_members role.
- **Problem:** `checkAccess(storyId, actorId)` runs on the caller-supplied story, but the open, close and read_for_creator RPCs receive no story id and act on any poll the actor owns. A creator with polls approved in story A can open, close or confirm a poll in story B, where the plugin is disabled or unapproved, by passing A's id.
  - `startPoll` also takes its duration and sign-in defaults from A's settings (`:192`).
  - **Verified by running:** at the SQL layer, a draft, an open and a creator read of a story-B poll all succeed with that member's `creator_settings` equal to `{}`.
  - **Concluded by reading:** the TS bypass itself; no route exists yet.
- **Fix:** pass `p_story_id` to open, close and read and require `p.story_id = p_story_id` (as cast and snapshot already do), or derive the story from the poll before calling `checkAccess`.

### F3. MEDIUM, fix-now: `require_sign_in` is enforced nowhere in this layer
- **Where:** `migration:267-295`; `polls.ts:228-243`; `public-view.ts:52`.
- **Problem:**
  - **Verified by running:** a poll opened with require_sign_in=true accepts an arbitrary digest.
  - `castVote` never looks at the mode. `buildPublicPoll` strips `require_sign_in`, so a route that uses only the public view cannot know the mode.
  - The viewer-links spec (lines 18-19) and the viewer-polls spec (line 11, "valid audience identity/mode") require a vote to be refused when the viewer is not signed in.
- **Fix:** enforce it in `castVote` from the locked poll, for example by passing a signed-in flag that SQL checks against `p.require_sign_in`. Leaving it entirely to the next part is fragile.

### F4. MEDIUM, owner-decision (fix-now is my recommendation): votes and snapshots ignore plugin access
- **Where:** `polls.ts:228, 249`; `creator_is_active` at `migration:17`.
- **Problem:** after an owner or GM disables or unapproves the polls plugin, viewers can still vote and the overlay still reads.
  - Settle cancels only on loss of the flag, membership or control, never on plugin access.
  - The stream-overlay spec (line 11) says snapshots "revalidate current token and creator permissions".
- **Decision needed:** should loss of plugin approval cancel or freeze an open poll? If yes, `getCreatorAccess(story, creator, slug)` belongs in castVote and readPollSnapshot, or the equivalent check belongs in SQL.

### F5. MEDIUM, fix-now: an expired but unsettled open poll blocks opening the next poll
- **Where:** `migration:240-262` (open settles only its target poll, then the `creator_polls_one_open` unique index gives `conflict` at `:260`).
- **Verified by running:** with the old poll past its deadline but still stored as open, opening a new draft for the same creator, turn and entity returns `conflict`, and the old poll stays `open`.
- **Effect:** the creator must trigger some read first.
- **Fix:** before opening, settle the creator's other open polls for the same turn and entity.

### F6. LOW, fix-now: `pollSchema` rejects polls whose turn or entity was deleted
- **Where:** `polls.ts:119-120`.
- **Problem:** turn_id and entity_id are `z.string()`, but the part 1 FKs are `on delete set null`, so `readPollForCreator` and `cancelPoll` throw instead of returning the poll.
- **Source:** concluded by reading; not probed.

### F7. LOW, owner-decision: the snapshot is a write path
- **Where:** `migration:347-370`.
- **Problem:** every snapshot without an id takes FOR UPDATE on, and settles, all of the creator's draft and open polls. Every vote and snapshot takes the row lock and recomputes the full tally.
  - With the overlay polling every 2 s plus many viewers, public reads contend with votes on one row lock.
  - It is correct but has a load cost. Consider a read-only fast path when nothing needs settling.

### F8. LOW, fix-now: an uncaught `unique_violation` in cast
- **Where:** `migration:286-290`.
- **Problem:** only `check_violation` is caught around the insert.
  - Under the poll lock, a duplicate should be impossible.
  - M1 shows that if it ever happens, it surfaces as a raw RPC error rather than `repeat`. Catching it and returning `repeat` is cheap.
- **Source:** concluded by reading, plus M1.

### F9. LOW, owner-decision: resolve reveals story and creator for a revoked hash
- **Where:** `migration:196-211`.
- **Verified by running:** a revoked hash returns `outcome ok, current false, story_id, creator_id`, while a rotated-away hash returns `unknown`.
- **Assessment:** it cannot enumerate anything without the 256-bit preimage, so the exposure is small. Returning `unknown` for both would be more consistent.

### F10. LOW, owner-decision: audience cookie design
- **Where:** `apps/web/src/lib/creator/audience.ts`.
- **Problem:** the signed value `v1.<mac(story, creator, viewerTokenHash)>` has no browser binding and no embedded expiry; `maxAge` is set only on the cookie (`:101`). It is identical for every viewer, and a single name `sf_audience` (`:20`) means a viewer of two creators overwrites one with the other.
- **What holds** (by reading):
  - Rotation invalidates the cookie, since the token hash is in the MAC.
  - Forgery needs the secret.
  - No fallback secret exists: a missing or short secret (<32) gives null and unavailable (`:42`).
  - `equalFixed` checks length before `timingSafeEqual`.
  - The voter digest excludes the token and uses the user id in sign-in mode.
  - The HMAC input is newline-joined over regex-validated parts that cannot contain newlines.
  - Randomness comes from `randomBytes`.

### F11. LOW, fix-now: `revoke_creator_link_token` has no actor or active check
- **Where:** `migration:173`.
- **Problem:** it is service-only and has no TS wrapper yet, but unlike rotate it accepts any story and creator pair without verifying an actor. The next part must not expose it without adding one.

### F12. LOW, fix-now: `tasks.md` 3.1 overclaims
- **Problem:** it is ticked, but it names `env.ts` and `env.test.ts`, which were not changed (the builder says so).
- **Fix:** untick, or reword to `.env.example` only and move the env.ts work to the routes part.

### F13. LOW, fix-now: SQL test weaknesses
- **Roles:** it runs as superuser. Roles are checked only by `has_function_privilege`. My P6 run confirms the grants hold for real `anon`, `authenticated` and `service_role`.
- **Confirmation assertion:** `creator_poll_services.sql:183` accepts nearly any outcome.
- **Missing coverage:** nothing checks that the TS layer can parse real RPC output (F1), the expired-blocks-open case (F5), or the sign-in mode (F3).

## Answers to the brief's questions (short)

1. **Functions** (verified by running, P6 plus the test loop):
   - All seventeen are security definer with `search_path=public, pg_temp`, except `creator_poll_winner`, which is immutable and not definer. Only service_role can execute them.
   - Mismatched ids: cast and snapshot check story and creator.
   - Open, close and read_for_creator have no story check (F2). Revoke has no actor check (F11).
2. **One vote** (read):
   - Vote, close and cancel serialize on `FOR UPDATE` of the poll. READ COMMITTED re-reads after the lock, so a duplicate digest is seen. The PK `(poll_id, voter_digest)` backs this up.
   - Accepted votes satisfy `created_at = now() <= clock_timestamp() < closes_at` (the trigger refuses `clock_timestamp() >= closes_at`). The tally filter `created_at < closes_at` is therefore the same in close, snapshot, creator read and confirmation.
   - A vote cannot change. M2 and M3 show the deadline logic is tested.
3. **Lifecycle:**
   - Options, mode and deadline are frozen at open, and the deadline uses `clock_timestamp()` (test, run).
   - A locked turn still takes votes, and a published turn cancels (test, run).
   - Loss of the flag, membership or control cancels (test, run).
   - A second open poll for the same creator, turn and entity gives conflict (test, run), but F5 applies.
4. **Tokens** (run):
   - Only hashes are stored, and the raw token is never returned. Kinds are independent. Rotation leaves polls and votes alone.
   - An unknown or rotated hash gives `unknown`. A revoked hash returns its ids (F9).
   - The lookup is an equality match on the indexed hash; the probe of 2^256 makes constant time unnecessary there. Constant time is needed for the cookie MAC, and `equalFixed` provides it.
5. **Cookies:** see F10. No fallback secret was confirmed by reading `audience.ts` and its 14 tests.
6. **Public view** (read):
   - Exactly four keys, built field by field, validated strictly, importing only zod.
   - Drafts and cancelled polls return null. The SQL public JSON adds only closes_at, server_time and require_sign_in, which the module strips.
   - Note for the next part: the overlay countdown may want `closes_at` and `server_time`, which are now unavailable to it.
7. **Actor and access:**
   - Every service takes the actor id. There are no slug literals outside the registry.
   - `cancelPoll`, `readPollForCreator`, `castVote` and `readPollSnapshot` have no access check. Cancel and read are acceptable by the builder's stated rule; for cast and snapshot see F4.
   - F2 applies.
   - Finding the plugin by `'defaultDurationSeconds' in defaults` (`polls.ts:101-105`) works but is brittle: any future plugin with that key silently becomes "polls". Use an explicit capability field in `registry.ts` (for example `capabilities: ['polls']`) or an exported `POLLS_PLUGIN_SLUG` constant defined in the registry.
8. **Builder choices:**
   - Case-insensitive duplicate options, `invalid_choice` and `choice_required` all fit the spec.
   - No wrapper for rotate, revoke and resolve belongs to the next part, together with F11.
   - Not changing env.ts conflicts with the tick on tasks.md (F12).
9. **Tests:**
   - The SQL test executes (M0). A removed one-vote check is caught only via the PK error (M1). A removed deadline close is caught (M2, M3). A trigger removed on its own is not caught (M4).
   - Token hashing is caught by the raw-token assertions (read).
   - The cookie signature and strict public schema are covered by `audience.test.ts` and `public-view.test.ts` (read, not mutated).
   - castVote and callRpc parsing are asserted only against a fake (F1).
10. **Types and tasks.md** (read):
    - The `database.types.ts` RPC declarations match the migration's argument names and types.
    - tasks.md 3.1 is inaccurate (F12).
    - No earlier SQL test needs updating: `creator_viewer_polls.sql` and the rest pass per the Manager's evidence. I did not rerun them.

## Verified by running vs by reading
- **Running:** the three app checks; the SQL test; mutations M0 to M4; probes P1 to P6 (cast shape, cross-story open/read at SQL, require_sign_in not enforced, expired-blocks-open, revoked-resolve output, real-role grants); the zod parse failure of real cast output; the tables empty before and after.
- **Reading:** the TS cross-story bypass path (F2), plugin access on vote and snapshot (F4), F6, F7, F8 (partly), F10, F11, the race analysis, the public-view and cookie internals, and the type declarations.
- **Not checked:**
  - Other SQL test files: the Manager ran them and I did not.
  - Mutation of `audience.ts` and `public-view.ts`: I did not edit source copies.

Scratch files: `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\` (`probe.sql`, `parse.mjs`, `m0.sql` to `m4.sql`).

**Verdict: CHANGES NEEDED**

---

# Re-review 1 (round 2, migration 20261123000019)

Brief: `handoffs/2026-11-22-reviewer-creator-polls-part3-rereview1.md`. I judged round 2 against the 14 binding decisions in `handoffs/2026-11-22-builder-creator-polls-part3-round2.md`. I loaded 019 only inside rolled-back transactions. I did not load 020 and did not touch the dice files.

Note: the first attempt to append this section failed because of a shell quoting error, so the file was not written then. The verdict and findings were reported at the time. I am appending the section now, together with Re-review 2. The content is unchanged.

## Checks run (real output)

| Check | Result |
|---|---|
| `npx vitest run src/lib/creator src/lib/env` (CI placeholder env) | 5 files, 107 tests passed, exit 0 |
| `npm run typecheck` | `tsc --noEmit`, exit 0 |
| `npm test` | `Test Files 129 passed (129)`, `Tests 1633 passed (1633)`, exit 0 |
| begin; 019; `creator_poll_services.sql`; rollback | `NOTICE: creator_poll_services.sql: all checks passed`, exit 0 |
| begin; 019; `creator_viewer_polls.sql` (its own begin/rollback removed); rollback | 4 OK notices, exit 0 |
| begin; 019; `rls_coverage.sql`; rollback | `RLS coverage OK...`, `Append-only constraints OK.`, exit 0 |
| F1 real-shape parse: `scratchpad/f1probe.sql` (28 calls, rolled back) → `f1out.tsv` → `f1parse.mjs` (schemas copied verbatim from `polls.ts` and `public-view.ts`) | `failures: 0`. Every cast and snapshot that carries a poll gives the 4 public keys. Null-turn and null-entity reads parse. |
| Final state | creator tables `0\|0\|0`. The DB still has the round 1 signatures, and `creator_poll_needs_change` is absent. |

SQL mutations of 019, each run with `creator_poll_services.sql` and rolled back:

| Mutation | Caught? | First error |
|---|---|---|
| F2 lock without story clause | yes | `cross-story vote` |
| F2 cancel without story clause | yes | `cross-story act` |
| F2 snapshot (explicit id) without story clause | yes | `cross-story snapshot` |
| F3 cast without sign-in refusal | yes | `sign_in_required shape` |
| F5 open without sibling settle loop | yes | `expired sibling blocked open: conflict` |
| F8 cast without `unique_violation` handler | yes | `duplicate key ... creator_poll_votes_pkey` |
| F9 resolve without revoked→unknown | yes | `revoked viewer current` |
| F11 revoke without actor check | yes | `other actor revoked` |
| **F7 snapshot always calls `creator_settle_poll`** | **NO** | `all checks passed`, exit 0 |

TS mutations, run on scratch copies (the base copy gives 49/49):

| Mutation | Caught? |
|---|---|
| cast parsed with round 1 `rpcResultSchema` | yes (F1 test and F8 pass-through test) |
| top-level `.strict()` removed from `castResultSchema` | **NO** (49/49) |
| `p_signed_in: true` always | yes (F3 open-mode test) |
| ignore poll mode | yes (F3 sign-in test) |
| open mode digests the user id | yes, incidentally (audience sign-in test) |

## Status of review 1 findings
- **F1:** closed.
- **F2:** closed for open, close, cancel, read, vote and snapshot. The exception is `confirm_creator_poll` (N2).
- **F3:** closed. SQL trusts `p_signed_in`, which is acceptable because only service_role can execute it. Open mode always uses the browser digest, so an anonymous poll cannot double count.
- **F4:** closed, in TS only, as decided. "Hidden and frozen" holds because `needs_change` has no plugin check (by reading).
- **F5:** closed.
- **F6:** closed.
- **F7:** closed in code, but its test was blind (N1).
- **F8:** closed.
- **F9:** closed.
- **F10:** closed (by reading). The expiry is inside the MAC, there is no fallback secret, the comparison is constant-time, and the MAC input is unambiguous. The 32-bit name suffix only risks a cookie overwrite, never a forgery.
- **F11:** closed.
- **F12:** closed (env.ts:104 plus a test).
- **F13:** closed, apart from N1.
- **Decision 14:** done.

## New findings
- **N1, low-medium, fix-now.** The "snapshot writes nothing" check at `creator_poll_services.sql:324-327` cannot fail. The earlier cast in the same transaction had already locked the row, so `xmax` already held this xid and a second `FOR UPDATE` leaves it unchanged. Fix: measure on a row nothing has locked in the transaction.
- **N2, low, owner-decision.** `confirm_creator_poll` (017:57) still acts on a poll id alone. Only TS `confirmPoll` scopes it by story. No exploit was found. It is a literal deviation from the last sentence of decision 2.
- **N3, low, fix-now.** No test observes the top-level `.strict()` on `castResultSchema`.

**Re-review 1 verdict: CHANGES NEEDED.** The fixes are small and test-only (N1, ideally N3), and the Manager decides N2.

---

# Re-review 2 (round 3: N1 and N3 test fixes)

Coordinator brief (message): confirm N1 and N3, comment on the N2 decision, and confirm nothing else changed. State and limits were unchanged: 019 loaded only inside rolled-back transactions, 020 not loaded, dice files not touched, nothing committed, no env files read.

## Nothing else changed (verified by running)
- I diffed the current files against my re-review 1 scratch copies (taken at 17:20), after removing CRLF and my import rewrites:
  - `polls.ts`: identical. Its mtime is 17:24:47, but the content is the same, consistent with the builder restoring it after a mutation run.
  - `audience.ts`, `audience.test.ts`: identical.
  - `polls.test.ts`: the only change is the added N3 test (5 lines).
- Migration 019 diffed against my mutant copies: the only differences are the mutated lines, so 019 itself is unchanged.
- No other creator, env, registry, turns, migration (014-019) or test file has an mtime after re-review 1. `creator_poll_services.sql` (17:24:36) changed in the N1 block at lines 324-330.
- `handoffs/2026-11-22-done-creator-polls-part3-services.md` "Round 3" (line 99) matches what I found.

## N1: closed
- The new check (lines 324-330) creates a fresh draft `pd` for creator 2. Nothing in the transaction has locked that row. The check reads `xmin`/`xmax`, calls both snapshot paths, and compares again.

SQL runs (each one begin; migration; test; rollback; output in `scratchpad/rr2/sqlmutation.txt`):

| Migration | Current test | Reviewer probe test (adds an open, not-yet-due poll) |
|---|---|---|
| real 019 | **PASSED**, `NOTICE: creator_poll_services.sql: all checks passed`, rc=0 | PASSED, rc=0 |
| F7a: snapshot always calls `creator_settle_poll` (both paths) | **FAILED**, `ERROR: snapshot wrote to the poll row`, rc=3 | FAILED (same) |
| F7b: `needs_change` drops the deadline test (`return p_poll.status = 'open';`) | **PASSED**, rc=0 (missed) | FAILED, `ERROR: snapshot wrote to the open poll row`, rc=3 |
| F7c: `needs_change` always returns true | FAILED, `snapshot wrote to the poll row` | FAILED (same) |

- The always-lock mutant (F7a) is now caught, and real 019 passes. N1 as written is closed.
- **Is the check blind in another way?** Partly. A draft never needs a change, so the check covers "never lock unconditionally" and "never treat a draft as due". It cannot see a `needs_change` bug that only affects open polls. F7b shows this: dropping the `closes_at` comparison would make every snapshot of a live open poll take `FOR UPDATE`, which is the exact contention F7 was meant to remove, and the current test still passes.
- **An open, not-yet-due poll should be covered too.** It cannot be done by opening the draft through `open_creator_poll`. I tried that, and the new tuple already carries this transaction's xid in `xmax` (`ext: open poll already locked, xmax=77738`), because the open path locked the row before updating it. My working probe instead inserts the open row directly as postgres, which gives `xmax = 0`. It copies the draft's row with status `open`, `closes_at` = now + 10 minutes and a new id, then deletes the draft. It asserts that the snapshot shows the poll as open and that `xmin`/`xmax` are unchanged. It passes on real 019 and catches F7a, F7b and F7c. The probe is in `scratchpad/rr2/sql/test_ext2.sql`, in the block after line 330.

## N3: closed
- Mutant: top-level `.strict()` removed from `castResultSchema` (polls.ts:155) in a scratch copy, using the current test files (`scratchpad/rr2/ts/`, output in `scratchpad/rr2/tsmutation.txt`):
  - base: `Test Files 2 passed (2)`, `Tests 50 passed (50)`, exit 0
  - mutant: `FAIL ... castVote > N3: a vote result with an extra top-level key is unconfirmed`, `Tests 1 failed | 49 passed (50)`, exit 1

## N2: Manager decision accepted, no concrete problem
- `confirm_creator_poll` derives the story from the locked poll row. It requires the actor to be that poll's creator, `creator_enabled`, and a member of the poll's own story.
- The submission it writes goes into `poll.story_id`, so nothing can be written across stories. A wrong story id at the TS layer could at most confirm the creator's own poll in its own story.
- `confirmPoll` already refuses that case through the story-scoped `read_creator_poll_for_creator(poll, story, actor)`. I see no concrete problem.
- The narrowing of decision 2 (to functions added or changed in 019) should be recorded in the change's decision log, so a later reviewer does not re-raise it.

## Other checks (real output)
- `npx vitest run src/lib/creator`: `Test Files 4 passed (4)`, `Tests 97 passed (97)`, exit 0
- `npm test`: `Test Files 129 passed (129)`, `Tests 1634 passed (1634)`, exit 0
- `npm run typecheck`: `tsc --noEmit`, exit 0
- begin; 019; `rls_coverage.sql`; rollback: `RLS coverage OK: every public table has RLS enabled and at least one policy.`, `Append-only constraints OK.`, rc=0
- begin; 019; `creator_viewer_polls.sql` (own begin/rollback removed); rollback: 4 OK notices, rc=0
- Final state (`scratchpad/rr2/sqlchecks.txt`):
  - `creator_polls | creator_poll_votes | creator_viewer_links` = `0|0|0`
  - `pg_proc` still holds the round 1 signatures (`open_creator_poll(uuid,uuid,integer,boolean)`, `cast_creator_poll_vote(uuid,uuid,uuid,text,text)`, `close_creator_poll(uuid,uuid)`, `cancel_creator_poll(uuid,uuid)`, `read_creator_poll_for_creator(uuid,uuid)`, `read_creator_poll_snapshot(uuid,uuid,uuid)`, `revoke_creator_link_token(uuid,uuid,text)`)
  - `creator_poll_needs_change` is absent
  - 019 is not applied
- My first final-state query named a non-existent table `creator_link_tokens` and errored. I reran it with the real third table, `creator_viewer_links`.

## Ran vs read
- **Ran:**
  - every check and mutation above;
  - the file diffs against the re-review 1 copies;
  - the open-poll probe, including the failed attempt through `open_creator_poll`.
- **Read:**
  - the N2 analysis (`confirm_creator_poll` in 017 and `confirmPoll`);
  - which file mtimes postdate re-review 1.

## Findings
- **N4, low, fix-now or follow-up (not blocking).** Add an open, not-yet-due poll to the F7 no-write check (method above), so a `needs_change` regression that affects only open polls (F7b) is caught.

**Re-review 2 verdict: APPROVE.** N1 and N3 are closed by demonstrated mutation failures, N2 is accepted as decided, and nothing else changed. N4 is a recommended small test follow-up.
