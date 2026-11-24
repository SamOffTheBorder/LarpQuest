-- DRAFT (database-privacy-hardening, slice 11). Not applied. Independent of
-- the other slices except that slice 10 replaces story_members_select.
--
-- story_members_insert (20260812000001:93), story_members_update (:103) and
-- story_members_delete (replaced at 20260820000003:26) call the revoked
-- is_story_owner / is_story_role and have no role clause, so they fail with
-- 42501 for every session-client or browser write today. Nothing in the app
-- relies on them:
--   * story creation: create_story (security definer) inserts the owner row;
--   * joining: join_story_via_invite (security definer);
--   * removal: lib/engine/membership.ts removeMember uses the service role
--     (:202);
--   * leaving: the leave_story RPC (security definer, 20260824000008),
--     called from membership.ts:244;
--   * ownership transfer: transfer_story_ownership (security definer RPC,
--     lib/engine/ownership-transfer.ts).
-- Security definer functions and the service role bypass these policies.
--
-- Replacing them with explicit refusals makes the dead state honest, removes
-- the last revoked-helper calls on story_members, and stops a future re-grant
-- of the old helpers from silently re-opening browser writes to the roster.
-- Policy names are kept; table grants are unchanged.

drop policy if exists story_members_insert on story_members;
create policy story_members_insert on story_members
  for insert to authenticated
  with check (false);

drop policy if exists story_members_update on story_members;
create policy story_members_update on story_members
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists story_members_delete on story_members;
create policy story_members_delete on story_members
  for delete to authenticated
  using (false);
