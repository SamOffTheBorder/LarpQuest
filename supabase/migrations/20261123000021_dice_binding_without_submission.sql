-- A binding GM check may have no submission (design D6). The one-binding-check-per-submission
-- rule still applies when a submission is given. Body identical to migration 020 except that the
-- 'A binding check needs a submission' refusal is gone.
create or replace function record_dice_roll(
  p_story_id uuid, p_actor_id uuid, p_turn_id uuid,
  p_request_key text, p_input_hash text,
  p_dice_count integer, p_dice_sides integer, p_constant integer,
  p_faces integer[], p_die_sum integer, p_modifier_total integer, p_total integer,
  p_modifiers jsonb, p_entity_id uuid, p_submission_id uuid,
  p_check_key text, p_objective text,
  p_difficulty text, p_target integer, p_outcome text, p_success_count integer,
  p_binding boolean, p_hidden boolean,
  p_resolution_model text, p_resolution_config jsonb
) returns dice_rolls
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  t turns; saved dice_rolls; actor_role text; is_gm boolean; audience text; via text;
  ent entities; face_sum integer; used integer; sign text;
begin
  if p_story_id is null or p_actor_id is null or p_turn_id is null or p_request_key is null
     or length(p_request_key) not between 1 and 128 or p_input_hash is null or p_input_hash !~ '^[0-9a-f]{64}$'
     or p_binding is null or p_hidden is null then
    raise exception 'Invalid dice roll request' using errcode = 'DR422';
  end if;

  -- One writer per turn: serializes the idempotency lookup, the limits and the insert.
  select * into t from turns where id = p_turn_id and story_id = p_story_id for update;
  if not found then raise exception 'Turn not found' using errcode = 'DR404'; end if;

  select role into actor_role from story_members where story_id = p_story_id and user_id = p_actor_id;
  if actor_role is null or actor_role = 'spectator' then
    raise exception 'This member may not roll dice' using errcode = 'DR403';
  end if;
  is_gm := actor_role in ('owner', 'gm');

  -- Replay: only the same actor, for the same turn, with the same hash. Authorization
  -- above has already run, so a demoted member cannot read a hidden roll back.
  select * into saved from dice_rolls where story_id = p_story_id and request_key = p_request_key;
  if found then
    if saved.input_hash <> p_input_hash or saved.requested_by is distinct from p_actor_id
       or saved.turn_id is distinct from p_turn_id then
      raise exception 'Request key reused with different input' using errcode = 'DR409';
    end if;
    if not is_gm and (saved.check_key is not null or saved.binding or saved.hidden or saved.submission_id is not null) then
      raise exception 'This member may not roll dice' using errcode = 'DR403';
    end if;
    return saved;
  end if;

  if t.status <> 'open' then raise exception 'Turn is not open' using errcode = 'DR409'; end if;

  -- Never trust supplied randomness: validate bounds, faces and sums.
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
  -- The modifier list is audit text for the caller: the pool model uses a field's
  -- contribution as dice, not as a sum, so only the total is bounded and checked here.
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

  -- Role rules.
  if (p_check_key is null) <> (p_outcome is null) or (p_check_key is null) <> (p_difficulty is null)
     or (p_check_key is null) <> (p_target is null) then
    raise exception 'A check needs its key, tier, target and outcome together' using errcode = 'DR422';
  end if;
  if not is_gm and (p_check_key is not null or p_binding or p_hidden or p_submission_id is not null
     or jsonb_array_length(p_modifiers) > 0) then
    raise exception 'Players may only make unbound free rolls' using errcode = 'DR403';
  end if;

  -- A roll without a check key carries nothing but dice. Whether a check key exists for
  -- the story's dice model is the TypeScript registry's decision, not SQL's.
  if p_check_key is null and (p_binding or p_hidden or p_success_count is not null or p_objective is not null
     or p_resolution_model is not null or jsonb_array_length(p_modifiers) > 0 or p_modifier_total <> 0) then
    raise exception 'A roll without a check carries nothing but dice' using errcode = 'DR422';
  end if;
  if p_entity_id is not null then
    select * into ent from entities where id = p_entity_id and story_id = p_story_id;
    if not found then raise exception 'Entity is not in this story' using errcode = 'DR422'; end if;
    if not is_gm and ent.controlled_by is distinct from p_actor_id then
      raise exception 'Players may only roll for an entity they control' using errcode = 'DR403';
    end if;
  end if;
  if p_submission_id is not null and not exists (
    select 1 from submissions where id = p_submission_id and story_id = p_story_id and turn_id = p_turn_id) then
    raise exception 'Submission is not in this turn' using errcode = 'DR422';
  end if;

  select count(*) into used from dice_rolls
    where turn_id = p_turn_id and requested_by = p_actor_id and requested_via in ('gm', 'free');
  if used >= 20 then raise exception 'Roll limit for this turn reached' using errcode = 'DR429'; end if;
  if p_binding and exists (select 1 from dice_rolls where submission_id = p_submission_id and binding) then
    raise exception 'This submission already has a binding check' using errcode = 'DR409';
  end if;

  audience := (select (case when turn_config #>> '{dice,hiddenAudience}' = 'all_members' then 'all_members' else 'gm_only' end)
    from stories where id = p_story_id);
  via := (case when p_check_key is not null then 'gm' else 'free' end);
  sign := (case when p_constant > 0 then '+' || p_constant::text when p_constant < 0 then p_constant::text else '' end);

  begin
  insert into dice_rolls (story_id, turn_id, turn_number, entity_id, submission_id, check_key, objective,
    request_key, input_hash, notation, dice_count, dice_sides, constant, faces, die_sum, modifier_total, total,
    modifiers, success_count, difficulty, target, outcome, resolution_model, resolution_config,
    requested_by, requested_via, binding, hidden, hidden_audience)
  values (p_story_id, p_turn_id, t.turn_number, p_entity_id, p_submission_id, p_check_key, btrim(p_objective),
    p_request_key, p_input_hash, p_dice_count::text || 'd' || p_dice_sides::text || sign, p_dice_count, p_dice_sides,
    p_constant, p_faces, p_die_sum, p_modifier_total, p_total,
    p_modifiers, p_success_count, p_difficulty, p_target, p_outcome, p_resolution_model, p_resolution_config,
    p_actor_id, via, p_binding, p_hidden, audience)
  returning * into saved;
  exception when unique_violation then
    -- Two simultaneous requests with one key, or two binding checks for one submission.
    raise exception 'Request key or binding already used' using errcode = 'DR409';
  end;

  insert into dice_roll_events (story_id, turn_id, roll_id, event_kind, actor_id)
    values (p_story_id, p_turn_id, saved.id, 'rolled', p_actor_id);
  return saved;
end;
$$;

-- create or replace keeps owner and ACL; restated so the file stands on its own.
revoke all on function record_dice_roll(uuid,uuid,uuid,text,text,integer,integer,integer,integer[],integer,integer,integer,jsonb,uuid,uuid,text,text,text,integer,text,integer,boolean,boolean,text,jsonb)
  from public, anon, authenticated;
grant execute on function record_dice_roll(uuid,uuid,uuid,text,text,integer,integer,integer,integer[],integer,integer,integer,jsonb,uuid,uuid,text,text,text,integer,text,integer,boolean,boolean,text,jsonb)
  to service_role;
