-- Allow an owner or GM to append a chapter supplied outside the narrator.
-- The chapter has no live turn; it is still part of the chronological chapter
-- stream and reserves its number for future turn creation.

create function add_manual_chapter(
  p_story_id uuid,
  p_user_id uuid,
  p_prose text
)
returns chapters
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  story_row stories;
  created chapters;
  next_number int;
begin
  if not exists (
    select 1
    from story_members
    where story_id = p_story_id
      and user_id = p_user_id
      and role in ('owner', 'gm')
  ) then
    raise exception 'story % not found or user is not a GM', p_story_id
      using errcode = 'insufficient_privilege';
  end if;

  if p_prose is null or length(trim(p_prose)) = 0 then
    raise exception 'chapter prose cannot be empty'
      using errcode = 'check_violation';
  end if;

  -- Serialize chapter numbering with open_turn and other append operations.
  perform pg_advisory_xact_lock(hashtextextended(p_story_id::text, 0));

  select * into story_row
  from stories
  where id = p_story_id
  for update;

  if not found then
    raise exception 'story % not found', p_story_id
      using errcode = 'no_data_found';
  end if;

  if story_row.status <> 'active' then
    raise exception 'archived stories cannot receive new chapters'
      using errcode = 'check_violation';
  end if;

  if exists (
    select 1 from turns
    where story_id = p_story_id
      and status <> 'published'
  ) then
    raise exception 'finish or delete the current turn before adding a chapter'
      using errcode = 'check_violation';
  end if;

  select coalesce(max(turn_number), 0) + 1
  into next_number
  from (
    select turn_number from turns where story_id = p_story_id
    union all
    select turn_number from chapters where story_id = p_story_id
  ) known_turn_numbers;

  insert into chapters (
    story_id,
    turn_id,
    turn_number,
    turn_mode,
    prose,
    entity_ids,
    extraction_status
  )
  values (
    p_story_id,
    null,
    next_number,
    'freeform',
    trim(p_prose),
    '{}',
    'complete'
  )
  returning * into created;

  update stories
  set current_turn = greatest(current_turn, next_number)
  where id = p_story_id;

  return created;
end;
$$;

revoke execute on function add_manual_chapter(uuid, uuid, text) from public, anon, authenticated;
