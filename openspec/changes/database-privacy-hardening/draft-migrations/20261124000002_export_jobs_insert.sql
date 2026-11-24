-- DRAFT (database-privacy-hardening, slice 2). Not applied.
--
-- 20260823000004:28 export_jobs_insert called the revoked is_story_member, so
-- every session-client insert failed with 42501 and the policy was a trap if
-- the helper were ever re-granted. Exports are created by a server action with
-- the service role (lib/engine/export.ts), which bypasses RLS.
--
-- Q5 alternative, if the owner wants browser-initiated exports:
--   with check (public.can_read_story(story_id) and requested_by = (select auth.uid()))
-- (that would also need an insert grant check on export_jobs for authenticated).

drop policy if exists export_jobs_insert on export_jobs;
create policy export_jobs_insert on export_jobs
  for insert to authenticated
  with check (false);
