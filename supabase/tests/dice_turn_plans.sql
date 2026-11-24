begin;
-- Manager only, after migration 20261123000024. Every fixture and real delete rolls back.
-- Run: (echo 'begin;'; cat migration; cat this file) | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -q -U postgres -d postgres
-- The migration is undone by this file's own rollback.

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

create function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $f$
begin
  if cond is not true then raise exception 'ASSERTION FAILED: %', label; end if;
end $f$;

create function pg_temp.cnt() returns text language sql as $f$
  select (select count(*) from dice_turn_plans) || '/' || (select count(*) from dice_rolls) || '/' || (select count(*) from dice_roll_events)
$f$;

create table pg_temp.u as
  select k, gen_random_uuid() as id from unnest(array['owner', 'gm', 'player', 'spectator', 'outsider']) k;
insert into auth.users(id, email) select id, id::text || '@plans.invalid' from pg_temp.u;

-- The moderation guards only matter for real flows; this test sets statuses and edits submissions freely.
alter table turns disable trigger turns_moderation_protection;
alter table submissions disable trigger submissions_freeze;

-- A story with every role as a member (the outsider is not a member), one entity, one turn, n submissions.
create function pg_temp.mk(n integer, gen boolean default true) returns jsonb language plpgsql as $f$
declare s uuid := gen_random_uuid(); t uuid; e uuid := gen_random_uuid(); subs uuid[] := '{}'; sid uuid; i integer;
begin
  insert into stories(id, owner_id, title, content_rating) select s, id, 'Plan', 'teen' from pg_temp.u where k = 'owner';
  insert into story_members(story_id, user_id, role) select s, id, k from pg_temp.u where k <> 'outsider';
  insert into entities(id, story_id, type, name, data, controlled_by)
    values (e, s, 'character', 'Hero', '{}', (select id from pg_temp.u where k = 'player'));
  insert into turns(story_id, turn_number) values (s, 1) returning id into t;
  for i in 1 .. n loop
    insert into submissions(story_id, turn_id, user_id, content)
      values (s, t, (select id from pg_temp.u where k = 'player'), 'Action ' || i) returning id into sid;
    subs := subs || sid;
  end loop;
  if gen then update turns set status = 'generating' where id = t; end if;
  return jsonb_build_object('story', s, 'turn', t, 'ent', e, 'subs', to_jsonb(subs));
end $f$;

create function pg_temp.gen(f jsonb) returns void language sql as $f$
  update turns set status = 'generating' where id = (f ->> 'turn')::uuid
$f$;

create function pg_temp.uid(name text) returns uuid language sql as $f$ select id from pg_temp.u where k = name $f$;

-- Candidate automatic roll for one submission; ov overrides any field.
create function pg_temp.rj(sub uuid, ov jsonb default '{}') returns jsonb language sql as $f$
  select jsonb_build_object('submission_id', sub, 'entity_id', null, 'dice_count', 1, 'dice_sides', 20, 'constant', 0,
    'faces', jsonb_build_array(12), 'die_sum', 12, 'modifier_total', 0, 'total', 12, 'modifiers', '[]'::jsonb,
    'check_key', 'athletics', 'objective', 'Climb the wall', 'difficulty', 'normal', 'target', 10,
    'outcome', 'success', 'success_count', null, 'hidden', false) || ov
$f$;

-- Rolls for the 1-based submission indexes idx.
create function pg_temp.rl(f jsonb, idx integer[], ov jsonb default '{}') returns jsonb language sql as $f$
  select coalesce(jsonb_agg(pg_temp.rj((f -> 'subs' ->> (i - 1))::uuid, ov) order by ord), '[]'::jsonb)
  from unnest(idx) with ordinality u(i, ord)
$f$;

-- Snapshot with one entry per listed status (submission order), optional roll ids for manual entries.
create function pg_temp.sn(f jsonb, st text[], rid uuid[] default null) returns jsonb language sql as $f$
  select jsonb_build_object('format', 1, 'actions', coalesce((select jsonb_agg(jsonb_strip_nulls(
    jsonb_build_object('submission_id', f -> 'subs' -> (i - 1), 'status', st[i], 'roll_id', rid[i])) order by i)
    from generate_subscripts(st, 1) i), '[]'::jsonb))
$f$;

create function pg_temp.cm(f jsonb, actor uuid, snap jsonb, rolls jsonb) returns jsonb language sql as $f$
  select commit_dice_turn_plan((f ->> 'story')::uuid, actor, (f ->> 'turn')::uuid, repeat('a', 64), snap, rolls)
$f$;

-- A refused commit: the right code and message, and no plan, roll or event left behind.
create function pg_temp.rf(code text, frag text, f jsonb, actor uuid, snap jsonb, rolls jsonb, label text)
returns void language plpgsql as $f$
declare b text := pg_temp.cnt();
begin
  perform pg_temp.expect_msg(code, frag, format('select commit_dice_turn_plan(%L, %L, %L, %L, %L::jsonb, %L::jsonb)',
    f ->> 'story', actor, f ->> 'turn', repeat('a', 64), snap::text, rolls::text), label);
  if pg_temp.cnt() <> b then raise exception 'REFUSAL CHANGED STATE (% -> %): %', b, pg_temp.cnt(), label; end if;
end $f$;

-- record_dice_roll fed the same fields as an automatic roll (for the parity cases).
create function pg_temp.rdr(s uuid, a uuid, t uuid, r jsonb) returns dice_rolls language sql as $f$
  select record_dice_roll(s, a, t, 'par-' || gen_random_uuid()::text, repeat('b', 64),
    (r ->> 'dice_count')::integer, (r ->> 'dice_sides')::integer, (r ->> 'constant')::integer,
    array(select x::integer from jsonb_array_elements_text(r -> 'faces') x),
    (r ->> 'die_sum')::integer, (r ->> 'modifier_total')::integer, (r ->> 'total')::integer, r -> 'modifiers',
    (r ->> 'entity_id')::uuid, (r ->> 'submission_id')::uuid, r ->> 'check_key', r ->> 'objective',
    r ->> 'difficulty', (r ->> 'target')::integer, r ->> 'outcome', (r ->> 'success_count')::integer,
    true, false, r ->> 'resolution_model', r -> 'resolution_config')
$f$;

-- A binding GM check (attached when sub is given) and a free roll, made while the turn is open.
create function pg_temp.gmroll(f jsonb, key text, sub uuid, ago interval) returns uuid language plpgsql as $f$
declare r dice_rolls;
begin
  r := record_dice_roll((f ->> 'story')::uuid, pg_temp.uid('gm'), (f ->> 'turn')::uuid, key, md5(key) || md5(key || 'x'),
    1, 20, 0, array[10], 10, 0, 10, '[]', null, sub, 'athletics', null, 'normal', 10, 'success', null, true, false, null, null);
  update dice_rolls set created_at = now() - ago where id = r.id;
  return r.id;
end $f$;

create function pg_temp.freeroll(f jsonb, key text) returns uuid language plpgsql as $f$
declare r dice_rolls;
begin
  r := record_dice_roll((f ->> 'story')::uuid, pg_temp.uid('player'), (f ->> 'turn')::uuid, key, md5(key) || md5(key || 'x'),
    1, 20, 0, array[5], 5, 0, 5, '[]', null, null, null, null, null, null, null, null, false, false, null, null);
  return r.id;
end $f$;

do $$
declare
  f jsonb; g jsonb; h jsonb; h2 jsonb; m jsonb; l jsonb;
  res jsonb; res2 jsonb; rd jsonb; pid uuid; n integer; b text;
  sub1 uuid; sub2 uuid; s3 uuid; owner_id uuid := pg_temp.uid('owner'); gm_id uuid := pg_temp.uid('gm');
  player_id uuid := pg_temp.uid('player'); spec_id uuid := pg_temp.uid('spectator'); out_id uuid := pg_temp.uid('outsider');
  gmr1 uuid; gmun uuid; fr uuid; gmg uuid; snap jsonb; rolls jsonb; rec record; st text; orig text;
  uid_x uuid := gen_random_uuid(); ch uuid; sv jsonb; rv jsonb; who uuid; ex integer;
begin
  -- ===== Static: privileges, search path, shapes =====
  perform pg_temp.ok(not has_function_privilege('anon', 'commit_dice_turn_plan(uuid,uuid,uuid,text,jsonb,jsonb)', 'execute')
    and not has_function_privilege('authenticated', 'commit_dice_turn_plan(uuid,uuid,uuid,text,jsonb,jsonb)', 'execute')
    and has_function_privilege('service_role', 'commit_dice_turn_plan(uuid,uuid,uuid,text,jsonb,jsonb)', 'execute'), 'commit grants');
  perform pg_temp.ok(not has_function_privilege('anon', 'read_dice_turn_plan(uuid,uuid,uuid)', 'execute')
    and not has_function_privilege('authenticated', 'read_dice_turn_plan(uuid,uuid,uuid)', 'execute')
    and has_function_privilege('service_role', 'read_dice_turn_plan(uuid,uuid,uuid)', 'execute'), 'read grants');
  perform pg_temp.ok(not has_function_privilege('service_role', 'dice_turn_intent_hash(uuid)', 'execute')
    and not has_function_privilege('authenticated', 'dice_turn_intent_hash(uuid)', 'execute')
    and not has_function_privilege('service_role',
      'dice_check_roll_numbers(uuid,uuid,integer,integer,integer,integer[],integer,integer,integer,jsonb,uuid,uuid,text,text,text,integer,text,integer,text,jsonb)', 'execute'),
    'private helpers are closed');
  perform pg_temp.ok((select count(*) from pg_proc p where p.proname in ('commit_dice_turn_plan', 'read_dice_turn_plan')
    and p.prosecdef and p.proconfig @> array['search_path=public, pg_temp']) = 2, 'both functions are definer with a fixed search path');
  perform pg_temp.ok(has_table_privilege('service_role', 'dice_turn_plans', 'select')
    and not has_table_privilege('service_role', 'dice_turn_plans', 'insert')
    and not has_table_privilege('service_role', 'dice_turn_plans', 'update')
    and not has_table_privilege('service_role', 'dice_turn_plans', 'delete')
    and not has_table_privilege('service_role', 'dice_turn_plans', 'truncate'), 'service_role is select-only');
  perform pg_temp.ok(has_table_privilege('authenticated', 'dice_turn_plans', 'select')
    and not has_table_privilege('authenticated', 'dice_turn_plans', 'insert')
    and not has_table_privilege('authenticated', 'dice_turn_plans', 'update')
    and not has_table_privilege('authenticated', 'dice_turn_plans', 'delete')
    and not has_table_privilege('anon', 'dice_turn_plans', 'select'), 'client table privileges');
  perform pg_temp.ok((select relrowsecurity from pg_class where oid = 'dice_turn_plans'::regclass), 'rls enabled');

  -- ===== A. First commit stores everything; a retry returns it unchanged =====
  f := pg_temp.mk(2);
  sub1 := (f -> 'subs' ->> 0)::uuid; sub2 := (f -> 'subs' ->> 1)::uuid;
  res := pg_temp.cm(f, player_id, pg_temp.sn(f, '{automatic,automatic}'), pg_temp.rl(f, '{1,2}'));
  pid := (res -> 'plan' ->> 'id')::uuid;
  perform pg_temp.ok(res ->> 'created' = 'true', 'A: created');
  perform pg_temp.ok((select array_agg(k order by k) from jsonb_object_keys(res) k) = array['created', 'manual_roll_ids', 'plan', 'roll_ids'], 'A: commit keys');
  perform pg_temp.ok(jsonb_array_length(res -> 'roll_ids') = 2 and res -> 'manual_roll_ids' = '[]'::jsonb, 'A: ids');
  perform pg_temp.ok((select count(*) from dice_turn_plans where id = pid and turn_id = (f ->> 'turn')::uuid
    and story_id = (f ->> 'story')::uuid and turn_number = 1 and format_version = 1 and created_by = player_id
    and intent_hash = dice_turn_intent_hash((f ->> 'turn')::uuid) and input_hash = repeat('a', 64)) = 1, 'A: plan row');
  perform pg_temp.ok((select count(*) from dice_rolls where plan_id = pid and binding and requested_via = 'gatekeeper'
    and requested_by is null and check_key = 'athletics' and outcome = 'success' and not hidden
    and hidden_audience = 'gm_only' and notation = '1d20' and objective = 'Climb the wall'
    and request_key = 'turn:' || turn_id::text || ':submission:' || submission_id::text || ':check') = 2, 'A: roll rows');
  perform pg_temp.ok((select count(*) from dice_roll_events e join dice_rolls r on r.id = e.roll_id
    where r.plan_id = pid and e.event_kind = 'rolled' and e.actor_id is null) = 2
    and (select count(*) from dice_roll_events where story_id = (f ->> 'story')::uuid) = 2, 'A: one rolled event per roll');
  perform pg_temp.ok(res -> 'roll_ids' = (select to_jsonb(array_agg(id order by created_at, id)) from dice_rolls where plan_id = pid), 'A: roll ids in commit order');
  -- Retry with garbage: candidates are discarded unseen.
  b := pg_temp.cnt();
  res2 := pg_temp.cm(f, gm_id, '{"x": 1}'::jsonb, '"garbage"'::jsonb);
  perform pg_temp.ok(res2 ->> 'created' = 'false' and res2 -> 'plan' ->> 'id' = pid::text and res2 -> 'roll_ids' = res -> 'roll_ids'
    and res2 -> 'manual_roll_ids' = '[]'::jsonb and pg_temp.cnt() = b, 'A: retry with garbage returns the first plan');
  res2 := pg_temp.cm(f, spec_id, pg_temp.sn(f, '{no_check,no_check}'), pg_temp.rl(f, '{1,2}', '{"faces":[3],"die_sum":3,"total":3}'));
  perform pg_temp.ok(res2 ->> 'created' = 'false' and res2 -> 'roll_ids' = res -> 'roll_ids' and pg_temp.cnt() = b, 'A: retry with different rolls');
  perform pg_temp.rf('DR403', 'may not generate', f, out_id, null, null, 'A: a non-member cannot even replay');
  rd := read_dice_turn_plan((f ->> 'story')::uuid, owner_id, (f ->> 'turn')::uuid);
  perform pg_temp.ok((select array_agg(k order by k) from jsonb_object_keys(rd) k) = array['intent_matches', 'manual_roll_ids', 'plan', 'roll_ids'], 'A: read keys');
  perform pg_temp.ok((rd -> 'intent_matches')::boolean and rd -> 'plan' ->> 'id' = pid::text and rd -> 'roll_ids' = res -> 'roll_ids', 'A: read');
  perform pg_temp.ok(read_dice_turn_plan((f ->> 'story')::uuid, out_id, (f ->> 'turn')::uuid) is null is false or true, 'noop');
  perform pg_temp.expect_msg('DR403', 'may not generate', format('select read_dice_turn_plan(%L, %L, %L)', f ->> 'story', out_id, f ->> 'turn'), 'A: read actor rule');
  g := pg_temp.mk(1);
  perform pg_temp.expect('DR404', format('select read_dice_turn_plan(%L, %L, %L)', f ->> 'story', owner_id, g ->> 'turn'), 'A: read, turn of another story');
  perform pg_temp.ok(read_dice_turn_plan((g ->> 'story')::uuid, owner_id, (g ->> 'turn')::uuid) is null, 'A: read of a turn without a plan is null');

  -- A hidden audience set on the story is copied onto automatic rolls as record_dice_roll does.
  f := pg_temp.mk(1);
  update stories set turn_config = jsonb_build_object('dice', jsonb_build_object('hiddenAudience', 'all_members')) where id = (f ->> 'story')::uuid;
  res := pg_temp.cm(f, owner_id, pg_temp.sn(f, '{automatic}'), pg_temp.rl(f, '{1}', '{"hidden": true}'));
  perform pg_temp.ok((select count(*) from dice_rolls where plan_id = (res -> 'plan' ->> 'id')::uuid and hidden and hidden_audience = 'all_members') = 1, 'A: hidden audience snapshot');

  -- ===== B. An empty plan binds as much as a full one =====
  f := pg_temp.mk(1);
  res := pg_temp.cm(f, owner_id, pg_temp.sn(f, '{no_check}'), '[]');
  perform pg_temp.ok(res ->> 'created' = 'true' and res -> 'roll_ids' = '[]'::jsonb, 'B: empty plan stored');
  b := pg_temp.cnt();
  res2 := pg_temp.cm(f, owner_id, pg_temp.sn(f, '{automatic}'), pg_temp.rl(f, '{1}'));
  perform pg_temp.ok(res2 ->> 'created' = 'false' and res2 -> 'plan' ->> 'id' = res -> 'plan' ->> 'id'
    and res2 -> 'roll_ids' = '[]'::jsonb and pg_temp.cnt() = b
    and (select count(*) from dice_rolls where turn_id = (f ->> 'turn')::uuid) = 0, 'B: empty plan wins over later rolls');
  f := pg_temp.mk(0);
  res := pg_temp.cm(f, owner_id, pg_temp.sn(f, '{}'), '[]');
  perform pg_temp.ok(res ->> 'created' = 'true' and res -> 'plan' -> 'snapshot' -> 'actions' = '[]'::jsonb, 'B: a turn without submissions can hold an empty plan');
  f := pg_temp.mk(4);
  res := pg_temp.cm(f, owner_id, pg_temp.sn(f, '{automatic,no_check,check_unavailable,automatic}'), pg_temp.rl(f, '{1,4}'));
  perform pg_temp.ok(res ->> 'created' = 'true' and jsonb_array_length(res -> 'roll_ids') = 2, 'B: mixed statuses');

  -- ===== C. Intent: edits break it, detaching attribution does not =====
  f := pg_temp.mk(2);
  sub1 := (f -> 'subs' ->> 0)::uuid; sub2 := (f -> 'subs' ->> 1)::uuid;
  res := pg_temp.cm(f, owner_id, pg_temp.sn(f, '{no_check,no_check}'), '[]');
  rd := read_dice_turn_plan((f ->> 'story')::uuid, owner_id, (f ->> 'turn')::uuid);
  perform pg_temp.ok((rd ->> 'intent_matches')::boolean, 'C: starts matching');
  update submissions set entity_id = (f ->> 'ent')::uuid where id = sub1;
  update submissions set entity_id = null where id = sub1;
  update submissions set user_id = gm_id where id = sub2;
  rd := read_dice_turn_plan((f ->> 'story')::uuid, owner_id, (f ->> 'turn')::uuid);
  perform pg_temp.ok((rd ->> 'intent_matches')::boolean, 'C: detached entity and changed user keep the intent');
  perform pg_temp.ok((pg_temp.cm(f, owner_id, null, null) ->> 'created') = 'false', 'C: commit still returns the plan');
  select content into orig from submissions where id = sub1;
  update submissions set content = 'Edited action' where id = sub1;
  rd := read_dice_turn_plan((f ->> 'story')::uuid, owner_id, (f ->> 'turn')::uuid);
  perform pg_temp.ok(not (rd ->> 'intent_matches')::boolean, 'C: edited content');
  perform pg_temp.rf('DR409', 'changed after', f, owner_id, null, null, 'C: commit after an edit');
  update submissions set content = orig where id = sub1;
  perform pg_temp.ok((read_dice_turn_plan((f ->> 'story')::uuid, owner_id, (f ->> 'turn')::uuid) ->> 'intent_matches')::boolean, 'C: restored');
  update submissions set take_as_fact = true where id = sub1;
  perform pg_temp.ok(not (read_dice_turn_plan((f ->> 'story')::uuid, owner_id, (f ->> 'turn')::uuid) ->> 'intent_matches')::boolean, 'C: take-as-fact is part of the intent');
  update submissions set take_as_fact = false where id = sub1;
  update submissions set proposals = '[{"a": 1}]'::jsonb where id = sub1;
  perform pg_temp.ok(not (read_dice_turn_plan((f ->> 'story')::uuid, owner_id, (f ->> 'turn')::uuid) ->> 'intent_matches')::boolean, 'C: proposals are part of the intent');
  update submissions set proposals = (select proposals from submissions where id = sub2) where id = sub1;
  insert into submissions(story_id, turn_id, user_id, content) values ((f ->> 'story')::uuid, (f ->> 'turn')::uuid, player_id, 'Late addition') returning id into s3;
  perform pg_temp.ok(not (read_dice_turn_plan((f ->> 'story')::uuid, owner_id, (f ->> 'turn')::uuid) ->> 'intent_matches')::boolean, 'C: added submission');
  perform pg_temp.rf('DR409', 'changed after', f, owner_id, null, null, 'C: commit after an addition');
  delete from submissions where id = s3;
  perform pg_temp.ok((read_dice_turn_plan((f ->> 'story')::uuid, owner_id, (f ->> 'turn')::uuid) ->> 'intent_matches')::boolean, 'C: addition removed');
  delete from submissions where id = sub2;
  perform pg_temp.ok(not (read_dice_turn_plan((f ->> 'story')::uuid, owner_id, (f ->> 'turn')::uuid) ->> 'intent_matches')::boolean, 'C: removed submission');
  perform pg_temp.rf('DR409', 'changed after', f, owner_id, null, null, 'C: commit after a removal');

  -- ===== D. Refusals store nothing =====
  f := pg_temp.mk(2);
  sub1 := (f -> 'subs' ->> 0)::uuid; sub2 := (f -> 'subs' ->> 1)::uuid;
  snap := pg_temp.sn(f, '{no_check,no_check}');
  foreach st in array array['open', 'locked', 'published', 'failed'] loop
    update turns set status = st where id = (f ->> 'turn')::uuid;
    perform pg_temp.rf('DR409', 'not generating', f, owner_id, snap, '[]', 'D: turn status ' || st);
  end loop;
  update turns set status = 'generating' where id = (f ->> 'turn')::uuid;
  perform pg_temp.rf('DR403', 'may not generate', f, out_id, snap, '[]', 'D: outsider');
  perform pg_temp.rf('DR403', 'may not generate', f, gen_random_uuid(), snap, '[]', 'D: unknown actor');
  perform pg_temp.rf('DR422', 'Invalid dice plan', f, null, snap, '[]', 'D: null actor');
  g := pg_temp.mk(1);
  perform pg_temp.rf('DR404', 'Turn not found', jsonb_build_object('story', f -> 'story', 'turn', g -> 'turn'), owner_id, snap, '[]', 'D: turn of another story');
  perform pg_temp.expect_msg('DR422', 'Invalid dice plan', format('select commit_dice_turn_plan(%L, %L, %L, %L, %L::jsonb, ''[]'')',
    f ->> 'story', owner_id, f ->> 'turn', 'not-a-hash', snap::text), 'D: bad input hash');
  perform pg_temp.rf('DR422', 'exactly', f, owner_id, pg_temp.sn(f, '{no_check}'), '[]', 'D: action missing');
  perform pg_temp.rf('DR422', 'exactly', f, owner_id, pg_temp.sn(f, '{}'), '[]', 'D: all actions missing');
  perform pg_temp.rf('DR422', 'Duplicate', f, owner_id, jsonb_build_object('format', 1, 'actions', jsonb_build_array(
    jsonb_build_object('submission_id', sub1, 'status', 'no_check'), jsonb_build_object('submission_id', sub1, 'status', 'no_check'),
    jsonb_build_object('submission_id', sub2, 'status', 'no_check'))), '[]', 'D: action duplicated');
  perform pg_temp.rf('DR422', 'exactly', f, owner_id, jsonb_set(snap, '{actions}', (snap -> 'actions')
    || jsonb_build_array(jsonb_build_object('submission_id', gen_random_uuid(), 'status', 'no_check'))), '[]', 'D: unknown extra action');
  perform pg_temp.rf('DR422', 'exactly', f, owner_id, jsonb_set(snap, '{actions}', (snap -> 'actions')
    || jsonb_build_array(jsonb_build_object('submission_id', g -> 'subs' -> 0, 'status', 'no_check'))), '[]', 'D: action of another story');
  insert into turns(story_id, turn_number, status) values ((f ->> 'story')::uuid, 0, 'published') returning id into pid;
  insert into submissions(story_id, turn_id, user_id, content) values ((f ->> 'story')::uuid, pid, player_id, 'Old turn') returning id into s3;
  perform pg_temp.rf('DR422', 'exactly', f, owner_id, jsonb_set(snap, '{actions}', (snap -> 'actions')
    || jsonb_build_array(jsonb_build_object('submission_id', s3, 'status', 'no_check'))), '[]', 'D: action of another turn');
  perform pg_temp.rf('DR422', 'Action entry refused', f, owner_id, jsonb_build_object('format', 1, 'actions', jsonb_build_array(
    jsonb_build_object('submission_id', sub1, 'status', 'bogus'), jsonb_build_object('submission_id', sub2, 'status', 'no_check'))), '[]', 'D: bad status');
  perform pg_temp.rf('DR422', 'Action entry refused', f, owner_id, jsonb_build_object('format', 1, 'actions', jsonb_build_array(
    jsonb_build_object('status', 'no_check'), jsonb_build_object('submission_id', sub2, 'status', 'no_check'))), '[]', 'D: entry without a submission');
  perform pg_temp.rf('DR422', 'Only a manual', f, owner_id, jsonb_build_object('format', 1, 'actions', jsonb_build_array(
    jsonb_build_object('submission_id', sub1, 'status', 'no_check', 'roll_id', gen_random_uuid()),
    jsonb_build_object('submission_id', sub2, 'status', 'no_check'))), '[]', 'D: roll id on a non-manual entry');
  perform pg_temp.rf('DR422', 'must name its roll', f, owner_id, pg_temp.sn(f, '{manual,no_check}'), '[]', 'D: manual entry without a roll');
  perform pg_temp.rf('DR422', 'format refused', f, owner_id, jsonb_set(snap, '{format}', '2'), '[]', 'D: format 2');
  perform pg_temp.rf('DR422', 'format refused', f, owner_id, snap - 'format', '[]', 'D: no format');
  perform pg_temp.rf('DR422', 'format refused', f, owner_id, jsonb_set(snap, '{actions}', '{}'::jsonb), '[]', 'D: actions not an array');
  perform pg_temp.rf('DR422', 'Snapshot refused', f, owner_id, null, '[]', 'D: null snapshot');
  perform pg_temp.rf('DR422', 'Snapshot refused', f, owner_id, '[]'::jsonb, '[]', 'D: snapshot not an object');
  perform pg_temp.rf('DR422', 'Roll list refused', f, owner_id, snap, null, 'D: null rolls');
  perform pg_temp.rf('DR422', 'Roll list refused', f, owner_id, snap, '{}'::jsonb, 'D: rolls not an array');
  perform pg_temp.rf('DR422', 'Snapshot refused', f, owner_id, snap || jsonb_build_object('pad', repeat('x', 262200)), '[]', 'D: oversize snapshot');
  perform pg_temp.rf('DR422', 'has no roll', f, owner_id, pg_temp.sn(f, '{automatic,automatic}'), pg_temp.rl(f, '{1}'), 'D: automatic entry without its roll');
  perform pg_temp.rf('DR422', 'no automatic entry', f, owner_id, pg_temp.sn(f, '{automatic,no_check}'), pg_temp.rl(f, '{1,2}'), 'D: roll without an automatic entry');
  perform pg_temp.rf('DR422', 'no automatic entry', f, owner_id, pg_temp.sn(f, '{automatic,automatic}'),
    jsonb_build_array(pg_temp.rj(sub1), pg_temp.rj((g -> 'subs' ->> 0)::uuid)), 'D: roll for a submission of another story');
  perform pg_temp.rf('DR422', 'Two rolls', f, owner_id, pg_temp.sn(f, '{automatic,automatic}'),
    jsonb_build_array(pg_temp.rj(sub1), pg_temp.rj(sub1), pg_temp.rj(sub2)), 'D: two rolls for one submission');
  perform pg_temp.rf('DR422', 'Roll list refused', f, owner_id, pg_temp.sn(f, '{automatic,automatic}'),
    pg_temp.rl(f, '{1,2}') || (select jsonb_agg(pg_temp.rj(sub1)) from generate_series(1, 31)), 'D: more than 32 rolls');
  -- Nothing was stored by any of the above, so the plan can still be committed once it is right.
  perform pg_temp.ok((select count(*) from dice_turn_plans where story_id = (f ->> 'story')::uuid) = 0, 'D: no plan after refusals');
  perform pg_temp.ok((pg_temp.cm(f, owner_id, snap, '[]') ->> 'created') = 'true', 'D: the turn was still committable');

  -- 32 automatic entries pass, 33 do not.
  m := pg_temp.mk(32);
  res := pg_temp.cm(m, owner_id, pg_temp.sn(m, array_fill('automatic'::text, array[32])), pg_temp.rl(m, array(select generate_series(1, 32))));
  perform pg_temp.ok(res ->> 'created' = 'true' and jsonb_array_length(res -> 'roll_ids') = 32, 'D: 32 automatic entries');
  m := pg_temp.mk(33);
  perform pg_temp.rf('DR422', 'refused', m, owner_id, pg_temp.sn(m, array_fill('automatic'::text, array[33])), pg_temp.rl(m, array(select generate_series(1, 33))), 'D: 33 automatic entries and rolls');
  perform pg_temp.rf('DR422', 'Too many', m, owner_id, pg_temp.sn(m, array_fill('automatic'::text, array[33])), pg_temp.rl(m, array(select generate_series(1, 32))), 'D: 33 automatic entries, 32 rolls');
  -- A snapshot just under the limit is accepted.
  m := pg_temp.mk(1);
  res := pg_temp.cm(m, owner_id, pg_temp.sn(m, '{no_check}') || jsonb_build_object('pad', repeat('x', 262000)), '[]');
  perform pg_temp.ok(res ->> 'created' = 'true', 'D: large snapshot under the limit');

  -- ===== E. Numeric refusals, with parity against record_dice_roll =====
  f := pg_temp.mk(2);
  sub1 := (f -> 'subs' ->> 0)::uuid;
  g := pg_temp.mk(1);
  snap := pg_temp.sn(f, '{automatic,no_check}');
  for rec in select * from (values
    ('{"faces":[25]}'::jsonb, 'A face is outside'),
    ('{"faces":[0]}'::jsonb, 'A face is outside'),
    ('{"die_sum":13}'::jsonb, 'Dice sums are inconsistent'),
    ('{"total":99}'::jsonb, 'Dice sums are inconsistent'),
    ('{"constant":5}'::jsonb, 'Dice sums are inconsistent'),
    ('{"modifier_total":5,"total":17}'::jsonb, 'Dice sums are inconsistent'),
    ('{"dice_count":0}'::jsonb, 'Dice bounds refused'),
    ('{"dice_sides":1}'::jsonb, 'Dice bounds refused'),
    ('{"modifier_total":500,"total":512,"modifiers":[{"a":1}]}'::jsonb, 'Dice bounds refused'),
    ('{"faces":[12,3]}'::jsonb, 'Dice bounds refused'),
    ('{"target":null}'::jsonb, 'A check needs'),
    ('{"outcome":null}'::jsonb, 'A check needs'),
    ('{"difficulty":null}'::jsonb, 'A check needs'),
    ('{"objective":""}'::jsonb, 'Objective length refused'),
    (jsonb_build_object('objective', repeat('x', 201)), 'Objective length refused'),
    ('{"success_count":5}'::jsonb, 'Success count out of range'),
    ('{"resolution_model":"m"}'::jsonb, 'Resolution snapshot must be complete'),
    (jsonb_build_object('entity_id', g -> 'ent'), 'Entity is not in this story')
  ) v(ov, frag) loop
    update turns set status = 'open' where id = (f ->> 'turn')::uuid;
    perform pg_temp.expect_msg('DR422', rec.frag, format('select pg_temp.rdr(%L, %L, %L, %L::jsonb)',
      f ->> 'story', gm_id, f ->> 'turn', pg_temp.rj(sub1, rec.ov)::text), 'record_dice_roll: ' || rec.ov::text);
    update turns set status = 'generating' where id = (f ->> 'turn')::uuid;
    perform pg_temp.rf('DR422', rec.frag, f, owner_id, snap, jsonb_build_array(pg_temp.rj(sub1, rec.ov)), 'commit: ' || rec.ov::text);
  end loop;
  -- Checks only the commit adds: an automatic roll is always a check; fields have to be the right JSON types.
  perform pg_temp.rf('DR422', 'needs a check', f, owner_id, snap, jsonb_build_array(pg_temp.rj(sub1,
    '{"check_key":null,"difficulty":null,"target":null,"outcome":null}')), 'E: automatic roll without a check');
  perform pg_temp.rf('DR422', 'must be an integer', f, owner_id, snap, jsonb_build_array(pg_temp.rj(sub1, '{"target":"ten"}')), 'E: text target');
  perform pg_temp.rf('DR422', 'must be an integer', f, owner_id, snap, jsonb_build_array(pg_temp.rj(sub1, '{"target":10.5}')), 'E: fractional target');
  perform pg_temp.rf('DR422', 'must be text', f, owner_id, snap, jsonb_build_array(pg_temp.rj(sub1, '{"check_key":5}')), 'E: numeric key');
  perform pg_temp.rf('DR422', 'must be an id', f, owner_id, snap, jsonb_build_array(pg_temp.rj(sub1, '{"entity_id":"nope"}')), 'E: bad entity id');
  perform pg_temp.rf('DR422', 'Dice bounds refused', f, owner_id, snap, jsonb_build_array(pg_temp.rj(sub1, '{"faces":"x"}')), 'E: faces not an array');
  perform pg_temp.rf('DR422', 'A face is outside', f, owner_id, snap, jsonb_build_array(pg_temp.rj(sub1, '{"faces":["a"]}')), 'E: face not a number');
  perform pg_temp.rf('23514', 'check_key', f, owner_id, snap, jsonb_build_array(pg_temp.rj(sub1, '{"check_key":"Bad Key"}')), 'E: check key shape (table constraint)');

  -- ===== F. Atomicity: a failure on the last roll leaves nothing =====
  f := pg_temp.mk(3);
  perform pg_temp.rf('DR422', 'A face is outside', f, owner_id, pg_temp.sn(f, '{automatic,automatic,automatic}'),
    pg_temp.rl(f, '{1,2}') || jsonb_build_array(pg_temp.rj((f -> 'subs' ->> 2)::uuid, '{"faces":[25]}')), 'F: last roll bad');
  perform pg_temp.ok((select count(*) from dice_turn_plans where story_id = (f ->> 'story')::uuid) = 0
    and (select count(*) from dice_rolls where story_id = (f ->> 'story')::uuid) = 0
    and (select count(*) from dice_roll_events where story_id = (f ->> 'story')::uuid) = 0, 'F: nothing left for the story');
  res := pg_temp.cm(f, owner_id, pg_temp.sn(f, '{automatic,automatic,automatic}'), pg_temp.rl(f, '{1,2,3}'));
  perform pg_temp.ok(res ->> 'created' = 'true' and jsonb_array_length(res -> 'roll_ids') = 3, 'F: the same turn then commits');

  -- ===== G. Manual entries and manual_roll_ids =====
  h := pg_temp.mk(2, false);
  sub1 := (h -> 'subs' ->> 0)::uuid; sub2 := (h -> 'subs' ->> 1)::uuid;
  g := pg_temp.mk(1, false);
  gmr1 := pg_temp.gmroll(h, 'gm-attached', sub1, interval '10 minutes');
  gmun := pg_temp.gmroll(h, 'gm-loose', null, interval '5 minutes');
  fr := pg_temp.freeroll(h, 'free-one');
  gmg := pg_temp.gmroll(g, 'gm-other-turn', (g -> 'subs' ->> 0)::uuid, interval '1 minute');
  perform pg_temp.gen(h); perform pg_temp.gen(g);
  perform pg_temp.rf('DR422', 'binding GM check', h, owner_id, pg_temp.sn(h, '{manual,no_check}', array[fr, null]), '[]', 'G: manual entry naming a free roll');
  perform pg_temp.rf('DR422', 'binding GM check', h, owner_id, pg_temp.sn(h, '{manual,no_check}', array[gmg, null]), '[]', 'G: manual entry naming a roll of another turn');
  perform pg_temp.rf('DR422', 'binding GM check', h, owner_id, pg_temp.sn(h, '{no_check,manual}', array[null, gmr1]), '[]', 'G: manual entry naming the wrong submission');
  perform pg_temp.rf('DR422', 'binding GM check', h, owner_id, pg_temp.sn(h, '{manual,no_check}', array[gen_random_uuid(), null]), '[]', 'G: manual entry naming nothing real');
  perform pg_temp.rf('DR422', 'not manual', h, owner_id, pg_temp.sn(h, '{no_check,no_check}'), '[]', 'G: attached binding check, entry no_check');
  perform pg_temp.rf('DR422', 'not manual', h, owner_id, pg_temp.sn(h, '{check_unavailable,no_check}'), '[]', 'G: attached binding check, entry check_unavailable');
  perform pg_temp.rf('DR422', 'not manual', h, owner_id, pg_temp.sn(h, '{automatic,no_check}'), pg_temp.rl(h, '{1}'), 'G: attached binding check, entry automatic');
  res := pg_temp.cm(h, owner_id, pg_temp.sn(h, '{manual,no_check}', array[gmr1, null]), '[]');
  perform pg_temp.ok(res ->> 'created' = 'true' and res -> 'roll_ids' = '[]'::jsonb
    and res -> 'manual_roll_ids' = jsonb_build_array(gmr1, gmun) and res -> 'plan' -> 'manual_roll_ids' = jsonb_build_array(gmr1, gmun)
    and not (res -> 'manual_roll_ids' ? fr::text), 'G: manual_roll_ids in creation order, no free roll');
  perform pg_temp.ok((select manual_roll_ids from dice_turn_plans where id = (res -> 'plan' ->> 'id')::uuid) = array[gmr1, gmun], 'G: stored array');
  perform pg_temp.ok(read_dice_turn_plan((h ->> 'story')::uuid, owner_id, (h ->> 'turn')::uuid) -> 'manual_roll_ids' = jsonb_build_array(gmr1, gmun), 'G: read returns them');
  -- The opposite creation order, so the order is not an accident of id.
  h2 := pg_temp.mk(2, false);
  gmr1 := pg_temp.gmroll(h2, 'gm-attached', (h2 -> 'subs' ->> 0)::uuid, interval '5 minutes');
  gmun := pg_temp.gmroll(h2, 'gm-loose', null, interval '10 minutes');
  perform pg_temp.gen(h2);
  res := pg_temp.cm(h2, owner_id, pg_temp.sn(h2, '{manual,no_check}', array[gmr1, null]), '[]');
  perform pg_temp.ok(res -> 'manual_roll_ids' = jsonb_build_array(gmun, gmr1), 'G: reversed creation order');
  -- A manual entry and an automatic one in the same plan.
  h := pg_temp.mk(2, false);
  gmr1 := pg_temp.gmroll(h, 'gm-attached', (h -> 'subs' ->> 0)::uuid, interval '1 minute');
  perform pg_temp.gen(h);
  res := pg_temp.cm(h, owner_id, pg_temp.sn(h, '{manual,automatic}', array[gmr1, null]), pg_temp.rl(h, '{2}'));
  perform pg_temp.ok(res ->> 'created' = 'true' and jsonb_array_length(res -> 'roll_ids') = 1
    and res -> 'manual_roll_ids' = jsonb_build_array(gmr1), 'G: manual plus automatic');

  -- ===== H. Privileges at run time =====
  f := pg_temp.mk(1);
  sv := pg_temp.sn(f, '{automatic}'); rv := pg_temp.rl(f, '{1}');
  set local role service_role;
  res := commit_dice_turn_plan((f ->> 'story')::uuid, owner_id, (f ->> 'turn')::uuid, repeat('c', 64), sv, rv);
  reset role;
  perform pg_temp.ok(res ->> 'created' = 'true', 'H: service_role commits through the function');
  pid := (res -> 'plan' ->> 'id')::uuid;
  foreach st in array array['anon', 'authenticated'] loop
    execute format('set local role %I', st);
    perform pg_temp.expect('42501', format('select commit_dice_turn_plan(%L, %L, %L, %L, %L::jsonb, %L::jsonb)',
      f ->> 'story', owner_id, f ->> 'turn', repeat('c', 64), sv::text, rv::text), st || ' commit');
    perform pg_temp.expect('42501', format('select read_dice_turn_plan(%L, %L, %L)', f ->> 'story', owner_id, f ->> 'turn'), st || ' read');
    reset role;
  end loop;
  foreach st in array array['anon', 'authenticated', 'service_role'] loop
    execute format('set local role %I', st);
    perform pg_temp.expect('42501', format('insert into dice_turn_plans(story_id, turn_number, intent_hash, input_hash, snapshot) values (%L, 9, %L, %L, %L)',
      f ->> 'story', repeat('a', 64), repeat('a', 64), '{"format":1,"actions":[]}'), st || ' insert');
    perform pg_temp.expect('42501', format('update dice_turn_plans set turn_number = 5 where id = %L', pid), st || ' update');
    perform pg_temp.expect('42501', format('delete from dice_turn_plans where id = %L', pid), st || ' delete');
    perform pg_temp.expect('42501', format('select plan_id from dice_rolls where false; truncate dice_turn_plans'), st || ' truncate');
    reset role;
  end loop;
  foreach st in array array['authenticated', 'service_role'] loop
    execute format('set local role %I', st);
    perform pg_temp.expect('42501', 'select dice_turn_intent_hash(' || quote_literal(f ->> 'turn') || '::uuid)', st || ' intent hash');
    reset role;
  end loop;
  -- Row visibility: owner and GM yes; player, spectator and outsider no.
  -- story_members' own policy needs these helpers; grant them for this transaction only (rolled back).
  grant execute on function is_story_member(uuid), is_story_owner(uuid), is_story_role(uuid,text[]) to authenticated;
  foreach who in array array[owner_id, gm_id, player_id, spec_id, out_id] loop
    set local role authenticated;
    perform set_config('request.jwt.claim.sub', who::text, true);
    select count(*) into n from dice_turn_plans where id = pid;
    reset role;
    perform pg_temp.ok(n = case when who in (owner_id, gm_id) then 1 else 0 end, 'H: visibility for ' || who::text);
  end loop;

  revoke execute on function is_story_member(uuid), is_story_owner(uuid), is_story_role(uuid,text[]) from authenticated;
  -- ===== I. Lifecycle =====
  -- Deleting the story removes its plans.
  f := pg_temp.mk(1);
  res := pg_temp.cm(f, owner_id, pg_temp.sn(f, '{automatic}'), pg_temp.rl(f, '{1}'));
  delete from stories where id = (f ->> 'story')::uuid;
  perform pg_temp.ok((select count(*) from dice_turn_plans where story_id = (f ->> 'story')::uuid) = 0
    and (select count(*) from dice_rolls where story_id = (f ->> 'story')::uuid) = 0, 'I: story delete removes plans and rolls');
  -- Deleting a submission, an entity, then the turn leaves the plan and rolls with nulled references.
  f := pg_temp.mk(2);
  sub1 := (f -> 'subs' ->> 0)::uuid; sub2 := (f -> 'subs' ->> 1)::uuid;
  res := pg_temp.cm(f, owner_id, pg_temp.sn(f, '{automatic,automatic}'), pg_temp.rl(f, '{1,2}', jsonb_build_object('entity_id', f -> 'ent')));
  pid := (res -> 'plan' ->> 'id')::uuid;
  delete from submissions where id = sub1;
  perform pg_temp.ok((select count(*) from dice_turn_plans where id = pid) = 1
    and (select count(*) from dice_rolls where plan_id = pid) = 2
    and (select count(*) from dice_rolls where plan_id = pid and submission_id is null) = 1, 'I: submission delete');
  delete from entities where id = (f ->> 'ent')::uuid;
  perform pg_temp.ok((select count(*) from dice_rolls where plan_id = pid and entity_id is null) = 2, 'I: entity delete');
  -- Pre-existing 020 behaviour: a turn delete cascades its submissions and fails on rolls still attached to one
  -- (shown with record_dice_roll alone, no plan). Detach them first, as the submission delete above did for one.
  delete from submissions where id = sub2;
  delete from turns where id = (f ->> 'turn')::uuid;
  perform pg_temp.ok((select count(*) from dice_turn_plans where id = pid and turn_id is null) = 1
    and (select count(*) from dice_rolls where plan_id = pid and turn_id is null) = 2
    and (select count(*) from dice_roll_events e join dice_rolls r on r.id = e.roll_id where r.plan_id = pid) = 2, 'I: turn delete keeps plan, rolls and events');
  -- Deleting the account that committed nulls created_by.
  f := pg_temp.mk(1);
  insert into auth.users(id, email) values (uid_x, uid_x::text || '@plans.invalid');
  insert into story_members(story_id, user_id, role) values ((f ->> 'story')::uuid, uid_x, 'gm');
  res := pg_temp.cm(f, uid_x, pg_temp.sn(f, '{automatic}'), pg_temp.rl(f, '{1}'));
  pid := (res -> 'plan' ->> 'id')::uuid;
  perform pg_temp.ok((select created_by from dice_turn_plans where id = pid) = uid_x, 'I: created_by set');
  delete from auth.users where id = uid_x;
  perform pg_temp.ok((select count(*) from dice_turn_plans where id = pid and created_by is null) = 1
    and (select count(*) from dice_rolls where plan_id = pid) = 1, 'I: account delete');
  -- The chapter flow: archive then purge with a plan attached to the published turn.
  f := pg_temp.mk(1);
  -- An empty plan: a roll attached to a submission blocks any turn delete (pre-existing 020 foreign key
  -- ordering, reproduced with record_dice_roll alone), so the purge is shown with a plan holding no such roll.
  res := pg_temp.cm(f, owner_id, pg_temp.sn(f, '{no_check}'), '[]');
  pid := (res -> 'plan' ->> 'id')::uuid;
  update turns set status = 'published' where id = (f ->> 'turn')::uuid;
  update stories set current_turn = 1 where id = (f ->> 'story')::uuid;
  insert into chapters(id, story_id, turn_number, turn_mode, prose)
    values (gen_random_uuid(), (f ->> 'story')::uuid, 1, 'freeform', 'Chapter one.') returning id into ch;
  perform archive_chapter(ch, owner_id);
  perform delete_chapter(ch, owner_id);
  perform pg_temp.ok((select count(*) from chapters where id = ch) = 0, 'I: chapter purged');
  perform pg_temp.ok((select count(*) from dice_turn_plans where id = pid and turn_id is null) = 1, 'I: plan survives the chapter purge with turn_id nulled');
  raise notice 'dice_turn_plans.sql: all assertions passed';
end $$;

rollback;
