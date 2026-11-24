-- Dice roll system, phase B part 2b: universe versions carry the dice settings.
-- universe_versions.resolution_model / resolution_config exist since 20261123000020.
-- This migration lets the universe create, publish-version, fork (clone) and
-- private-wrapper functions accept and copy them. No begin/commit here.
--
-- Valid model names and config rules live in the TypeScript registry, never in
-- SQL (CLAUDE.md constraint 1). SQL checks shape and size only, the same shape
-- as the table constraint universe_versions_resolution_shape; a null argument
-- means "not set" and becomes 'none' / '{}'.
--
-- Starting points (latest definitions found):
--   create_universe_with_version, publish_universe_version: 20260821000003
--   save_universe_version: 20261122000002
--   clone_universe: 20260823000002
-- Every existing check, default, search_path and grant is preserved. The new
-- parameters go last with defaults, so every positional or named caller keeps
-- working. The old 9-argument signatures are dropped so no overload stays
-- callable.

drop function if exists create_universe_with_version(uuid, text, jsonb, text, jsonb, jsonb, jsonb, jsonb, jsonb);
drop function if exists publish_universe_version(uuid, uuid, jsonb, text, jsonb, jsonb, jsonb, jsonb, jsonb);

create function create_universe_with_version(
  p_owner_id uuid,
  p_name text,
  p_entity_schema jsonb,
  p_progression_model text,
  p_progression_config jsonb default '{}'::jsonb,
  p_context_policy jsonb default '{
    "recent_chapters": 3,
    "retrieved_chapters": 5,
    "retrieval_bias": "precedent",
    "canon_compression": "full",
    "token_budget": 24000
  }'::jsonb,
  p_canon_bible_summary jsonb default null,
  p_canon_bible_rules_only jsonb default null,
  p_validation_rules jsonb default '[]'::jsonb,
  p_resolution_model text default 'none',
  p_resolution_config jsonb default '{}'::jsonb
)
returns universe_versions
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  new_universe universes;
  new_version universe_versions;
  v_model text := coalesce(p_resolution_model, 'none');
  v_config jsonb := coalesce(p_resolution_config, '{}'::jsonb);
begin
  if v_model !~ '^[a-z][a-z0-9_]{0,63}$' or jsonb_typeof(v_config) <> 'object'
     or octet_length(v_config::text) > 16384 then
    raise exception 'Invalid dice settings' using errcode = 'DR422';
  end if;

  insert into universes (owner_id, name)
  values (p_owner_id, p_name)
  returning * into new_universe;

  insert into universe_versions (
    universe_id, version, entity_schema, progression_model, progression_config,
    context_policy, canon_bible_summary, canon_bible_rules_only, validation_rules,
    resolution_model, resolution_config
  )
  values (
    new_universe.id, 1, p_entity_schema, p_progression_model, p_progression_config,
    p_context_policy, p_canon_bible_summary, p_canon_bible_rules_only, p_validation_rules,
    v_model, v_config
  )
  returning * into new_version;

  return new_version;
end;
$$;

revoke execute on function create_universe_with_version(uuid, text, jsonb, text, jsonb, jsonb, jsonb, jsonb, jsonb, text, jsonb)
  from public, anon, authenticated;
grant execute on function create_universe_with_version(uuid, text, jsonb, text, jsonb, jsonb, jsonb, jsonb, jsonb, text, jsonb)
  to service_role;

create function publish_universe_version(
  p_universe_id uuid,
  p_owner_id uuid,
  p_entity_schema jsonb,
  p_progression_model text,
  p_progression_config jsonb default '{}'::jsonb,
  p_context_policy jsonb default '{
    "recent_chapters": 3,
    "retrieved_chapters": 5,
    "retrieval_bias": "precedent",
    "canon_compression": "full",
    "token_budget": 24000
  }'::jsonb,
  p_canon_bible_summary jsonb default null,
  p_canon_bible_rules_only jsonb default null,
  p_validation_rules jsonb default '[]'::jsonb,
  p_resolution_model text default 'none',
  p_resolution_config jsonb default '{}'::jsonb
)
returns universe_versions
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  next_version int;
  created universe_versions;
  v_model text := coalesce(p_resolution_model, 'none');
  v_config jsonb := coalesce(p_resolution_config, '{}'::jsonb);
begin
  perform pg_advisory_xact_lock(hashtextextended(p_universe_id::text, 1));

  if not exists (
    select 1 from universes
    where id = p_universe_id and owner_id = p_owner_id
  ) then
    raise exception 'universe % not owned by %', p_universe_id, p_owner_id
      using errcode = 'insufficient_privilege';
  end if;

  if v_model !~ '^[a-z][a-z0-9_]{0,63}$' or jsonb_typeof(v_config) <> 'object'
     or octet_length(v_config::text) > 16384 then
    raise exception 'Invalid dice settings' using errcode = 'DR422';
  end if;

  select coalesce(max(version), 0) + 1
  into next_version
  from universe_versions
  where universe_id = p_universe_id;

  insert into universe_versions (
    universe_id, version, entity_schema, progression_model, progression_config,
    context_policy, canon_bible_summary, canon_bible_rules_only, validation_rules,
    resolution_model, resolution_config
  )
  values (
    p_universe_id, next_version, p_entity_schema, p_progression_model, p_progression_config,
    p_context_policy, p_canon_bible_summary, p_canon_bible_rules_only, p_validation_rules,
    v_model, v_config
  )
  returning * into created;

  return created;
end;
$$;

revoke execute on function publish_universe_version(uuid, uuid, jsonb, text, jsonb, jsonb, jsonb, jsonb, jsonb, text, jsonb)
  from public, anon, authenticated;
grant execute on function publish_universe_version(uuid, uuid, jsonb, text, jsonb, jsonb, jsonb, jsonb, jsonb, text, jsonb)
  to service_role;

-- Private-canon wrapper: same body as 20261122000002, plus the two settings read
-- from the version data (absent means none). Signature unchanged, so the
-- create or replace keeps the service-role-only grants; they are repeated below.
create or replace function save_universe_version(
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
      nullif(p_version_data->'canon_bible_rules_only', 'null'::jsonb), p_version_data->'validation_rules',
      p_version_data->>'resolution_model', p_version_data->'resolution_config');
  else
    select * into saved from publish_universe_version(
      p_universe_id, p_owner_id, p_version_data->'entity_schema',
      p_version_data->>'progression_model', p_version_data->'progression_config',
      p_version_data->'context_policy', nullif(p_version_data->'canon_bible_summary', 'null'::jsonb),
      nullif(p_version_data->'canon_bible_rules_only', 'null'::jsonb), p_version_data->'validation_rules',
      p_version_data->>'resolution_model', p_version_data->'resolution_config');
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

-- Fork: same body as 20260823000002, plus the source version's dice settings.
-- Signature unchanged. Still copies only universe_versions, never the private row.
create or replace function clone_universe(p_universe_id uuid, p_owner_id uuid)
returns universe_versions
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  source_universe universes;
  source_version universe_versions;
  new_version universe_versions;
begin
  select * into source_universe from universes where id = p_universe_id;

  if source_universe is null then
    raise exception 'universe % does not exist', p_universe_id;
  end if;

  if not (source_universe.is_public or source_universe.owner_id = p_owner_id) then
    raise exception 'universe % is not public and is not owned by %', p_universe_id, p_owner_id;
  end if;

  select * into source_version
  from universe_versions
  where universe_id = p_universe_id
  order by version desc
  limit 1;

  if source_version is null then
    raise exception 'universe % has no published version to clone', p_universe_id;
  end if;

  select * into new_version
  from create_universe_with_version(
    p_owner_id,
    source_universe.name,
    source_version.entity_schema,
    source_version.progression_model,
    source_version.progression_config,
    source_version.context_policy,
    source_version.canon_bible_summary,
    source_version.canon_bible_rules_only,
    source_version.validation_rules,
    source_version.resolution_model,
    source_version.resolution_config
  );

  update universes
  set forked_from = p_universe_id
  where id = new_version.universe_id;

  return new_version;
end;
$$;

revoke execute on function clone_universe(uuid, uuid) from public, anon;
grant execute on function clone_universe(uuid, uuid) to authenticated;
