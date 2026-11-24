-- A cleared pin must not erase lifetime first-pin provenance.
alter table stories add column universe_first_pinned_at timestamptz default null;
update stories set universe_first_pinned_at = now() where universe_id is not null;

create or replace function pin_first_universe_for_story(
  p_story_id uuid, p_owner_id uuid, p_universe_id uuid, p_version integer
) returns stories
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare pinned stories;
begin
  update stories s
  set universe_id = p_universe_id, universe_version = p_version,
    inherits_private_universe = true
  from universes u join universe_versions v on v.universe_id = u.id
  where s.id = p_story_id and s.universe_id is null
    and s.universe_first_pinned_at is null
    and s.owner_id = p_owner_id and u.owner_id = p_owner_id
    and u.id = p_universe_id and v.version = p_version
    and not exists (select 1 from chapters c where c.story_id = s.id)
  returning s.* into pinned;

  if not found then
    raise exception 'first_universe_pin_refused' using errcode = 'check_violation';
  end if;
  return pinned;
end;
$$;
revoke execute on function pin_first_universe_for_story(uuid,uuid,uuid,integer) from public, anon, authenticated;
grant execute on function pin_first_universe_for_story(uuid,uuid,uuid,integer) to service_role;

create or replace function protect_private_universe_inheritance() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  -- The timestamp is trigger-owned, even for privileged server writes. Preserve
  -- lifetime provenance across pin clearing, source changes and ownership changes.
  if TG_OP = 'INSERT' then
    if new.universe_first_pinned_at is not null then
      raise exception 'universe first-pin timestamp is trigger controlled' using errcode = 'insufficient_privilege';
    end if;
    if new.universe_id is not null then
      new.universe_first_pinned_at := now();
    end if;
  else
    if new.universe_first_pinned_at is distinct from old.universe_first_pinned_at then
      raise exception 'universe first-pin timestamp is immutable' using errcode = 'insufficient_privilege';
    end if;
    if old.universe_id is null and new.universe_id is not null
      and old.universe_first_pinned_at is null then
      new.universe_first_pinned_at := now();
    end if;
  end if;

  if TG_OP = 'UPDATE' then
    if new.universe_id is distinct from old.universe_id then
      -- The first-pin definer's SQL role may retain its guarded creation stamp.
      -- All other source changes, including ordinary service updates, burn it.
      if old.universe_id is null and new.universe_id is not null
        and old.universe_first_pinned_at is null
        and new.inherits_private_universe and current_user = (
          select pg_get_userbyid(proowner) from pg_proc
          where oid = 'public.pin_first_universe_for_story(uuid,uuid,uuid,integer)'::regprocedure
        ) then
        return new;
      end if;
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
