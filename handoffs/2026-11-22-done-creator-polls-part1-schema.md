# Done note: creator polls part 1 schema

**By:** Codex, Builder (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-creator-polls-part1-schema.md`

## Result
Partly done: scoped implementation and application checks complete; stopped on the out-of-scope RLS coverage audit conflict described below, with database execution and independent review still pending.

## What was done
- Added unapplied `supabase/migrations/20261123000014_creator_viewer_polls.sql`: capability/settings defaults, object-only member settings, exactly three private tables, creation-time RLS, no client writes, no vote policies, executable narrow read helper, option/lifecycle invariants and the one-open-poll index.
- Added service-only `confirm_creator_poll(uuid,uuid,uuid,text)`, security definer with fixed `public, pg_temp` search_path. It serializes on the poll; checks current creator/capability/member role/entity control and matching story/turn; holds share locks on authorization rows; lazily closes expired polls with tallies and a unique positive winner (ties/zero remain null); inserts ordinary proposal text with take_as_fact=false; installs the acceptance pointer atomically. Authorized identical retries return the same row before attempting insertion, including on frozen turns. Payload/entity differences return conflict. Existing submission trigger refusal maps to `refused_state` without a second turn-state rule.
- Added a separate poll-submission trigger enforcing insert provenance and refusing every ordinary update of an accepted poll action, including service-role writes and adding source to an existing ordinary action. Exact pointer-to-null detachment is allowed. Extended the installed `guard_frozen_submission` only to recognize source-pointer detachment alongside user/entity detachment; intent hash and moderation protection remain unchanged.
- Root cause addressed: without provenance and an application/DB guard, an owner/GM/author could rewrite accepted poll intent. Also, introducing a SET NULL provenance FK without extending the existing frozen-turn maintenance predicate would block creator/poll deletion on frozen turns. The new predicates preserve intent and the entire turn proof on maintenance.
- Hand-edited `apps/web/src/lib/supabase/database.types.ts` for all three tables, columns, relationships and both callable functions, preserving prior local changes.
- In `apps/web/src/lib/engine/turns.ts`, changed only `updateSubmission` and added the exported typed confirmation wrapper/result parser. Refusal happens after the existing submission read and before any database write. Ordinary creation, deadlines, continuation and Gatekeeper integration remain as provided.
- Added 13 unit cases in `apps/web/src/lib/engine/turns.test.ts`: role-independent immutable updates (owner/GM/player/spectator/service-role label), success/repeat row mapping, five distinct refusal/conflict outcomes, transport/malformed-response handling.
- Added `supabase/tests/creator_viewer_polls.sql` with real-role read/write/grant assertions, scoped FK checks, vote uniqueness, poll/submission immutability, current authorization loss, atomic/idempotent acceptance, frozen states, live failed moderation claim refusal, failed-proof invalidation, lazy tie closing and a 20-cell real deletion matrix. Includes manual two-session poll/turn lock order instructions. Not executed by Builder.
- Updated the migration filename in tasks; checked reduced task 1.3; left 1.1/1.2/1.5 for Manager SQL acceptance; left 1.4 unchecked with its superseding explanation. No general insertion RPC, token resolver, vote RPC or public close/read API was added; those audience/poll services remain for later scoped implementation.
- Added the claim in `handoffs/STATUS.md`. Worked in the existing sandbox branch `docs/interview-showcase`, preserving unrelated modifications. No commits or promotion.

### New foreign keys and deletion ownership

| New FK | Delete action | Reason |
|---|---|---|
| creator_viewer_links.story_id -> stories.id | CASCADE | Links belong to the story. |
| creator_viewer_links.creator_id -> auth.users.id | CASCADE | Links belong to the creator account. |
| creator_polls.story_id -> stories.id | CASCADE | Polls belong to the story. |
| creator_polls.creator_id -> auth.users.id | CASCADE | Polls belong to the creator; their deletion detaches surviving submissions. |
| creator_polls.(story_id,turn_id) -> turns.(story_id,id) | SET NULL (turn_id only) | Poll does not own its turn; removing an orphan turn preserves the poll while clearing its pointer. |
| creator_polls.(story_id,entity_id) -> entities.(story_id,id) | SET NULL (entity_id only) | Entity removal must preserve poll/action text. Added the composite entity unique key needed for this FK. |
| creator_polls.(story_id,submission_id) -> submissions.(story_id,id) | SET NULL (submission_id only) | Acceptance pointer does not own the durable submission. |
| creator_poll_votes.poll_id -> creator_polls.id | CASCADE | Votes belong to their poll. |
| submissions.source_creator_poll_id -> creator_polls.id | SET NULL | A poll never owns its accepted submission; removal clears only attribution. |

No RESTRICT action and no new cascade from poll/link/vote data to turns, entities or submissions. Existing submission account/entity/turn/story FKs are unchanged. The test matrix verifies surviving action text/proposals and full turn-row equality after account/entity removal, including published moderation proof. For chapterless nonpublished turns it tests direct turn deletion, since `delete_orphan_turn` itself intentionally accepts only published turns. Archive/delete tests include legacy/imported chapter rows at nonpublished turns to assert those surviving submissions remain; published fixtures use the real moderation/claim/publication path.

### Existing story_members UPDATE policy

`20260812000001_stories_and_members.sql` defines UPDATE USING and WITH CHECK `is_story_owner(story_id)`. No later broad member UPDATE policy was found. It is owner-management authority, not a member self-preference policy; ordinary players cannot edit role/user_id/story_id/approval. As the Manager's moderation trail states, authenticated cannot execute that helper today, so direct authenticated updates normally fail with insufficient privilege rather than granting owner access. No existing helper grant or policy was changed. Service-role server operations still bypass RLS and future settings operations must enforce their own protected-field boundary. The new SQL fixture attempts a real authenticated player escalation and requires denial, plus rejects nonobject settings as the database owner.

## Checks

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Focused turns/proposal-submissions tests | PASS, exit 0 | `npm test -- --configLoader native --pool threads src/lib/engine/turns.test.ts src/lib/engine/proposal-submissions.test.ts`: `Test Files 2 passed (2)`; `Tests 119 passed (119)`; start 15:56:02; duration 1.37s. |
| Full application suite | PASS, exit 0 | `npm test -- --configLoader native --pool threads`: `Test Files 125 passed (125)`; `Tests 1502 passed (1502)`; start 15:56:02; duration 4.09s. |
| Typecheck, final | PASS, exit 0 | `npm run typecheck`: `> web@0.1.0 typecheck`, `> tsc --noEmit`; no diagnostics. |
| OpenSpec | PASS, exit 0 | `npx --no-install openspec validate creator-mode-and-viewer-polls`: `Change 'creator-mode-and-viewer-polls' is valid`. The no-install flag prevents package retrieval. |
| Existing working-tree whitespace audit | PASS, exit 0 | `git diff --check`; emitted existing LF/CRLF conversion warnings only. New untracked SQL is not covered by git diff. |
| New migration / SQL fixture | SKIPPED as instructed | No Docker or Supabase/database commands executed. Read SQL twice against installed function/FK definitions; this is not database runtime evidence or independent review. |
| Existing SQL regressions and RLS audit | SKIPPED; known audit conflict | RLS audit will reject `creator_poll_votes` as a table without a policy. Other existing SQL tests are expected to remain compatible, but were not run. |
| Two-session blocking checks | SKIPPED | Exact manual instructions included at the end of the new SQL file; no concurrent PostgreSQL sessions run. |
| Local/hosted advisors | SKIPPED | Database/network commands prohibited in this dispatch; hosted changes require owner approval. |
| Builds, model calls, network, live writes | SKIPPED as instructed | No npm build, paid call, network call, hosted DB write or live-place write. |

## Failed or skipped

**Unresolved scope blocker:** `supabase/tests/rls_coverage.sql` excludes only `legal_acceptances` and `rate_limit_counters` from its no-policy check. Amendment 6 expressly requires votes to have no client policy. Consequently, once the migration is applied this audit is expected to raise `Tables with RLS but no policy: creator_poll_votes`. This is an expectation from the actual audit source, NOT reported runtime output. Adding a fake SELECT policy would violate the handoff. Editing that audit is outside the authorized file list, so it was left unchanged and implementation stopped at this finding. Proposed Manager amendment: include `creator_poll_votes` in that existing service-only exception list and update its explanatory comment/notice. This does not require granting any client access.

An initial typecheck failed (exit 1) because a spread `.map()` result could not satisfy Zod's required nonempty discriminated-union tuple: `turns.ts(566,66): error TS2345 ... Source provides no match for required element at position 0 in target`, followed by TS18046/TS2339/TS2345/TS2322 for unknown parsed output. Corrected by using one explicit success/repeat enum arm and one explicit refusal enum arm; final typecheck and both test runs pass.

The first SQL-file authoring script failed before writing the file: `File "<stdin>", line 161 ... SyntaxError: invalid syntax` (exit 1). Root cause was a SQL escaped-quote sequence ending the Python triple-single-quoted string. Recreated the SQL with structured apply_patch; no file from the failed script existed. Exploratory reads also tried nonexistent `cookies.mdx` and `20260812000004_chapters_and_extraction.sql`; actual local docs index and `20260812000004_chapters.sql` were subsequently read. A Windows wildcard rg pathname emitted os error 123; directory/glob search supplied the definitions. None of these exploratory failures is a passing verification check.

SQL, migrations, existing SQL regressions, concurrency, advisors, builds and independent review remain skipped/pending as listed above. OpenSpec validation was first run after the initial implementation edits rather than before them; it passes, but the CLAUDE.md sequencing instruction was missed.

## Questions for the owner
- Manager scope question: authorize the narrow `rls_coverage.sql` service-only exception for `creator_poll_votes`, or provide another approved audit-only approach. No product/design choice or hosted promotion approval was assumed.

## Review
**Reviewer:** Pending a different agent/model; Builder has not reviewed or approved this change.
- Manager should run SQL and assign independent review after resolving the audit scope conflict. Tasks 1.1, 1.2 and 1.5 remain unchecked.

## Next
Manager resolves the audit exception, then applies only the unapplied local migration and runs the new fixture plus existing SQL regressions. No reset. Suggested PowerShell commands (provided only; NOT executed by Builder):

```powershell
npx supabase migration up
Get-Content -Raw supabase/tests/creator_viewer_polls.sql | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw supabase/tests/rls_coverage.sql | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
```

Run the same psql pipeline individually for existing `moderation_completion.sql`, `gatekeeper_rulings.sql`, `gm_only_rule_visibility.sql`, `search_story_visibility.sql`, `archive_restore_chapter.sql`, `delete_chapter.sql`, `delete_orphan_turn.sql`, `edit_chapter_prose.sql`, `gm_canon_edit.sql`, `rollback_conflict.sql`, and `take_as_fact_audit.sql`. The only known expected regression is the explicit no-policy RLS audit above. Then execute the manual lock checks if available, authorized advisors, and independent review. Manager owns acceptance, claim release and any next handoff; hosted promotion remains owner-gated.


## Round 2

**By:** Codex, Builder (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-creator-polls-part1-round2.md`

**Result:** Done for the scoped correction; new migration and strengthened SQL fixture are ready for Manager execution and independent review. No new owner question. This section supersedes the earlier unresolved RLS blocker and the earlier statement that migration 000014 is unapplied: the Manager resolved the audit exception and applied 000014 locally. Builder did not edit either applied migration 000014 or the RLS audit.

### Diagnosis verification and root cause

The diagnosis holds under the schema/control-flow trace. `submissions.user_id` is SET NULL on account deletion (account-deletion migration 20260824000004), while `creator_polls.creator_id` is CASCADE and `submissions.source_creator_poll_id` is SET NULL on poll deletion (000014). A single creator deletion therefore produces two updates of the surviving submission. The frozen-submission and immutable-poll triggers permit those pure detaches and do not explicitly write a missing source; the failing source FK is the immediate referential check, not either content guard. For rows written in the transaction, an unchanged reference can still be checked during the first detach while the later detach is queued. Deferring the reference check allows the completed cascade to establish its final null source.

Runtime evidence is Manager-reported, not independently executed here: the first two SQL blocks printed `Creator schema, grants, RLS read matrix, scope, immutability and confirmation OK.` and `Failed acceptance/invalidation, live moderation claim refusal and lazy close tie OK.`; the matrix then failed with `ERROR: insert or update on table "submissions" violates foreign key constraint "submissions_source_creator_poll_id_fkey"`, `DETAIL: Key (source_creator_poll_id)=(...) is not present in table "creator_polls"`, at `delete from auth.users where id=creator`. The Manager's rolled-back probe making that FK initially deferred allowed the entire existing fixture to pass. This supports the diagnosis and decision; it is not a Builder reproduction or a claim to have inspected PostgreSQL internals/runtime directly. The earlier fixture's rollback would not by itself exercise a deferred check, which is why the explicit flushes below are necessary.

### Changes and all new-FK checks

Added `supabase/migrations/20261123000015_creator_poll_source_deferred.sql`. It changes constraint timing only; FK targets, ownership/delete actions, uniqueness, RLS, grants, triggers and confirmation function stay intact.

| FK from 000014 checked | Round 2 treatment and reason |
|---|---|
| submissions_source_creator_poll_id_fkey | DEFERRABLE INITIALLY DEFERRED: account deletion both detaches user_id and removes the poll, then detaches source. |
| creator_polls_turn_fkey | DEFERRABLE INITIALLY DEFERRED: turn deletion both detaches the poll's turn and deletes the pointed-to submission, which separately detaches submission_id on that same poll. |
| creator_polls_submission_fkey | DEFERRABLE INITIALLY DEFERRED: reciprocal overlapping detach above; either pointer update can recheck the other reference. |
| creator_polls_entity_fkey | DEFERRABLE INITIALLY DEFERRED: another non-owning pointer on the same poll row; story cleanup removes entities as well as turns/submissions, so its pending detach can overlap other poll pointer updates. Included conservatively for that shared cleanup shape, not reported as a separately reproduced failure. |
| creator_polls_story_id_fkey, creator_polls_creator_id_fkey | Retain immediate CASCADE ownership constraints: removal deletes the poll itself, rather than preserving a poll with a nullable owner pointer. |
| creator_viewer_links_story_id_fkey, creator_viewer_links_creator_id_fkey | Retain immediate CASCADE: links are deleted with either owner and have no overlapping pointer-to-null updates. |
| creator_poll_votes_poll_id_fkey | Retain immediate CASCADE: ballots are deleted, with no second nullable pointer on the vote row to detach. |

No existing FK outside 000014 was altered. No database types update is needed: constraint timing does not change columns, relationships or callable signatures.

Updated `supabase/tests/creator_viewer_polls.sql`:

- Asserts all four intended FKs have both `condeferrable` and `condeferred` set.
- Tests missing-poll confirmation returns `refused_actor` immediately with unchanged submission count. Also attempts a direct insertion with a missing source and requires the existing immediate provenance trigger's `check_violation`, with no persisted row. These assertions run before any constraint flush, so they do not mistake deferred rejection for function/trigger authorization.
- Forces `SET CONSTRAINTS ALL IMMEDIATE` after every delete statement/cleanup RPC in the matrix, including the intermediate chapter deletion before orphan-turn cleanup. Then directly rejects any submission with a non-null source absent from creator_polls and restores deferred mode for the next operation.
- Forces all constraints and checks dangling sources at the end of each of the three DO blocks, before rollback. There are 13 immediate-flush sites (3 expected-FK-error cases, 7 deletion/cleanup sites, 3 block ends) and 10 dangling-source assertion sites (7 deletion/cleanup sites and 3 block ends).
- Since the three poll-pointer FKs are now deferred, moved their existing cross-story expected failures to force checks inside the exception subtransactions. Invalid inserts/updates are rolled back there, and deferred mode is restored explicitly. The foreign-story tests remain meaningful under the new timing.

Only this done note, the new migration and the existing creator SQL fixture were written in Round 2, per its narrower scope. No application files, database types, task state, claims/history logs, RLS audit or applied migrations changed in this round.

### Checks and limitations

| Check | Result | Actual output/evidence |
|---|---|---|
| OpenSpec before edits | PASS, exit 0 | `npx --no-install openspec validate creator-mode-and-viewer-polls`: `Change 'creator-mode-and-viewer-polls' is valid`. |
| SQL source verification | Completed, not runtime or independent review | Read the new migration and changed SQL checks twice against the existing FK/trigger/function definitions. No PostgreSQL parser or DB execution used. |
| Scoped git whitespace check | Exit 0 | `git diff --check -- supabase/migrations/20261123000015_creator_poll_source_deferred.sql supabase/tests/creator_viewer_polls.sql`; no output. Both files are currently untracked, so this is not coverage of their contents. |
| Direct file whitespace check | PASS, exit 0 | New migration: `21 lines; trailing-whitespace lines: []`; SQL fixture: `413 lines; trailing-whitespace lines: []`; `Fixture constraint flush sites: 13`; `Fixture dangling-source assertion sites: 10`. Structural counts do not establish SQL correctness. |
| Apply migration / run revised SQL / regression SQL / advisors | SKIPPED as instructed | No database, Docker or Supabase commands run by Builder. The Manager probe predates these strengthened tests and the additional three deferrals. |
| App unit suite / typecheck | Not rerun in Round 2 | No application/type changes; previous round's final 119 focused / 1502 full tests and typecheck passes are historical evidence only. |
| Builds, network, model calls, commits, live writes | SKIPPED as instructed | None performed. |

No Round 2 command failed. Manager SQL verification and independent review remain pending; the new migration is not claimed applied or runtime-validated. The prior RLS blocker is resolved by the Manager's existing change; no replacement blocker or owner decision was introduced.

### Manager commands and next step

Run from the project root against the local sandbox only (provided, NOT executed by Builder):

```powershell
npx supabase migration up
Get-Content -Raw supabase/tests/creator_viewer_polls.sql | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw supabase/tests/moderation_completion.sql | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw supabase/tests/gatekeeper_rulings.sql | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw supabase/tests/rls_coverage.sql | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
```

The new fixture should emit all three existing OK notices only after the explicit deferred checks pass. Run the remaining lifecycle SQL regressions from the original Next section as appropriate, then assign independent review. Earlier task checkboxes and hosted-owner gate remain under Manager control.

## Round 3 (review findings 1 to 3) - Builder (Claude Sonnet), 2026-11-22

Files: new `supabase/migrations/20261123000017_creator_poll_review_fixes.sql` (no begin/commit); `supabase/tests/creator_viewer_polls.sql` extended. No signature changed, so `database.types.ts` is untouched. Nothing was applied or committed.

- **Finding 1 (detach).** Root cause: the detach branch of `guard_poll_submission` accepted `source_creator_poll_id` going to null whether or not the poll existed. Fix: null is allowed only when `not exists` the old poll row (the SET NULL cascade runs after the poll is deleted); otherwise the branch fails and the poll-origin immutability error fires. `user_id`/`entity_id` detach unchanged; `guard_frozen_submission` unchanged. The delete matrix still passes.
- **Finding 2 (votes).** Root cause: no vote validation, and the tally had no deadline filter. Fix: trigger `creator_poll_votes_guard` (function `guard_creator_vote`) refuses inserts unless the poll is open, `clock_timestamp() < closes_at` and the option id is known (row lock `for share` on the poll), and refuses every update. `confirm_creator_poll` replaced with the same signature (grants kept) and the tally joins only votes with `created_at < closes_at` and known option ids.
- **Finding 3 (hashes).** Fix: `revoke select on creator_viewer_links from authenticated`, then column grant on the seven non-hash columns. Row policy unchanged (it only uses story_id and creator_id). Service role unaffected. No app code reads this table as `authenticated`.

Test changes to existing blocks (needed because the new rules forbid what the old fixtures did): fixture votes on closed or expired polls are inserted with `creator_poll_votes_guard` disabled (re-enabled right after), the expired-poll votes carry an explicit pre-deadline `created_at`, and the old "null the source while the poll exists" line in block 1 (hash-scope check) now deletes the poll instead, which clears the source. New block 4 (notice "Round 3 ... OK"): privileged null of source refused (alone and combined with user/entity), null after poll delete with text unchanged; vote refused on draft, closed, cancelled, unknown option, after the deadline; vote update refused; late and unknown-option rows inserted with the trigger off do not change counts or winner; creator, owner and GM read non-hash columns and get permission errors on both hash columns and `*`; player, spectator, outsider read 0 rows; anon is denied.

Real output (rolled back):
```
WARNING:  there is already a transaction in progress
NOTICE:  Creator schema, grants, RLS read matrix, scope, immutability and confirmation OK.
NOTICE:  Failed acceptance/invalidation, live moderation claim refusal and lazy close tie OK.
NOTICE:  Real account/entity/story/orphan/archive-delete matrix in open/failed/locked/published OK.
NOTICE:  Round 3: source detach rule, vote validation, deadline tally and hash column privileges OK.
WARNING:  there is no transaction in progress
exit=0
```
Sensitivity (migration mutated, test run): without the tally filter fails `r3 tally counted late/unknown votes`; without the detach check fails `r3 detach while poll exists`; without the hash revoke fails `r3 hash column readable`; without the migration fails at the missing trigger. Not mutation-tested individually: the vote trigger sub-cases (they are covered only by the missing-trigger failure).

Nothing persisted: afterwards `pg_trigger` has 0 `creator_poll_votes_guard`, `pg_proc` 0 `guard_creator_vote`, 0 creator_polls, 0 votes, and `has_column_privilege('authenticated','creator_viewer_links','viewer_token_hash','select')` is still true.

App: `npm test` 126 files, 1555 tests passed; `npm run typecheck` exit 0.

SQL for the Manager: apply with `supabase migration up` (file 20261123000017), then run `supabase/tests/creator_viewer_polls.sql` and `rls_coverage.sql`.
