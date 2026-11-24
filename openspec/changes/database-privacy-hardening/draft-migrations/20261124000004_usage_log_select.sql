-- DRAFT (database-privacy-hardening, slice 4). Not applied. Needs slice 1
-- only for consistency; can_read_private_story already exists (20261122000002).
--
-- Bug (live): the spending page (app/settings/spending/page.tsx:14-18) reads
-- usage_log with the session client filtered by user_id, but
-- usage_log_select (20260812000006:64) was
--   story_id is not null and is_story_member(story_id)
-- Root cause: the policy was keyed on story membership rather than on the
-- row's own user, and it called a revoked helper, so the read failed with
-- 42501 and the page showed 0. Even with a working helper it would have hidden
-- the user's rows with no story and rows from stories they had left.
--
-- After this migration:
--   * usage_log_select_own: a user reads their own rows, story or not.
--   * usage_log_select: a story's owner/GM reads that story's rows (cost
--     oversight). Players no longer read other players' rows.
-- usage_log has no browser write policy; writes are service role.

drop policy if exists usage_log_select_own on usage_log;
create policy usage_log_select_own on usage_log
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists usage_log_select on usage_log;
create policy usage_log_select on usage_log
  for select to authenticated
  using (story_id is not null and public.can_read_private_story(story_id));
