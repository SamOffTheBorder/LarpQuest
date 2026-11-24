-- Review follow-ups: application recovery, failed edits, FK maintenance and
-- non-owning lineage. 000010 is already applied and remains unchanged.
begin;

alter table turns drop constraint turns_moderation_source_fkey;
alter table turns add constraint turns_moderation_source_fkey
  foreign key (story_id, moderation_source_turn_id) references turns(story_id, id)
  on delete set null (moderation_source_turn_id);

create function recover_turn_moderation(p_turn_id uuid, p_actor_id uuid)
returns turns language plpgsql security definer set search_path = public, pg_temp as $$
declare target turns;
begin
  select * into target from turns where id = p_turn_id for update;
  if not found or not exists (select 1 from story_members
    where story_id = target.story_id and user_id = p_actor_id and role in ('owner', 'gm')) then
    raise exception 'moderation recovery actor refused' using errcode = '42501';
  end if;
  if target.status <> 'locked' then return null; end if;
  if target.moderation_claim is not null and target.moderation_claim_until > clock_timestamp() then return null; end if;
  update turns set status = 'failed', failure_reason = 'moderation_pending',
    moderation_status = null, moderation_reason = null, moderation_claim = null, moderation_claim_until = null
    where id = target.id returning * into target;
  return target;
end;
$$;
revoke all on function recover_turn_moderation(uuid,uuid) from public, anon, authenticated;
grant execute on function recover_turn_moderation(uuid,uuid) to service_role;

create or replace function guard_frozen_submission() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare target turns; maintenance boolean := false;
begin
  if tg_op = 'UPDATE' then
    if (new.turn_id, new.story_id) is distinct from (old.turn_id, old.story_id) then
      raise exception 'submission provenance is immutable' using errcode = '23514';
    end if;
    -- FK SET NULL updates may detach attribution, never edit intent or move it.
    maintenance := (to_jsonb(new) - 'user_id' - 'entity_id') = (to_jsonb(old) - 'user_id' - 'entity_id')
      and (new.user_id is not distinct from old.user_id or new.user_id is null)
      and (new.entity_id is not distinct from old.entity_id or new.entity_id is null)
      and (new.user_id, new.entity_id) is distinct from (old.user_id, old.entity_id);
  end if;
  select * into target from turns where id = new.turn_id for update;
  if not found or target.story_id <> new.story_id then
    raise exception 'submission provenance refused' using errcode = '23514';
  end if;
  if not maintenance and not (target.status = 'open' or
    (target.status = 'failed' and (target.moderation_claim is null
      or target.moderation_claim_until is null or target.moderation_claim_until <= clock_timestamp()))) then
    raise exception 'submissions are frozen' using errcode = '23514';
  end if;
  if (maintenance and target.status <> 'published') or (not maintenance and target.status = 'failed') then
    -- Same statement and row lock as the write: a claim sees the new inputs,
    -- or wins first and excludes an ordinary edit. Generation owns its status.
    update turns set moderation_status = null, moderation_reason = null, moderation_input_hash = null,
      moderation_source_turn_id = null, moderation_config = null, moderation_claim = null,
      moderation_claim_until = null, failure_reason = 'moderation_pending' where id = target.id;
  end if;
  return new;
end;
$$;
-- Replacement retains the existing trigger and its invoker security boundary.
revoke all on function guard_frozen_submission() from public, anon, authenticated;
commit;
