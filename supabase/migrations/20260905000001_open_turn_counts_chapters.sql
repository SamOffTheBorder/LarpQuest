-- import-markdown-campaign: open_turn must account for chapters that exist
-- with no corresponding turns row.
--
-- Real bug found running the campaign importer's write path against a real
-- database (task 6.4): open_turn's next-turn-number logic previously read
-- only max(turn_number) from `turns`. A campaign import backfills `chapters`
-- rows directly (each with turn_id = null, since no live turn ever produced
-- them — see import-markdown-campaign design D6), so a story with 46
-- imported chapters and zero `turns` rows had the first live turn renumber
-- itself starting at 1 again, colliding with the imported chapter 1's own
-- turn_number. This is a correctness gap in shared engine code, not
-- something specific to the importer: any future situation producing
-- chapters with no turns row would hit the same collision.

create or replace function open_turn(
  p_story_id uuid,
  p_mode text default 'freeform',
  p_scene_setup text default null
)
returns turns
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  opened turns;
  next_number int;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_story_id::text, 0));

  if exists (
    select 1 from turns
    where story_id = p_story_id
      and status <> 'published'
  ) then
    raise exception 'story % already has a live turn', p_story_id
      using errcode = 'unique_violation';
  end if;

  select coalesce(max(turn_number), 0) + 1
  into next_number
  from (
    select turn_number from turns where story_id = p_story_id
    union all
    select turn_number from chapters where story_id = p_story_id
  ) known_turn_numbers;

  insert into turns (story_id, turn_number, mode, scene_setup, status)
  values (p_story_id, next_number, p_mode, p_scene_setup, 'open')
  returning * into opened;

  return opened;
end;
$$;

revoke execute on function open_turn(uuid, text, text) from public, anon, authenticated;
