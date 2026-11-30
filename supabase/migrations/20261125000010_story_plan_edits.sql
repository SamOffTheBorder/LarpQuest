-- Before/after history for premise and story-plan (arc plan) edits.
--
-- The narrator reads both `world_ledger.premise` and `turn_config.arc_plan`,
-- yet neither kept a record of what changed (GM canon edits and advisor applies
-- already do, in world_advisor_requests). This adds an append-only history
-- table and two RPCs that write the story change and its history row in one
-- transaction.
--
-- Only the edited subtree is stored: world_ledger->'premise' or
-- turn_config->'arc_plan'. Never the whole ledger or the whole turn_config.
-- Both subtrees hold GM-private material, so only owner/GM can read rows.

create table story_plan_edits (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references stories(id) on delete cascade,
  target text not null check (target in ('premise', 'arc_plan')),
  source text not null check (source in ('gm', 'beat_check', 'story_creation')),
  editor_id uuid references auth.users on delete set null,
  before_value jsonb,
  after_value jsonb,
  created_at timestamptz not null default now()
);

create index story_plan_edits_story_idx
  on story_plan_edits (story_id, created_at desc);

alter table story_plan_edits enable row level security;

create policy story_plan_edits_select on story_plan_edits
  for select to authenticated using (can_read_private_story(story_id));

-- No browser INSERT/UPDATE/DELETE policy: rows are append-only and are written
-- only by the security definer RPCs below, which the service-role engine calls.
revoke all on story_plan_edits from public, anon, authenticated;
grant select on story_plan_edits to authenticated;
grant all on story_plan_edits to service_role;

-- Returns 'applied', 'unchanged' (premise already equal: no write, no row) or
-- 'conflict' (stories.updated_at is not p_expected_updated_at: no write, no row).
create or replace function apply_premise_edit(
  p_story_id uuid,
  p_user_id uuid,
  p_expected_updated_at timestamptz,
  p_premise jsonb
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_ledger jsonb;
  current_updated_at timestamptz;
  previous_premise jsonb;
begin
  if not exists (
    select 1 from story_members
    where story_members.story_id = p_story_id
      and story_members.user_id = p_user_id
      and story_members.role in ('owner', 'gm')
  ) then
    raise exception 'Only the story owner or GM can edit the premise';
  end if;

  select world_ledger, updated_at into current_ledger, current_updated_at
  from stories
  where id = p_story_id
  for update;

  if not found then
    raise exception 'Story not found';
  end if;

  if current_updated_at is distinct from p_expected_updated_at then
    return 'conflict';
  end if;

  if current_ledger is null or jsonb_typeof(current_ledger) <> 'object' then
    current_ledger := '{}'::jsonb;
  end if;
  previous_premise := current_ledger -> 'premise';

  if previous_premise is not distinct from p_premise then
    return 'unchanged';
  end if;

  -- Only the premise key is set; every other ledger key is left as stored.
  update stories
  set world_ledger = jsonb_set(current_ledger, '{premise}', p_premise, true)
  where id = p_story_id;

  insert into story_plan_edits (story_id, target, source, editor_id, before_value, after_value)
  values (p_story_id, 'premise', 'gm', p_user_id, previous_premise, p_premise);

  return 'applied';
end;
$$;

revoke all on function apply_premise_edit(uuid, uuid, timestamptz, jsonb) from public, anon, authenticated;
grant execute on function apply_premise_edit(uuid, uuid, timestamptz, jsonb) to service_role;

-- Returns 'applied' or 'unchanged' (plan already equal: no write, no row).
-- Sets only turn_config->'arc_plan' under the row lock, so a concurrent write of
-- another turn_config key (arc_plan_draft, dice settings, ...) is not lost.
-- p_source 'gm' re-checks owner/GM for p_user_id; 'beat_check' and
-- 'story_creation' come only from server code (service role only).
create or replace function apply_arc_plan_edit(
  p_story_id uuid,
  p_user_id uuid,
  p_source text,
  p_plan jsonb
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_config jsonb;
  previous_plan jsonb;
begin
  if p_source is null or p_source not in ('gm', 'beat_check', 'story_creation') then
    raise exception 'Unknown arc plan edit source';
  end if;

  if p_source = 'gm' and not exists (
    select 1 from story_members
    where story_members.story_id = p_story_id
      and story_members.user_id = p_user_id
      and story_members.role in ('owner', 'gm')
  ) then
    raise exception 'Only the story owner or GM can edit the story plan';
  end if;

  select turn_config into current_config
  from stories
  where id = p_story_id
  for update;

  if not found then
    raise exception 'Story not found';
  end if;

  if current_config is null or jsonb_typeof(current_config) <> 'object' then
    current_config := '{}'::jsonb;
  end if;
  previous_plan := current_config -> 'arc_plan';

  if previous_plan is not distinct from p_plan then
    return 'unchanged';
  end if;

  update stories
  set turn_config = jsonb_set(current_config, '{arc_plan}', p_plan, true)
  where id = p_story_id;

  insert into story_plan_edits (story_id, target, source, editor_id, before_value, after_value)
  values (p_story_id, 'arc_plan', p_source, p_user_id, previous_plan, p_plan);

  return 'applied';
end;
$$;

revoke all on function apply_arc_plan_edit(uuid, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function apply_arc_plan_edit(uuid, uuid, text, jsonb) to service_role;
