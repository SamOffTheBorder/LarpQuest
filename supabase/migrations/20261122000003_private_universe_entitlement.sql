-- A caller-created story pin cannot mint private source entitlement.
create or replace function can_read_private_universe(target_universe uuid, target_version integer) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from universes where id = target_universe and owner_id = (select auth.uid()))
    or exists (select 1 from stories s
      join universes u on u.id = s.universe_id and s.owner_id = u.owner_id
      join story_members m on m.story_id = s.id
      where s.universe_id = target_universe and s.universe_version = target_version
        and m.user_id = (select auth.uid()) and m.role in ('owner', 'gm'));
$$;
revoke execute on function can_read_private_universe(uuid, integer) from public, anon;
grant execute on function can_read_private_universe(uuid, integer) to authenticated, service_role;
