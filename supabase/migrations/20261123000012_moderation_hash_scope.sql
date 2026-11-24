-- Moderation proof covers intent, independent of detachable attribution.
begin;

-- Translate only currently matching proofs, while the function still uses the
-- old definition. Only moderation_input_hash changes, including on published
-- rows: suspend timestamp touching, but keep turns_moderation_protection active
-- so the UPDATE must pass its existing trusted-migration-role check. ALTER holds
-- the turn table lock until commit, also fencing claims and submission guards.
alter table turns disable trigger turns_touch_updated_at;
update turns t set moderation_input_hash = (
  select encode(sha256(convert_to(coalesce(jsonb_agg(payload order by payload::text), '[]'::jsonb)::text, 'UTF8')), 'hex')
  from (select jsonb_build_array(content, proposals, take_as_fact) as payload
    from submissions where turn_id = t.id) intent
)
where t.moderation_input_hash = moderation_submission_hash(t.id);
alter table turns enable trigger turns_touch_updated_at;

create or replace function moderation_submission_hash(p_turn_id uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select encode(sha256(convert_to(coalesce(jsonb_agg(payload order by payload::text), '[]'::jsonb)::text, 'UTF8')), 'hex')
  from (select jsonb_build_array(content, proposals, take_as_fact) as payload
        from submissions where turn_id = p_turn_id) intent;
$$;
-- CREATE OR REPLACE preserves the signature, owner and existing service-only grants.

create or replace function guard_frozen_submission() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare target turns; maintenance boolean := false;
begin
  if tg_op = 'UPDATE' then
    if (new.turn_id, new.story_id) is distinct from (old.turn_id, old.story_id) then
      raise exception 'submission provenance is immutable' using errcode = '23514';
    end if;
    maintenance := (to_jsonb(new) - 'user_id' - 'entity_id') = (to_jsonb(old) - 'user_id' - 'entity_id')
      and (new.user_id is not distinct from old.user_id or new.user_id is null)
      and (new.entity_id is not distinct from old.entity_id or new.entity_id is null)
      and (new.user_id, new.entity_id) is distinct from (old.user_id, old.entity_id);
  end if;
  select * into target from turns where id = new.turn_id for update;
  if not found or target.story_id <> new.story_id then
    raise exception 'submission provenance refused' using errcode = '23514';
  end if;
  -- Attribution is outside the proof. Preserve even a live claim and its lease.
  if maintenance then return new; end if;
  if not (target.status = 'open' or
    (target.status = 'failed' and (target.moderation_claim is null
      or target.moderation_claim_until is null or target.moderation_claim_until <= clock_timestamp()))) then
    raise exception 'submissions are frozen' using errcode = '23514';
  end if;
  if target.status = 'failed' then
    update turns set moderation_status = null, moderation_reason = null, moderation_input_hash = null,
      moderation_source_turn_id = null, moderation_config = null, moderation_claim = null,
      moderation_claim_until = null, failure_reason = 'moderation_pending' where id = target.id;
  end if;
  return new;
end;
$$;
commit;
