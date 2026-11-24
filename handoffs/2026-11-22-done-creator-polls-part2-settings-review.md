# Done: review of creator mode part 2 (capability, plugin settings, rate limits)

**From:** Reviewer (Claude Opus, a different model from the author, Claude Sonnet)  **Date:** 2026-11-22
**Brief:** `handoffs/2026-11-22-reviewer-creator-polls-part2-settings.md`  **Tasks reviewed:** 2.1, 2.2, 3.2

Nothing was edited outside this file. Every SQL probe ran inside `begin; ... rollback;`, so nothing was committed.

## Checks run (real output)

| Check | Result |
|---|---|
| `npx vitest run src/lib/creator src/lib/engine/profiles.test.ts src/lib/rate-limit.test.ts` (apps/web) | `Test Files 3 passed (3)`, `Tests 71 passed (71)`, EXIT=0 |
| `npm test` (apps/web) | `Test Files 126 passed (126)`, `Tests 1555 passed (1555)`, exit code 0 |
| `npm run typecheck` | `tsc --noEmit`, EXIT=0 |
| Probe `scratchpad/probe_part2.sql` (crafted inputs, privileges, direct writes, and the case where the helper is made executable) | EXIT=0; key lines quoted below |
| Probe `scratchpad/probe_insert.sql` (direct INSERT path) | EXIT=0; `I1 today owner INSERT refused 42501 permission denied for function is_story_member` |
| Probe `scratchpad/probe_locks_self.sql` (two-session lock proof via dblink) | **Blocked**: `ERROR: password or GSSAPI delegated credentials required ... Non-superusers must provide a password`. The local `postgres` role is not a superuser. The transaction was aborted and rolled back, and afterwards `dblink_after = 0`. The race is reasoned about below, not proven. |

I did not re-run `supabase/tests/creator_settings.sql` on its own. My probe covers the same paths and more. The Manager's 4:22 PM run of that file passed.

Scratch files are in `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\`.

## Probe results (verified by running)

**Non-object input.** For both functions, each of `null`, `1`, `"s"`, `[]`, `true`, `[{"a":1}]` and SQL NULL gives `refused 22023 ... must be a json object`. The row stayed `{}`.

**Nested keys.**
- Plugins input: `{"approved":{...},"role":"owner","plugins":{...},"__proto__":{...}}` gave `outcome=ok`. Everything landed under `plugins`; `top-level approved present=f role=player`.
- Approval input: `{"plugins":{...},"viewer_links":true}` landed under `approved`; `plugins` was unchanged.
- Junk like this is stored but parses as malformed, which turns everything off. Only the service role can write it, and only after `validatePluginsInput` or `validateApprovedInput`.

**Membership checks.** Every one of these returned `not_member`, the story-B row stayed `{}`, and 0 stray membership rows were created:
- An outsider saving plugins
- A story-B player saving plugins in story A
- The story-B GM or owner approving a story-A player
- The story-A GM approving a story-B player, passing either story's id

**Clobber.**
- An empty plugins save leaves `approved` intact: `{"plugins": {}, "approved": {"viewer_links": true, "viewer_polls": true}}`.
- An empty approval leaves `plugins` intact.
- GM self-approval keeps the GM's own plugins.
- Approval on a default `{}` row gives `{"approved": {...}}`.

**Privileges today.**
- `authenticated` holds table UPDATE on story_members (`t`), INSERT (`t`), and column UPDATE on both `creator_settings` and `role` (`t`). `anon` also holds UPDATE (`t`).
- `is_story_owner` and `is_story_member` are not executable by authenticated (`f`).
- A direct owner update today gives `refused 42501 permission denied for function is_story_owner`.

**Profiles.**
- The owner updating another user's `creator_enabled` changed 0 rows, and that user's flag stayed `f`.
- The owner updating their own flag changed 1 row.

**If the helpers were made executable** (granted inside the rolled-back transaction):
- GM direct update of a member's `creator_settings`: 0 rows.
- Player direct self-approval: 0 rows.
- **Owner** direct update of a member's `creator_settings`, including that member's `plugins`: 1 row.
- **Owner** writing malformed `{"approved":"garbage"}`: 1 row.
- **Owner** changing a player's `role` to gm: 1 row. Final row: `cs={"approved": "garbage"} role=gm`.

## Findings (ranked)

### 1. Medium, owner-decision (recommend doing it now as a small hardening migration). Direct writes to `story_members` are held off by one non-executable helper.

What protects `creator_settings`, `role` and the approval part today: only the fact that `story_members_update`, at `supabase/migrations/20260812000001_stories_and_members.sql:103-104`, calls `is_story_owner()`, and signed-in users cannot execute it. The call errors with 42501, so the update is refused. The table and column UPDATE grants are all present (probe P7). The INSERT policy fails the same way, through `is_story_member`. `anon` also holds UPDATE; there it is the same policy that blocks it.

If `is_story_owner` were made executable again (an open owner decision), the probe proves:
- A story **owner** could directly overwrite any member's `creator_settings`. That includes the member's own `plugins` preferences, which design section 1 reserves to the member, and it could write malformed JSON. The owner could also change roles directly.
- GMs and players gain nothing.
- Changing roles is existing owner authority. Setting another member's plugin preferences is a new right the design does not grant. It still cannot grant access on its own, because the member's account flag is required.

Recommendation, applied whatever the helper decision turns out to be:
- Add a forward migration that revokes UPDATE (and INSERT, if no client path needs it) on `story_members` from `authenticated` and `anon`, then re-grants column-level UPDATE only on columns a client legitimately writes. The app uses the service role for member writes, so that may be none.
- Before choosing the columns, check `transfer_story_ownership` and the test files that touch the table, as the builder noted.

**Related deviation in part 1, informational.** Design section 1 says "DB constraints validate JSON shape/types/known keys as defense against direct writes". The column only checks `jsonb_typeof = 'object'` (`20261123000014_creator_viewer_polls.sql:5-7`). Malformed values fail safe (all off), so the impact is denial, not access.

### 2. Low, owner-decision. The approval function's actor lock does not stop a concurrent role change.
`set_creator_member_approved` reads the actor's role `for key share` (`20261123000016_creator_settings_functions.sql:53-55`). A role demotion is a no-key UPDATE, and that lock mode does not conflict with it. A GM demoted in a transaction that commits while the approval runs can therefore still complete one approval.

The window is a single statement, and it would need a concurrent service-role demotion. `for share` would close it, at the cost of making two GMs approving each other serialize on each other's rows. They still would not deadlock, because both take share locks on the actor rows. The NKU locks are on different targets unless the two GMs approve each other at the same moment, and in that case they could deadlock (A holds a share lock on A and wants NKU on B; B holds a share lock on B and wants NKU on A). So keeping `for key share` is a defensible choice. Verified by reading only; the dblink probe was blocked.

### 3. Low, fix-now (test and checkbox bookkeeping, no code change). Tests and ticked tasks claim slightly more than they prove.
- **Task 3.2** (`tasks.md:24`) says "Test ... trusted-IP plus identity keys". The rate-limit tests only check the `viewer_vote_ip` budget (`rate-limit.test.ts:38`), not trusted-IP key derivation, which does not exist yet; part 3 owns the routes. Either note that in the task or move that test to part 3.
- **Task 2.2** (`tasks.md:17`) says "Test ... cross-story denial". `supabase/tests/creator_settings.sql` uses one story only; its "outsider" has no membership anywhere. My probe P4/P5 shows the real behavior is correct (`not_member` in all four cross-story cases), but no test guards it. Add a second story with a real GM to the SQL test.
- JSON `null` is refused (probe P1) but not tested; the SQL test covers only `[]` and `"x"`. Optional.

### 4. Low, informational. The concurrent-save claim is sound by design but proven only partly.
A preference save and an approval for the same member both take `FOR NO KEY UPDATE` on the target row, so they serialize. Under READ COMMITTED, the second UPDATE re-reads the committed row version, and `jsonb_set` applies to that version, so both keys survive.

What is proven: the sequential interleavings in both orders, by the SQL test lines 48-58 and my P6.

What is not proven: the real two-session wait. The test file's own closing comment says it is a manual recipe, and my dblink attempt was refused for lack of superuser. Nothing in TypeScript proves it either (finding 5).

### 5. Low, informational. Which tests catch which regressions (question 9)

| Regression | Caught by | Not caught by |
|---|---|---|
| Approval role check removed from SQL | `creator_settings.sql:68-71` (player and spectator expect `refused_role`) | `settings.test.ts`: its fake rpc (`:40-56`) emulates the role check, so the TS suite still passes |
| Member save writes the whole object | `creator_settings.sql:37,44,51-58` | `settings.test.ts`: the fake does a key-level spread (`:47,55`) |
| Dependency check removed from `getCreatorAccess` | `settings.test.ts` (the dependency_missing reason test and "stream_overlay refused when viewer_polls not approved") | n/a |
| Strict parser accepts unknown keys | `settings.test.ts` (the malformed-stored cases and the rejected-input cases with zero rpc calls) | n/a |

The structural constraint-1 test (`settings.test.ts:309-322`) is meaningful but narrow:
- It reads only the top level of `src/lib/creator` and skips subdirectories.
- It uses a hardcoded slug list, so a new slug is not covered.
- It matches quoted literals only.

A repository-wide grep (by reading) found slug literals only in `registry.ts`, `settings.test.ts`, and the part-1 table name `creator_viewer_links` in `database.types.ts`. That last one is not a branch. No genre, universe or media branches were found.

### 6. Low, informational. `POLICIES` is exported as a mutable object
`apps/web/src/lib/rate-limit.ts:45` exports `POLICIES`, and the test mutates `viewer_vote.failClosed` temporarily. Any importer could weaken a limit at runtime. Consider `Object.freeze` plus a test-only override hook later.

### 7. Informational. Part-1 fixture uses a different stored shape
`supabase/tests/creator_viewer_polls.sql:94` writes `{"viewer_polls":{"approved":true}}`, a shape the part-2 parser treats as malformed. It is only the payload of a refused direct update, so it has no effect. Align it the next time that file is touched.

## Answers by question
1. **Capability.**
   - No path changes another user's flag. `setCreatorEnabled` updates by id through the service role, and the profiles RLS update policy is `id = auth.uid()`; probe P8 changed 0 rows for another user.
   - With no profile row, `getCreatorEnabled` returns false and `setCreatorEnabled` throws `ProfileRequiredError` without inventing a row. Verified by reading `profiles.ts:63-96` and by the passing tests.
   - The existing profile tests are unchanged and the `setUsername` upsert does not touch the flag (read).
2. **Who writes what.** Verified by running P2-P6.
   - A member's save cannot reach `approved`, `role`, `user_id` or `story_id`: the path is the fixed literal `{plugins}`.
   - An approval cannot reach `plugins`.
   - Players and spectators get `refused_role`; non-members get `not_member`; a cross-story GM gets `not_member`.
   - The actor id is a caller parameter of `saveOwnPluginSettings` and `saveCreatorApprovals` (`settings.ts:147,163`). They have no callers yet. Part 3 must pass the `requireUser()` id, never a request field; this is a contract to check in the part-3 review.
3. **The functions.**
   - Both are security definer with `search_path = public, pg_temp`. Execute is revoked from public, anon and authenticated and granted to service_role (`:78-81`; the SQL test checks this).
   - A missing member gives `not_member`. Non-object input gives 22023. A `{}` row works.
   - Locks: see findings 2 and 4.
4. **Parsing and failure.**
   - Unknown slugs and keys, wrong types and out-of-range durations are rejected before any rpc (tests assert zero rpc calls).
   - Malformed stored values give all-off plus `ok:false` plus a `malformed_settings` reason, and are never thrown.
   - The only reader of `creator_settings` is `settings.ts:113-129`, which goes through `parseCreatorSettings` (grep).
5. **Effective access.**
   - `getCreatorAccess` (`settings.ts:217-239`) is the only decision point. It reads the flag and the membership fresh on each call, through two separate queries, so it is not one snapshot, which is acceptable.
   - Spectators and non-members always get a reason.
   - Dependencies are transitive and cycle-safe. On a deep failure only the direct dependency is reported, but access is still denied.
6. **Direct writes.** Finding 1.
7. **Registry discipline.** Clean. The structural test is narrow (finding 5).
8. **Rate limits.**
   - Every policy carries `failClosed: false`, and the typed `Record<RateLimitedAction, RateLimitPolicy>` makes the field mandatory.
   - The counter-error path is unchanged: log and allow unless failClosed (`:108`).
   - The existing tests are unchanged, and the six new budgets match decision 7 exactly.
9. **Tests.** Finding 5.
10. **Types and checkboxes.**
    - The `database.types.ts` declarations match the migration signatures (read).
    - The 2.1 checkbox is accurate.
    - The 2.2 and 3.2 checkboxes overstate their tests (finding 3).

## Verified by running vs by reading
- **Running:** the three npm checks above; every probe line quoted (non-object input, nested keys, cross-story, clobber, privileges and policies, profile writes, what happens if the helper is made executable, the direct INSERT).
- **Reading:** lock compatibility and the race (findings 2 and 4, after the dblink probe was blocked); TS sources and test coverage mapping; types; task wording; grep for slug literals and readers of `creator_settings`.

## Open questions for the owner
1. Add the column-level revoke on `story_members` now (finding 1)?
2. Keep `for key share` on the approval actor, or switch to `for share` (finding 2)?

**Verdict: APPROVE**. No defect lets a user gain a right today. Finding 1 is a recommended hardening, owner-decision. Finding 3 is bookkeeping and test additions.

## Re-review 1 (round 2 test changes)

**What I reviewed.** The Round 2 section of `handoffs/2026-11-22-done-creator-polls-part2-settings.md`, plus these files:
- `supabase/tests/creator_settings.sql` (whole file)
- `apps/web/src/lib/rate-limit.test.ts` (whole file, and `git diff` against HEAD)
- `apps/web/src/lib/creator/settings.test.ts:310-339`
- `tasks.md:17,24`

`git diff` of `rate-limit.ts` contains only the part-2 changes already reviewed. The migration is unchanged: the live function still contains `for key share`.

### Checks run (real output)

| Check | Result |
|---|---|
| `npx vitest run src/lib/creator src/lib/rate-limit.test.ts` | `Test Files 2 passed (2)`, `Tests 56 passed (56)`, EXIT=0 |
| `npx tsc --noEmit` | TSC_EXIT=0 |
| SQL test, unmodified body, run inside `begin; ... rollback;` | `NOTICE: creator_settings: all checks passed`, exit 0 |
| Mutation runs (see below) | Every mutant makes the test fail, exit 3 |
| Afterwards | `count(*) from stories where title in ('Settings','Other')` = 0. The function source is the original. |

**How the mutation runs worked.** Each one ran in its own psql session as `begin; create or replace <mutant>; <test DO block>; rollback;`. The scripts are in the scratchpad as `mut_*.sql`.

| Mutant (deliberately broken function) | Test result |
|---|---|
| M1: approval looks up the actor's role in **any** story | `ERROR: A owner approved in B: {"outcome": "ok"}` |
| M2: approval updates the target row without a story filter | `ERROR: shared member approval leaked: A=... B={"approved": ...}` |
| M3: plugins save updates without a story filter | `ERROR: shared member plugins leaked: A={"plugins": ...` |
| M4: plugins save accepts SQL NULL | `ERROR: null value in column "creator_settings" ... violates not-null constraint` |
| M5: approval accepts JSON `null` | `ERROR: json null approved accepted` |

So the cross-story assertions fail if cross-story calls are allowed, in both directions and through the member of both stories. The JSON null assertion is real. For M4, the column's NOT NULL constraint fires before the test's own assertion; the test still fails, which is fine.

### Findings by question

**Rate limiter (verified by reading).**
- *Exact key.* The new test checks `p_key` with `toBe` on a key with a trailing space and on an IPv6 string, so trimming or normalizing the key would fail it.
- *Independent budgets.* The new test uses a fake counter keyed by `(p_action, p_key)`, which matches the real table's primary key `(action, key, window_start)` (`20260824000006_rate_limiting.sql:25,76`). It exhausts the identity key, then expects the IP key and another identity to pass. If the TS layer collapsed `viewer_vote_ip` into `viewer_vote`, or passed a fixed or shared key, the first `resolves` assertion would fail.
- *What it does not cover.* It does not test the SQL counter. That is acceptable: the primary key makes cross-key sharing impossible there.

**Weakened assertions.** None. The only removed line in `rate-limit.test.ts` is the mock's `single: async () => state.response`, replaced by a handler-aware version that falls back to the same response. The earlier SQL assertions are all still present and unchanged. Round 2 adds the second story and new blocks between them.

**Structural test.**
- It now walks `src/lib/creator` recursively, takes the slug list from `creatorPluginSlugs()`, and asserts the list is not empty. It skips only `registry.ts` and test files.
- Minor, no action needed: the detector test (`settings.test.ts:332-338`) rebuilds the regex instead of sharing it with the scan, so a later edit to one would not be caught by the other.
- Its scope stays `src/lib/creator`. When part 3 adds routes under `src/app`, it should either widen the walk or add its own check.

**POLICIES not frozen.** I accept this. It is a low-risk export, and the mutation is restored in `finally`. If you want it tightened later, two options:
- Export a read-only view (`Readonly<Record<...>>`) and have the test override failClosed through a small internal setter.
- Inject the policy table into the code under test.

Neither is needed for this change.

**Tasks.**
- 3.2 now names exactly what is tested and defers key construction to the routes. Accurate.
- 2.2 "cross-story denial" is now backed by the SQL test. Accurate.

**Manager decisions noted.** Finding 2 is kept as `FOR KEY SHARE`. Finding 1 goes to the owner. I have no objection to either.

**Verdict: APPROVE**. The new tests exercise what they claim (five mutants all caught), no existing assertion was weakened, and the unfrozen POLICIES is accepted.
