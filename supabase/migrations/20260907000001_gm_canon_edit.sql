-- GM-authored direct canon edits (Phase 8 — world-authoring capability).
--
-- A GM/owner sets or removes top-level world-ledger keys directly, with a
-- required note, no model in the loop. One atomic RPC:
--   * applies the operations to stories.world_ledger,
--   * records an `applied` world_advisor_requests row (before/after snapshot,
--     the note as `question`) so the World tab's history renders it like an
--     approved advisor edit, and
--   * writes a canon_exceptions row (rule_id = 'gm_canon_edit', the note as
--     exception_note) so the Rules tab lists it.
-- The operation shape and limits match an approved advisor patch: at most ten
-- unique top-level set/remove operations, non-empty keys, `set` supplies a value.

-- Shared ledger-apply loop, reused by apply_gm_canon_edit. Validates and applies
-- a jsonb array of {op, key, value?} operations to a ledger object, returning the
-- new ledger. Raises on a bad op set. Pure — does not touch any table.
create or replace function _apply_ledger_operations(p_ledger jsonb, p_operations jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  result jsonb;
  operation jsonb;
  operation_key text;
  operation_name text;
  op_count int;
  seen text[] := array[]::text[];
begin
  if p_operations is null or jsonb_typeof(p_operations) <> 'array' then
    raise exception 'Operations must be a JSON array';
  end if;

  op_count := jsonb_array_length(p_operations);
  if op_count < 1 or op_count > 10 then
    raise exception 'A canon edit must carry between 1 and 10 operations';
  end if;

  if p_ledger is null or jsonb_typeof(p_ledger) <> 'object' then
    result := '{}'::jsonb;
  else
    result := p_ledger;
  end if;

  for operation in select value from jsonb_array_elements(p_operations)
  loop
    operation_name := operation->>'op';
    operation_key := operation->>'key';

    if operation_key is null or length(trim(operation_key)) = 0 then
      raise exception 'A canon edit operation key is required';
    end if;
    if operation_key = any(seen) then
      raise exception 'Duplicate ledger key: %', operation_key;
    end if;
    seen := seen || operation_key;

    if operation_name = 'set' then
      if not (operation ? 'value') then
        raise exception 'A set operation requires a value';
      end if;
      result := jsonb_set(result, array[operation_key], operation->'value', true);
    elsif operation_name = 'remove' then
      result := result - operation_key;
    else
      raise exception 'Unsupported canon edit operation: %', coalesce(operation_name, 'null');
    end if;
  end loop;

  return result;
end;
$$;

revoke all on function _apply_ledger_operations(jsonb, jsonb) from public, anon, authenticated;

-- The service-role engine calls this after it has authenticated the actor.
-- It re-checks owner/GM, locks the story row, and writes all three effects in
-- one transaction so the ledger, the World history row, and the canon-exception
-- row cannot partially apply.
create or replace function apply_gm_canon_edit(
  p_story_id uuid,
  p_user_id uuid,
  p_operations jsonb,
  p_note text
)
returns table (
  request_id uuid,
  before_ledger jsonb,
  after_ledger jsonb
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  previous_ledger jsonb;
  next_ledger jsonb;
  new_request_id uuid;
begin
  if p_note is null or length(trim(p_note)) = 0 then
    raise exception 'A direct canon edit requires a note';
  end if;
  if length(p_note) > 500 then
    raise exception 'A canon edit note must be 500 characters or fewer';
  end if;

  if not exists (
    select 1 from story_members
    where story_members.story_id = p_story_id
      and story_members.user_id = p_user_id
      and story_members.role in ('owner', 'gm')
  ) then
    raise exception 'Only the story owner or GM can author a direct canon edit';
  end if;

  select world_ledger into previous_ledger
  from stories
  where id = p_story_id
  for update;

  if not found then
    raise exception 'Story not found';
  end if;

  if previous_ledger is null or jsonb_typeof(previous_ledger) <> 'object' then
    previous_ledger := '{}'::jsonb;
  end if;

  next_ledger := _apply_ledger_operations(previous_ledger, p_operations);

  update stories
  set world_ledger = next_ledger
  where id = p_story_id;

  insert into world_advisor_requests (
    story_id, requester_id, question, answer, grounding, proposed_patch,
    status, applied_by, before_ledger, after_ledger, applied_at
  )
  values (
    p_story_id, p_user_id, p_note, 'Direct GM canon edit.', 'grounded', p_operations,
    'applied', p_user_id, previous_ledger, next_ledger, now()
  )
  returning id into new_request_id;

  insert into canon_exceptions (story_id, rule_id, entity_id, capability_id, exception_note, created_by)
  values (p_story_id, 'gm_canon_edit', null, null, p_note, p_user_id);

  return query select new_request_id, previous_ledger, next_ledger;
end;
$$;

revoke all on function apply_gm_canon_edit(uuid, uuid, jsonb, text) from public, anon, authenticated;
grant execute on function apply_gm_canon_edit(uuid, uuid, jsonb, text) to service_role;
