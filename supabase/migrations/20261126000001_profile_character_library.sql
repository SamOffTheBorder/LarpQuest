-- profile-character-library, slice 2 (design D6). Personal, owner-only
-- character library. Not story-gated: access is by user_id alone.
--
-- Caps (50 characters per user, 8 images per character) are enforced here by
-- check triggers and again in the server action for a friendly message.

create table profile_characters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profile_characters_user_idx on profile_characters (user_id, name);

create table profile_character_images (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references profile_characters (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  storage_path text not null check (length(trim(storage_path)) > 0),
  created_at timestamptz not null default now(),
  unique (storage_path)
);

create index profile_character_images_character_idx on profile_character_images (character_id);
create index profile_character_images_user_idx on profile_character_images (user_id);

create trigger profile_characters_touch_updated_at
  before update on profile_characters
  for each row execute function touch_updated_at();

-- Caps. Triggers run as the invoker; the count reads the owner's own rows.
create function enforce_profile_character_cap()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if (select count(*) from profile_characters where user_id = new.user_id) >= 50 then
    raise exception 'profile character limit reached (50)' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger profile_characters_cap
  before insert on profile_characters
  for each row execute function enforce_profile_character_cap();

create function enforce_profile_character_image_cap()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if (select count(*) from profile_character_images where character_id = new.character_id) >= 8 then
    raise exception 'profile character image limit reached (8)' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger profile_character_images_cap
  before insert on profile_character_images
  for each row execute function enforce_profile_character_image_cap();

alter table profile_characters enable row level security;
alter table profile_character_images enable row level security;

create policy profile_characters_select on profile_characters
  for select to authenticated using (user_id = (select auth.uid()));
create policy profile_characters_insert on profile_characters
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy profile_characters_update on profile_characters
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy profile_characters_delete on profile_characters
  for delete to authenticated using (user_id = (select auth.uid()));

-- Image rows: owner-only, and the path must be <user_id>/<character_id>/... for
-- a character the caller owns, so a row can never point at another user's file.
create policy profile_character_images_select on profile_character_images
  for select to authenticated using (user_id = (select auth.uid()));
create policy profile_character_images_insert on profile_character_images
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and split_part(storage_path, '/', 1) = user_id::text
    and split_part(storage_path, '/', 2) = character_id::text
    and exists (
      select 1 from profile_characters c
      where c.id = character_id and c.user_id = (select auth.uid())
    )
  );
create policy profile_character_images_update on profile_character_images
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and split_part(storage_path, '/', 1) = user_id::text
    and split_part(storage_path, '/', 2) = character_id::text
    and exists (
      select 1 from profile_characters c
      where c.id = character_id and c.user_id = (select auth.uid())
    )
  );
create policy profile_character_images_delete on profile_character_images
  for delete to authenticated using (user_id = (select auth.uid()));

-- Private bucket, path <user_id>/<character_id>/<uuid>.<ext>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-character-images', 'profile-character-images', false,
  5242880, array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do nothing;

create policy profile_character_images_bucket_select on storage.objects
  for select to authenticated using (
    bucket_id = 'profile-character-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy profile_character_images_bucket_insert on storage.objects
  for insert to authenticated with check (
    bucket_id = 'profile-character-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy profile_character_images_bucket_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'profile-character-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'profile-character-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy profile_character_images_bucket_delete on storage.objects
  for delete to authenticated using (
    bucket_id = 'profile-character-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
