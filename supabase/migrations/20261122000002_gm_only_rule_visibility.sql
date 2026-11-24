-- Private payloads cannot share a JSON row readable by players or public cloners.
create table universe_version_private (
  universe_id uuid not null,
  version integer not null,
  validation_rules jsonb not null default '[]'::jsonb check (jsonb_typeof(validation_rules) = 'array'),
  canon_documents jsonb not null default '{}'::jsonb check (jsonb_typeof(canon_documents) = 'object'),
  canon_bible_summary jsonb,
  canon_bible_rules_only jsonb,
  primary key (universe_id, version),
  -- Private rows follow their parent's lifecycle: deleting a universe, story,
  -- chapter or account must keep working exactly as before (Manager fix 2026-11-22).
  foreign key (universe_id, version) references universe_versions(universe_id, version) on delete cascade
);

-- The composite FK prevents a private flag being authorized under another story.
alter table chapters add constraint chapters_id_story_id_private_flags_key unique (id, story_id);
create table chapter_private_flags (
  chapter_id uuid primary key,
  story_id uuid not null references stories(id) on delete cascade,
  flags jsonb not null check (jsonb_typeof(flags) = 'array'),
  foreign key (chapter_id, story_id) references chapters(id, story_id) on delete cascade
);
create index chapter_private_flags_story_idx on chapter_private_flags(story_id);

-- Narrow policy helpers avoid recursively querying member/story RLS and do not
-- depend on the revoked client grants of is_story_member/is_story_owner.
create function can_read_private_story(target_story uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from story_members
    where story_id = target_story and user_id = (select auth.uid()) and role in ('owner', 'gm'));
$$;
create function can_read_private_universe(target_universe uuid, target_version integer) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from universes where id = target_universe and owner_id = (select auth.uid()))
    or exists (select 1 from stories s join story_members m on m.story_id = s.id
      where s.universe_id = target_universe and s.universe_version = target_version
        and m.user_id = (select auth.uid()) and m.role in ('owner', 'gm'));
$$;
revoke execute on function can_read_private_story(uuid) from public, anon;
revoke execute on function can_read_private_universe(uuid, integer) from public, anon;
grant execute on function can_read_private_story(uuid) to authenticated, service_role;
grant execute on function can_read_private_universe(uuid, integer) to authenticated, service_role;

alter table universe_version_private enable row level security;
alter table chapter_private_flags enable row level security;
create policy universe_version_private_select on universe_version_private for select to authenticated
  using (can_read_private_universe(universe_id, version));
create policy chapter_private_flags_select on chapter_private_flags for select to authenticated
  using (can_read_private_story(story_id));
revoke all on universe_version_private, chapter_private_flags from anon, authenticated;
grant select on universe_version_private, chapter_private_flags to authenticated;
grant all on universe_version_private, chapter_private_flags to service_role;
-- No browser insert/update/delete policies. Rows are immutable server output.

-- Both halves of a version commit together. Existing public-only RPCs and clone
-- behavior remain unchanged; clone never reads or returns the private table.
create function save_universe_version(
  p_owner_id uuid, p_universe_id uuid, p_version_data jsonb, p_private_data jsonb
) returns universe_versions
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare saved universe_versions;
begin
  if p_universe_id is null then
    select * into saved from create_universe_with_version(
      p_owner_id, p_version_data->>'name', p_version_data->'entity_schema',
      p_version_data->>'progression_model', p_version_data->'progression_config',
      p_version_data->'context_policy', nullif(p_version_data->'canon_bible_summary', 'null'::jsonb),
      nullif(p_version_data->'canon_bible_rules_only', 'null'::jsonb), p_version_data->'validation_rules');
  else
    select * into saved from publish_universe_version(
      p_universe_id, p_owner_id, p_version_data->'entity_schema',
      p_version_data->>'progression_model', p_version_data->'progression_config',
      p_version_data->'context_policy', nullif(p_version_data->'canon_bible_summary', 'null'::jsonb),
      nullif(p_version_data->'canon_bible_rules_only', 'null'::jsonb), p_version_data->'validation_rules');
  end if;
  insert into universe_version_private (universe_id, version, validation_rules, canon_documents, canon_bible_summary, canon_bible_rules_only)
  values (saved.universe_id, saved.version, coalesce(p_private_data->'validation_rules', '[]'::jsonb),
    coalesce(p_private_data->'canon_documents', '{}'::jsonb),
    nullif(p_private_data->'canon_bible_summary', 'null'::jsonb), nullif(p_private_data->'canon_bible_rules_only', 'null'::jsonb));
  return saved;
end;
$$;
revoke execute on function save_universe_version(uuid, uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function save_universe_version(uuid, uuid, jsonb, jsonb) to service_role;

-- Publication and private flag detail are one transaction. Extraction queues
-- remain the existing publish_chapter behavior; no extraction work runs here.
create function publish_chapter_with_private_flags(
  p_turn_id uuid, p_prose text, p_entity_ids uuid[], p_validation_report jsonb, p_private_flags jsonb
) returns chapters
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare published chapters;
begin
  select * into published from publish_chapter(p_turn_id, p_prose, p_entity_ids, p_validation_report);
  insert into chapter_private_flags (chapter_id, story_id, flags)
  values (published.id, published.story_id, p_private_flags);
  return published;
end;
$$;
revoke execute on function publish_chapter_with_private_flags(uuid, text, uuid[], jsonb, jsonb) from public, anon, authenticated;
grant execute on function publish_chapter_with_private_flags(uuid, text, uuid[], jsonb, jsonb) to service_role;
