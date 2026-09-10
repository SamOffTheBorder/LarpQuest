-- Allow an owner or GM to discard a failed generation and its submissions.
-- This migration intentionally has a unique version: 20260906000003 is
-- already used by campaign_import_sources.
create function delete_failed_turn(p_turn_id uuid, p_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  turn_row turns;
begin
  select * into turn_row from turns where id = p_turn_id for update;
  if not found then
    raise exception 'turn % not found', p_turn_id using errcode = 'no_data_found';
  end if;
  if turn_row.status <> 'failed' then
    raise exception 'turn % is %, only a failed turn can be deleted', p_turn_id, turn_row.status using errcode = 'check_violation';
  end if;
  if not exists (
    select 1
    from story_members
    where story_id = turn_row.story_id
      and user_id = p_user_id
      and role in ('owner', 'gm')
  ) then
    raise exception 'user is not authorized to delete failed turn' using errcode = 'insufficient_privilege';
  end if;
  delete from turns where id = p_turn_id;
end;
$$;

revoke execute on function delete_failed_turn(uuid, uuid) from public, anon, authenticated;
