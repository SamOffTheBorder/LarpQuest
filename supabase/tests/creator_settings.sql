-- Manager only, after migration 000016. Creates nothing permanent: run inside a
-- transaction that is rolled back (this file also opens and rolls back its own).
\set ON_ERROR_STOP on
begin;

do $$
declare
  owner_id uuid := gen_random_uuid(); gm uuid := gen_random_uuid(); player uuid := gen_random_uuid();
  spectator uuid := gen_random_uuid(); outsider uuid := gen_random_uuid();
  story uuid := gen_random_uuid();
  fn regprocedure; r jsonb; before_row story_members; after_row story_members; cs jsonb;
  denied boolean; n integer;
  owner_b uuid := gen_random_uuid(); gm_b uuid := gen_random_uuid(); member_b uuid := gen_random_uuid();
  shared uuid := gen_random_uuid(); story_b uuid := gen_random_uuid(); cs_b jsonb; cs_a jsonb;
begin
  insert into auth.users(id,email) select u,u::text||'@creator.invalid'
    from unnest(array[owner_id,gm,player,spectator,outsider,owner_b,gm_b,member_b,shared]) u;
  insert into stories(id,owner_id,title,content_rating) values(story,owner_id,'Settings','teen');
  insert into story_members(story_id,user_id,role) values(story,owner_id,'owner'),(story,gm,'gm'),
    (story,player,'player'),(story,spectator,'spectator'),(story,shared,'player');
  insert into stories(id,owner_id,title,content_rating) values(story_b,owner_b,'Other','teen');
  insert into story_members(story_id,user_id,role) values(story_b,owner_b,'owner'),(story_b,gm_b,'gm'),
    (story_b,member_b,'player'),(story_b,shared,'player');

  -- grants and search_path
  foreach fn in array array['set_creator_member_plugins(uuid,uuid,jsonb)'::regprocedure,
    'set_creator_member_approved(uuid,uuid,uuid,jsonb)'::regprocedure] loop
    if not exists(select 1 from pg_proc where oid=fn and prosecdef and proconfig @> array['search_path=public, pg_temp']) then
      raise exception 'definer/search_path: %', fn; end if;
    if has_function_privilege('anon',fn,'EXECUTE') or has_function_privilege('authenticated',fn,'EXECUTE')
       or has_function_privilege('public',fn,'EXECUTE') then raise exception 'client execute: %', fn; end if;
    if not has_function_privilege('service_role',fn,'EXECUTE') then raise exception 'service_role cannot execute: %', fn; end if;
  end loop;

  -- member writes only plugins; role, user_id, story_id, approved untouched
  select * into before_row from story_members where story_id=story and user_id=player;
  r := set_creator_member_plugins(story, player, '{"viewer_links":{"enabled":true}}');
  select * into after_row from story_members where story_id=story and user_id=player;
  if r->>'outcome' is distinct from 'ok'
     or after_row.creator_settings->'plugins' is distinct from '{"viewer_links":{"enabled":true}}'::jsonb
     or (after_row.role, after_row.user_id, after_row.story_id) is distinct from (before_row.role, before_row.user_id, before_row.story_id)
     or after_row.creator_settings ? 'approved' then raise exception 'plugins write wrong: %', after_row; end if;

  -- owner approves the player: only approved changes; plugins survive
  r := set_creator_member_approved(story, owner_id, player, '{"viewer_links":true}');
  select * into after_row from story_members where story_id=story and user_id=player;
  if r->>'outcome' is distinct from 'ok'
     or after_row.creator_settings->'approved' is distinct from '{"viewer_links":true}'::jsonb
     or after_row.creator_settings->'plugins' is distinct from '{"viewer_links":{"enabled":true}}'::jsonb
     or (after_row.role, after_row.user_id, after_row.story_id) is distinct from (before_row.role, before_row.user_id, before_row.story_id)
     then raise exception 'approved write wrong: %', after_row; end if;

  -- a later preference save keeps the approval (both survive in either order)
  r := set_creator_member_plugins(story, player, '{"viewer_links":{"enabled":false},"viewer_polls":{"enabled":true}}');
  select creator_settings into cs from story_members where story_id=story and user_id=player;
  if cs->'approved' is distinct from '{"viewer_links":true}'::jsonb
     or cs->'plugins'->'viewer_polls' is distinct from '{"enabled":true}'::jsonb then
    raise exception 'interleaved writes lost data: %', cs; end if;
  -- and a later approval keeps the preferences
  r := set_creator_member_approved(story, gm, player, '{"viewer_links":true,"viewer_polls":true}');
  select creator_settings into cs from story_members where story_id=story and user_id=player;
  if r->>'outcome' is distinct from 'ok' or cs->'plugins'->'viewer_polls' is distinct from '{"enabled":true}'::jsonb
     or cs->'approved'->'viewer_polls' is distinct from 'true'::jsonb then raise exception 'gm approval lost data: %', cs; end if;

  -- owner or GM may approve themselves
  r := set_creator_member_approved(story, gm, gm, '{"viewer_links":true}');
  if r->>'outcome' is distinct from 'ok' then raise exception 'gm self approval refused'; end if;
  r := set_creator_member_approved(story, owner_id, owner_id, '{"viewer_links":true}');
  if r->>'outcome' is distinct from 'ok' then raise exception 'owner self approval refused'; end if;

  -- wrong actors refused, nothing written
  select creator_settings into cs from story_members where story_id=story and user_id=player;
  r := set_creator_member_approved(story, player, player, '{"viewer_polls":true}');
  if r->>'outcome' is distinct from 'refused_role' then raise exception 'player approval allowed: %', r; end if;
  r := set_creator_member_approved(story, spectator, player, '{"viewer_polls":true}');
  if r->>'outcome' is distinct from 'refused_role' then raise exception 'spectator approval allowed: %', r; end if;
  r := set_creator_member_approved(story, outsider, player, '{"viewer_polls":true}');
  if r->>'outcome' is distinct from 'not_member' then raise exception 'non-member approval allowed: %', r; end if;
  r := set_creator_member_plugins(story, outsider, '{"viewer_links":{"enabled":true}}');
  if r->>'outcome' is distinct from 'not_member' then raise exception 'non-member plugins write allowed: %', r; end if;
  -- an approval for someone who is not a member of the story is refused
  r := set_creator_member_approved(story, owner_id, outsider, '{"viewer_links":true}');
  if r->>'outcome' is distinct from 'not_member' then raise exception 'approval for non-member allowed: %', r; end if;
  if (select creator_settings from story_members where story_id=story and user_id=player) is distinct from cs then
    raise exception 'a refused write changed the row'; end if;
  select count(*) into n from story_members where user_id=outsider;
  if n <> 0 then raise exception 'a row was created for a non-member'; end if;

  -- cross-story: an actor from story A is a non-member of story B and changes nothing there
  select creator_settings into cs_b from story_members where story_id=story_b and user_id=member_b;
  r := set_creator_member_plugins(story_b, player, '{"viewer_links":{"enabled":true}}');
  if r->>'outcome' is distinct from 'not_member' then raise exception 'A member wrote plugins in B: %', r; end if;
  r := set_creator_member_approved(story_b, owner_id, member_b, '{"viewer_links":true}');
  if r->>'outcome' is distinct from 'not_member' then raise exception 'A owner approved in B: %', r; end if;
  r := set_creator_member_approved(story_b, gm, member_b, '{"viewer_links":true}');
  if r->>'outcome' is distinct from 'not_member' then raise exception 'A gm approved a B member: %', r; end if;
  r := set_creator_member_approved(story, gm, member_b, '{"viewer_links":true}');
  if r->>'outcome' is distinct from 'not_member' then raise exception 'A gm approved a B member via story A: %', r; end if;
  r := set_creator_member_approved(story_b, gm_b, player, '{"viewer_links":true}');
  if r->>'outcome' is distinct from 'not_member' then raise exception 'B gm approved an A member: %', r; end if;
  if (select creator_settings from story_members where story_id=story_b and user_id=member_b) is distinct from cs_b
     or exists(select 1 from story_members where story_id=story_b and user_id=player) then
    raise exception 'a cross-story call changed story B'; end if;

  -- a member of both stories is approved only in the story named
  r := set_creator_member_approved(story, owner_id, shared, '{"viewer_links":true}');
  select creator_settings into cs_a from story_members where story_id=story and user_id=shared;
  select creator_settings into cs_b from story_members where story_id=story_b and user_id=shared;
  if r->>'outcome' is distinct from 'ok' or cs_a->'approved' is distinct from '{"viewer_links":true}'::jsonb
     or cs_b ? 'approved' then raise exception 'shared member approval leaked: A=% B=%', cs_a, cs_b; end if;
  r := set_creator_member_plugins(story_b, shared, '{"viewer_polls":{"enabled":true}}');
  select creator_settings into cs_a from story_members where story_id=story and user_id=shared;
  select creator_settings into cs_b from story_members where story_id=story_b and user_id=shared;
  if r->>'outcome' is distinct from 'ok' or cs_a ? 'plugins' or cs_b->'plugins' is distinct from '{"viewer_polls":{"enabled":true}}'::jsonb then
    raise exception 'shared member plugins leaked: A=% B=%', cs_a, cs_b; end if;

  -- JSON null and SQL NULL are refused by both functions
  denied := false;
  begin perform set_creator_member_plugins(story, player, 'null'::jsonb); exception when invalid_parameter_value then denied := true; end;
  if not denied then raise exception 'json null plugins accepted'; end if;
  denied := false;
  begin perform set_creator_member_plugins(story, player, null); exception when invalid_parameter_value then denied := true; end;
  if not denied then raise exception 'sql null plugins accepted'; end if;
  denied := false;
  begin perform set_creator_member_approved(story, owner_id, player, 'null'::jsonb); exception when invalid_parameter_value then denied := true; end;
  if not denied then raise exception 'json null approved accepted'; end if;
  denied := false;
  begin perform set_creator_member_approved(story, owner_id, player, null); exception when invalid_parameter_value then denied := true; end;
  if not denied then raise exception 'sql null approved accepted'; end if;

  -- structure checks
  denied := false;
  begin perform set_creator_member_plugins(story, player, '[]'); exception when invalid_parameter_value then denied := true; end;
  if not denied then raise exception 'array plugins accepted'; end if;
  denied := false;
  begin perform set_creator_member_approved(story, owner_id, player, '"x"'); exception when invalid_parameter_value then denied := true; end;
  if not denied then raise exception 'scalar approved accepted'; end if;

  -- a direct signed-in update of creator_settings or role is refused
  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  set local role authenticated;
  denied := false;
  begin
    update story_members set creator_settings = '{"approved":{"viewer_links":true}}' where story_id = story and user_id = player;
    get diagnostics n = row_count; denied := n = 0;
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'direct creator_settings update allowed'; end if;
  denied := false;
  begin
    update story_members set role = 'owner' where story_id = story and user_id = player;
    get diagnostics n = row_count; denied := n = 0;
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'direct role update allowed'; end if;
  reset role;
  if (select role from story_members where story_id=story and user_id=player) <> 'player' then
    raise exception 'role changed'; end if;

  raise notice 'creator_settings: all checks passed';
end $$;

-- The two-session race (preference save while an approval save is waiting on the
-- same row) is by construction safe: both functions take a row lock on the member
-- row and write one key with jsonb_set. Manual check: in session A run
-- begin; select set_creator_member_plugins(<story>,<player>,'{}'); (leave open);
-- in session B run select set_creator_member_approved(<story>,<owner>,<player>,'{"viewer_links":true}');
-- it blocks; commit A; B completes; read creator_settings and see both keys. Clean up after.

rollback;
