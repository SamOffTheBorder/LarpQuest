-- Atomic, service-only writers for story_members.creator_settings.
-- The member writes only the `plugins` key, the story's owner or a GM writes
-- only the `approved` key. Each function locks the member row, checks the
-- actor's current membership and role itself (is_story_member and
-- is_story_owner are not executable by authenticated, so story_members is
-- read directly) and replaces only its own key with jsonb_set, so a preference
-- save and an approval save at the same moment cannot overwrite each other.
-- role, user_id and story_id are never touched. The functions check structure
-- only; plugin semantics are validated by the application's registry schemas.

create function set_creator_member_plugins(p_story_id uuid, p_actor_id uuid, p_plugins jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  member_row story_members;
begin
  if p_plugins is null or jsonb_typeof(p_plugins) is distinct from 'object' then
    raise exception 'plugins must be a json object' using errcode = '22023';
  end if;

  select * into member_row from story_members
    where story_id = p_story_id and user_id = p_actor_id
    for no key update;
  if not found then
    return jsonb_build_object('outcome', 'not_member');
  end if;

  update story_members
    set creator_settings = jsonb_set(creator_settings, '{plugins}', p_plugins, true)
    where story_id = p_story_id and user_id = p_actor_id;

  return jsonb_build_object('outcome', 'ok');
end;
$$;

create function set_creator_member_approved(p_story_id uuid, p_actor_id uuid, p_member_id uuid, p_approved jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  actor_role text;
  member_row story_members;
begin
  if p_approved is null or jsonb_typeof(p_approved) is distinct from 'object' then
    raise exception 'approved must be a json object' using errcode = '22023';
  end if;

  select role into actor_role from story_members
    where story_id = p_story_id and user_id = p_actor_id
    for key share;
  if not found then
    return jsonb_build_object('outcome', 'not_member');
  end if;
  if actor_role not in ('owner', 'gm') then
    return jsonb_build_object('outcome', 'refused_role');
  end if;

  select * into member_row from story_members
    where story_id = p_story_id and user_id = p_member_id
    for no key update;
  if not found then
    return jsonb_build_object('outcome', 'not_member');
  end if;

  update story_members
    set creator_settings = jsonb_set(creator_settings, '{approved}', p_approved, true)
    where story_id = p_story_id and user_id = p_member_id;

  return jsonb_build_object('outcome', 'ok');
end;
$$;

revoke all on function set_creator_member_plugins(uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function set_creator_member_approved(uuid, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function set_creator_member_plugins(uuid, uuid, jsonb) to service_role;
grant execute on function set_creator_member_approved(uuid, uuid, uuid, jsonb) to service_role;
