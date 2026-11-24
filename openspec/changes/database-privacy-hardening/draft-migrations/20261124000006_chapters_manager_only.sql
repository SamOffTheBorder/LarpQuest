-- DRAFT (database-privacy-hardening, slice 6). Not applied. Needs slice 1
-- (can_read_story is not used here, but the slice order keeps helpers first)
-- and slice 3 (search.ts and every other session-client chapters read moved
-- to the service role or a security definer RPC). Applying this before slice 3
-- makes those reads return zero rows instead of failing with 42501.
--
-- 20260812000004:34-44 let any member read every chapter row, including
-- hidden, archived and rolled-back chapters and prose that still carries GM-note
-- paragraphs, and let members write chapters. The policies had no role clause
-- (so they applied to public) and called the revoked is_story_member /
-- is_story_role, so today they fail with 42501 rather than leak. Players read
-- chapters through server code that applies the visibility rules
-- (design.md section 3); only managers may read the raw rows.

drop policy if exists chapters_select on chapters;
create policy chapters_select on chapters
  for select to authenticated
  using (public.can_read_private_story(story_id));

drop policy if exists chapters_insert on chapters;
create policy chapters_insert on chapters
  for insert to authenticated
  with check (false);

drop policy if exists chapters_update on chapters;
create policy chapters_update on chapters
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists chapters_delete on chapters;
create policy chapters_delete on chapters
  for delete to authenticated
  using (false);

-- Belt and braces: the publish path, rollback, hide/archive and extraction all
-- write with the service role, so authenticated needs no write privilege.
revoke insert, update, delete, truncate on public.chapters from anon, authenticated;
revoke select on public.chapters from anon;
grant select on public.chapters to authenticated;
grant all on public.chapters to service_role;
