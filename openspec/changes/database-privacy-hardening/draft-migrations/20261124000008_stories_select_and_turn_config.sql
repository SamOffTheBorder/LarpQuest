-- DRAFT (database-privacy-hardening, slice 8). Not applied. Needs slice 1
-- (can_read_story) and slice 3.3 (spend-actions.ts updates spend_cap_usd with
-- the service role after a server-side ownership check).
--
-- 20260812000001:74-86: stories_select (is_story_member), stories_update and
-- stories_delete (is_story_owner) call revoked helpers and have no role clause.
-- With a working helper, stories_select would expose turn_config, which holds
-- the arc plan and arc plan draft (GM material), to every member.
--
-- After this migration:
--   * stories_select: any member, through can_read_story;
--   * stories_update: the owner only (owner/GM test plus owner_id), which keeps
--     today's owner-only meaning;
--   * stories_delete: refused (the app deletes through the service role,
--     lib/engine/stories.ts:392);
--   * stories_insert (20260812000001:79) is unchanged;
--   * authenticated loses select on turn_config only.
--
-- Checked: every database function that reads turn_config (create_story
-- variants, dice commit functions in 20261123000020/21/24) is security
-- definer, so the column revoke does not affect them.

drop policy if exists stories_select on stories;
create policy stories_select on stories
  for select to authenticated
  using (public.can_read_story(id));

drop policy if exists stories_update on stories;
create policy stories_update on stories
  for update to authenticated
  using (public.can_read_private_story(id) and owner_id = (select auth.uid()))
  with check (public.can_read_private_story(id) and owner_id = (select auth.uid()));

drop policy if exists stories_delete on stories;
create policy stories_delete on stories
  for delete to authenticated
  using (false);

-- Column grant: every current column except turn_config, read from
-- information_schema. Re-runnable: the table-level revoke clears earlier column
-- grants first. A column added after this migration is not granted to
-- authenticated automatically; the migration that adds it decides.
-- Only SELECT is narrowed here. UPDATE stays table-level because the update
-- policy is owner-only and the dice trigger (20261123000020:39-55) guards the
-- resolution columns; narrowing UPDATE is out of scope.
-- Note for the Builder: any session-client `select('*')` or `insert ... returning
-- *` on stories fails with 42501 after this. tasks.md 8.3 greps for it.
do $$
declare
  c record;
begin
  execute 'revoke select on public.stories from anon, authenticated';
  for c in
    select column_name
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'stories'
      and column_name <> all (array['turn_config'])
    order by ordinal_position
  loop
    execute format('grant select (%I) on public.stories to authenticated', c.column_name);
  end loop;
end
$$;

grant select on public.stories to service_role;
