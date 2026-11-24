# Done note: membership write grants review

**By:** Codex, Reviewer lane (independent of the Builder)  **Date:** 2026-11-22  **Handoff:** handoffs/2026-11-22-reviewer-membership-write-grants.md

## Result

Done: independent source and SQL review completed; no fix-now findings in the scoped migration or test.

**Verdict: APPROVE.** This approves the reviewed artifacts, not hosted application of the migration.

## What was done

- [x] Independently searched `supabase/migrations`, `apps/web/src`, and `apps/web/scripts` for membership references and writers, followed client construction and latest function definitions, and reviewed the new migration and SQL fixture.
- [x] Ran the two requested web checks once; failures are recorded below.
- [x] Answered the six review questions below.
- Created only this review note. No source, migration, test, database, or deployment was changed by this review. The narrower handoff's write-only-this-note scope takes precedence over generic status-claim and done-log updates; neither shared file was edited.

## Review

**Reviewer:** Codex, Reviewer lane; the Builder authored the SQL.

No ranked fix-now defects found. Root cause addressed by the migration: Supabase's existing client table grants leave revoked policy-helper EXECUTE privileges as an incidental barrier to direct membership changes. Restoring helper execution could otherwise expose validated service-only fields to direct owner writes.

### 1. Independent writer survey

| Path | Verified execution identity and evidence |
|---|---|
| Direct member removal | `apps/web/src/lib/engine/membership.ts:202,215-216`: `createServiceRoleClient()`, then direct DELETE. No direct session-client INSERT, UPDATE, UPSERT, or DELETE found. |
| Creation | `apps/web/src/lib/engine/stories.ts:292-294`: service client calls `create_story`. Latest definition: `supabase/migrations/20261122000004_private_universe_inheritance.sql:37-56`, SECURITY DEFINER, service_role EXECUTE; PUBLIC/anon/authenticated revoked. |
| Invite joining | `apps/web/src/lib/engine/invites.ts:225-227`: session client. Latest `join_story_via_invite`: `supabase/migrations/20260824000008_profiles_leave_and_invite_attribution.sql:57-107`, SECURITY DEFINER, authenticated EXECUTE, PUBLIC/anon revoked. |
| Leaving | `apps/web/src/lib/engine/membership.ts:242-244`: session client. `leave_story`: same migration, lines 120-151, SECURITY DEFINER, authenticated EXECUTE, PUBLIC/anon revoked. |
| Ownership transfer | `apps/web/src/lib/engine/ownership-transfer.ts:25-27`: session client. `supabase/migrations/20260824000005_transfer_story_ownership.sql:18-61`, SECURITY DEFINER, authenticated EXECUTE, PUBLIC/anon revoked. |
| Plugin preferences | `apps/web/src/lib/creator/settings.ts:149-150`; `supabase/migrations/20261123000016_creator_settings_functions.sql:11-37,78-80`: service client, SECURITY DEFINER, service_role EXECUTE only among the listed API roles. |
| Creator approvals | `apps/web/src/lib/creator/settings.ts:170-171`; same migration, lines 39-81: service client, SECURITY DEFINER, same execution restriction. |
| Import | `apps/web/scripts/run-import.ts:32` delegates membership creation to `createStory`; importer at `apps/web/src/lib/import/campaign-importer.ts:216` uses the service client. No additional script writer found. |

`apps/web/src/lib/supabase/server.ts` confirms the service client has empty cookie accessors and uses the service key; the session client uses request cookies. The six definer owners being postgres is supplied Manager database evidence, not something independently proved by these CREATE statements. The five-argument creation overload was dropped by `20260824000002_fix_create_story_overload_and_marketplace_rls.sql:18`; earlier creation and join definitions are superseded.

No security-invoker membership writer, trigger-side membership writer, or view referencing membership was found in the migration search. Other membership references are reads, policies, schema changes, or the writers above. No incoming FK referencing `story_members` was found. Existing outgoing FKs cause membership DELETE on story/account deletion and UPDATE of `joined_via_invite` on invite deletion; referential actions do not require the invoking API role's membership DML grants. The builder survey omitted explicitly listing that invite SET NULL effect, but it creates no grant dependency or blocker.

Storage policies read membership through definer helpers; the revoke retains SELECT and does not alter those helpers. Checked Realtime subscriptions target submissions and research jobs, not membership writes. No configured auth hook or repository Realtime/storage path requiring membership write privileges was found. Hosted-only hooks or objects cannot be excluded from repository evidence.

### 2. REFERENCES, TRIGGER, and TRUNCATE

Revoking REFERENCES prevents the two API roles from creating new referencing constraints; it does not invalidate existing constraints or stop referential actions. Revoking TRIGGER prevents them creating new triggers on this table; it does not disable existing triggers. TRUNCATE is a separate table operation and no app path uses it. None of these revokes affects a later migration run as postgres: its rights are untouched. No triggers or constraints are dropped or changed.

### 3. Policies and privileged paths

Write policies remain present but cannot authorize direct DML without the corresponding table privileges. Service_role's existing grants and BYPASSRLS behavior are unchanged. The postgres-owned SECURITY DEFINER functions execute their bodies with the owner's rights, independently of the caller's revoked table rights. Policies on other tables that read membership retain the same SELECT rights and helper execution behavior. Direct session reads already encounter the revoked helper execution barrier; this migration neither repairs nor worsens that existing behavior.

### 4. SQL test assessment

- `supabase/tests/story_members_write_grants.sql:12-26` checks effective privileges for both client roles, retained SELECT, and service_role INSERT/UPDATE/DELETE. A future authenticated INSERT grant fails at lines 14-15 with `authenticated retains INSERT`, before helper denials could mask it.
- Lines 60-82 really switch SQL roles in a SECURITY INVOKER DO block. Both roles attempt INSERT, role UPDATE, creator_settings UPDATE, and DELETE. Each catches only SQLSTATE 42501 and raises if it is absent; a successful zero-row write also fails the assertion. Each exception block rolls back its failed statement; lines 80-81 additionally compare the complete membership rows for the fixture story after each role's four attempts.
- Lines 84-94 grant both `is_story_owner` and `is_story_member` EXECUTE. Both are needed: the owner UPDATE policy and membership SELECT policy must be evaluable. The JWT still identifies the fixture owner. With the revoke, ordinary relation permission checking refuses the UPDATE before policy evaluation. Counterfactually, with the original UPDATE grant and these helpers executable, both policies admit the target player and line 91 raises `future helper grant allowed direct update`. The unmodified whole test without the migration stops earlier at `anon retains INSERT`; the Manager's reported baseline run therefore proves the privilege sentinel, not independent execution of this simulation counterfactual. The latter conclusion is from SQL inspection.
- Creation and both creator settings functions run as service_role (lines 30-56); join, transfer, and leave run as authenticated with the correct subject (lines 39-44,96-110), matching app clients. Assertions check owner/member creation, both saved settings keys, both transferred roles plus stories.owner_id, and removal of the leaving former owner.
- BEGIN at line 3 and ROLLBACK at line 114 encompass fixture rows and temporary helper grants. On an uncaught error, the transaction is aborted and cannot commit these changes; ON_ERROR_STOP stops the script. No external or nontransactional effects are present in this fixture. Database execution was not performed by this Reviewer.

### 5. Idempotence and change scope

`supabase/migrations/20261123000023_story_members_write_grants.sql:3` is the sole executable statement: the six requested privileges revoked from exactly anon and authenticated. Repeating it changes nothing further. SELECT, policies, functions, postgres and service_role are untouched. The header explains the reason, repeatability, retained policies, and names the builder handoff.

Both SQL artifacts are untracked in a heavily modified shared working tree. Their contents match the builder's two-file description, but without a before/after baseline this Reviewer cannot independently attribute every other repository change to a particular concurrent job. No claim that the whole repository is otherwise unchanged is made.

### 6. Hosted applicability

Nothing in the reviewed SQL is local-only. Default privileges apply when objects are created; they do not continuously re-grant privileges on an existing table after an explicit revoke. A normal additive table alteration does not itself replace the ACL. Applying the migration through db push should execute this REVOKE; it is not a continuing enforcement mechanism against subsequent GRANTs, table recreation, or external automation.

Hosted grants, inherited/PUBLIC/column grants, function ownership, hooks, dashboard automation, migration history, and actual CLI behavior/version were not inspected. No repository evidence establishes a dashboard process that automatically re-grants on every table change; equally, this review cannot promise that future dashboard actions or migrations will preserve the ACL. Run the supplied test against the intended migrated target to detect effective table-grant drift and path breakage. No network verification was attempted, per handoff.

## Checks

| Check | Result | Output or evidence |
|---|---|---|
| Independent survey and SQL review | Pass by inspection | Evidence and limitations above. No unsupported session/invoker writer found. |
| `npm test -- --configLoader native --pool threads` from apps/web | FAIL, exit 1 | `Test Files 3 failed | 140 passed (143)`; `Tests 3 failed | 1858 passed (1861)`; duration 3.98s. See exact failure excerpts below. |
| `npm run typecheck` from apps/web | PASS, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics. |
| Local SQL baseline and migrated fixture | Not run by Reviewer | Manager handoff reports baseline `anon retains INSERT`; migration plus fixture in a rolled-back transaction: `story_members_write_grants: all checks passed`, exit 0; authenticated INSERT and 4 real rows retained afterwards. This is supplied evidence, not a Reviewer rerun. |
| Database commands, advisors, build, dev server, hosted inspection, model/network calls | Skipped by scope | No such commands issued. |

## Failed or skipped

The requested full suite failed in the concurrent areas explicitly named by the handoff. No fixes or reruns were attempted:

```text
FAIL src/lib/ai/roles.test.ts:372:57
refuses experimental models in hand-built writer, bookkeeper and author configs
AssertionError: expected [Function] to throw an error
Expected: null
Received: undefined

FAIL src/lib/engine/dice.test.ts:181:43
rejects malformed read ids before querying
Expected code: "invalid"
Received code: "not_found"

FAIL src/lib/engine/dice.test.ts:191:25
uses a constant four queries for five rolls
AssertionError: expected [ Array(17) ] to deeply equal
[ 'story_members', 'dice_rolls', 'dice_roll_events', 'dice_roll_overrides' ]

FAIL src/app/stories/[storyId]/entities/actions.test.ts (suite collected 0 tests)
Error: Invalid client environment configuration:
  NEXT_PUBLIC_SITE_URL: Invalid input: expected string, received undefined
  NEXT_PUBLIC_SUPABASE_URL: Invalid input: expected string, received undefined
  NEXT_PUBLIC_SUPABASE_ANON_KEY: Invalid input: expected string, received undefined
See apps/web/.env.example.
at src/lib/env.ts:115:11, src/lib/env.ts:127:26,
src/lib/supabase/server.ts:6:1, src/lib/engine/universes.ts:16:1
```

Two exploratory reads used nonexistent guessed paths (`apps/web/src/lib/supabase/service.ts` and `supabase/migrations/20260820000002_harden_function_permissions.sql`); PowerShell reported `Cannot find path ... because it does not exist.` Resolved by reading the actual server client module and `20260813000001_harden_helper_functions.sql` / `20260820000004_harden_invite_functions.sql`. An rg positional wildcard also returned `The filename, directory name, or volume label syntax is incorrect. (os error 123)`; corrected with directory searches. These did not leave evidence gaps.

Graphify skill was read; `graphify-out/graph.json` does not exist. Creating a graph would exceed the read-only review scope, so no graph was generated. No prohibited environment file was read or printed.

## Questions for the owner

- No new implementation question. Existing owner decision remains whether and when to apply to the hosted database; review approval does not clear that promotion decision (owner-decision, migration line 3).

## Next

Manager can close this review with APPROVE, route the unrelated suite failures to their active builders, and retain hosted application as the owner's decision. No Builder correction handoff is needed for these two SQL artifacts.
