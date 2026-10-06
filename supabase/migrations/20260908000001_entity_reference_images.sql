-- character-editor-presets-and-gm-rolls: entity_reference_images and its
-- Storage bucket.
--
-- Unlike chapter_images/chapter_videos (service-role-write-only, worker
-- generated), a reference image is uploaded directly by a story member, so
-- both the table and the storage bucket need member-facing insert policies,
-- not just select.
--
-- Upload/read use is_story_member(story_id) — matching the permission that
-- already governs entity field edits today (any story member, not just the
-- controlling player; see design.md D4's correction). Delete is the one
-- place this migration adds a real restriction: the uploader, or a member
-- holding role owner/gm, via is_story_role (see entity_control_rls.sql for
-- that helper's existing precedent).

create table entity_reference_images (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid not null references entities(id) on delete cascade,
  story_id uuid not null references stories(id) on delete cascade,
  storage_path text not null,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index entity_reference_images_entity_idx on entity_reference_images (entity_id);
create index entity_reference_images_story_idx on entity_reference_images (story_id);

alter table entity_reference_images enable row level security;

create policy entity_reference_images_select on entity_reference_images
  for select using (is_story_member(story_id));

create policy entity_reference_images_insert on entity_reference_images
  for insert with check (is_story_member(story_id));

create policy entity_reference_images_delete on entity_reference_images
  for delete using (
    is_story_member(story_id)
    and (uploaded_by = (select auth.uid()) or is_story_role(story_id, array['owner', 'gm']))
  );

-- Private bucket, path convention story_id/entity_id/<uuid>.<ext>, mirroring
-- chapter-images' policy shape but with member-facing insert/delete added.
insert into storage.buckets (id, name, public)
values ('entity-reference-images', 'entity-reference-images', false)
on conflict (id) do nothing;

create policy entity_reference_images_bucket_select on storage.objects
  for select using (
    bucket_id = 'entity-reference-images'
    and is_story_member(((storage.foldername(name))[1])::uuid)
  );

create policy entity_reference_images_bucket_insert on storage.objects
  for insert with check (
    bucket_id = 'entity-reference-images'
    and is_story_member(((storage.foldername(name))[1])::uuid)
  );

create policy entity_reference_images_bucket_delete on storage.objects
  for delete using (
    bucket_id = 'entity-reference-images'
    and is_story_member(((storage.foldername(name))[1])::uuid)
    and (
      owner = (select auth.uid())
      or is_story_role(((storage.foldername(name))[1])::uuid, array['owner', 'gm'])
    )
  );
