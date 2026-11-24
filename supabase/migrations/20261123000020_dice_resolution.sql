-- Dice roll system, phase B part 1: where a story's dice settings live, three
-- append-only audit tables, and the service-only functions that set the
-- settings, record a manual or free roll, and record an outcome override.
-- No begin/commit here: the Manager applies it in one transaction.
--
-- Valid model names and their config rules live in the TypeScript registry,
-- never in SQL (CLAUDE.md constraint 1). SQL checks shape and size only.
--
-- SQLSTATEs raised by the functions (the TypeScript service maps these):
--   DR403 actor not allowed        DR404 story/turn/roll not found
--   DR409 conflict or wrong state  DR422 invalid input
--   DR429 per-actor roll limit

-- 1. Settings columns -------------------------------------------------------
alter table universe_versions
  add column resolution_model text not null default 'none',
  add column resolution_config jsonb not null default '{}'::jsonb,
  add constraint universe_versions_resolution_shape check (
    resolution_model ~ '^[a-z][a-z0-9_]{0,63}$'
    and jsonb_typeof(resolution_config) = 'object'
    and octet_length(resolution_config::text) <= 16384);

alter table stories
  add column resolution_model text,
  add column resolution_config jsonb,
  add constraint stories_resolution_pairing check ((resolution_model is null) = (resolution_config is null)),
  add constraint stories_resolution_shape check (
    resolution_model is null or (
      resolution_model ~ '^[a-z][a-z0-9_]{0,63}$'
      and jsonb_typeof(resolution_config) = 'object'
      and octet_length(resolution_config::text) <= 16384));

-- The stories UPDATE policy is owner-wide and the table-level grant covers every
-- column, so a column revoke would do nothing. Guard the two columns with a
-- trigger instead. It is NOT security definer, so current_user is the caller's
-- role: only the database owner roles (which the definer function below runs
-- as) may write them. An allowlist, not a denylist of client roles, so no other
-- login role can slip past it.
create function guard_story_resolution_columns() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin') then return new; end if;
  if tg_op = 'INSERT' then
    if new.resolution_model is not null or new.resolution_config is not null then
      raise exception 'Dice settings are changed through the server only' using errcode = '42501';
    end if;
  elsif new.resolution_model is distinct from old.resolution_model
     or new.resolution_config is distinct from old.resolution_config then
    raise exception 'Dice settings are changed through the server only' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger stories_guard_resolution_columns before insert or update on stories
  for each row execute function guard_story_resolution_columns();

-- 2. Tables -----------------------------------------------------------------
-- Every key to stories cascades. Keys to turns, entities and submissions are
-- nullable and null only their own column on delete (column-list SET NULL, so the
-- story key is never touched); the referential actions run as the key owner, not
-- the caller, so service_role needs no UPDATE or DELETE grant for them to work.
create table dice_rolls (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references stories(id) on delete cascade,
  turn_id uuid,
  turn_number integer not null check (turn_number >= 0),
  entity_id uuid,
  submission_id uuid,
  check_key text check (check_key ~ '^[a-z][a-z0-9_]{0,63}$'),
  objective text check (objective is null or (length(btrim(objective)) between 1 and 200)),
  request_key text not null check (length(request_key) between 1 and 128),
  input_hash text not null check (input_hash ~ '^[0-9a-f]{64}$'),
  notation text not null check (length(notation) between 3 and 32),
  dice_count integer not null check (dice_count between 1 and 100),
  dice_sides integer not null check (dice_sides between 2 and 1000),
  constant integer not null check (constant between -1000 and 1000),
  faces integer[] not null,
  die_sum integer not null,
  modifier_total integer not null default 0 check (modifier_total between -100 and 100),
  total integer not null,
  modifiers jsonb not null default '[]'::jsonb check (jsonb_typeof(modifiers) = 'array'
    and jsonb_array_length(modifiers) <= 8 and octet_length(modifiers::text) <= 8192),
  success_count integer,
  difficulty text check (difficulty ~ '^[a-z][a-z0-9_]{0,31}$'),
  target integer check (target between 0 and 100000),
  outcome text check (outcome ~ '^[a-z][a-z0-9_]{0,31}$'),
  resolution_model text check (resolution_model ~ '^[a-z][a-z0-9_]{0,63}$'),
  resolution_config jsonb check (jsonb_typeof(resolution_config) = 'object'
    and octet_length(resolution_config::text) <= 16384),
  requested_by uuid references auth.users(id) on delete set null,
  requested_via text not null check (requested_via in ('gatekeeper', 'gm', 'free')),
  binding boolean not null default false,
  hidden boolean not null default false,
  hidden_audience text not null default 'gm_only' check (hidden_audience in ('gm_only', 'all_members')),
  created_at timestamptz not null default now(),
  constraint dice_rolls_turn_fkey foreign key (story_id, turn_id)
    references turns(story_id, id) on delete set null (turn_id),
  constraint dice_rolls_entity_fkey foreign key (story_id, entity_id)
    references entities(story_id, id) on delete set null (entity_id),
  constraint dice_rolls_submission_fkey foreign key (story_id, submission_id)
    references submissions(story_id, id) on delete set null (submission_id),
  constraint dice_rolls_story_id_id_key unique (story_id, id),
  constraint dice_rolls_request_key unique (story_id, request_key),
  constraint dice_rolls_faces_shape check (cardinality(faces) = dice_count and array_ndims(faces) = 1),
  constraint dice_rolls_total_shape check (total = die_sum + constant + modifier_total),
  constraint dice_rolls_success_shape check (success_count is null or success_count between 0 and dice_count),
  constraint dice_rolls_check_shape check ((check_key is null) = (outcome is null)
    and (check_key is null) = (difficulty is null) and (check_key is null) = (target is null)),
  constraint dice_rolls_free_shape check (requested_via <> 'free' or check_key is null),
  -- A roll without a check key carries nothing but dice.
  constraint dice_rolls_nocheck_shape check (check_key is not null or (
    objective is null and resolution_model is null and modifiers = '[]'::jsonb and modifier_total = 0
    and success_count is null and not binding and not hidden)),
  constraint dice_rolls_config_pairing check ((resolution_model is null) = (resolution_config is null))
);
create index dice_rolls_story_idx on dice_rolls(story_id);
create index dice_rolls_turn_idx on dice_rolls(turn_id, requested_by);
create index dice_rolls_entity_idx on dice_rolls(entity_id);
create index dice_rolls_requested_by_idx on dice_rolls(requested_by);
create unique index dice_rolls_one_binding_per_submission on dice_rolls(submission_id)
  where binding and submission_id is not null;

create table dice_roll_overrides (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references stories(id) on delete cascade,
  roll_id uuid not null,
  prior_override_id uuid,
  replacement_outcome text not null check (replacement_outcome ~ '^[a-z][a-z0-9_]{0,31}$'),
  created_by uuid references auth.users(id) on delete set null,
  public_reason text not null check (public_reason = btrim(public_reason) and length(public_reason) between 1 and 500),
  created_at timestamptz not null default now(),
  constraint dice_roll_overrides_story_id_id_key unique (story_id, id),
  constraint dice_roll_overrides_roll_fkey foreign key (story_id, roll_id)
    references dice_rolls(story_id, id) on delete cascade,
  constraint dice_roll_overrides_prior_fkey foreign key (story_id, prior_override_id)
    references dice_roll_overrides(story_id, id) on delete set null (prior_override_id)
);
create index dice_roll_overrides_story_idx on dice_roll_overrides(story_id);
create index dice_roll_overrides_roll_idx on dice_roll_overrides(roll_id);
create index dice_roll_overrides_created_by_idx on dice_roll_overrides(created_by);
-- One linear chain per roll, even if two callers race past the turn lock.
create unique index dice_roll_overrides_chain_key on dice_roll_overrides
  (roll_id, coalesce(prior_override_id, '00000000-0000-0000-0000-000000000000'::uuid));

create table dice_roll_events (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references stories(id) on delete cascade,
  turn_id uuid,
  roll_id uuid not null,
  override_id uuid,
  event_kind text not null check (event_kind in ('rolled', 'overridden')),
  actor_id uuid references auth.users(id) on delete set null,
  public_reason text check (public_reason is null or length(public_reason) between 1 and 500),
  created_at timestamptz not null default now(),
  constraint dice_roll_events_turn_fkey foreign key (story_id, turn_id)
    references turns(story_id, id) on delete set null (turn_id),
  constraint dice_roll_events_roll_fkey foreign key (story_id, roll_id)
    references dice_rolls(story_id, id) on delete cascade,
  constraint dice_roll_events_override_fkey foreign key (story_id, override_id)
    references dice_roll_overrides(story_id, id) on delete cascade,
  constraint dice_roll_events_kind_shape check ((event_kind = 'overridden') = (override_id is not null)
    and (event_kind = 'overridden' or public_reason is null))
);
create index dice_roll_events_story_idx on dice_roll_events(story_id, created_at);
create index dice_roll_events_turn_idx on dice_roll_events(turn_id);
create index dice_roll_events_roll_idx on dice_roll_events(roll_id);
create index dice_roll_events_override_idx on dice_roll_events(override_id);
create index dice_roll_events_actor_idx on dice_roll_events(actor_id);

-- 3. RLS and grants: append-only by grants, as entity_history does it ---------
alter table dice_rolls enable row level security;
alter table dice_roll_overrides enable row level security;
alter table dice_roll_events enable row level security;

create policy dice_rolls_select on dice_rolls for select to authenticated using (
  exists (select 1 from story_members sm
    where sm.story_id = dice_rolls.story_id and sm.user_id = (select auth.uid())
      and (not dice_rolls.hidden or dice_rolls.hidden_audience = 'all_members' or sm.role in ('owner', 'gm'))));
create policy dice_roll_overrides_select on dice_roll_overrides for select to authenticated using (
  exists (select 1 from dice_rolls r join story_members sm on sm.story_id = r.story_id
    where r.id = dice_roll_overrides.roll_id and r.story_id = dice_roll_overrides.story_id
      and sm.user_id = (select auth.uid())
      and (not r.hidden or r.hidden_audience = 'all_members' or sm.role in ('owner', 'gm'))));
create policy dice_roll_events_select on dice_roll_events for select to authenticated using (
  exists (select 1 from story_members sm
    where sm.story_id = dice_roll_events.story_id and sm.user_id = (select auth.uid())));

revoke all on dice_rolls, dice_roll_overrides, dice_roll_events from public, anon, authenticated, service_role;
grant select on dice_rolls, dice_roll_overrides, dice_roll_events to authenticated;
-- SELECT only for every non-owner role: all writes go through the three security definer functions
-- (owned by postgres), so not even the server can insert, rewrite or delete a receipt directly.
grant select on dice_rolls, dice_roll_overrides, dice_roll_events to service_role;

-- 4. Functions (service-only) -------------------------------------------------
create function set_story_resolution(
  p_story_id uuid, p_actor_id uuid, p_model text, p_config jsonb
) returns stories
language plpgsql security definer set search_path = public, pg_temp as $$
declare s stories; actor_role text;
begin
  if p_story_id is null or p_actor_id is null or (p_model is null) <> (p_config is null) then
    raise exception 'Invalid dice settings request' using errcode = 'DR422';
  end if;
  -- FOR NO KEY UPDATE, not FOR UPDATE: record_dice_roll and submissions lock a turn first and then take a
  -- key-share lock on the story through a foreign key. FOR UPDATE conflicts with that lock and would
  -- deadlock against the turn locks taken below; NO KEY UPDATE still serializes settings changes.
  select * into s from stories where id = p_story_id for no key update;
  if not found then raise exception 'Story not found' using errcode = 'DR404'; end if;
  select role into actor_role from story_members where story_id = p_story_id and user_id = p_actor_id;
  if actor_role is null or actor_role not in ('owner', 'gm') then
    raise exception 'Only the owner or a GM may change dice settings' using errcode = 'DR403';
  end if;
  if s.universe_id is not null then
    raise exception 'A story pinned to a universe inherits its dice settings' using errcode = 'DR409';
  end if;
  -- Lock the unpublished turns too, so a turn lock running at the same moment either
  -- sees the new settings or makes this change refuse.
  perform 1 from turns where story_id = p_story_id and status <> 'published' order by id for update;
  if exists (select 1 from turns where story_id = p_story_id and status in ('locked', 'generating', 'validating')) then
    raise exception 'Dice settings cannot change while a turn is being resolved' using errcode = 'DR409';
  end if;
  update stories set resolution_model = p_model, resolution_config = p_config
    where id = p_story_id returning * into s;
  return s;
end;
$$;

create function record_dice_roll(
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
  if p_binding and p_submission_id is null then
    raise exception 'A binding check needs a submission' using errcode = 'DR422';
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

create function record_dice_override(
  p_story_id uuid, p_actor_id uuid, p_roll_id uuid, p_expected_head uuid,
  p_replacement_outcome text, p_reason text
) returns dice_roll_overrides
language plpgsql security definer set search_path = public, pg_temp as $$
declare r dice_rolls; t turns; actor_role text; head uuid; reason text; saved dice_roll_overrides;
begin
  if p_story_id is null or p_actor_id is null or p_roll_id is null then
    raise exception 'Invalid override request' using errcode = 'DR422';
  end if;
  select * into r from dice_rolls where id = p_roll_id and story_id = p_story_id;
  if not found then raise exception 'Roll not found' using errcode = 'DR404'; end if;
  if r.turn_id is null then raise exception 'The turn of this roll no longer exists' using errcode = 'DR409'; end if;
  -- Same per-turn lock as recording: overrides on one turn are serialized.
  select * into t from turns where id = r.turn_id and story_id = p_story_id for update;
  if not found then raise exception 'The turn of this roll no longer exists' using errcode = 'DR409'; end if;

  select role into actor_role from story_members where story_id = p_story_id and user_id = p_actor_id;
  if actor_role is null or actor_role not in ('owner', 'gm') then
    raise exception 'Only the owner or a GM may override an outcome' using errcode = 'DR403';
  end if;
  if t.status not in ('open', 'failed') then raise exception 'Turn can no longer be overridden' using errcode = 'DR409'; end if;
  if r.outcome is null then raise exception 'Only a graded roll can be overridden' using errcode = 'DR409'; end if;
  reason := btrim(coalesce(p_reason, ''));
  if length(reason) not between 1 and 500 then
    raise exception 'A public reason of 1 to 500 characters is required' using errcode = 'DR422';
  end if;
  if p_replacement_outcome is null or p_replacement_outcome !~ '^[a-z][a-z0-9_]{0,31}$' then
    raise exception 'Invalid replacement outcome' using errcode = 'DR422';
  end if;

  select o.id into head from dice_roll_overrides o
    where o.roll_id = p_roll_id
      and not exists (select 1 from dice_roll_overrides n where n.prior_override_id = o.id);
  if head is distinct from p_expected_head then
    raise exception 'The override history changed; reload and retry' using errcode = 'DR409';
  end if;

  insert into dice_roll_overrides (story_id, roll_id, prior_override_id, replacement_outcome, created_by, public_reason)
    values (p_story_id, p_roll_id, head, p_replacement_outcome, p_actor_id, reason)
    returning * into saved;
  insert into dice_roll_events (story_id, turn_id, roll_id, override_id, event_kind, actor_id, public_reason)
    values (p_story_id, r.turn_id, p_roll_id, saved.id, 'overridden', p_actor_id, reason);
  return saved;
end;
$$;

revoke all on function set_story_resolution(uuid,uuid,text,jsonb) from public, anon, authenticated;
grant execute on function set_story_resolution(uuid,uuid,text,jsonb) to service_role;
revoke all on function record_dice_roll(uuid,uuid,uuid,text,text,integer,integer,integer,integer[],integer,integer,integer,jsonb,uuid,uuid,text,text,text,integer,text,integer,boolean,boolean,text,jsonb)
  from public, anon, authenticated;
grant execute on function record_dice_roll(uuid,uuid,uuid,text,text,integer,integer,integer,integer[],integer,integer,integer,jsonb,uuid,uuid,text,text,text,integer,text,integer,boolean,boolean,text,jsonb)
  to service_role;
revoke all on function record_dice_override(uuid,uuid,uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function record_dice_override(uuid,uuid,uuid,uuid,text,text) to service_role;
-- The guard trigger function is not callable by clients either.
revoke all on function guard_story_resolution_columns() from public, anon, authenticated;
