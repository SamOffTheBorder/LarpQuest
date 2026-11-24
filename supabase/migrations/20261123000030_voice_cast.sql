-- Voice Lab: the per-story voiced cast (openspec/changes/voice-lab-revamp, D1).
-- Additive: one new table, two functions. Existing data is untouched.
-- Members read; browser roles have no write path. Writes go through the two
-- functions below, called by server code after it authenticates the actor.
begin;

create table voice_cast (
  story_id uuid not null,
  entity_id uuid not null,
  added_by uuid references auth.users(id) on delete set null,
  added_at timestamptz not null default now(),
  primary key (story_id, entity_id),
  -- Story/entity agreement is enforced by add_voice_cast_member below.
  constraint voice_cast_entity_fkey foreign key (entity_id) references entities(id) on delete cascade,
  constraint voice_cast_story_fkey foreign key (story_id) references stories(id) on delete cascade
);
create index voice_cast_entity_idx on voice_cast (entity_id);

-- Narrow helper reading story_members directly (is_story_member is not
-- executable by authenticated; see 20260813000001).
create function can_read_voice_cast(p_story_id uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from story_members where story_id = p_story_id
    and user_id = (select auth.uid()));
$$;
revoke all on function can_read_voice_cast(uuid) from public, anon, authenticated;
grant execute on function can_read_voice_cast(uuid) to authenticated, service_role;

alter table voice_cast enable row level security;
create policy voice_cast_select on voice_cast for select to authenticated
  using (can_read_voice_cast(story_id));
-- No insert/update/delete policy: browser roles cannot change the cast.
revoke all on voice_cast from public, anon, authenticated;
grant select on voice_cast to authenticated;
grant all on voice_cast to service_role;

-- Adds a character to the cast and appends an entity_history row atomically.
-- Returns true when a row was added, false when it was already in the cast.
create function add_voice_cast_member(p_story_id uuid, p_entity_id uuid, p_user_id uuid)
returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare inserted integer;
begin
  if not exists (select 1 from story_members where story_id = p_story_id
      and user_id = p_user_id and role in ('owner','gm')) then
    raise exception 'owner or gm required' using errcode = '42501';
  end if;
  if not exists (select 1 from entities where id = p_entity_id and story_id = p_story_id) then
    raise exception 'entity % not found in story', p_entity_id using errcode = 'no_data_found';
  end if;
  insert into voice_cast (story_id, entity_id, added_by) values (p_story_id, p_entity_id, p_user_id)
    on conflict do nothing;
  get diagnostics inserted = row_count;
  if inserted = 0 then return false; end if;
  insert into entity_history (entity_id, story_id, diff, applied_by, is_reversal)
  values (p_entity_id, p_story_id, jsonb_build_object('entity_id', p_entity_id, 'field', 'voice_cast',
    'from', false, 'to', true, 'evidence', 'Added to the voiced cast'), p_user_id, false);
  return true;
end;
$$;

-- Removes a character from the cast. The earlier history is kept; a
-- compensating (is_reversal) row is appended. Returns false when not in cast.
create function remove_voice_cast_member(p_story_id uuid, p_entity_id uuid, p_user_id uuid)
returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare deleted integer; original uuid;
begin
  if not exists (select 1 from story_members where story_id = p_story_id
      and user_id = p_user_id and role in ('owner','gm')) then
    raise exception 'owner or gm required' using errcode = '42501';
  end if;
  delete from voice_cast where story_id = p_story_id and entity_id = p_entity_id;
  get diagnostics deleted = row_count;
  if deleted = 0 then return false; end if;
  select id into original from entity_history
    where entity_id = p_entity_id and diff->>'field' = 'voice_cast' and (diff->>'to')::boolean is true
      and is_reversal = false
    order by created_at desc limit 1;
  insert into entity_history (entity_id, story_id, diff, applied_by, is_reversal)
  values (p_entity_id, p_story_id, jsonb_build_object('entity_id', p_entity_id, 'field', 'voice_cast',
    'from', true, 'to', false, 'reverses', original, 'evidence', 'Removed from the voiced cast'), p_user_id, true);
  return true;
end;
$$;

revoke execute on function add_voice_cast_member(uuid, uuid, uuid) from public, anon, authenticated;
revoke execute on function remove_voice_cast_member(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function add_voice_cast_member(uuid, uuid, uuid) to service_role;
grant execute on function remove_voice_cast_member(uuid, uuid, uuid) to service_role;

commit;
