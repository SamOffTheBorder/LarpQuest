-- Manager only, after migration 20261123000020. Every fixture and real delete rolls back.
-- Run: (echo "begin;"; cat migration; cat this file; echo "rollback;") | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres -q
\set ON_ERROR_STOP on
begin;

-- Helpers (temporary, gone at rollback). expect() runs a statement in a
-- subtransaction and demands a specific SQLSTATE; raw() calls record_dice_roll
-- with consistent values unless the caller overrides one of them.
create function pg_temp.expect(code text, stmt text, label text) returns void language plpgsql as $f$
declare ok boolean := false;
begin
  begin
    execute stmt; ok := true;
  exception when others then
    if sqlstate = code then return; end if;
    raise exception 'EXPECTED % GOT % (%) FOR: %', code, sqlstate, sqlerrm, label;
  end;
  if ok then raise exception 'EXPECTED % BUT IT SUCCEEDED: %', code, label; end if;
end $f$;

-- Like expect(), and the message must also contain a fragment: tells a function-level
-- refusal from a table constraint or a catch-all handler that happens to share a SQLSTATE.
create function pg_temp.expect_msg(code text, frag text, stmt text, label text) returns void language plpgsql as $f$
declare ok boolean := false;
begin
  begin
    execute stmt; ok := true;
  exception when others then
    if sqlstate = code and sqlerrm like '%' || frag || '%' then return; end if;
    raise exception 'EXPECTED % (%) GOT % (%) FOR: %', code, frag, sqlstate, sqlerrm, label;
  end;
  if ok then raise exception 'EXPECTED % BUT IT SUCCEEDED: %', code, label; end if;
end $f$;

-- A free-roll call with every optional field individually settable (raw() derives the check
-- fields from the key, so it cannot build a "free roll carrying a grade" on its own).
create function pg_temp.fr(p_actor uuid, p_turn uuid, p_key text, p_objective text default null,
  p_difficulty text default null, p_target integer default null, p_outcome text default null,
  p_success integer default null, p_binding boolean default false, p_hidden boolean default false,
  p_mods jsonb default '[]', p_modtotal integer default 0, p_model text default null,
  p_config jsonb default null, p_sub uuid default null, p_check text default null)
  returns dice_rolls language sql as $f$
  select record_dice_roll((select story_id from turns where id = p_turn), p_actor, p_turn, p_key,
    md5(p_key) || md5(p_key || 'x'), 1, 20, 0, array[5], 5, p_modtotal, 5 + p_modtotal, p_mods, null, p_sub,
    p_check, p_objective, p_difficulty, p_target, p_outcome, p_success, p_binding, p_hidden, p_model, p_config)
$f$;

create function pg_temp.ri(p_base dice_rolls, p_ov jsonb, p_constraint text, p_label text) returns void
language plpgsql as $f$
declare c text;
begin
  begin
    insert into dice_rolls select * from jsonb_populate_record(null::dice_rolls,
      to_jsonb(p_base) || jsonb_build_object('id', gen_random_uuid(), 'request_key', 'ri-' || gen_random_uuid()::text) || p_ov);
  exception when check_violation then
    get stacked diagnostics c = constraint_name;
    if c is distinct from p_constraint then raise exception 'RAW INSERT % hit % instead of %', p_label, c, p_constraint; end if;
    return;
  end;
  raise exception 'RAW INSERT SUCCEEDED: %', p_label;
end $f$;

create function pg_temp.raw(p_actor uuid, p_turn uuid, p_key text, p_faces integer[],
  p_sides integer default 20, p_const integer default 0, p_entity uuid default null, p_sub uuid default null,
  p_check text default null, p_binding boolean default false, p_hidden boolean default false,
  p_hash text default null, p_story uuid default null, p_count integer default null, p_sum integer default null,
  p_modtotal integer default 0, p_total integer default null, p_modifiers jsonb default '[]',
  p_outcome text default 'success') returns dice_rolls language sql as $f$
  select record_dice_roll(
    coalesce(p_story, (select story_id from turns where id = p_turn)), p_actor, p_turn, p_key,
    coalesce(p_hash, md5(p_key || p_faces::text || coalesce(p_entity::text,'')) || md5(p_key || 'x' || p_faces::text)),
    coalesce(p_count, cardinality(p_faces)), p_sides, p_const, p_faces,
    coalesce(p_sum, (select sum(f)::integer from unnest(p_faces) f)), p_modtotal,
    coalesce(p_total, (select sum(f)::integer from unnest(p_faces) f) + p_const + p_modtotal),
    p_modifiers, p_entity, p_sub, p_check, null,
    case when p_check is null then null else 'normal' end, case when p_check is null then null else 10 end,
    case when p_check is null then null else p_outcome end, null, p_binding, p_hidden, null, null)
$f$;

create table pg_temp.ctx(k text primary key, v uuid);

-- The moderation guard forbids moving a frozen turn back to open; this test only needs
-- to set turn statuses freely, so the trigger is off inside this rolled-back transaction.
alter table turns disable trigger turns_moderation_protection;

do $$
declare
  owner_id uuid:=gen_random_uuid(); gm uuid:=gen_random_uuid(); player uuid:=gen_random_uuid();
  player2 uuid:=gen_random_uuid(); spectator uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid();
  gm2 uuid:=gen_random_uuid(); u3 uuid:=gen_random_uuid(); u4 uuid:=gen_random_uuid();
  story3 uuid:=gen_random_uuid(); story4 uuid:=gen_random_uuid(); e3 uuid:=gen_random_uuid();
  subc uuid; tb turns; t3 turns; t4 turns; subb uuid; sub3 uuid; ch4 uuid; n_ev integer; race_ok boolean; r_sr dice_rolls; o_sr dice_roll_overrides;
  story uuid:=gen_random_uuid(); story2 uuid:=gen_random_uuid(); fstory uuid:=gen_random_uuid();
  ent_p uuid:=gen_random_uuid(); ent_p2 uuid:=gen_random_uuid(); ent_free uuid:=gen_random_uuid(); fent uuid:=gen_random_uuid();
  ent2 uuid:=gen_random_uuid();
  t1 turns; t2 turns; ft turns; sub1 uuid; sub2 uuid; fsub uuid; uni uuid:=gen_random_uuid();
  r record; roll dice_rolls; again dice_rolls; r_free dice_rolls; r_gmfree dice_rolls; r_hidden dice_rolls;
  r_all dice_rolls; r_vis dice_rolls; r_sub2 dice_rolls; r_t2 dice_rolls; r_foreign dice_rolls; r_hidden_replay dice_rolls;
  o1 dice_roll_overrides; o2 dice_roll_overrides; o_t2 dice_roll_overrides;
  fn regprocedure; tbl text; role_name text; n integer; n2 integer; st text; denied boolean; msg text;
  who uuid; cols text[]; i integer; ev dice_roll_events; s stories; before_total integer;
begin
  insert into auth.users(id,email) select u,u::text||'@dice.invalid'
    from unnest(array[owner_id,gm,gm2,u3,u4,player,player2,spectator,outsider]) u;
  insert into stories(id,owner_id,title,content_rating) values(story,owner_id,'Dice','teen'),
    (story2,owner_id,'Dice two','teen'),(fstory,outsider,'Foreign','teen');
  insert into story_members(story_id,user_id,role) values(story,owner_id,'owner'),(story,gm,'gm'),
    (story,player,'player'),(story,player2,'player'),(story,spectator,'spectator'),(story,gm2,'gm'),
    (story2,owner_id,'owner'),(fstory,outsider,'owner');
  insert into entities(id,story_id,type,name,data,controlled_by) values
    (ent_p,story,'character','PlayerOne','{}',player),(ent_p2,story,'character','PlayerTwo','{}',player2),
    (ent_free,story,'character','Free','{}',null),(ent2,story2,'character','Two','{}',null),
    (fent,fstory,'character','Foreign','{}',outsider);
  insert into turns(story_id,turn_number) values(story,2) returning * into tb;
  insert into submissions(story_id,turn_id,user_id,content) values(story,tb.id,player,'Act from turn two') returning id into subb;
  update turns set status='published' where id=tb.id;
  insert into turns(story_id,turn_number) values(story,1) returning * into t1;
  insert into turns(story_id,turn_number) values(story2,1) returning * into t2;
  insert into turns(story_id,turn_number) values(fstory,1) returning * into ft;
  -- A second, published turn of the same story, for the submission-from-another-turn case.
  insert into submissions(story_id,turn_id,user_id,content) values(story,t1.id,player,'Act one') returning id into sub1;
  insert into submissions(story_id,turn_id,user_id,content) values(story,t1.id,player2,'Act two') returning id into sub2;
  insert into submissions(story_id,turn_id,user_id,content) values(fstory,ft.id,outsider,'Foreign act') returning id into fsub;
  insert into submissions(story_id,turn_id,user_id,content) values(story,t1.id,spectator,'Unbound act') returning id into subc;
  insert into pg_temp.ctx values('owner',owner_id),('gm',gm),('player',player),('player2',player2),('spectator',spectator),
    ('outsider',outsider),('story',story),('fstory',fstory),('t1',t1.id),('ft',ft.id),('ent_p',ent_p),('ent_p2',ent_p2),
    ('fent',fent),('sub1',sub1),('sub2',sub2),('fsub',fsub);

  ------------------------------------------------------------------------------
  -- 1. Static: columns, RLS, grants, policies, functions
  ------------------------------------------------------------------------------
  if not exists (select 1 from information_schema.columns where table_name='universe_versions' and column_name='resolution_model'
       and is_nullable='NO' and column_default like '''none''%')
     or not exists (select 1 from information_schema.columns where table_name='universe_versions' and column_name='resolution_config' and is_nullable='NO')
     or not exists (select 1 from information_schema.columns where table_name='stories' and column_name='resolution_model' and is_nullable='YES')
     or not exists (select 1 from information_schema.columns where table_name='stories' and column_name='resolution_config' and is_nullable='YES') then
    raise exception 'settings columns missing or wrong nullability'; end if;
  if (select resolution_model from stories where id=story) is not null then raise exception 'existing story must default to null (model none)'; end if;

  foreach tbl in array array['dice_rolls','dice_roll_overrides','dice_roll_events'] loop
    if not (select relrowsecurity from pg_class where oid=tbl::regclass) then raise exception 'RLS off: %',tbl; end if;
    if (select count(*) from pg_policy where polrelid=tbl::regclass) <> 1
       or exists(select 1 from pg_policy where polrelid=tbl::regclass and polcmd<>'r') then raise exception 'policy shape: %',tbl; end if;
    foreach role_name in array array['anon','authenticated'] loop
      if has_table_privilege(role_name,tbl,'INSERT') or has_table_privilege(role_name,tbl,'UPDATE')
         or has_table_privilege(role_name,tbl,'DELETE') or has_table_privilege(role_name,tbl,'TRUNCATE')
         or has_table_privilege(role_name,tbl,'REFERENCES') or has_table_privilege(role_name,tbl,'TRIGGER') then
        raise exception 'client write grant: % %',role_name,tbl; end if;
    end loop;
    if has_table_privilege('anon',tbl,'SELECT') then raise exception 'anon select: %',tbl; end if;
    if not has_table_privilege('authenticated',tbl,'SELECT') then raise exception 'authenticated select missing: %',tbl; end if;
    if not has_table_privilege('service_role',tbl,'SELECT') then raise exception 'service_role grants: %',tbl; end if;
    -- Select-only for every non-owner role: the functions are the only write path.
    if has_table_privilege('service_role',tbl,'INSERT') or has_table_privilege('service_role',tbl,'UPDATE') or has_table_privilege('service_role',tbl,'DELETE')
       or has_table_privilege('service_role',tbl,'TRUNCATE') then raise exception 'service_role may write: %',tbl; end if;
    if exists (select 1 from pg_publication_tables where tablename=tbl) then raise exception 'in realtime publication: %',tbl; end if;
  end loop;

  foreach fn in array array['set_story_resolution(uuid,uuid,text,jsonb)'::regprocedure,
    'record_dice_roll(uuid,uuid,uuid,text,text,integer,integer,integer,integer[],integer,integer,integer,jsonb,uuid,uuid,text,text,text,integer,text,integer,boolean,boolean,text,jsonb)'::regprocedure,
    'record_dice_override(uuid,uuid,uuid,uuid,text,text)'::regprocedure,'guard_story_resolution_columns()'::regprocedure] loop
    if not exists(select 1 from pg_proc where oid=fn and proconfig @> array['search_path=public, pg_temp']) then raise exception 'search_path: %',fn; end if;
    if has_function_privilege('anon',fn,'EXECUTE') or has_function_privilege('authenticated',fn,'EXECUTE') then raise exception 'client execute: %',fn; end if;
    if fn <> 'guard_story_resolution_columns()'::regprocedure then
      if not exists(select 1 from pg_proc where oid=fn and prosecdef) then raise exception 'not security definer: %',fn; end if;
      if not has_function_privilege('service_role',fn,'EXECUTE') then raise exception 'service_role execute: %',fn; end if;
    end if;
  end loop;
  if not exists(select 1 from pg_trigger where tgrelid='stories'::regclass and tgname='stories_guard_resolution_columns' and not tgisinternal) then
    raise exception 'guard trigger missing'; end if;

  -- F5: set_story_resolution locks the story row and the unpublished turn rows, and only then
  -- looks for a turn being resolved. (The race itself needs two sessions; this proves the order.)
  -- N1: the story row is locked FOR NO KEY UPDATE (FOR UPDATE would deadlock against the key-share
  -- lock that rolls and submissions take on the story after locking a turn).
  if (select position('from stories where id = p_story_id for no key update' in prosrc) from pg_proc where oid='set_story_resolution(uuid,uuid,text,jsonb)'::regprocedure) = 0
     or (select position('from stories where id = p_story_id for update' in prosrc) from pg_proc where oid='set_story_resolution(uuid,uuid,text,jsonb)'::regprocedure) > 0
     or (select position('from turns where story_id = p_story_id and status <> ''published'' order by id for update' in prosrc)
           from pg_proc where oid='set_story_resolution(uuid,uuid,text,jsonb)'::regprocedure) = 0
     or (select position('order by id for update' in prosrc) from pg_proc where oid='set_story_resolution(uuid,uuid,text,jsonb)'::regprocedure)
        > (select position('being resolved' in prosrc) from pg_proc where oid='set_story_resolution(uuid,uuid,text,jsonb)'::regprocedure) then
    raise exception 'set_story_resolution must lock the story and its unpublished turns before the live-turn check'; end if;

  -- Event table carries identifiers and a public reason only.
  select array_agg(column_name::text order by column_name) into cols from information_schema.columns where table_name='dice_roll_events';
  if cols is distinct from array['actor_id','created_at','event_kind','id','override_id','public_reason','roll_id','story_id','turn_id'] then
    raise exception 'event columns: %',cols; end if;

  ------------------------------------------------------------------------------
  -- 2. Settings function
  ------------------------------------------------------------------------------
  s := set_story_resolution(story, owner_id, 'single_die', '{"difficulties":{"easy":5}}');
  if s.resolution_model <> 'single_die' or s.resolution_config->'difficulties'->>'easy' <> '5' then raise exception 'owner set failed'; end if;
  s := set_story_resolution(story, gm, null, null);
  if s.resolution_model is not null or s.resolution_config is not null then raise exception 'gm clear failed'; end if;
  s := set_story_resolution(story, gm, 'dice_pool', '{}');
  if s.resolution_model <> 'dice_pool' then raise exception 'gm set failed'; end if;
  set local role service_role;
  s := set_story_resolution(story, owner_id, 'single_die', '{}');
  reset role;
  perform pg_temp.expect('DR403', format('select set_story_resolution(%L,%L,%L,%L)', story, player, 'single_die', '{}'), 'player');
  perform pg_temp.expect('DR403', format('select set_story_resolution(%L,%L,%L,%L)', story, spectator, 'single_die', '{}'), 'spectator');
  perform pg_temp.expect('DR403', format('select set_story_resolution(%L,%L,%L,%L)', story, outsider, 'single_die', '{}'), 'non-member');
  perform pg_temp.expect('DR403', format('select set_story_resolution(%L,%L,%L,%L)', story, gen_random_uuid(), 'single_die', '{}'), 'unknown user');
  perform pg_temp.expect('DR404', format('select set_story_resolution(%L,%L,%L,%L)', gen_random_uuid(), owner_id, 'single_die', '{}'), 'unknown story');
  perform pg_temp.expect('DR422', format('select set_story_resolution(%L,%L,%L,null)', story, owner_id, 'single_die'), 'model without config');
  perform pg_temp.expect('DR422', format('select set_story_resolution(%L,%L,null,%L)', story, owner_id, '{}'), 'config without model');
  perform pg_temp.expect('23514', format('select set_story_resolution(%L,%L,%L,%L)', story, owner_id, 'Bad Slug', '{}'), 'bad slug');
  perform pg_temp.expect('23514', format('select set_story_resolution(%L,%L,%L,%L)', story, owner_id, repeat('a',65), '{}'), 'slug too long');
  perform pg_temp.expect('23514', format('select set_story_resolution(%L,%L,%L,%L)', story, owner_id, 'single_die', '[]'), 'config not object');
  perform pg_temp.expect('23514', format('select set_story_resolution(%L,%L,%L,%L)', story, owner_id, 'single_die', jsonb_build_object('x', repeat('y',17000))), 'config too big');
  foreach st in array array['locked','generating','validating'] loop
    update turns set status=st where id=t1.id;
    perform pg_temp.expect('DR409', format('select set_story_resolution(%L,%L,%L,%L)', story, owner_id, 'single_die', '{}'), 'live turn '||st);
  end loop;
  update turns set status='open' where id=t1.id;
  s := set_story_resolution(story, owner_id, 'single_die', '{}');
  -- pinned story
  insert into universes(id,owner_id,name) values(uni,owner_id,'Uni');
  insert into universe_versions(universe_id,version,entity_schema,progression_model) values(uni,1,'{}','none');
  if (select resolution_model from universe_versions where universe_id=uni) <> 'none' then raise exception 'version default is not none'; end if;
  perform pg_temp.expect('23514', format('update universe_versions set resolution_model=%L where universe_id=%L','Bad Model',uni), 'version slug check');
  update stories set universe_id=uni, universe_version=1 where id=story2;
  perform pg_temp.expect('DR409', format('select set_story_resolution(%L,%L,%L,%L)', story2, owner_id, 'single_die', '{}'), 'pinned story');
  update stories set universe_id=null, universe_version=null where id=story2;
  -- pairing constraint on the table itself
  perform pg_temp.expect('23514', format('update stories set resolution_model=%L where id=%L','single_die',story2), 'pairing: model without config');

  ------------------------------------------------------------------------------
  -- 3. Direct client writes of the settings columns
  -- Mechanism: a non-definer BEFORE INSERT OR UPDATE trigger with a current_user
  -- allowlist. A column-level revoke would do nothing because authenticated holds a
  -- table-level UPDATE grant. First show the policy helpers are not executable today,
  -- then grant them inside this rolled-back test so the update policy would allow the
  -- owner, and show the trigger still refuses.
  ------------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  set local role authenticated;
  denied:=false;
  begin update stories set title='Renamed today' where id=story; get diagnostics n=row_count; denied:=n=0;
  exception when insufficient_privilege then denied:=true; end;
  reset role;
  raise notice 'INFO: owner direct update of stories today is %', case when denied then 'already blocked (policy helper not executable)' else 'allowed' end;

  grant execute on function is_story_member(uuid), is_story_owner(uuid), is_story_role(uuid,text[]) to authenticated;
  -- stories_update is owner only, so the owner is the client that the policy would let through.
  foreach who in array array[owner_id] loop
    perform set_config('request.jwt.claim.sub',who::text,true);
    set local role authenticated;
    update stories set title='Renamed '||left(who::text,4) where id=story; get diagnostics n=row_count;
    if n <> 1 then raise exception 'precondition: policy should let % update the story (rows=%)', who, n; end if;
    foreach tbl in array array['resolution_model','resolution_config','both'] loop
      msg:=null;
      begin
        if tbl='resolution_model' then update stories set resolution_model='dice_pool', resolution_config='{}' where id=story;
        elsif tbl='resolution_config' then update stories set resolution_config='{"a":1}' where id=story;
        else update stories set resolution_model=null, resolution_config=null where id=story; end if;
      exception when insufficient_privilege then get stacked diagnostics msg = message_text; end;
      if msg is null or msg not like 'Dice settings%' then raise exception 'direct settings update not refused by the guard (% %): %', who, tbl, coalesce(msg,'no error'); end if;
    end loop;
    reset role;
  end loop;
  -- Client insert with settings, allowed by stories_insert on owner_id alone, still refused.
  perform set_config('request.jwt.claim.sub',player::text,true);
  set local role authenticated;
  msg:=null;
  begin insert into stories(owner_id,title,content_rating,resolution_model,resolution_config) values(player,'Mine','teen','single_die','{}');
  exception when insufficient_privilege then get stacked diagnostics msg = message_text; end;
  if msg is null or msg not like 'Dice settings%' then raise exception 'client insert with settings not refused: %', coalesce(msg,'no error'); end if;
  insert into stories(owner_id,title,content_rating) values(player,'Mine plain','teen');
  reset role;
  if (select resolution_model from stories where id=story) is distinct from 'single_die' then raise exception 'settings changed by a client'; end if;
  -- The database owner and the service role are allowed.
  update stories set resolution_model='dice_pool', resolution_config='{}' where id=story;
  set local role service_role;
  update stories set resolution_model='single_die', resolution_config='{}' where id=story;
  reset role;
  revoke execute on function is_story_member(uuid), is_story_owner(uuid), is_story_role(uuid,text[]) from authenticated;
  if has_function_privilege('authenticated','is_story_member(uuid)','EXECUTE') then raise exception 'helper grant not reverted'; end if;

  ------------------------------------------------------------------------------
  -- 4. Recording rolls
  ------------------------------------------------------------------------------
  -- Player: unbound free roll for an entity they control.
  r_free := pg_temp.raw(player, t1.id, 'p-free-1', array[13], 20, 0, ent_p);
  if r_free.requested_via<>'free' or r_free.binding or r_free.hidden or r_free.check_key is not null or r_free.outcome is not null
     or r_free.difficulty is not null or r_free.target is not null or r_free.notation<>'1d20' or r_free.total<>13
     or r_free.turn_number<>1 or r_free.hidden_audience<>'gm_only' or r_free.requested_by<>player or r_free.entity_id<>ent_p
     or r_free.faces<>array[13] then raise exception 'player free roll row wrong: %', to_jsonb(r_free); end if;
  select * into ev from dice_roll_events where roll_id=r_free.id;
  if not found or ev.event_kind<>'rolled' or ev.actor_id<>player or ev.override_id is not null or ev.public_reason is not null
     or ev.turn_id<>t1.id or ev.story_id<>story or (select count(*) from dice_roll_events where roll_id=r_free.id)<>1 then
    raise exception 'rolled event wrong'; end if;
  -- Player with no entity, and a notation with a constant.
  roll := pg_temp.raw(player, t1.id, 'p-free-2', array[3,4], 6, 2);
  if roll.notation<>'2d6+2' or roll.total<>9 or roll.die_sum<>7 then raise exception 'constant notation'; end if;
  roll := pg_temp.raw(player, t1.id, 'p-free-3', array[2], 4, -1);
  if roll.notation<>'1d4-1' or roll.total<>1 then raise exception 'negative constant notation'; end if;
  -- Player refusals.
  perform pg_temp.expect('DR403', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,null,null,%L)', player,t1.id,'p-chk','lockpick'), 'player check key');
  perform pg_temp.expect('DR403', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,null,%L,%L,true)', player,t1.id,'p-bind',sub1,'lockpick'), 'player binding');
  perform pg_temp.expect('DR403', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,null,null,null,false,true)', player,t1.id,'p-hid'), 'player hidden');
  perform pg_temp.expect('DR403', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,null,%L)', player,t1.id,'p-sub',sub1), 'player with submission');
  perform pg_temp.expect('DR403', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,%L)', player,t1.id,'p-ent',ent_p2), 'player other entity');
  perform pg_temp.expect('DR403', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,%L)', player,t1.id,'p-ent2',ent_free), 'player uncontrolled entity');
  perform pg_temp.expect('DR403', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,null,null,null,false,false,null,null,null,null,1,6,%L)', player,t1.id,'p-mod','[{"label":"x","value":1}]'), 'player modifiers');
  perform pg_temp.expect('DR403', format('select pg_temp.raw(%L,%L,%L,array[5])', spectator,t1.id,'s-1'), 'spectator');
  perform pg_temp.expect('DR403', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,null,null,%L)', spectator,t1.id,'s-2','lockpick'), 'spectator check');
  perform pg_temp.expect('DR403', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,null,null,null,false,false,null,%L)', outsider,t1.id,'o-1',story), 'non-member');
  perform pg_temp.expect('DR403', format('select pg_temp.raw(%L,%L,%L,array[5])', gen_random_uuid(),t1.id,'o-2'), 'unknown actor');
  -- Owner or GM: any entity, configured checks, binding, hidden.
  r_gmfree := pg_temp.raw(gm, t1.id, 'gm-free-1', array[7], 20, 0, ent_p2);
  if r_gmfree.requested_via<>'free' or r_gmfree.entity_id<>ent_p2 then raise exception 'gm free roll for any entity'; end if;
  roll := pg_temp.raw(owner_id, t1.id, 'owner-free-1', array[9], 20, 0, ent_free);
  r_hidden := pg_temp.raw(gm, t1.id, 'gm-chk-1', array[15], 20, 0, ent_p, sub1, 'lockpick', true, true);
  if r_hidden.requested_via<>'gm' or not r_hidden.binding or not r_hidden.hidden or r_hidden.check_key<>'lockpick'
     or r_hidden.outcome<>'success' or r_hidden.difficulty<>'normal' or r_hidden.target<>10 or r_hidden.submission_id<>sub1
     or r_hidden.hidden_audience<>'gm_only' then raise exception 'gm check row wrong: %', to_jsonb(r_hidden); end if;
  perform pg_temp.expect_msg('DR409', 'already has a binding check', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,null,%L,%L,true)', gm,t1.id,'gm-chk-dup',sub1,'persuade'), 'second binding check on one submission');
  perform pg_temp.expect_msg('DR409', 'already has a binding check', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,null,%L,%L,true)', owner_id,t1.id,'owner-chk-dup',sub1,'persuade'), 'second binding check by another GM');
  roll := pg_temp.raw(gm, t1.id, 'gm-chk-nonbind', array[5], 20, 0, null, sub1, 'persuade', false, false);
  if roll.binding then raise exception 'non-binding check recorded as binding'; end if;
  r_sub2 := pg_temp.raw(gm, t1.id, 'gm-chk-sub2', array[18], 20, 0, ent_p2, sub2, 'athletics', true, false);
  -- Design D6: a configured GM check may be binding with no submission; the objective is kept.
  roll := pg_temp.fr(gm, t1.id, 'gm-bind-nosub', 'Open the vault door', 'normal', 10, 'success', null, true, false, '[]', 0, null, null, null, 'persuade');
  if not roll.binding or roll.submission_id is not null or roll.objective is distinct from 'Open the vault door' or roll.requested_via<>'gm'
     or not exists (select 1 from dice_rolls where id=roll.id and binding and submission_id is null and objective='Open the vault door') then
    raise exception 'unattached binding check not stored as binding without a submission'; end if;
  -- A second unattached binding check on the same turn (another objective) also succeeds.
  roll := pg_temp.fr(gm, t1.id, 'gm-bind-nosub-2', 'Disarm the trap', 'normal', 10, 'success', null, true, false, '[]', 0, null, null, null, 'persuade');
  if not roll.binding or roll.submission_id is not null or roll.objective<>'Disarm the trap' then raise exception 'second unattached binding check'; end if;
  if (select count(*) from dice_rolls where turn_id=t1.id and binding and submission_id is null and request_key in ('gm-bind-nosub','gm-bind-nosub-2'))<>2 then raise exception 'expected two unattached binding checks'; end if;
  -- A player still cannot record an unattached binding check.
  perform pg_temp.expect('DR403', format('select pg_temp.fr(%L,%L,%L,%L,%L,10,%L,null,true,false,%L,0,null,null,null,%L)', player,t1.id,'p-bind-nosub','Open the vault door','normal','success','[]','persuade'), 'player unattached binding');
  perform pg_temp.expect('DR422', format('select record_dice_roll(%L,%L,%L,%L,%L,1,20,0,array[5],5,0,5,%L,null,null,%L,null,null,null,null,null,false,false,null,null)',
    story,gm,t1.id,'gm-partial',repeat('a',64),'[]','lockpick'), 'check key without tier or outcome');
  perform pg_temp.expect('DR422', format('select record_dice_roll(%L,%L,%L,%L,%L,1,20,0,array[5],5,0,5,%L,null,null,null,null,null,null,%L,null,false,false,null,null)',
    story,gm,t1.id,'gm-partial2',repeat('a',64),'[]','success'), 'outcome without check key');
  -- Cross-story identifiers.
  perform pg_temp.expect('DR422', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,%L)', gm,t1.id,'x-ent',fent), 'entity of another story');
  perform pg_temp.expect('DR422', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,null,%L,%L)', gm,t1.id,'x-sub',fsub,'lockpick'), 'submission of another story');
  perform pg_temp.expect('DR403', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,null,%L,%L)', gm,ft.id,'x-sub2',sub1,'lockpick'), 'GM of this story using the foreign turn');
  perform pg_temp.expect('DR404', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,null,null,null,false,false,null,%L)', gm,ft.id,'x-turn',story), 'turn of another story under this story id');
  perform pg_temp.expect('DR404', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,null,null,null,false,false,null,%L)', gm,t1.id,'x-turn2',fstory), 'this turn under another story id');
  perform pg_temp.expect('DR404', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,null,null,null,false,false,null,%L)', gm,gen_random_uuid(),'x-turn3',story), 'unknown turn');
  -- Submission from another turn of the same story (M09).
  perform pg_temp.expect_msg('DR422', 'Submission is not in this turn', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,null,%L,%L)', gm,t1.id,'x-subturn',subb,'lockpick'), 'submission of another turn, same story');
  -- A roll without a check key carries nothing but dice (M33): each field on its own, by function rule.
  perform pg_temp.expect_msg('DR422', 'nothing but dice', format('select pg_temp.fr(%L,%L,%L,%L)', gm,t1.id,'f-obj','Pick the lock'), 'free roll with an objective');
  perform pg_temp.expect_msg('DR422', 'nothing but dice', format('select pg_temp.fr(%L,%L,%L,null,null,null,null,1)', gm,t1.id,'f-succ'), 'free roll with a success count');
  perform pg_temp.expect_msg('DR422', 'nothing but dice', format('select pg_temp.fr(%L,%L,%L,null,null,null,null,null,true,false,%L,0,null,null,%L)', gm,t1.id,'f-bind','[]',subc), 'free roll that is binding');
  perform pg_temp.expect_msg('DR422', 'nothing but dice', format('select pg_temp.fr(%L,%L,%L,null,null,null,null,null,false,true)', gm,t1.id,'f-hid'), 'free roll that is hidden');
  perform pg_temp.expect_msg('DR422', 'nothing but dice', format('select pg_temp.fr(%L,%L,%L,null,null,null,null,null,false,false,%L,0)', gm,t1.id,'f-mods','[{"label":"x","value":0}]'), 'free roll with a modifier list');
  perform pg_temp.expect_msg('DR422', 'nothing but dice', format('select pg_temp.fr(%L,%L,%L,null,null,null,null,null,false,false,%L,3)', gm,t1.id,'f-modt','[{"label":"x","value":3}]'), 'free roll with a modifier total');
  perform pg_temp.expect_msg('DR422', 'nothing but dice', format('select pg_temp.fr(%L,%L,%L,null,null,null,null,null,false,false,%L,0,%L,%L)', gm,t1.id,'f-snap','[]','single_die','{}'), 'free roll with a resolution snapshot');
  -- Outcome, tier and target alone, or the key alone, are refused by the pairing rule (M35).
  perform pg_temp.expect_msg('DR422', 'together', format('select pg_temp.fr(%L,%L,%L,null,null,null,%L)', gm,t1.id,'f-out','success'), 'free roll with an outcome');
  perform pg_temp.expect_msg('DR422', 'together', format('select pg_temp.fr(%L,%L,%L,null,%L)', gm,t1.id,'f-tier','normal'), 'free roll with a tier');
  perform pg_temp.expect_msg('DR422', 'together', format('select pg_temp.fr(%L,%L,%L,null,null,10)', gm,t1.id,'f-target'), 'free roll with a target');
  perform pg_temp.expect_msg('DR422', 'together', format('select pg_temp.fr(%L,%L,%L,null,null,null,null,null,false,false,%L,0,null,null,null,%L)', gm,t1.id,'f-key','[]','lockpick'), 'check key without tier, target and outcome');
  -- Snapshot must be complete, objective must have content.
  perform pg_temp.expect('DR422', format('select pg_temp.fr(%L,%L,%L,null,%L,10,%L,null,false,false,%L,0,%L,null,null,%L)', gm,t1.id,'c-snap','normal','success','[]','single_die','lockpick'), 'model without config');
  perform pg_temp.expect('DR422', format('select pg_temp.fr(%L,%L,%L,%L,%L,10,%L,null,false,false,%L,0,null,null,null,%L)', gm,t1.id,'c-obj','   ','normal','success','[]','lockpick'), 'blank objective');
  -- Modifier total is bounded to -100..100, the list to 8 entries (the list is audit text, only the total is checked).
  roll := pg_temp.raw(owner_id, t1.id, 'm-100', array[5], 20, 0, null, null, 'lockpick', false, false, null, null, null, null, 100, null, '[{"label":"a","value":100}]');
  if roll.modifier_total<>100 or roll.total<>105 then raise exception 'modifier total 100 should pass'; end if;
  roll := pg_temp.raw(owner_id, t1.id, 'm-m100', array[5], 20, 0, null, null, 'lockpick', false, false, null, null, null, null, -100, null, '[{"label":"a","value":-100}]');
  if roll.modifier_total<>-100 then raise exception 'modifier total -100 should pass'; end if;
  perform pg_temp.expect('DR422', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,null,null,%L,false,false,null,null,null,null,101,null,%L)', owner_id,t1.id,'m-101','lockpick','[{"label":"a","value":101}]'), 'modifier total 101');
  perform pg_temp.expect('DR422', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,null,null,%L,false,false,null,null,null,null,-101,null,%L)', owner_id,t1.id,'m-m101','lockpick','[{"label":"a","value":-101}]'), 'modifier total -101');
  roll := pg_temp.raw(owner_id, t1.id, 'm-list8', array[5], 20, 0, null, null, 'lockpick', false, false, null, null, null, null, 8, null,
    (select jsonb_agg(jsonb_build_object('label','m'||g,'value',1)) from generate_series(1,8) g));
  if roll.modifier_total<>8 then raise exception 'eight modifiers should pass'; end if;
  perform pg_temp.expect('DR422', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,null,null,%L,false,false,null,null,null,null,9,null,%L)', owner_id,t1.id,'m-list9','lockpick',
    (select jsonb_agg(jsonb_build_object('label','m'||g,'value',1))::text from generate_series(1,9) g)), 'nine modifiers');
  perform pg_temp.expect('DR422', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,null,null,%L,false,false,null,null,null,null,0,null,%L)', owner_id,t1.id,'m-notarray','lockpick','{"label":"a"}'), 'modifiers not an array');
  -- Validation: bounds, faces, sums.
  perform pg_temp.expect('DR422', format('select pg_temp.raw(%L,%L,%L,array[]::integer[],20,0,null,null,null,false,false,null,null,0,0,0,0)', gm,t1.id,'v-count0'), 'count 0');
  perform pg_temp.expect('DR422', format('select pg_temp.raw(%L,%L,%L,(select array_agg(1) from generate_series(1,101)))', gm,t1.id,'v-count101'), 'count 101');
  roll := pg_temp.raw(gm, t1.id, 'v-count100', (select array_agg(1) from generate_series(1,100)));
  if roll.dice_count<>100 or roll.total<>100 then raise exception 'count 100 should pass'; end if;
  perform pg_temp.expect('DR422', format('select pg_temp.raw(%L,%L,%L,array[1],1)', gm,t1.id,'v-sides1'), 'sides 1');
  perform pg_temp.expect('DR422', format('select pg_temp.raw(%L,%L,%L,array[1],1001)', gm,t1.id,'v-sides1001'), 'sides 1001');
  roll := pg_temp.raw(gm, t1.id, 'v-sides1000', array[1000], 1000);
  perform pg_temp.expect('DR422', format('select pg_temp.raw(%L,%L,%L,array[5],20,1001)', gm,t1.id,'v-const1001'), 'constant 1001');
  perform pg_temp.expect('DR422', format('select pg_temp.raw(%L,%L,%L,array[5],20,-1001)', gm,t1.id,'v-constm1001'), 'constant -1001');
  roll := pg_temp.raw(gm, t1.id, 'v-const1000', array[5], 20, 1000);
  roll := pg_temp.raw(gm, t1.id, 'v-constm1000', array[5], 20, -1000);
  perform pg_temp.expect('DR422', format('select pg_temp.raw(%L,%L,%L,array[5,6],20,0,null,null,null,false,false,null,null,3)', gm,t1.id,'v-facecount'), 'faces fewer than count');
  perform pg_temp.expect('DR422', format('select pg_temp.raw(%L,%L,%L,array[5,6],20,0,null,null,null,false,false,null,null,1)', gm,t1.id,'v-facecount2'), 'faces more than count');
  perform pg_temp.expect('DR422', format('select pg_temp.raw(%L,%L,%L,array[0],20)', gm,t1.id,'v-face0'), 'face 0');
  perform pg_temp.expect('DR422', format('select pg_temp.raw(%L,%L,%L,array[21],20)', gm,t1.id,'v-face21'), 'face above sides');
  perform pg_temp.expect('DR422', format('select pg_temp.raw(%L,%L,%L,array[3,null],20,0,null,null,null,false,false,null,null,2,3,0,3)', gm,t1.id,'v-facenull'), 'null face');
  perform pg_temp.expect('DR422', format('select pg_temp.raw(%L,%L,%L,array[5,6],20,0,null,null,null,false,false,null,null,null,12,0,12)', gm,t1.id,'v-sum'), 'die sum not the sum of faces (total consistent with the wrong sum)');
  perform pg_temp.expect('DR422', format('select pg_temp.raw(%L,%L,%L,array[5,6],20,2,null,null,null,false,false,null,null,null,null,0,12)', gm,t1.id,'v-total'), 'total not sum + constant + modifiers');
  perform pg_temp.expect('DR422', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,null,null,%L,false,false,null,null,null,null,3)', gm,t1.id,'v-modtotal','lockpick'), 'modifier total without modifiers');
  roll := pg_temp.raw(gm, t1.id, 'v-mods', array[5], 20, 1, null, null, 'lockpick', false, false, null, null, null, null, 3, null, '[{"label":"edge","value":3}]');
  if roll.total<>9 or roll.modifier_total<>3 then raise exception 'modifier total'; end if;
  perform pg_temp.expect('DR422', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,null,null,null,false,false,%L)', gm,t1.id,'v-hash','nothex'), 'bad hash');
  perform pg_temp.expect('DR422', format('select pg_temp.raw(%L,%L,%L,array[5])', gm,t1.id,repeat('k',129)), 'request key too long');
  perform pg_temp.expect('DR422', format('select pg_temp.raw(%L,%L,%L,array[5])', gm,t1.id,''), 'empty request key');
  -- Idempotency.
  select count(*) into n from dice_rolls where story_id=story; select count(*) into n2 from dice_roll_events where story_id=story;
  again := pg_temp.raw(gm, t1.id, 'gm-free-1', array[7], 20, 0, ent_p2);
  if again.id<>r_gmfree.id or (select count(*) from dice_rolls where story_id=story)<>n
     or (select count(*) from dice_roll_events where story_id=story)<>n2 then raise exception 'idempotent repeat wrote something'; end if;
  perform pg_temp.expect('DR409', format('select pg_temp.raw(%L,%L,%L,array[8],20,0,%L)', gm,t1.id,'gm-free-1',ent_p2), 'same key different input');
  perform pg_temp.expect('DR409', format('select pg_temp.raw(%L,%L,%L,array[7],20,0,%L)', owner_id,t1.id,'gm-free-1',ent_p2), 'same key and input by another actor');
  if (select count(*) from dice_rolls where story_id=story)<>n then raise exception 'conflict wrote a row'; end if;
  perform pg_temp.expect_msg('DR409', 'different input', format('select pg_temp.raw(%L,%L,%L,array[7],20,0,%L)', gm,tb.id,'gm-free-1',ent_p2), 'same key, actor and hash, but another turn');
  if (select count(*) from dice_rolls where story_id=story)<>n then raise exception 'cross-turn conflict wrote a row'; end if;
  -- A demoted member cannot read a hidden roll back through a replay; a current GM can.
  r_hidden_replay := pg_temp.raw(gm2, t1.id, 'gm2-hidden', array[9], 20, 0, null, null, 'perception', false, true);
  again := pg_temp.raw(gm2, t1.id, 'gm2-hidden', array[9], 20, 0, null, null, 'perception', false, true);
  if again.id<>r_hidden_replay.id then raise exception 'GM replay of a hidden roll'; end if;
  update story_members set role='player' where story_id=story and user_id=gm2;
  perform pg_temp.expect('DR403', format('select pg_temp.raw(%L,%L,%L,array[9],20,0,null,null,%L,false,true)', gm2,t1.id,'gm2-hidden','perception'), 'demoted GM replaying a hidden roll');
  update story_members set role='spectator' where story_id=story and user_id=gm2;
  perform pg_temp.expect('DR403', format('select pg_temp.raw(%L,%L,%L,array[9],20,0,null,null,%L,false,true)', gm2,t1.id,'gm2-hidden','perception'), 'spectator replaying a hidden roll');
  delete from story_members where story_id=story and user_id=gm2;
  perform pg_temp.expect('DR403', format('select pg_temp.raw(%L,%L,%L,array[9],20,0,null,null,%L,false,true)', gm2,t1.id,'gm2-hidden','perception'), 'removed member replaying a hidden roll');
  insert into story_members(story_id,user_id,role) values(story,gm2,'gm');
  delete from dice_roll_events where roll_id=r_hidden_replay.id;
  delete from dice_rolls where id=r_hidden_replay.id;
  -- Two simultaneous requests with one key: a competing row appears between the lookup and the
  -- insert (simulated by a trigger). The caller gets DR409, never a raw 23505.
  create function pg_temp.race() returns trigger language plpgsql as $r$
  begin insert into dice_rolls select (jsonb_populate_record(new, jsonb_build_object('id', gen_random_uuid()))).*; return new; end $r$;
  create trigger race_before_insert before insert on dice_rolls for each row
    when (new.request_key = 'race-key' and pg_trigger_depth() = 0) execute function pg_temp.race();
  perform pg_temp.expect_msg('DR409', 'already used', format('select pg_temp.raw(%L,%L,%L,array[5])', gm,t1.id,'race-key'), 'unique collision on the request key');
  drop trigger race_before_insert on dice_rolls;
  -- The refused request rolls back its own sub-transaction, the simulated competing row included.
  if exists (select 1 from dice_rolls where request_key='race-key') then raise exception 'race left a row behind'; end if;
  -- The other unique collision: a competing binding check on the same submission (other request key).
  create function pg_temp.race2() returns trigger language plpgsql as $r$
  begin insert into dice_rolls select (jsonb_populate_record(new, jsonb_build_object('id', gen_random_uuid(), 'request_key', 'race-bind-other'))).*; return new; end $r$;
  create trigger race2_before_insert before insert on dice_rolls for each row
    when (new.request_key = 'race-bind' and pg_trigger_depth() = 0) execute function pg_temp.race2();
  perform pg_temp.expect_msg('DR409', 'already used', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,null,%L,%L,true)', gm,t1.id,'race-bind',subc,'persuade'), 'unique collision on the one binding check per submission');
  drop trigger race2_before_insert on dice_rolls;
  if exists (select 1 from dice_rolls where request_key in ('race-bind','race-bind-other')) then raise exception 'binding race left a row behind'; end if;

  -- The table checks are a second line behind the function: raw inserts as the table owner.
  perform pg_temp.ri(r_gmfree, '{"success_count":1}', 'dice_rolls_nocheck_shape', 'no check, success count');
  perform pg_temp.ri(r_gmfree, '{"objective":"x"}', 'dice_rolls_nocheck_shape', 'no check, objective');
  perform pg_temp.ri(r_gmfree, '{"binding":true}', 'dice_rolls_nocheck_shape', 'no check, binding');
  perform pg_temp.ri(r_gmfree, '{"hidden":true}', 'dice_rolls_nocheck_shape', 'no check, hidden');
  perform pg_temp.ri(r_gmfree, '{"modifier_total":5,"total":12}', 'dice_rolls_nocheck_shape', 'no check, modifier total');
  perform pg_temp.ri(r_gmfree, '{"modifiers":[{"a":1}]}', 'dice_rolls_nocheck_shape', 'no check, modifiers');
  perform pg_temp.ri(r_gmfree, '{"resolution_model":"m","resolution_config":{}}', 'dice_rolls_nocheck_shape', 'no check, snapshot');
  perform pg_temp.ri(r_gmfree, '{"requested_via":"free","check_key":"persuade","outcome":"success","difficulty":"normal","target":10}', 'dice_rolls_free_shape', 'free roll with a check');
  perform pg_temp.ri(r_gmfree, '{"requested_via":"gm","check_key":"persuade"}', 'dice_rolls_check_shape', 'check key without grade');
  perform pg_temp.ri(r_gmfree, '{"outcome":"success"}', 'dice_rolls_check_shape', 'outcome without check key');
  perform pg_temp.ri(r_gmfree, '{"requested_via":"gm","check_key":"persuade","outcome":"success","difficulty":"normal","target":10,"modifier_total":101,"total":108}', 'dice_rolls_modifier_total_check', 'modifier total 101');
  perform pg_temp.ri(r_gmfree, '{"requested_via":"gm","check_key":"persuade","outcome":"success","difficulty":"normal","target":10,"modifier_total":-101,"total":-94}', 'dice_rolls_modifier_total_check', 'modifier total -101');
  perform pg_temp.ri(r_gmfree, '{"requested_via":"gm","check_key":"persuade","outcome":"success","difficulty":"normal","target":10,"modifiers":[{},{},{},{},{},{},{},{},{}]}', 'dice_rolls_modifiers_check', 'nine modifiers');
  perform pg_temp.ri(r_gmfree, '{"requested_via":"gm","check_key":"persuade","outcome":"success","difficulty":"normal","target":10,"modifiers":{}}', 'dice_rolls_modifiers_check', 'modifiers not an array');
  if exists (select 1 from dice_rolls where request_key like 'ri-%') then raise exception 'a raw insert test left a row'; end if;

  -- The three functions still succeed as service_role, which holds no INSERT of its own.
  set local role service_role;
  r_sr := pg_temp.raw(gm, t1.id, 'sr-roll', array[4], 20, 0, null, null, 'persuade');
  o_sr := record_dice_override(story, gm, r_sr.id, null, 'failure', 'Service role override');
  perform set_story_resolution(story, owner_id, (select resolution_model from stories where id=story), (select resolution_config from stories where id=story));
  reset role;
  delete from dice_roll_events where roll_id=r_sr.id;
  delete from dice_roll_overrides where roll_id=r_sr.id;
  delete from dice_rolls where id=r_sr.id;
  -- A replay still returns the original once the turn is no longer open; a new key does not.
  update turns set status='locked' where id=t1.id;
  again := pg_temp.raw(gm, t1.id, 'gm-free-1', array[7], 20, 0, ent_p2);
  if again.id<>r_gmfree.id then raise exception 'replay after lock'; end if;
  foreach st in array array['locked','generating','validating','published','failed'] loop
    update turns set status=st where id=t1.id;
    perform pg_temp.expect('DR409', format('select pg_temp.raw(%L,%L,%L,array[5])', gm,t1.id,'closed-'||st), 'turn not open: '||st);
  end loop;
  update turns set status='open' where id=t1.id;
  -- The 20-per-actor limit counts GM-requested rolls as well as free rolls (M39): a GM who has
  -- made 20 check rolls can make neither a 21st check roll nor a free roll.
  select count(*) into n from dice_rolls where turn_id=t1.id and requested_by=gm2 and requested_via in ('gm','free');
  for i in n+1..20 loop roll := pg_temp.raw(gm2, t1.id, 'gm2-chk-'||i, array[1 + i % 20], 20, 0, null, null, 'perception'); end loop;
  if (select count(*) from dice_rolls where turn_id=t1.id and requested_by=gm2 and requested_via='free')<>0 then raise exception 'fixture: gm2 must have only check rolls'; end if;
  perform pg_temp.expect('DR429', format('select pg_temp.raw(%L,%L,%L,array[5])', gm2,t1.id,'gm2-free-over'), '21st roll (free) after 20 GM check rolls');
  perform pg_temp.expect('DR429', format('select pg_temp.raw(%L,%L,%L,array[5],20,0,null,null,%L)', gm2,t1.id,'gm2-chk-over','perception'), '21st check roll');
  -- The 20-per-actor limit counts manual and free rolls of that actor on that turn.
  select count(*) into n from dice_rolls where turn_id=t1.id and requested_by=player and requested_via in ('gm','free');
  for i in n+1..20 loop roll := pg_temp.raw(player, t1.id, 'p-bulk-'||i, array[1 + i % 20]); end loop;
  perform pg_temp.expect('DR429', format('select pg_temp.raw(%L,%L,%L,array[5])', player,t1.id,'p-over'), '21st roll by one player');
  roll := pg_temp.raw(player2, t1.id, 'p2-first', array[5]);
  -- A GM's own count is separate; a gatekeeper roll does not count toward the limit.
  select count(*) into n from dice_rolls where turn_id=t1.id and requested_by=owner_id and requested_via in ('gm','free');
  insert into dice_rolls(story_id,turn_id,turn_number,notation,dice_count,dice_sides,constant,faces,die_sum,total,request_key,input_hash,
    requested_by,requested_via) values(story,t1.id,1,'1d20',1,20,0,array[4],4,4,'gk-1',repeat('b',64),owner_id,'gatekeeper');
  if (select count(*) from dice_rolls where turn_id=t1.id and requested_by=owner_id and requested_via in ('gm','free'))<>n then
    raise exception 'gatekeeper row changed the manual count'; end if;
  -- Hidden audience snapshot from turn_config.dice.hiddenAudience.
  update stories set turn_config='{"dice":{"hiddenAudience":"all_members"}}' where id=story;
  r_all := pg_temp.raw(gm, t1.id, 'gm-hid-all', array[11], 20, 0, null, null, 'perception', false, true);
  if r_all.hidden_audience<>'all_members' or not r_all.hidden then raise exception 'snapshot all_members'; end if;
  update stories set turn_config='{"dice":{"hiddenAudience":"nonsense"}}' where id=story;
  roll := pg_temp.raw(gm, t1.id, 'gm-hid-bad', array[11], 20, 0, null, null, 'perception', false, true);
  if roll.hidden_audience<>'gm_only' then raise exception 'unknown audience must default to gm_only'; end if;
  update stories set turn_config='{}' where id=story;
  roll := pg_temp.raw(gm, t1.id, 'gm-hid-none', array[11], 20, 0, null, null, 'perception', false, true);
  if roll.hidden_audience<>'gm_only' then raise exception 'absent audience must default to gm_only'; end if;
  update stories set turn_config='{"dice":{"hiddenAudience":"all_members"}}' where id=story;
  if (select hidden_audience from dice_rolls where id=r_hidden.id)<>'gm_only' then raise exception 'earlier snapshot changed'; end if;
  update stories set turn_config='{}' where id=story;
  r_vis := pg_temp.raw(gm, t1.id, 'gm-vis', array[12], 20, 0, null, null, 'perception', false, false);
  -- Rolls never touch entities, submissions or entity history.
  if (select count(*) from entity_history where story_id=story)<>0 then raise exception 'roll wrote entity history'; end if;
  if (select content from submissions where id=sub1)<>'Act one' then raise exception 'roll changed a submission'; end if;

  ------------------------------------------------------------------------------
  -- 5. Overrides
  ------------------------------------------------------------------------------
  before_total := r_hidden.total;
  o1 := record_dice_override(story, gm, r_hidden.id, null, 'failure', '  The door was already open.  ');
  if o1.prior_override_id is not null or o1.replacement_outcome<>'failure' or o1.public_reason<>'The door was already open.'
     or o1.created_by<>gm or o1.roll_id<>r_hidden.id then raise exception 'first override wrong'; end if;
  select * into ev from dice_roll_events where override_id=o1.id;
  if not found or ev.event_kind<>'overridden' or ev.actor_id<>gm or ev.roll_id<>r_hidden.id or ev.public_reason<>o1.public_reason
     or ev.turn_id<>t1.id then raise exception 'overridden event wrong'; end if;
  perform pg_temp.expect('DR409', format('select record_dice_override(%L,%L,%L,null,%L,%L)', story,gm,r_hidden.id,'success','Stale'), 'stale head: null after one exists');
  perform pg_temp.expect('DR409', format('select record_dice_override(%L,%L,%L,%L,%L,%L)', story,gm,r_hidden.id,gen_random_uuid(),'success','Wrong'), 'stale head: random id');
  perform pg_temp.expect('DR409', format('select record_dice_override(%L,%L,%L,%L,%L,%L)', story,gm,r_sub2.id,o1.id,'success','Head of another roll'), 'head belongs to another roll');
  o2 := record_dice_override(story, owner_id, r_hidden.id, o1.id, 'critical_success', repeat('x',500));
  if o2.prior_override_id<>o1.id or length(o2.public_reason)<>500 then raise exception 'second override wrong'; end if;
  perform pg_temp.expect('DR409', format('select record_dice_override(%L,%L,%L,%L,%L,%L)', story,gm,r_hidden.id,o1.id,'success','Old head'), 'old head after a newer override');
  if (select count(*) from dice_roll_overrides where roll_id=r_hidden.id)<>2 then raise exception 'override count'; end if;
  perform pg_temp.expect('23505', format('insert into dice_roll_overrides(story_id,roll_id,prior_override_id,replacement_outcome,created_by,public_reason) values(%L,%L,%L,%L,%L,%L)',
    story,r_hidden.id,o1.id,'success',gm,'Forked chain'), 'two overrides on one head');
  perform pg_temp.expect('23505', format('insert into dice_roll_overrides(story_id,roll_id,prior_override_id,replacement_outcome,created_by,public_reason) values(%L,%L,null,%L,%L,%L)',
    story,r_hidden.id,'success',gm,'Second root'), 'two root overrides');
  if (select total from dice_rolls where id=r_hidden.id)<>before_total or (select faces from dice_rolls where id=r_hidden.id)<>array[15]
     or (select outcome from dice_rolls where id=r_hidden.id)<>'success' then raise exception 'override replaced the original roll'; end if;
  perform pg_temp.expect('DR403', format('select record_dice_override(%L,%L,%L,null,%L,%L)', story,player,r_vis.id,'failure','x'), 'player');
  perform pg_temp.expect('DR403', format('select record_dice_override(%L,%L,%L,null,%L,%L)', story,spectator,r_vis.id,'failure','x'), 'spectator');
  perform pg_temp.expect('DR403', format('select record_dice_override(%L,%L,%L,null,%L,%L)', story,outsider,r_vis.id,'failure','x'), 'non-member');
  perform pg_temp.expect('DR409', format('select record_dice_override(%L,%L,%L,null,%L,%L)', story,gm,r_free.id,'failure','Free rolls have no grade'), 'ungraded roll');
  perform pg_temp.expect('DR422', format('select record_dice_override(%L,%L,%L,null,%L,%L)', story,gm,r_vis.id,'failure','   '), 'blank reason');
  perform pg_temp.expect('DR422', format('select record_dice_override(%L,%L,%L,null,%L,null)', story,gm,r_vis.id,'failure'), 'null reason');
  perform pg_temp.expect('DR422', format('select record_dice_override(%L,%L,%L,null,%L,%L)', story,gm,r_vis.id,'failure',repeat('x',501)), 'reason of 501');
  perform pg_temp.expect('DR422', format('select record_dice_override(%L,%L,%L,null,%L,%L)', story,gm,r_vis.id,'Bad Outcome','x'), 'bad outcome slug');
  perform pg_temp.expect('DR422', format('select record_dice_override(%L,%L,%L,null,null,%L)', story,gm,r_vis.id,'x'), 'null outcome');
  perform pg_temp.expect('DR404', format('select record_dice_override(%L,%L,%L,null,%L,%L)', fstory,gm,r_vis.id,'failure','x'), 'roll under another story id');
  perform pg_temp.expect('DR404', format('select record_dice_override(%L,%L,%L,null,%L,%L)', story,gm,gen_random_uuid(),'failure','x'), 'unknown roll');
  foreach st in array array['locked','generating','validating','published'] loop
    update turns set status=st where id=t1.id;
    perform pg_temp.expect('DR409', format('select record_dice_override(%L,%L,%L,null,%L,%L)', story,gm,r_vis.id,'failure','x'), 'turn '||st);
  end loop;
  update turns set status='failed' where id=t1.id;
  roll := null;
  o_t2 := record_dice_override(story, gm, r_vis.id, null, 'failure', 'Allowed on a failed turn.');
  update turns set status='open' where id=t1.id;
  if (select count(*) from dice_roll_events where override_id is not null and story_id=story)<>3 then raise exception 'override event count'; end if;

  ------------------------------------------------------------------------------
  -- 6. Reading and client writes
  ------------------------------------------------------------------------------
  r_foreign := pg_temp.raw(outsider, ft.id, 'f-free-1', array[6], 20, 0, fent);
  select count(*) into n from dice_rolls where story_id=story;
  select count(*) into n_ev from dice_roll_events where story_id=story;
  if n_ev < n then raise exception 'fixture: every roll has an event'; end if;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  set local role authenticated;
  denied:=false;
  begin perform count(*) from dice_rolls; exception when insufficient_privilege then denied:=true; end;
  reset role;
  raise notice 'INFO: with the helpers as granted today, a signed-in owner reading dice_rolls directly is %', case when denied then 'REFUSED (story_members policy needs a helper authenticated cannot execute); the app reads through the server' else 'allowed' end;
  grant execute on function is_story_member(uuid), is_story_owner(uuid), is_story_role(uuid,text[]) to authenticated;
  -- Matrix with the helper executable (rolled back): the policies themselves.
  foreach who in array array[owner_id,gm,player,player2,spectator,outsider] loop
    perform set_config('request.jwt.claim.sub',who::text,true);
    set local role authenticated;
    select count(*) into n2 from dice_rolls where story_id=story;
    if n2 <> (case when who in (owner_id,gm) then n when who=outsider then 0 else n - 3 end) then
      raise exception 'roll visibility wrong for %: % of %', who, n2, n; end if;
    if exists(select 1 from dice_rolls where id=r_hidden.id) is distinct from (who in (owner_id,gm)) then raise exception 'gm_only hidden roll visibility: %', who; end if;
    if exists(select 1 from dice_rolls where id=r_all.id) is distinct from (who<>outsider) then raise exception 'all_members hidden roll visibility: %', who; end if;
    if exists(select 1 from dice_rolls where id=r_vis.id) is distinct from (who<>outsider) then raise exception 'plain roll visibility: %', who; end if;
    select count(*) into n2 from dice_roll_overrides where roll_id=r_hidden.id;
    if n2 <> (case when who in (owner_id,gm) then 2 else 0 end) then raise exception 'hidden override visibility: % saw %', who, n2; end if;
    select count(*) into n2 from dice_roll_overrides where roll_id=r_vis.id;
    if n2 <> (case when who=outsider then 0 else 1 end) then raise exception 'visible override visibility: % saw %', who, n2; end if;
    select count(*) into n2 from dice_roll_events where story_id=story;
    if n2 <> (case when who=outsider then 0 else n_ev end) then raise exception 'event visibility: % saw % of %', who, n2, n_ev; end if;
    if who=outsider then
      if (select count(*) from dice_rolls)<>1 or (select count(*) from dice_roll_events where story_id=fstory)<>1 then raise exception 'foreign owner should see only own story'; end if;
    end if;
    reset role;
  end loop;
  -- No client write on any dice table, for any role, anon read refused.
  foreach who in array array[owner_id,gm,player,spectator,outsider] loop
    perform set_config('request.jwt.claim.sub',who::text,true);
    set local role authenticated;
    foreach tbl in array array['dice_rolls','dice_roll_overrides','dice_roll_events'] loop
      denied:=false; begin execute format('delete from %I',tbl); exception when insufficient_privilege then denied:=true; end;
      if not denied then raise exception 'client delete on %', tbl; end if;
      denied:=false; begin execute format('update %I set story_id=story_id',tbl); exception when insufficient_privilege then denied:=true; end;
      if not denied then raise exception 'client update on %', tbl; end if;
    end loop;
    denied:=false;
    begin insert into dice_roll_events(story_id,roll_id,event_kind) values(story,r_vis.id,'rolled'); exception when insufficient_privilege then denied:=true; end;
    if not denied then raise exception 'client insert on events'; end if;
    denied:=false;
    begin insert into dice_rolls(story_id,turn_id,turn_number,notation,dice_count,dice_sides,constant,faces,die_sum,total,request_key,input_hash,requested_via)
      values(story,t1.id,1,'1d20',1,20,0,array[20],20,20,'forged',repeat('c',64),'free'); exception when insufficient_privilege then denied:=true; end;
    if not denied then raise exception 'client insert on rolls'; end if;
    denied:=false;
    begin perform record_dice_roll(story,who,t1.id,'client-call',repeat('a',64),1,20,0,array[5],5,0,5,'[]',null,null,null,null,null,null,null,null,false,false,null,null);
    exception when insufficient_privilege then denied:=true; end;
    if not denied then raise exception 'client could call record_dice_roll'; end if;
    reset role;
  end loop;
  set local role anon;
  foreach tbl in array array['dice_rolls','dice_roll_overrides','dice_roll_events'] loop
    denied:=false; begin execute format('select 1 from %I',tbl); exception when insufficient_privilege then denied:=true; end;
    if not denied then raise exception 'anon read on %', tbl; end if;
  end loop;
  reset role;
  foreach who in array array[owner_id,gm,player,spectator,outsider] loop
    perform set_config('request.jwt.claim.sub',who::text,true);
    set local role authenticated;
    foreach fn in array array['set_story_resolution(uuid,uuid,text,jsonb)'::regprocedure,'record_dice_override(uuid,uuid,uuid,uuid,text,text)'::regprocedure] loop
      denied:=false;
      begin execute format('select %s', case when fn='set_story_resolution(uuid,uuid,text,jsonb)'::regprocedure
        then format('set_story_resolution(%L,%L,%L,%L)',story,owner_id,'single_die','{}') else format('record_dice_override(%L,%L,%L,null,%L,%L)',story,gm,r_vis.id,'x','x') end);
      exception when insufficient_privilege then denied:=true; end;
      if not denied then raise exception 'client could call %', fn; end if;
    end loop;
    reset role;
  end loop;
  revoke execute on function is_story_member(uuid), is_story_owner(uuid), is_story_role(uuid,text[]) from authenticated;

  -- Select-only by grants: as service_role, INSERT, UPDATE and DELETE are refused on each table.
  set local role service_role;
  foreach tbl in array array['dice_rolls','dice_roll_overrides','dice_roll_events'] loop
    denied:=false; begin execute format('insert into %I select * from %I where false',tbl,tbl); exception when insufficient_privilege then denied:=true; end;
    if not denied then raise exception 'service_role insert on %', tbl; end if;
    denied:=false; begin execute format('update %I set story_id=story_id',tbl); exception when insufficient_privilege then denied:=true; end;
    if not denied then raise exception 'service_role update on %', tbl; end if;
    denied:=false; begin execute format('delete from %I',tbl); exception when insufficient_privilege then denied:=true; end;
    if not denied then raise exception 'service_role delete on %', tbl; end if;
    denied:=false; begin execute format('truncate %I',tbl); exception when insufficient_privilege then denied:=true; end;
    if not denied then raise exception 'service_role truncate on %', tbl; end if;
  end loop;
  perform count(*) from dice_rolls;
  reset role;

  ------------------------------------------------------------------------------
  -- 7. Lifecycle: deletes keep working and keep the audit rows they should
  ------------------------------------------------------------------------------
  -- A second story with its own roll, override and event: deleting it removes them all.
  roll := pg_temp.raw(owner_id, t2.id, 's2-chk', array[14], 20, 0, ent2, null, 'lockpick', false, false, null, story2);
  o_t2 := record_dice_override(story2, owner_id, roll.id, null, 'failure', 'Story two override.');
  o_t2 := record_dice_override(story2, owner_id, roll.id, o_t2.id, 'success', 'Story two chain, second link.');
  if (select count(*) from dice_rolls where story_id=story2)<>1 or (select count(*) from dice_roll_events where story_id=story2)<>3 then
    raise exception 'story two fixture'; end if;
  delete from stories where id=story2;
  set constraints all immediate;
  if exists(select 1 from dice_rolls where story_id=story2) or exists(select 1 from dice_roll_overrides where story_id=story2)
     or exists(select 1 from dice_roll_events where story_id=story2) then raise exception 'story delete left dice rows'; end if;
  if (select count(*) from dice_rolls where story_id=fstory)<>1 then raise exception 'story delete touched another story'; end if;

  -- Deleting a submission nulls only submission_id; the roll and its turn number stay.
  delete from submissions where id=sub1;
  set constraints all immediate;
  select * into roll from dice_rolls where id=r_hidden.id;
  if not found or roll.submission_id is not null or roll.turn_number<>1 or roll.turn_id<>t1.id or roll.entity_id<>ent_p or not roll.binding
     or roll.faces<>array[15] then raise exception 'submission delete: %', to_jsonb(roll); end if;
  if (select count(*) from dice_roll_overrides where roll_id=r_hidden.id)<>2 then raise exception 'override lost with submission'; end if;
  -- That roll no longer pins a binding slot to a submission that no longer exists.
  if not exists (select 1 from dice_rolls where id=r_hidden.id and binding and submission_id is null) then raise exception 'binding roll lost its flag with the submission'; end if;
  -- Deleting an entity nulls only entity_id.
  delete from entities where id=ent_p;
  set constraints all immediate;
  select * into roll from dice_rolls where id=r_hidden.id;
  if roll.entity_id is not null or roll.turn_id<>t1.id then raise exception 'entity delete: %', to_jsonb(roll); end if;
  -- Deleting an account nulls the actor columns and keeps the rows.
  select count(*) into n from dice_rolls where requested_by=player;
  if n=0 then raise exception 'fixture: player has no rolls'; end if;
  delete from auth.users where id=player;
  set constraints all immediate;
  if exists(select 1 from dice_rolls where requested_by=player) or (select count(*) from dice_rolls where requested_by is null and requested_via='free')<n then
    raise exception 'account delete did not null requested_by'; end if;
  if exists(select 1 from dice_roll_events where actor_id=player) then raise exception 'account delete left actor_id'; end if;
  -- Deleting a turn nulls turn_id on rolls and events; turn_number stays; cascades still work.
  select count(*) into n from dice_rolls where turn_id=t1.id;
  select count(*) into n2 from dice_roll_events where turn_id=t1.id;
  if n=0 or n2=0 then raise exception 'fixture: turn has no rolls'; end if;
  -- Other submissions of the turn go first: rows created in this same transaction are re-checked
  -- by their foreign keys when updated, which a committed row would not be (test artifact only).
  delete from submissions where turn_id=t1.id;
  delete from turns where id=t1.id;
  set constraints all immediate;
  if exists(select 1 from dice_rolls where turn_id=t1.id) or exists(select 1 from dice_roll_events where turn_id=t1.id) then
    raise exception 'turn delete left turn_id'; end if;
  if (select count(*) from dice_rolls where story_id=story and turn_id is null and turn_number=1)<n then raise exception 'turn delete lost rolls or turn_number'; end if;
  if (select count(*) from dice_roll_events where story_id=story and turn_id is null)<n2 then raise exception 'turn delete lost events'; end if;
  perform pg_temp.expect('DR409', format('select record_dice_override(%L,%L,%L,%L,%L,%L)', story,gm,r_vis.id,o_t2.id,'failure','Turn is gone'), 'override after the turn was deleted');
  -- Finally the whole story, with rolls, overrides and events still attached.
  if (select count(*) from dice_roll_overrides where story_id=story)<3 then raise exception 'fixture: overrides missing'; end if;
  delete from stories where id=story;
  set constraints all immediate;
  if exists(select 1 from dice_rolls where story_id=story) or exists(select 1 from dice_roll_overrides where story_id=story)
     or exists(select 1 from dice_roll_events where story_id=story) then raise exception 'story delete left dice rows'; end if;
  if (select count(*) from dice_rolls where story_id=fstory)<>1 or (select count(*) from dice_roll_events where story_id=fstory)<>1 then
    raise exception 'story delete touched the other story'; end if;

  ------------------------------------------------------------------------------
  -- 8. Regressions, all under set constraints all immediate
  ------------------------------------------------------------------------------
  -- 8a. As service_role, deleting a submission, an entity, a turn, an account and a story
  -- still succeeds with rolls attached: referential actions do not run as the caller.
  insert into stories(id,owner_id,title,content_rating) values(story3,owner_id,'Dice three','teen');
  insert into story_members(story_id,user_id,role) values(story3,owner_id,'owner'),(story3,u3,'gm'),(story3,u4,'gm');
  insert into entities(id,story_id,type,name,data) values(e3,story3,'character','Three','{}');
  insert into turns(story_id,turn_number) values(story3,1) returning * into t3;
  insert into submissions(story_id,turn_id,user_id,content) values(story3,t3.id,owner_id,'Act three') returning id into sub3;
  roll := pg_temp.raw(u3, t3.id, 's3-chk', array[14], 20, 0, e3, sub3, 'lockpick', true, false);
  o1 := record_dice_override(story3, u4, roll.id, null, 'failure', 'Override by an account that is later deleted.');
  grant delete on submissions, entities, turns, stories to service_role;
  set local role service_role;
  delete from submissions where id=sub3;
  delete from entities where id=e3;
  reset role;
  set constraints all immediate;
  select * into again from dice_rolls where id=roll.id;
  if again.submission_id is not null or again.entity_id is not null or again.turn_id<>t3.id or not again.binding then
    raise exception 'service_role submission/entity delete: %', to_jsonb(again); end if;
  -- The override author's account goes: the override and its event stay, the author is nulled.
  delete from auth.users where id=u4;
  set constraints all immediate;
  select * into o2 from dice_roll_overrides where id=o1.id;
  if not found or o2.created_by is not null or o2.public_reason<>o1.public_reason or o2.replacement_outcome<>'failure' then
    raise exception 'override author delete: %', to_jsonb(o2); end if;
  if not exists (select 1 from dice_roll_events where override_id=o1.id and actor_id is null) then raise exception 'override event after author delete'; end if;
  -- The roll author goes too.
  delete from auth.users where id=u3;
  set constraints all immediate;
  if (select requested_by from dice_rolls where id=roll.id) is not null then raise exception 'roll author delete'; end if;
  set local role service_role;
  delete from turns where id=t3.id;
  delete from stories where id=story3;
  reset role;
  set constraints all immediate;
  revoke delete on submissions, entities, turns, stories from service_role;
  if exists(select 1 from dice_rolls where story_id=story3) or exists(select 1 from dice_roll_overrides where story_id=story3)
     or exists(select 1 from dice_roll_events where story_id=story3) then raise exception 'service_role story delete left dice rows'; end if;

  -- 8b. Archive plus delete_chapter with rolls attached: the purge removes the chapter and its
  -- orphan published turn; the rolls stay with turn_id nulled and turn_number kept.
  insert into stories(id,owner_id,title,content_rating,current_turn) values(story4,owner_id,'Dice four','teen',1);
  insert into story_members(story_id,user_id,role) values(story4,owner_id,'owner');
  insert into chapters(id,story_id,turn_number,turn_mode,prose) values(gen_random_uuid(),story4,1,'freeform','Chapter one.') returning id into ch4;
  insert into turns(story_id,turn_number,mode,status) values(story4,1,'freeform','open') returning * into t4;
  roll := pg_temp.raw(owner_id, t4.id, 's4-chk', array[11], 20, 0, null, null, 'lockpick', false, false);
  o1 := record_dice_override(story4, owner_id, roll.id, null, 'failure', 'Attached to a purged turn.');
  update turns set status='published' where id=t4.id;
  perform archive_chapter(ch4, owner_id);
  set constraints all immediate;
  perform delete_chapter(ch4, owner_id);
  set constraints all immediate;
  if exists(select 1 from chapters where id=ch4) or exists(select 1 from turns where id=t4.id) then raise exception 'delete_chapter did not purge'; end if;
  select * into again from dice_rolls where id=roll.id;
  if not found or again.turn_id is not null or again.turn_number<>1 or again.faces<>array[11] then raise exception 'rolls after delete_chapter: %', to_jsonb(again); end if;
  if not exists(select 1 from dice_roll_overrides where roll_id=roll.id) or not exists(select 1 from dice_roll_events where roll_id=roll.id and turn_id is null) then
    raise exception 'override or events lost with delete_chapter'; end if;
  perform pg_temp.expect('DR409', format('select record_dice_override(%L,%L,%L,%L,%L,%L)', story4,owner_id,roll.id,o1.id,'success','Turn is gone'), 'override after delete_chapter');

  raise notice 'dice_resolution.sql: all checks passed';
end $$;

rollback;
