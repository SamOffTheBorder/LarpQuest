-- Delete a chapter outright — the row and everything derived from it.
--
-- `rollback_chapter` reverses a chapter's entity effects but deliberately
-- keeps the prose visible, because a normally-played chapter is a narrative
-- record worth keeping even after its mechanical effects are undone. That is
-- the right default. But an import can leave a chapter that is not a record
-- of anything — a stub the narrator produced against incomplete state, or a
-- turn played by mistake — and there is currently no way to remove it. This
-- function is that way.
--
-- It is owner-only (mirroring `chapters_delete`'s RLS intent and
-- `rollback_chapter`'s revoke list), security-definer, and does three
-- things in order:
--
--   1. If the chapter has not already been rolled back, reverse its entity
--      effects first — same compensating-history logic as `rollback_chapter`
--      (CLAUDE.md rule 3: entity_history is append-only; a delete must not
--      leave the chapter's diffs applied with no way to see they ever were).
--      A field a later change has since touched is left alone.
--   2. Delete the chapter row. FK cascades remove extraction_queue,
--      memory_queue, story_reports, chapter_images, chapter_videos, and
--      image_prompt_queue rows; entity_history.chapter_id is SET NULL, so the
--      ledger (including the reversal rows just written) survives with its
--      diffs intact, just no longer linked to a chapter that is gone.
--   3. Recompute stories.current_turn from the highest remaining turn number
--      across turns + chapters. `current_turn` is otherwise only ever moved
--      forward (greatest(...)), so deleting the latest chapter would leave
--      the story header showing a turn that no longer exists.
--
-- `open_turn` already derives the next turn number from max(turn_number)
-- across both turns and chapters (see 20260905000001), so a freed turn
-- number is reused correctly with no further change here.

create function delete_chapter(p_chapter_id uuid, p_user_id uuid)
returns table (
  reversed_count int,
  conflict_count int
)
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  chapter_row chapters;
  history_row entity_history;
  current_value jsonb;
  claimed_from jsonb;
  restore_to jsonb;
  v_reversed int := 0;
  v_conflicts int := 0;
  v_story_id uuid;
begin
  select * into chapter_row from chapters where id = p_chapter_id for update;

  if not found then
    raise exception 'chapter % not found', p_chapter_id
      using errcode = 'no_data_found';
  end if;

  v_story_id := chapter_row.story_id;

  -- 1. Reverse entity effects, unless rollback_chapter already did.
  if chapter_row.rolled_back_at is null then
    for history_row in
      select * from entity_history
      where chapter_id = p_chapter_id
        and is_reversal = false
      order by created_at desc
    loop
      claimed_from := history_row.diff -> 'to';
      restore_to := history_row.diff -> 'from';

      select data -> (history_row.diff ->> 'field')
      into current_value
      from entities
      where id = history_row.entity_id
      for update;

      if not found then
        v_conflicts := v_conflicts + 1;
        continue;
      end if;

      -- A later change moved this field on from what this chapter set it to;
      -- restoring the pre-chapter value would clobber newer information.
      if current_value is distinct from claimed_from then
        v_conflicts := v_conflicts + 1;
        continue;
      end if;

      update entities
      set data = jsonb_set(data, array[history_row.diff ->> 'field'], coalesce(restore_to, 'null'::jsonb), true)
      where id = history_row.entity_id;

      insert into entity_history (entity_id, story_id, diff, applied_by, chapter_id, is_reversal)
      values (
        history_row.entity_id,
        history_row.story_id,
        jsonb_build_object(
          'entity_id', history_row.entity_id,
          'field', history_row.diff ->> 'field',
          'from', claimed_from,
          'to', restore_to,
          'evidence', 'Reversal on delete of chapter ' || p_chapter_id::text
        ),
        p_user_id,
        p_chapter_id,
        true
      );

      v_reversed := v_reversed + 1;
    end loop;
  end if;

  -- 2. Delete the chapter. Cascades and SET NULL handle the rest.
  delete from chapters where id = p_chapter_id;

  -- 3. Recompute current_turn from what actually remains.
  update stories s
  set current_turn = coalesce((
    select max(turn_number) from (
      select turn_number from turns where story_id = v_story_id
      union all
      select turn_number from chapters where story_id = v_story_id
    ) known
  ), 0)
  where s.id = v_story_id;

  reversed_count := v_reversed;
  conflict_count := v_conflicts;
  return next;
end;
$$;

revoke execute on function delete_chapter(uuid, uuid) from public, anon, authenticated;
