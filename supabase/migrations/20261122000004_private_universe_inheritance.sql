-- Creation provenance and current ownership must both authorize private reads.
alter table stories add column inherits_private_universe boolean not null default false;

-- Acceptable only because GM-only content has not shipped. No other rows change.
update stories s set inherits_private_universe = true
from universes u where u.id = s.universe_id and u.owner_id = s.owner_id;

-- Table-level client UPDATE grants make a column REVOKE insufficient. An invoker
-- trigger observes the actual SQL role, including the create_story definer role.
create function protect_private_universe_inheritance() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if TG_OP = 'UPDATE' then
    if new.universe_id is distinct from old.universe_id then
      new.inherits_private_universe := false;
      return new;
    end if;
    if new.inherits_private_universe is not distinct from old.inherits_private_universe then
      return new;
    end if;
  elsif not new.inherits_private_universe then
    return new;
  end if;
  if current_user <> 'service_role' and current_user <> (
    select pg_get_userbyid(proowner) from pg_proc
    where oid = 'public.create_story(uuid,text,text,jsonb,jsonb,uuid,integer)'::regprocedure
  ) then
    raise exception 'private universe inheritance is server controlled' using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;
revoke execute on function protect_private_universe_inheritance() from public, anon, authenticated;
create trigger stories_protect_private_universe_inheritance
before insert or update on stories for each row execute function protect_private_universe_inheritance();

create or replace function create_story(
  p_owner_id uuid, p_title text, p_content_rating text, p_model_config jsonb,
  p_turn_config jsonb default '{}'::jsonb, p_universe_id uuid default null,
  p_universe_version int default null
) returns stories
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare created stories;
begin
  insert into stories (owner_id, title, content_rating, model_config, turn_config,
    universe_id, universe_version, inherits_private_universe)
  values (p_owner_id, p_title, p_content_rating, p_model_config, p_turn_config,
    p_universe_id, p_universe_version,
    exists (select 1 from universes where id = p_universe_id and owner_id = p_owner_id))
  returning * into created;
  insert into story_members (story_id, user_id, role) values (created.id, p_owner_id, 'owner');
  return created;
end;
$$;
revoke execute on function create_story(uuid,text,text,jsonb,jsonb,uuid,integer) from public, anon, authenticated;
grant execute on function create_story(uuid,text,text,jsonb,jsonb,uuid,integer) to service_role;

create or replace function can_read_private_universe(target_universe uuid, target_version integer) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from universes where id = target_universe and owner_id = (select auth.uid()))
    or exists (select 1 from stories s
      join universes u on u.id = s.universe_id and u.owner_id = s.owner_id
      join story_members m on m.story_id = s.id
      where s.inherits_private_universe
        and s.universe_id = target_universe and s.universe_version = target_version
        and m.user_id = (select auth.uid()) and m.role in ('owner', 'gm'));
$$;
revoke execute on function can_read_private_universe(uuid,integer) from public, anon;
grant execute on function can_read_private_universe(uuid,integer) to authenticated, service_role;

-- Expected pin arguments prevent stale engine context from mixing versions.
-- Authorization and payload retrieval share one statement and MVCC snapshot.
create function load_private_universe_for_story(p_story_id uuid, p_universe_id uuid, p_version integer)
returns setof universe_version_private
language sql stable security definer set search_path = public, pg_temp as $$
  select v.* from stories s
  join universes u on u.id = s.universe_id and u.owner_id = s.owner_id
  join universe_version_private v on v.universe_id = s.universe_id and v.version = s.universe_version
  where s.id = p_story_id and s.inherits_private_universe
    and s.universe_id = p_universe_id and s.universe_version = p_version;
$$;
revoke execute on function load_private_universe_for_story(uuid,uuid,integer) from public, anon, authenticated;
grant execute on function load_private_universe_for_story(uuid,uuid,integer) to service_role;

create function load_private_universe_for_owner(p_owner_id uuid, p_universe_id uuid, p_version integer)
returns setof universe_version_private
language sql stable security definer set search_path = public, pg_temp as $$
  select v.* from universes u
  join universe_version_private v on v.universe_id = u.id
  where u.id = p_universe_id and u.owner_id = p_owner_id and v.version = p_version;
$$;
revoke execute on function load_private_universe_for_owner(uuid,uuid,integer) from public, anon, authenticated;
grant execute on function load_private_universe_for_owner(uuid,uuid,integer) to service_role;

-- Rules must authorize THIS story, not a different entitled story of the viewer.
create function load_private_universe_for_viewer(p_story_id uuid, p_universe_id uuid, p_version integer)
returns setof universe_version_private
language sql stable security definer set search_path = public, pg_temp as $$
  select v.* from stories s
  join universes u on u.id = s.universe_id and u.owner_id = s.owner_id
  join universe_version_private v on v.universe_id = s.universe_id and v.version = s.universe_version
  where s.id = p_story_id and s.inherits_private_universe
    and s.universe_id = p_universe_id and s.universe_version = p_version
    and exists (select 1 from story_members m where m.story_id = s.id
      and m.user_id = (select auth.uid()) and m.role in ('owner', 'gm'));
$$;
revoke execute on function load_private_universe_for_viewer(uuid,uuid,integer) from public, anon, authenticated;
grant execute on function load_private_universe_for_viewer(uuid,uuid,integer) to authenticated, service_role;
