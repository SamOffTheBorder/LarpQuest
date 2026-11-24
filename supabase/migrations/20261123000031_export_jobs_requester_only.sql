-- Export jobs and files are private to the requester and the story's owner/GMs.
--
-- 20260823000004 let every story member read every export_jobs row and download
-- every file in the story-exports bucket, so a player could fetch a GM's full
-- export. Insert stays as it was; update/delete still have no policy (the
-- export worker uses the service role).

-- Membership plus the requester/GM rule in one place. security definer so the
-- story_members read cannot recurse through that table's own policies;
-- search_path pinned.
create or replace function can_read_export_job(p_story_id uuid, p_requested_by uuid)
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
      and (
        story_members.role in ('owner', 'gm')
        or p_requested_by = (select auth.uid())
      )
  );
$$;

revoke all on function can_read_export_job(uuid, uuid) from public, anon, authenticated;
grant execute on function can_read_export_job(uuid, uuid) to authenticated, service_role;

drop policy if exists export_jobs_select on export_jobs;
create policy export_jobs_select on export_jobs
  for select to authenticated
  using (can_read_export_job(story_id, requested_by));

-- An object is readable only when an export_jobs row points at it and that row
-- is readable by the caller. The worker stores `<story_id>/<job_id>.<ext>` in
-- export_jobs.storage_path (engine/export.ts), the same string as the object name.
drop policy if exists story_exports_bucket_select on storage.objects;
create policy story_exports_bucket_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'story-exports'
    and exists (
      select 1
      from public.export_jobs j
      where j.storage_path = storage.objects.name
        and public.can_read_export_job(j.story_id, j.requested_by)
    )
  );
