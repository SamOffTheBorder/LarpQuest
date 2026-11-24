-- Manager only: run after migration 20261123000023, in a disposable transaction.
\set ON_ERROR_STOP on
begin;

do $$
declare
  owner_id uuid := gen_random_uuid(); player_id uuid := gen_random_uuid(); outsider_id uuid := gen_random_uuid();
  v_story_id uuid; created stories; before_rows jsonb; after_rows jsonb; result jsonb;
  db_role text; privilege_name text; denied boolean;
  invite_token text := gen_random_uuid()::text;
begin
  foreach db_role in array array['anon', 'authenticated'] loop
    foreach privilege_name in array array['INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] loop
      if has_table_privilege(db_role, 'public.story_members', privilege_name) then
        raise exception '% retains %', db_role, privilege_name;
      end if;
    end loop;
    if not has_table_privilege(db_role, 'public.story_members', 'SELECT') then
      raise exception '% lost SELECT', db_role;
    end if;
  end loop;
  foreach privilege_name in array array['INSERT','UPDATE','DELETE'] loop
    if not has_table_privilege('service_role', 'public.story_members', privilege_name) then
      raise exception 'service_role lost %', privilege_name;
    end if;
  end loop;

  insert into auth.users(id,email) select u, u::text || '@membership-grants.invalid'
    from unnest(array[owner_id,player_id,outsider_id]) u;
  set local role service_role;
  select * into created from create_story(owner_id, 'Membership grants', 'teen', '{}'::jsonb);
  reset role;
  v_story_id := created.id;
  if not exists(select 1 from story_members m where m.story_id = v_story_id and m.user_id = owner_id and m.role = 'owner') then
    raise exception 'create_story did not create owner';
  end if;
  insert into story_invites(story_id,token,role,created_by,expires_at)
    values(v_story_id,invite_token,'player',owner_id,now() + interval '1 day');
  perform set_config('request.jwt.claim.sub', player_id::text, true);
  set local role authenticated;
  perform join_story_via_invite(invite_token);
  reset role;
  if not exists(select 1 from story_members m where m.story_id = v_story_id and m.user_id = player_id and m.role = 'player') then
    raise exception 'invite did not create member';
  end if;

  set local role service_role;
  result := set_creator_member_plugins(v_story_id, player_id, '{"viewer_links":{"enabled":true}}');
  if result->>'outcome' is distinct from 'ok' then raise exception 'plugins RPC failed: %', result; end if;
  result := set_creator_member_approved(v_story_id, owner_id, player_id, '{"viewer_links":true}');
  if result->>'outcome' is distinct from 'ok' then raise exception 'approved RPC failed: %', result; end if;
  reset role;
  if not exists(select 1 from story_members m where m.story_id = v_story_id and m.user_id = player_id
    and m.creator_settings->'plugins' = '{"viewer_links":{"enabled":true}}'::jsonb
    and m.creator_settings->'approved' = '{"viewer_links":true}'::jsonb) then
    raise exception 'creator settings were not saved';
  end if;
  select jsonb_agg(to_jsonb(m) order by m.user_id) into before_rows from story_members m where m.story_id = v_story_id;

  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  foreach db_role in array array['authenticated','anon'] loop
    execute format('set local role %I', db_role);
    denied := false;
    begin insert into story_members(story_id,user_id,role) values(v_story_id,outsider_id,'player');
      exception when sqlstate '42501' then denied := true; end;
    if not denied then raise exception '% direct insert did not raise 42501', db_role; end if;
    denied := false;
    begin update story_members m set role = 'gm' where m.story_id = v_story_id and m.user_id = player_id;
      exception when sqlstate '42501' then denied := true; end;
    if not denied then raise exception '% direct role update did not raise 42501', db_role; end if;
    denied := false;
    begin update story_members m set creator_settings = '{"approved":{"viewer_links":false}}' where m.story_id = v_story_id and m.user_id = player_id;
      exception when sqlstate '42501' then denied := true; end;
    if not denied then raise exception '% direct creator update did not raise 42501', db_role; end if;
    denied := false;
    begin delete from story_members m where m.story_id = v_story_id and m.user_id = player_id;
      exception when sqlstate '42501' then denied := true; end;
    if not denied then raise exception '% direct delete did not raise 42501', db_role; end if;
    reset role;
    select jsonb_agg(to_jsonb(m) order by m.user_id) into after_rows from story_members m where m.story_id = v_story_id;
    if after_rows is distinct from before_rows then raise exception '% changed membership rows', db_role; end if;
  end loop;

  -- The SELECT policy also calls is_story_member; grant it so this simulation
  -- fails without the migration rather than passing on that unrelated denial.
  grant execute on function is_story_owner(uuid), is_story_member(uuid) to authenticated;
  set local role authenticated;
  denied := false;
  begin update story_members m set role = 'gm' where m.story_id = v_story_id and m.user_id = player_id;
    exception when sqlstate '42501' then denied := true; end;
  if not denied then raise exception 'future helper grant allowed direct update'; end if;
  reset role;
  select jsonb_agg(to_jsonb(m) order by m.user_id) into after_rows from story_members m where m.story_id = v_story_id;
  if after_rows is distinct from before_rows then raise exception 'future helper grant changed membership rows'; end if;

  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  set local role authenticated;
  perform transfer_story_ownership(v_story_id, player_id);
  reset role;
  if not exists(select 1 from story_members m where m.story_id = v_story_id and m.user_id = player_id and m.role = 'owner')
    or not exists(select 1 from story_members m where m.story_id = v_story_id and m.user_id = owner_id and m.role = 'gm')
    or not exists(select 1 from stories s where s.id = v_story_id and s.owner_id = player_id) then
    raise exception 'ownership transfer failed';
  end if;
  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  set local role authenticated;
  perform leave_story(v_story_id);
  reset role;
  if exists(select 1 from story_members m where m.story_id = v_story_id and m.user_id = owner_id) then
    raise exception 'leave_story did not remove caller';
  end if;
  raise notice 'story_members_write_grants: all checks passed';
end $$;
rollback;

