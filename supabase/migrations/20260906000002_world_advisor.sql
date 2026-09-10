-- World Advisor: member-readable consultations with owner/GM-approved
-- top-level world-ledger edits. The immutable universe version is untouched.

create table world_advisor_requests (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references stories(id) on delete cascade,
  requester_id uuid references auth.users on delete set null,
  question text not null check (length(trim(question)) between 1 and 2000),
  answer text not null,
  grounding text not null check (grounding in ('grounded', 'mixed', 'unknown')),
  proposed_patch jsonb not null default '[]'::jsonb,
  status text not null default 'answered' check (status in ('answered', 'applied', 'failed')),
  failure_message text,
  applied_by uuid references auth.users on delete set null,
  before_ledger jsonb,
  after_ledger jsonb,
  created_at timestamptz not null default now(),
  applied_at timestamptz
);

create index world_advisor_requests_story_idx
  on world_advisor_requests (story_id, created_at desc);

alter table world_advisor_requests enable row level security;

create policy world_advisor_requests_select on world_advisor_requests
  for select using (is_story_member(story_id));

-- No browser INSERT policy: advisor responses are written by the server-side
-- model call after it has authenticated the member and recorded usage.

-- No browser UPDATE policy: the only state transition is the atomic RPC below,
-- which repeats the owner/GM check and locks the request and story rows.

-- The service-role engine calls this after it has authenticated the actor.
-- The function repeats the role check and locks both rows so a request cannot
-- be applied twice or overwrite a newer ledger.
create or replace function apply_world_advisor_edit(
  p_request_id uuid,
  p_user_id uuid
)
returns table (
  request_id uuid,
  story_id uuid,
  before_ledger jsonb,
  after_ledger jsonb,
  applied_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  request_row world_advisor_requests%rowtype;
  story_ledger jsonb;
  previous_ledger jsonb;
  operation jsonb;
  operation_key text;
  operation_name text;
begin
  select * into request_row
  from world_advisor_requests
  where id = p_request_id
  for update;

  if request_row.id is null then
    raise exception 'World Advisor request not found';
  end if;

  if request_row.status <> 'answered' then
    raise exception 'World Advisor request is not pending approval';
  end if;

  if not exists (
    select 1 from story_members
    where story_members.story_id = request_row.story_id
      and story_members.user_id = p_user_id
      and story_members.role in ('owner', 'gm')
  ) then
    raise exception 'Only the story owner or GM can apply a World Advisor edit';
  end if;

  select world_ledger into story_ledger
  from stories
  where id = request_row.story_id
  for update;

  if story_ledger is null or jsonb_typeof(story_ledger) <> 'object' then
    story_ledger := '{}'::jsonb;
  end if;

  previous_ledger := story_ledger;

  for operation in select value from jsonb_array_elements(request_row.proposed_patch)
  loop
    operation_name := operation->>'op';
    operation_key := operation->>'key';
    if operation_key is null or length(trim(operation_key)) = 0 then
      raise exception 'World Advisor operation key is required';
    end if;
    if operation_name = 'set' then
      story_ledger := jsonb_set(story_ledger, array[operation_key], operation->'value', true);
    elsif operation_name = 'remove' then
      story_ledger := story_ledger - operation_key;
    else
      raise exception 'Unsupported World Advisor operation';
    end if;
  end loop;

  update stories
  set world_ledger = story_ledger
  where id = request_row.story_id;

  update world_advisor_requests
  set status = 'applied',
      applied_by = p_user_id,
      before_ledger = previous_ledger,
      after_ledger = story_ledger,
      applied_at = now()
  where id = request_row.id;

  return query
  select request_row.id, request_row.story_id, previous_ledger, story_ledger, now();
end;
$$;

revoke all on function apply_world_advisor_edit(uuid, uuid) from public, anon, authenticated;
grant execute on function apply_world_advisor_edit(uuid, uuid) to service_role;
