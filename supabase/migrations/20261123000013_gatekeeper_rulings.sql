-- Internal adjudications and their player-safe audit projection commit together.
begin;

alter table submissions
  add constraint submissions_story_id_id_key unique (story_id, id),
  add constraint submissions_story_id_id_turn_id_key unique (story_id, id, turn_id);

create table gatekeeper_rulings (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references stories(id) on delete cascade,
  turn_id uuid not null,
  submission_id uuid not null,
  adjudication_revision integer not null check (adjudication_revision > 0),
  input_hash text not null check (input_hash ~ '^[0-9a-f]{64}$'),
  mode text not null check (mode in ('per_action', 'batch', 'per_action_fallback')),
  source text not null check (source in ('model', 'fallback', 'suppressed')),
  verdict jsonb not null check (jsonb_typeof(verdict) = 'object'
    and verdict->>'verdict' in ('allow', 'allow_with_limits', 'reject')
    and jsonb_typeof(verdict->'reasoning') = 'string'
    and length(verdict->>'reasoning') > 0),
  resolved_model text,
  -- Snapshot projection inputs too: a repair must reproduce the original audit.
  entity_id uuid references entities(id) on delete set null,
  proposal text not null,
  private_context boolean not null,
  created_at timestamptz not null default now(),
  constraint gatekeeper_rulings_turn_fkey foreign key (story_id, turn_id)
    references turns(story_id, id) on delete cascade,
  constraint gatekeeper_rulings_submission_fkey foreign key (story_id, submission_id, turn_id)
    references submissions(story_id, id, turn_id) on delete cascade,
  unique (turn_id, submission_id, adjudication_revision),
  unique (turn_id, submission_id, input_hash)
);
create index gatekeeper_rulings_story_idx on gatekeeper_rulings(story_id);
create index gatekeeper_rulings_submission_idx on gatekeeper_rulings(submission_id);
create index gatekeeper_rulings_entity_idx on gatekeeper_rulings(entity_id);
alter table gatekeeper_rulings enable row level security;
create policy gatekeeper_rulings_select on gatekeeper_rulings for select to authenticated
  using (can_read_private_story(story_id));
revoke all on gatekeeper_rulings from public, anon, authenticated;
grant select on gatekeeper_rulings to authenticated;
grant all on gatekeeper_rulings to service_role;

alter table proposals
  add column turn_id uuid,
  add column submission_id uuid,
  add column adjudication_revision integer,
  add constraint proposals_turn_fkey foreign key (story_id, turn_id)
    references turns(story_id, id) on delete set null (turn_id),
  add constraint proposals_submission_fkey foreign key (story_id, submission_id)
    references submissions(story_id, id) on delete set null (submission_id);
create unique index proposals_adjudication_key on proposals(turn_id, submission_id, adjudication_revision)
  where turn_id is not null and submission_id is not null and adjudication_revision is not null;
create index proposals_submission_idx on proposals(submission_id);

create function record_gatekeeper_ruling(
  p_story_id uuid, p_turn_id uuid, p_submission_id uuid, p_input_hash text,
  p_mode text, p_source text, p_verdict jsonb, p_resolved_model text,
  p_entity_id uuid, p_proposal text, p_private_context boolean
) returns gatekeeper_rulings
language plpgsql security definer set search_path = public, pg_temp as $$
declare saved gatekeeper_rulings; next_revision integer;
begin
  -- The existing turn generation claim admits one generator. Serialize only
  -- persistence here: rare stale-recovery races may both spend, then adopt one row.
  perform 1 from turns where id = p_turn_id and story_id = p_story_id for update;
  if not found then raise exception 'Gatekeeper turn provenance refused' using errcode = '23514'; end if;
  perform 1 from submissions where id = p_submission_id and turn_id = p_turn_id
    and story_id = p_story_id for key share;
  if not found then raise exception 'Gatekeeper submission provenance refused' using errcode = '23514'; end if;

  select * into saved from gatekeeper_rulings where turn_id = p_turn_id
    and submission_id = p_submission_id and input_hash = p_input_hash;
  if not found then
    select coalesce(max(adjudication_revision), 0) + 1 into next_revision
      from gatekeeper_rulings where turn_id = p_turn_id and submission_id = p_submission_id;
    insert into gatekeeper_rulings (story_id, turn_id, submission_id, adjudication_revision,
      input_hash, mode, source, verdict, resolved_model, entity_id, proposal, private_context)
      values (p_story_id, p_turn_id, p_submission_id, next_revision,
        p_input_hash, p_mode, p_source, p_verdict, p_resolved_model, p_entity_id, p_proposal, p_private_context)
      returning * into saved;
  end if;

  insert into proposals (story_id, turn_id, submission_id, adjudication_revision, entity_id,
    proposal, verdict, reasoning, imposed_limits, suggested_alternative, narrative_cost)
  values (saved.story_id, saved.turn_id, saved.submission_id, saved.adjudication_revision,
    saved.entity_id, saved.proposal, saved.verdict->>'verdict',
    case when saved.private_context then 'A GM-only rule was considered in this ruling.' else saved.verdict->>'reasoning' end,
    case when saved.private_context then null else saved.verdict->'imposed_limits' end,
    case when saved.private_context then null else saved.verdict->>'suggested_alternative' end,
    case when saved.private_context then null else saved.verdict->>'narrative_cost' end)
  on conflict (turn_id, submission_id, adjudication_revision)
    where turn_id is not null and submission_id is not null and adjudication_revision is not null
    do nothing;
  return saved;
end;
$$;
revoke all on function record_gatekeeper_ruling(uuid,uuid,uuid,text,text,text,jsonb,text,uuid,text,boolean)
  from public, anon, authenticated;
grant execute on function record_gatekeeper_ruling(uuid,uuid,uuid,text,text,text,jsonb,text,uuid,text,boolean)
  to service_role;
commit;
