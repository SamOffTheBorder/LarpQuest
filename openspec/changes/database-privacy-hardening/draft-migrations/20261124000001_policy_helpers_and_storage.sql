-- DRAFT (database-privacy-hardening, slice 1). Not applied. The Manager copies
-- this into supabase/migrations/ under the next free timestamp once approved.
--
-- Granted policy helpers, and every storage.objects policy that called a
-- revoked helper (is_story_member / is_story_role).
--
-- Why storage first: Postgres checks EXECUTE on every function in the
-- permissive policy set when it initialises the policy expressions, so one
-- revoked-helper call in any bucket's select policy makes every
-- storage.objects read fail with 42501, whatever bucket_id the query filters
-- on. This is what breaks supabase/tests/export_jobs_requester_only.sql.
--
-- Additive and re-runnable: create or replace, drop policy if exists then
-- create policy. Policy names are kept. Never re-grant the old helpers.

-- ---------------------------------------------------------------------------
-- Helpers (20261123000031 style)
-- ---------------------------------------------------------------------------

-- Any member of the story (owner, gm, player, spectator). security definer so
-- the story_members read does not go through story_members' own RLS.
create or replace function public.can_read_story(p_story_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from story_members
    where story_members.story_id = p_story_id
      and story_members.user_id = (select auth.uid())
  );
$$;

revoke all on function public.can_read_story(uuid) from public, anon, authenticated;
grant execute on function public.can_read_story(uuid) to authenticated, service_role;

-- First path folder of a storage object name as a uuid, or null when it is
-- not a uuid. The old policies cast storage.foldername(name)[1] to uuid
-- directly, which raises 22P02 on any non-uuid folder and fails the whole
-- read. Pure function: no table access, so no security definer is needed.
create or replace function public.storage_object_story_id(p_name text)
returns uuid
language sql
immutable
parallel safe
set search_path = pg_catalog, pg_temp
as $$
  select case
    when split_part(coalesce(p_name, ''), '/', 1)
         ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then split_part(p_name, '/', 1)::uuid
    else null
  end;
$$;

revoke all on function public.storage_object_story_id(text) from public, anon, authenticated;
grant execute on function public.storage_object_story_id(text) to authenticated, service_role;

-- Chapter media object visibility. The worker uploads the object and then
-- records the same string in chapter_images.storage_path /
-- chapter_videos.storage_path (lib/engine/chapter-illustration.ts:228-236,
-- inngest/functions/generate-chapter-video.ts:147-158), so the object name is
-- matched to its row exactly.
--   * A story manager (owner/gm) can read the object.
--   * Any other member can read it only when the row is complete and its
--     chapter is not hidden, archived or rolled back.
--   * An object with no matching row is readable by no one through the
--     session client (the service role bypasses RLS).
-- The bucket name selects the table through a fixed mapping, not a branch on
-- genre, universe or media type.
create or replace function public.can_read_chapter_media_object(p_bucket text, p_name text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with media as (
    select i.story_id, i.chapter_id, i.status
    from chapter_images i
    where p_bucket = 'chapter-images' and i.storage_path = p_name
    union all
    select v.story_id, v.chapter_id, v.status
    from chapter_videos v
    where p_bucket = 'chapter-videos' and v.storage_path = p_name
  )
  select exists (
    select 1
    from media m
    join chapters c on c.id = m.chapter_id and c.story_id = m.story_id
    where public.can_read_private_story(m.story_id)
       or (
         public.can_read_story(m.story_id)
         and m.status = 'complete'
         and c.hidden_at is null
         and c.archived_at is null
         and c.rolled_back_at is null
       )
  );
$$;

revoke all on function public.can_read_chapter_media_object(text, text) from public, anon, authenticated;
grant execute on function public.can_read_chapter_media_object(text, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Storage policies (all now `to authenticated`; they previously had no role
-- clause and so applied to public).
-- ---------------------------------------------------------------------------

-- 20260823000001:77
drop policy if exists chapter_images_bucket_select on storage.objects;
create policy chapter_images_bucket_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'chapter-images'
    and public.can_read_chapter_media_object(bucket_id, name)
  );

-- 20260823000001:83
drop policy if exists chapter_videos_bucket_select on storage.objects;
create policy chapter_videos_bucket_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'chapter-videos'
    and public.can_read_chapter_media_object(bucket_id, name)
  );

-- 20260906000003:61. Import assets are GM authoring material (Q8).
drop policy if exists story_import_assets_bucket_select on storage.objects;
create policy story_import_assets_bucket_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'story-import-assets'
    and public.can_read_private_story(public.storage_object_story_id(name))
  );

-- 20260908000001:48. Reference images are shown to every member.
drop policy if exists entity_reference_images_bucket_select on storage.objects;
create policy entity_reference_images_bucket_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'entity-reference-images'
    and public.can_read_story(public.storage_object_story_id(name))
  );

-- 20260908000001:54 and :60. The app uploads and deletes reference images with
-- the service role (lib/engine/entity-images.ts:82, 90, 157), so browser
-- writes are refused. The service role bypasses RLS and is unaffected.
drop policy if exists entity_reference_images_bucket_insert on storage.objects;
create policy entity_reference_images_bucket_insert on storage.objects
  for insert to authenticated
  with check (false);

drop policy if exists entity_reference_images_bucket_delete on storage.objects;
create policy entity_reference_images_bucket_delete on storage.objects
  for delete to authenticated
  using (false);

-- story_exports_bucket_select was already replaced in 20261123000031.
