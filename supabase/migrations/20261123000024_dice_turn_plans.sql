-- Dice Phase C, job C2: the turn plan table and its commit and read functions.
-- A turn's whole dice preparation is stored once and atomically, before narration:
-- which action got which ruling and check, plus every automatic roll and its public event.
-- A retry gets the stored plan back; an empty plan ("no checks this turn") is as binding as a full one.
-- Nothing here replaces record_dice_roll or record_dice_override, and no applied migration is edited.

-- 1. The plan table: append-only by grants, as the dice tables in 020 are ----------
create table dice_turn_plans (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references stories(id) on delete cascade,
  turn_id uuid,
  turn_number integer not null check (turn_number >= 0),
  format_version integer not null default 1 check (format_version = 1),
  intent_hash text not null check (intent_hash ~ '^[0-9a-f]{64}$'),
  input_hash text not null check (input_hash ~ '^[0-9a-f]{64}$'),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object' and octet_length(snapshot::text) <= 262144),
  manual_roll_ids uuid[] not null default '{}',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint dice_turn_plans_story_id_id_key unique (story_id, id),
  -- One plan per turn, ever. The turn reference is nulled (not the plan removed) when the turn goes.
  constraint dice_turn_plans_turn_key unique (turn_id),
  constraint dice_turn_plans_turn_fkey foreign key (story_id, turn_id)
    references turns(story_id, id) on delete set null (turn_id)
);
create index dice_turn_plans_created_by_idx on dice_turn_plans(created_by);

alter table dice_turn_plans enable row level security;
create policy dice_turn_plans_select on dice_turn_plans for select to authenticated using (
  exists (select 1 from story_members sm
    where sm.story_id = dice_turn_plans.story_id and sm.user_id = (select auth.uid())
      and sm.role in ('owner', 'gm')));

revoke all on dice_turn_plans from public, anon, authenticated, service_role;
grant select on dice_turn_plans to authenticated;
-- SELECT only for the server too: commit_dice_turn_plan (owned by postgres) is the one write path.
grant select on dice_turn_plans to service_role;

-- 2. Rolls remember the plan that committed them ---------------------------------
alter table dice_rolls add column plan_id uuid;
alter table dice_rolls add constraint dice_rolls_plan_fkey foreign key (story_id, plan_id)
  references dice_turn_plans(story_id, id) on delete set null (plan_id);
create index dice_rolls_plan_idx on dice_rolls(plan_id);

-- 3. Private helpers (no client or server grants; only the definer functions call them) ----
-- The intent of a turn: what its submissions say. Entity and user are deliberately left out:
-- detaching attribution is maintenance, not a changed action.
create function dice_turn_intent_hash(p_turn_id uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select encode(sha256(convert_to(coalesce(jsonb_agg(jsonb_build_array(id, content, proposals, take_as_fact)
    order by id), '[]'::jsonb)::text, 'UTF8')), 'hex')
  from submissions where turn_id = p_turn_id;
$$;

create function dice_json_int(j jsonb, k text) returns integer
language plpgsql immutable set search_path = public, pg_temp as $$
declare v jsonb := j -> k; n numeric;
begin
  if v is null or jsonb_typeof(v) = 'null' then return null; end if;
  if jsonb_typeof(v) <> 'number' then raise exception 'Roll field % must be an integer', k using errcode = 'DR422'; end if;
  n := (v #>> '{}')::numeric;
  if n <> trunc(n) or n < -2147483648 or n > 2147483647 then
    raise exception 'Roll field % must be an integer', k using errcode = 'DR422';
  end if;
  return n::integer;
end;
$$;

create function dice_json_text(j jsonb, k text) returns text
language plpgsql immutable set search_path = public, pg_temp as $$
declare v jsonb := j -> k;
begin
  if v is null or jsonb_typeof(v) = 'null' then return null; end if;
  if jsonb_typeof(v) <> 'string' then raise exception 'Roll field % must be text', k using errcode = 'DR422'; end if;
  return v #>> '{}';
end;
$$;

create function dice_json_bool(j jsonb, k text) returns boolean
language plpgsql immutable set search_path = public, pg_temp as $$
declare v jsonb := j -> k;
begin
  if v is null or jsonb_typeof(v) = 'null' then return null; end if;
  if jsonb_typeof(v) <> 'boolean' then raise exception 'Roll field % must be true or false', k using errcode = 'DR422'; end if;
  return (v #>> '{}')::boolean;
end;
$$;

create function dice_json_uuid(j jsonb, k text) returns uuid
language plpgsql immutable set search_path = public, pg_temp as $$
declare v jsonb := j -> k;
begin
  if v is null or jsonb_typeof(v) = 'null' then return null; end if;
  if jsonb_typeof(v) <> 'string' then raise exception 'Field % must be an id', k using errcode = 'DR422'; end if;
  begin
    return (v #>> '{}')::uuid;
  exception when invalid_text_representation then
    raise exception 'Field % must be an id', k using errcode = 'DR422';
  end;
end;
$$;

-- Every numeric and consistency check record_dice_roll (migration 021) applies to a configured
-- check, in the same order and with the same messages and codes. An automatic roll is always a
-- check, so the key is required on top.
create function dice_check_roll_numbers(
  p_story_id uuid, p_turn_id uuid,
  p_dice_count integer, p_dice_sides integer, p_constant integer,
  p_faces integer[], p_die_sum integer, p_modifier_total integer, p_total integer,
  p_modifiers jsonb, p_entity_id uuid, p_submission_id uuid,
  p_check_key text, p_objective text, p_difficulty text, p_target integer, p_outcome text,
  p_success_count integer, p_resolution_model text, p_resolution_config jsonb
) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare face_sum integer;
begin
  if p_dice_count is null or p_dice_count not between 1 and 100
     or p_dice_sides is null or p_dice_sides not between 2 and 1000
     or p_constant is null or p_constant not between -1000 and 1000
     or p_faces is null or array_ndims(p_faces) is distinct from 1 or cardinality(p_faces) <> p_dice_count
     or p_die_sum is null or p_modifier_total is null or p_modifier_total not between -100 and 100
     or p_total is null
     or p_modifiers is null or jsonb_typeof(p_modifiers) <> 'array' or jsonb_array_length(p_modifiers) > 8
     or octet_length(p_modifiers::text) > 8192 then
    raise exception 'Dice bounds refused' using errcode = 'DR422';
  end if;
  if exists (select 1 from unnest(p_faces) f where f is null or f < 1 or f > p_dice_sides) then
    raise exception 'A face is outside 1..sides' using errcode = 'DR422';
  end if;
  select sum(f) into face_sum from unnest(p_faces) f;
  if face_sum <> p_die_sum or p_total <> p_die_sum + p_constant + p_modifier_total
     or (jsonb_array_length(p_modifiers) = 0 and p_modifier_total <> 0) then
    raise exception 'Dice sums are inconsistent' using errcode = 'DR422';
  end if;
  if p_objective is not null and length(btrim(p_objective)) not between 1 and 200 then
    raise exception 'Objective length refused' using errcode = 'DR422';
  end if;
  if p_success_count is not null and p_success_count not between 0 and p_dice_count then
    raise exception 'Success count out of range' using errcode = 'DR422';
  end if;
  if (p_resolution_model is null) <> (p_resolution_config is null) then
    raise exception 'Resolution snapshot must be complete' using errcode = 'DR422';
  end if;
  if (p_check_key is null) <> (p_outcome is null) or (p_check_key is null) <> (p_difficulty is null)
     or (p_check_key is null) <> (p_target is null) then
    raise exception 'A check needs its key, tier, target and outcome together' using errcode = 'DR422';
  end if;
  if p_check_key is null then
    raise exception 'An automatic roll needs a check' using errcode = 'DR422';
  end if;
  if p_entity_id is not null and not exists (select 1 from entities where id = p_entity_id and story_id = p_story_id) then
    raise exception 'Entity is not in this story' using errcode = 'DR422';
  end if;
  if p_submission_id is null or not exists (
    select 1 from submissions where id = p_submission_id and story_id = p_story_id and turn_id = p_turn_id) then
    raise exception 'Submission is not in this turn' using errcode = 'DR422';
  end if;
end;
$$;

revoke all on function dice_turn_intent_hash(uuid), dice_json_int(jsonb,text), dice_json_text(jsonb,text),
  dice_json_bool(jsonb,text), dice_json_uuid(jsonb,text),
  dice_check_roll_numbers(uuid,uuid,integer,integer,integer,integer[],integer,integer,integer,jsonb,uuid,uuid,text,text,text,integer,text,integer,text,jsonb)
  from public, anon, authenticated, service_role;

-- 4. commit_dice_turn_plan ---------------------------------------------------------
-- Returns one JSON object: {created, plan, roll_ids, manual_roll_ids}.
--   created          false when the turn already had a plan (nothing was inserted)
--   plan             the stored plan row as JSON (id, story_id, turn_id, turn_number, format_version,
--                    intent_hash, input_hash, snapshot, manual_roll_ids, created_by, created_at)
--   roll_ids         ids of the plan's automatic rolls, in commit order
--   manual_roll_ids  the turn's binding GM checks, attached or not, in creation order
-- Actor rule (same as claim_moderated_generation): any member of the story; a supplied role is never read.
create function commit_dice_turn_plan(
  p_story_id uuid, p_actor_id uuid, p_turn_id uuid,
  p_input_hash text, p_snapshot jsonb, p_rolls jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  t turns; saved dice_turn_plans; actor_role text; cur_hash text; manual_ids uuid[];
  sub_ids uuid[]; entry jsonb; el jsonb; sid uuid; rid uuid; st text; fj jsonb;
  entry_ids uuid[] := '{}'; auto_ids uuid[] := '{}'; man_sids uuid[] := '{}'; man_rids uuid[] := '{}';
  roll_sids uuid[] := '{}'; roll_map jsonb := '{}'::jsonb; new_ids uuid[] := '{}'; new_id uuid;
  dc integer; ds integer; cn integer; faces integer[]; audience text; sign text;
  mods jsonb; cfg jsonb; ent uuid; objective text; hid boolean;
begin
  if p_story_id is null or p_actor_id is null or p_turn_id is null then
    raise exception 'Invalid dice plan request' using errcode = 'DR422';
  end if;

  -- One writer per turn: the same row record_dice_roll and the override function lock.
  select * into t from turns where id = p_turn_id and story_id = p_story_id for update;
  if not found then raise exception 'Turn not found' using errcode = 'DR404'; end if;

  select role into actor_role from story_members where story_id = p_story_id and user_id = p_actor_id;
  if actor_role is null then
    raise exception 'This member may not generate' using errcode = 'DR403';
  end if;

  cur_hash := dice_turn_intent_hash(p_turn_id);
  select * into saved from dice_turn_plans where turn_id = p_turn_id;
  if found then
    -- The caller's candidates are discarded unseen.
    if saved.intent_hash <> cur_hash then
      raise exception 'The turn changed after its plan was stored' using errcode = 'DR409';
    end if;
    return jsonb_build_object('created', false, 'plan', to_jsonb(saved),
      'roll_ids', to_jsonb(coalesce((select array_agg(id order by created_at, id) from dice_rolls where plan_id = saved.id), '{}'::uuid[])),
      'manual_roll_ids', to_jsonb(saved.manual_roll_ids));
  end if;

  if t.status <> 'generating' then raise exception 'Turn is not generating' using errcode = 'DR409'; end if;
  if p_input_hash is null or p_input_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid dice plan request' using errcode = 'DR422';
  end if;

  -- Snapshot shape. The rest of its content is opaque to SQL.
  if p_snapshot is null or jsonb_typeof(p_snapshot) <> 'object' or octet_length(p_snapshot::text) > 262144 then
    raise exception 'Snapshot refused' using errcode = 'DR422';
  end if;
  if p_snapshot -> 'format' is distinct from '1'::jsonb or jsonb_typeof(p_snapshot -> 'actions') is distinct from 'array' then
    raise exception 'Snapshot format refused' using errcode = 'DR422';
  end if;
  if p_rolls is null or jsonb_typeof(p_rolls) <> 'array' or jsonb_array_length(p_rolls) > 32 then
    raise exception 'Roll list refused' using errcode = 'DR422';
  end if;

  for entry in select value from jsonb_array_elements(p_snapshot -> 'actions') loop
    if jsonb_typeof(entry) <> 'object' then raise exception 'Action entry refused' using errcode = 'DR422'; end if;
    sid := dice_json_uuid(entry, 'submission_id');
    st := dice_json_text(entry, 'status');
    rid := dice_json_uuid(entry, 'roll_id');
    if sid is null or st is null or st not in ('automatic', 'manual', 'no_check', 'check_unavailable') then
      raise exception 'Action entry refused' using errcode = 'DR422';
    end if;
    if sid = any (entry_ids) then raise exception 'Duplicate action entry' using errcode = 'DR422'; end if;
    entry_ids := entry_ids || sid;
    if st = 'manual' then
      if rid is null then raise exception 'A manual action must name its roll' using errcode = 'DR422'; end if;
      man_sids := man_sids || sid;
      man_rids := man_rids || rid;
    else
      if rid is not null then raise exception 'Only a manual action may name a roll' using errcode = 'DR422'; end if;
      if st = 'automatic' then auto_ids := auto_ids || sid; end if;
    end if;
  end loop;

  select coalesce(array_agg(id), '{}') into sub_ids from submissions where turn_id = p_turn_id and story_id = p_story_id;
  if not (entry_ids @> sub_ids and entry_ids <@ sub_ids) then
    raise exception 'Actions must cover exactly the submissions of this turn' using errcode = 'DR422';
  end if;
  if cardinality(auto_ids) > 32 then raise exception 'Too many automatic checks' using errcode = 'DR422'; end if;

  -- Manual entries: an existing binding GM check of this turn, attached to that submission.
  for i in 1 .. coalesce(cardinality(man_sids), 0) loop
    if not exists (select 1 from dice_rolls r where r.id = man_rids[i] and r.story_id = p_story_id
        and r.turn_id = p_turn_id and r.binding and r.requested_via = 'gm' and r.submission_id = man_sids[i]) then
      raise exception 'A manual action must name a binding GM check of this submission' using errcode = 'DR422';
    end if;
  end loop;
  -- An attached binding check must be named by its submission's manual entry.
  if exists (select 1 from dice_rolls r where r.story_id = p_story_id and r.turn_id = p_turn_id
      and r.binding and r.requested_via = 'gm' and r.submission_id is not null
      and not exists (select 1 from unnest(man_sids, man_rids) as m(s, r) where m.s = r.submission_id and m.r = r.id)) then
    raise exception 'A binding check is attached to an action that is not manual' using errcode = 'DR422';
  end if;
  select coalesce(array_agg(id order by created_at, id), '{}') into manual_ids from dice_rolls
    where story_id = p_story_id and turn_id = p_turn_id and binding and requested_via = 'gm';

  -- Candidate rolls: exactly one per automatic entry, none for any other.
  for el in select value from jsonb_array_elements(p_rolls) loop
    if jsonb_typeof(el) <> 'object' then raise exception 'Roll refused' using errcode = 'DR422'; end if;
    sid := dice_json_uuid(el, 'submission_id');
    if sid is null or not (sid = any (auto_ids)) then
      raise exception 'A roll has no automatic entry' using errcode = 'DR422';
    end if;
    if sid = any (roll_sids) then raise exception 'Two rolls for one submission' using errcode = 'DR422'; end if;
    roll_sids := roll_sids || sid;
    roll_map := roll_map || jsonb_build_object(sid::text, el);
  end loop;
  if cardinality(roll_sids) <> cardinality(auto_ids) then
    raise exception 'An automatic entry has no roll' using errcode = 'DR422';
  end if;

  insert into dice_turn_plans (story_id, turn_id, turn_number, format_version, intent_hash, input_hash,
    snapshot, manual_roll_ids, created_by)
  values (p_story_id, p_turn_id, t.turn_number, 1, cur_hash, p_input_hash, p_snapshot, manual_ids, p_actor_id)
  returning * into saved;

  audience := (select (case when turn_config #>> '{dice,hiddenAudience}' = 'all_members' then 'all_members' else 'gm_only' end)
    from stories where id = p_story_id);

  foreach sid in array auto_ids loop
    el := roll_map -> sid::text;
    dc := dice_json_int(el, 'dice_count');
    ds := dice_json_int(el, 'dice_sides');
    cn := dice_json_int(el, 'constant');
    fj := el -> 'faces';
    if fj is null or jsonb_typeof(fj) <> 'array' or jsonb_array_length(fj) > 100 then
      faces := null;
    else
      faces := array(select case when jsonb_typeof(f.value) = 'number'
          and (f.value #>> '{}')::numeric = trunc((f.value #>> '{}')::numeric)
          and abs((f.value #>> '{}')::numeric) <= 2147483647 then (f.value #>> '{}')::integer end
        from jsonb_array_elements(fj) with ordinality as f(value, ord) order by f.ord);
    end if;
    mods := coalesce(el -> 'modifiers', '[]'::jsonb);
    cfg := el -> 'resolution_config';
    if jsonb_typeof(cfg) = 'null' then cfg := null; end if;
    ent := dice_json_uuid(el, 'entity_id');
    objective := dice_json_text(el, 'objective');
    hid := coalesce(dice_json_bool(el, 'hidden'), false);

    perform dice_check_roll_numbers(p_story_id, p_turn_id, dc, ds, cn, faces,
      dice_json_int(el, 'die_sum'), dice_json_int(el, 'modifier_total'), dice_json_int(el, 'total'),
      mods, ent, sid, dice_json_text(el, 'check_key'), objective, dice_json_text(el, 'difficulty'),
      dice_json_int(el, 'target'), dice_json_text(el, 'outcome'), dice_json_int(el, 'success_count'),
      dice_json_text(el, 'resolution_model'), cfg);

    sign := (case when cn > 0 then '+' || cn::text when cn < 0 then cn::text else '' end);
    begin
      insert into dice_rolls (story_id, turn_id, turn_number, plan_id, entity_id, submission_id, check_key, objective,
        request_key, input_hash, notation, dice_count, dice_sides, constant, faces, die_sum, modifier_total, total,
        modifiers, success_count, difficulty, target, outcome, resolution_model, resolution_config,
        requested_by, requested_via, binding, hidden, hidden_audience, created_at)
      values (p_story_id, p_turn_id, t.turn_number, saved.id, ent, sid, dice_json_text(el, 'check_key'), btrim(objective),
        'turn:' || p_turn_id::text || ':submission:' || sid::text || ':check', p_input_hash,
        dc::text || 'd' || ds::text || sign, dc, ds, cn, faces,
        dice_json_int(el, 'die_sum'), dice_json_int(el, 'modifier_total'), dice_json_int(el, 'total'),
        mods, dice_json_int(el, 'success_count'), dice_json_text(el, 'difficulty'), dice_json_int(el, 'target'),
        dice_json_text(el, 'outcome'), dice_json_text(el, 'resolution_model'), cfg,
        null, 'gatekeeper', true, hid, audience, clock_timestamp())
      returning id into new_id;
    exception when unique_violation then
      raise exception 'Request key or binding already used' using errcode = 'DR409';
    end;
    insert into dice_roll_events (story_id, turn_id, roll_id, event_kind, actor_id)
      values (p_story_id, p_turn_id, new_id, 'rolled', null);
    new_ids := new_ids || new_id;
  end loop;

  return jsonb_build_object('created', true, 'plan', to_jsonb(saved),
    'roll_ids', to_jsonb(new_ids), 'manual_roll_ids', to_jsonb(manual_ids));
end;
$$;

-- 5. read_dice_turn_plan -----------------------------------------------------------
-- SQL null when the turn has no plan; otherwise one JSON object:
-- {plan, roll_ids, manual_roll_ids, intent_matches}. Same actor rule as the commit.
create function read_dice_turn_plan(p_story_id uuid, p_actor_id uuid, p_turn_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare saved dice_turn_plans;
begin
  if p_story_id is null or p_actor_id is null or p_turn_id is null then
    raise exception 'Invalid dice plan request' using errcode = 'DR422';
  end if;
  if not exists (select 1 from turns where id = p_turn_id and story_id = p_story_id) then
    raise exception 'Turn not found' using errcode = 'DR404';
  end if;
  if not exists (select 1 from story_members where story_id = p_story_id and user_id = p_actor_id) then
    raise exception 'This member may not generate' using errcode = 'DR403';
  end if;
  select * into saved from dice_turn_plans where turn_id = p_turn_id;
  if not found then return null; end if;
  return jsonb_build_object('plan', to_jsonb(saved),
    'roll_ids', to_jsonb(coalesce((select array_agg(id order by created_at, id) from dice_rolls where plan_id = saved.id), '{}'::uuid[])),
    'manual_roll_ids', to_jsonb(saved.manual_roll_ids),
    'intent_matches', saved.intent_hash = dice_turn_intent_hash(p_turn_id));
end;
$$;

revoke all on function commit_dice_turn_plan(uuid,uuid,uuid,text,jsonb,jsonb), read_dice_turn_plan(uuid,uuid,uuid)
  from public, anon, authenticated;
grant execute on function commit_dice_turn_plan(uuid,uuid,uuid,text,jsonb,jsonb), read_dice_turn_plan(uuid,uuid,uuid)
  to service_role;
