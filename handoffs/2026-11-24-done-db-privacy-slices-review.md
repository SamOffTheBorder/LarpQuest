# Done: review of DB privacy slices 4, 5, 10, 11 (draft migrations)

Reviewer: Claude (not the author). Read-only review. No database, supabase or docker commands were run; no SQL or code edited.

## Files reviewed

Drafts in `openspec/changes/database-privacy-hardening/draft-migrations/`:
- `20261124000004_usage_log_select.sql`
- `20261124000005_chapter_media_rows.sql`
- `20261124000010_remaining_policy_replacements.sql`
- `20261124000011_story_members_dead_policies.sql`
- `20261124000001_policy_helpers_and_storage.sql` (applied slice 1, read for helper style only)

Tests in `draft-migrations/tests/`: `usage_log_own_rows.sql`, `chapter_media_visibility.sql`, `policy_inventory_no_revoked_helpers.sql`.

Other: `openspec/changes/database-privacy-hardening/tasks.md`; migrations `20261123000023_story_members_write_grants.sql`, `20261122000002_gm_only_rule_visibility.sql`, `20260812000006_api_keys_and_usage.sql`, `20260823000001_chapter_media.sql`, `20261123000031_export_jobs_requester_only.sql` and earlier migrations holding the old policy definitions; `apps/web/src` call sites listed in the app-impact table.

Not reviewed: slices 2, 6, 7 (search function), 8, 9 (manager-only store), and any dice slice other than the dice policies inside slice 10.

## Verdicts

| Draft | Verdict |
|---|---|
| A: slice 4 (usage_log) | APPROVE TO APPLY LOCALLY |
| B: slice 10 + slice 11 | APPROVE TO APPLY LOCALLY (with owner-decision items below and one unverified item) |
| C: slice 5 (chapter media) | APPROVE TO APPLY LOCALLY |

## Findings

1. (A, fix-now: none.) Slice 4 adds `usage_log_select_own` (`user_id = (select auth.uid())`, authenticated) and narrows `usage_log_select` to `story_id is not null and can_read_private_story(story_id)`. Neither calls a revoked helper. Access is same or narrower. `tasks.md` task 4.3 (hand-check the spending page) is moot for the session client because the page reads `usage_log` with the service role since slice 3 (`app/settings/spending/page.tsx:21`).
2. (C, owner-decision, low) Slice 5 revokes table-wide select on `chapter_images` and `chapter_videos` from anon/authenticated and re-grants per column, leaving out `prompt` and `error` (images) and `error` (videos). Any future session-client `select *` on these tables will fail with a permission error. Safe today: every current reader uses the service role. Worth a one-line comment in the migration or a note in docs.
3. (B, owner-decision) Slice 10 narrows several tables to manager-only (owner/gm via `can_read_private_story`): the queue tables, `world_advisor_requests`, `canon_exceptions`, and the import tables. This is intentional per the plan, no app path uses the session client on them, but it is a visible access narrowing the owner should confirm.
4. (B, fix-now, test only) `tests/policy_inventory_no_revoked_helpers.sql` lists expected policy names from slices 6, 8 and 9. It cannot pass fully until those slices are written and applied. `tasks.md` already says it passes fully only after slice 11, but that is not accurate if 6, 8 and 9 follow later. Run it last, after every SQL slice, and treat expected-name failures for slices 6, 8 and 9 as pending, not as regressions.
5. (B, fix-now, test only) Inventory test checks 2 and 3 (public-role policies; non-`story_members` policies mentioning `story_members`) may flag pre-existing policies outside slice 10. I did not verify this. Run once and triage output rather than assume a failure means a bad draft.
6. (B, informational) Slice 11 is cosmetic. `20261123000023_story_members_write_grants.sql` already revokes insert/update/delete from anon and authenticated, so signed-in users cannot write the table regardless of policy. The `false` policies add defence in depth and let the inventory test see no live write policy. Zero app impact.
7. (B, verified) Every policy found by a grep of old `create policy` bodies that called `is_story_member`, `is_story_owner` or `is_story_role` is either replaced in slice 10 or already replaced earlier. The only two not in the drafts are `export_jobs_select` and storage `story_exports_bucket_select`, both replaced by applied migration `20261123000031`. No draft policy calls a revoked helper or subqueries `story_members` outside `story_members` itself.
8. (B, unverified) I did not fully diff every old dice policy and old `story_reports_insert`/`story_reports_update` bodies against the drafts for "same meaning", and I did not check table grants for dice and the other slice 10 tables. Recommend the author confirm these in the post-apply tests (a member and a non-member read of each dice table, a report insert via its existing path).
9. Helpers: slice 5's `can_read_chapter_media(uuid,uuid,text)` is security definer, `search_path public, pg_temp`, reads `auth.uid()` itself, returns boolean about the caller only, revoked from public, granted to authenticated and service_role. Matches slice 1 style. Slice 10 adds no helper and uses the granted `can_read_story` and `can_read_private_story`.
10. Hygiene: slices 4, 5, 10, 11 use drop-if-exists plus create (idempotent), no data rewrite, no dropped table or column, no edit to an applied migration, only brief catalog locks. I confirmed the single-transaction shape by reading; I did not run them.
11. Tests: `usage_log_own_rows.sql` and `chapter_media_visibility.sql` act as authenticated without calling revoked helpers, use synthetic fixtures, roll back, and by my reading fail on the old policies and pass on the new ones. Not run. Fixture column compatibility with the local schema is by reading only.

## App-impact table

Session-client access to in-scope tables: none found. All reads and writes below are service role or security-definer RPC.

| Table / flow | File:line | Client | Effect |
|---|---|---|---|
| usage_log | `app/settings/spending/page.tsx:21`, `lib/ai/usage.ts`, `lib/engine/usage-summary.ts`, `lib/engine/account-export.ts` | service role | unchanged |
| chapter_images | `chapter-images-data.ts`, `illustration-actions.ts`, `chapter-illustration.ts`, `share-links.ts:194-195` | service role | unchanged |
| chapter_videos | `chapter-video.ts`, `inngest/functions/generate-chapter-video.ts` | service role | unchanged |
| story_members reads | `membership.ts:29,53,93,135,202`, `stories.ts:140` | service role | unchanged |
| story_members writes | `membership.ts:242` (`leave_story` RPC), `invites.ts:225` (`join_story_via_invite` RPC), `ownership-transfer.ts:27` (RPC), `create_story` RPC in `stories.ts` | security-definer RPC | unchanged |
| invites, share_links, reports, import tables | `invites.ts` table reads | service role | unchanged |
| user_preferences | `spending/page.tsx:20`, appearance and turn-prefs | session client | not touched by these slices, unchanged |
| research_jobs | `jobs-status-bar.tsx` | session client (realtime) | not touched by these slices; the only table in the realtime publication |
| submissions | `lib/realtime/presence.ts:123` (`postgres_changes` subscription) | session client | `submissions` is not in the realtime publication, so unchanged; slice 10 replacement policy does not change this |
| universes, universe_versions, creator_polls | `marketplace.ts`, `universes.ts`, `creator-panel-data.ts` | session client | not in these slices |
| search | `search.ts` RPC `search_story`; chapters via service role | RPC / service role | slice 7, not reviewed |

Confirmed: no join, invite, accept-invite, leave-story, ownership-transfer or role-change flow writes `story_members` through the session client. The owner's recorded condition for removing signed-in users' leftover rights is met.

## Apply order and tests after each

All four drafts are independent of each other and of unwritten app code (no dual-write or reader switch needed). They need only slice 1 (applied) and the pre-existing `can_read_private_story`.

1. Slice 4. Run `tests/usage_log_own_rows.sql`. Hand-check: spending page loads.
2. Slice 5. Run `tests/chapter_media_visibility.sql`. Hand-check: a chapter with an illustration and a video renders for a member and the owner's page.
3. Slice 10. Run `supabase/tests/rls_coverage.sql` and `supabase db advisors --linked`. Hand-check: story page, turns, submissions, dice roll display, settings, invites page, export.
4. Slice 11. Same as slice 10, plus a join via invite link and a leave-story.
5. After every SQL slice is applied (including 6, 8, 9): `tests/policy_inventory_no_revoked_helpers.sql` and `export_jobs_requester_only.sql`. Triage findings 4 and 5 first.

## Open questions for the owner

- Confirm the manager-only narrowing in finding 3.
- Confirm that the column-grant restriction on chapter media (finding 2) is acceptable.
