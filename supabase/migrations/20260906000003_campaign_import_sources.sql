-- Preserve original campaign material alongside the normalized StoryForge
-- records. An import must not reduce a campaign to only the fields that its
-- current parser understands: source documents remain reviewable verbatim,
-- and imported portraits retain their relation to the story/entity they came
-- from.

create table story_import_sources (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references stories(id) on delete cascade,
  source_path text not null check (length(trim(source_path)) > 0),
  content text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (story_id, source_path)
);

create index story_import_sources_story_idx on story_import_sources (story_id);

alter table story_import_sources enable row level security;

create policy story_import_sources_select on story_import_sources
  for select using (is_story_member(story_id));

create trigger story_import_sources_touch_updated_at
  before update on story_import_sources
  for each row execute function touch_updated_at();

create table story_import_assets (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references stories(id) on delete cascade,
  entity_id uuid references entities(id) on delete set null,
  source_path text not null check (length(trim(source_path)) > 0),
  storage_path text not null check (length(trim(storage_path)) > 0),
  content_type text not null check (length(trim(content_type)) > 0),
  byte_size bigint not null check (byte_size >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (story_id, source_path),
  unique (story_id, storage_path)
);

create index story_import_assets_story_idx on story_import_assets (story_id);
create index story_import_assets_entity_idx on story_import_assets (entity_id) where entity_id is not null;

alter table story_import_assets enable row level security;

create policy story_import_assets_select on story_import_assets
  for select using (is_story_member(story_id));

create trigger story_import_assets_touch_updated_at
  before update on story_import_assets
  for each row execute function touch_updated_at();

-- Imported assets are private. Their object paths begin with the story UUID,
-- allowing the same membership guard as chapter media without pretending that
-- a character portrait belongs to a particular chapter.
insert into storage.buckets (id, name, public)
values ('story-import-assets', 'story-import-assets', false)
on conflict (id) do nothing;

create policy story_import_assets_bucket_select on storage.objects
  for select using (
    bucket_id = 'story-import-assets'
    and is_story_member(((storage.foldername(name))[1])::uuid)
  );
