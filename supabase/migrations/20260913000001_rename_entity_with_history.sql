-- Rename an entity and append the audit row atomically.
create function rename_entity_with_history(
  p_entity_id uuid,
  p_name text,
  p_applied_by uuid default null,
  p_diff jsonb default '{}'::jsonb
)
returns entities
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  updated entities;
begin
  update entities set name = trim(p_name) where id = p_entity_id returning * into updated;
  if not found then
    raise exception 'entity % not found', p_entity_id using errcode = 'no_data_found';
  end if;

  insert into entity_history (entity_id, story_id, diff, applied_by)
  values (updated.id, updated.story_id, p_diff, p_applied_by);
  return updated;
end;
$$;

revoke execute on function rename_entity_with_history(uuid, text, uuid, jsonb)
  from public, anon, authenticated;
