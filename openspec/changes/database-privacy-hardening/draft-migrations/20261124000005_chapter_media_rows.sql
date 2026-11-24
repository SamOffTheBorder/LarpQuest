-- DRAFT (database-privacy-hardening, slice 5). Not applied. Needs slice 1
-- (can_read_story).
--
-- chapter_images_select / chapter_videos_select (20260823000001:51, 54) let
-- every member read every row (queued, failed, rows of hidden chapters) with
-- prompt and error text, through a revoked helper. All readers and writers use
-- the service role (design.md finding 3), so nothing in the app changes.
--
-- Row rule (same as can_read_chapter_media_object in slice 1):
--   manager (owner/gm): every row of the story;
--   other member: only status = 'complete' rows of a chapter that is not
--   hidden, archived or rolled back.
-- Column rule: authenticated cannot select chapter_images.prompt,
-- chapter_images.error or chapter_videos.error (Q4).

create or replace function public.can_read_chapter_media(
  p_story_id uuid, p_chapter_id uuid, p_status text
) returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.can_read_private_story(p_story_id)
    or (
      p_status = 'complete'
      and public.can_read_story(p_story_id)
      and exists (
        select 1
        from chapters c
        where c.id = p_chapter_id
          and c.story_id = p_story_id
          and c.hidden_at is null
          and c.archived_at is null
          and c.rolled_back_at is null
      )
    );
$$;

revoke all on function public.can_read_chapter_media(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.can_read_chapter_media(uuid, uuid, text) to authenticated, service_role;

drop policy if exists chapter_images_select on chapter_images;
create policy chapter_images_select on chapter_images
  for select to authenticated
  using (public.can_read_chapter_media(story_id, chapter_id, status));

drop policy if exists chapter_videos_select on chapter_videos;
create policy chapter_videos_select on chapter_videos
  for select to authenticated
  using (public.can_read_chapter_media(story_id, chapter_id, status));

-- Column grants. Every current column except the excluded ones is granted,
-- read from information_schema so a column added by a later migration before
-- this one is not silently dropped. Re-runnable: the table-level revoke resets
-- column grants each time. A column added after this migration is NOT granted
-- to authenticated automatically; the migration that adds it decides.
-- Insert/update/delete grants are untouched (no write policy exists, so RLS
-- already refuses browser writes).
do $$
declare
  c record;
begin
  execute 'revoke select on public.chapter_images from anon, authenticated';
  for c in
    select column_name
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'chapter_images'
      and column_name <> all (array['prompt', 'error'])
    order by ordinal_position
  loop
    execute format('grant select (%I) on public.chapter_images to authenticated', c.column_name);
  end loop;

  execute 'revoke select on public.chapter_videos from anon, authenticated';
  for c in
    select column_name
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'chapter_videos'
      and column_name <> all (array['error'])
    order by ordinal_position
  loop
    execute format('grant select (%I) on public.chapter_videos to authenticated', c.column_name);
  end loop;
end
$$;

grant select on public.chapter_images, public.chapter_videos to service_role;
