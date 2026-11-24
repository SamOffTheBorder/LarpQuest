# Done note: membership write grants

**By:** Codex, Builder  **Date:** 2026-11-22  **Handoff:** handoffs/2026-11-22-builder-membership-write-grants.md

## Result
Done: the migration and SQL test are written; database execution and independent review remain pending.

## What was done
- Surveyed source, scripts and migrations. Root cause: default client table write grants leave non-executable policy helpers as the current barrier to unvalidated writes.
- Added `supabase/migrations/20261123000023_story_members_write_grants.sql` to revoke six write-related privileges from client roles while retaining SELECT and policies.
- Added `supabase/tests/story_members_write_grants.sql` covering privilege checks, rejected direct writes and unchanged rows, future helper grants, and legitimate create, join, creator settings, transfer and leave paths.

| Writer / entry point | Evidence and execution identity |
|---|---|
| Remove member, direct DELETE | `apps/web/src/lib/engine/membership.ts:202,215-216`: service-role client. |
| Story creation RPC | `apps/web/src/lib/engine/stories.ts:292-294`: service-role client; `supabase/migrations/20261122000004_private_universe_inheritance.sql:37-56`: `create_story`, SECURITY DEFINER, service_role granted, PUBLIC/anon/authenticated revoked. |
| Invite join RPC | `apps/web/src/lib/engine/invites.ts:225-227`: user-session client; `supabase/migrations/20260824000008_profiles_leave_and_invite_attribution.sql:57-107`: `join_story_via_invite`, SECURITY DEFINER, authenticated granted, PUBLIC/anon revoked. |
| Leave RPC | `apps/web/src/lib/engine/membership.ts:242-244`: user-session client; `supabase/migrations/20260824000008_profiles_leave_and_invite_attribution.sql:120-151`: `leave_story`, SECURITY DEFINER, authenticated granted, PUBLIC/anon revoked. |
| Transfer RPC | `apps/web/src/lib/engine/ownership-transfer.ts:25-27`: user-session client; `supabase/migrations/20260824000005_transfer_story_ownership.sql:18-61`: `transfer_story_ownership`, SECURITY DEFINER, authenticated granted, PUBLIC/anon revoked. |
| Creator plugins RPC | `apps/web/src/lib/creator/settings.ts:149-150`: service-role client; `supabase/migrations/20261123000016_creator_settings_functions.sql:11-37,78-80`: SECURITY DEFINER, service_role granted, PUBLIC/anon/authenticated revoked. |
| Creator approvals RPC | `apps/web/src/lib/creator/settings.ts:170-171`: service-role client; `supabase/migrations/20261123000016_creator_settings_functions.sql:39-81`: SECURITY DEFINER, service_role granted, PUBLIC/anon/authenticated revoked. |
| Import script | `apps/web/scripts/run-import.ts:32` calls `createStory`, whose membership writer is the service-role RPC above. `apps/web/src/lib/import/campaign-importer.ts:216` uses service role for its import operations; no direct membership writer found. No other membership writer found in scripts. |
| Cascades | `apps/web/src/lib/engine/stories.ts:384-385` deletes a story with service role, cascading its membership rows; user deletion also cascades through the membership foreign key (`supabase/migrations/20260812000001_stories_and_members.sql:25-29`). These are indirect FK effects, not direct membership writes. |

The Manager clarification confirms the six listed functions are owned by `postgres`; join, leave and transfer are callable by authenticated, and creation and both settings writers are not. The five-argument `create_story` was dropped in `20260824000002_fix_create_story_overload_and_marketplace_rls.sql:18`; earlier invite definitions were replaced by the definition above. No direct user-session table writer or authenticated-callable security-invoker writer was found. Out-of-band grants beyond the Manager's supplied facts remain unverified.

`supabase/tests/rls_coverage.sql` inventories RLS and policies, not grants, so it does not need a grant inventory update.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| Survey | Complete | Table above and Manager clarification in handoff. |
| `npm test -- --configLoader native --pool threads` | Pass | Test Files 142 passed (142); Tests 1858 passed (1858); exit 0. |
| `npm run typecheck` | Pass | `tsc --noEmit`; exit 0. |
| Database migration and SQL fixture | Skipped | No database commands permitted; SQL has not been executed. |
| Independent review | Pending | Must be performed by a different agent. |

## Failed or skipped
No database execution, advisors, build, or independent review was performed. The SQL fixture and migration remain unverified against the running database and have not been applied.

## Questions for the owner
- None for implementation. The owner decides whether to promote the migration to the hosted database after review.

## Review
**Reviewer:** Pending; a different agent must review the implementation.

## Next
Manager to arrange independent review, then run the migration and SQL fixture under the handoff's local workflow; return any failures for correction.
