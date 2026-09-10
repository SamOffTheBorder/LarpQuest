-- chapter-management follow-up: keep turn numbering honest without a second
-- manual step.
--
-- Before: archiving a chapter left `current_turn` pointing past a now-hidden
-- chapter, and purging a chapter left its `turns` row behind as an orphan the
-- owner had to find and delete separately (delete_orphan_turn). Archiving then
-- purging a mid-story chapter therefore always left a gap in the turn sequence.
--
-- After:
--   * archive_chapter / restore_chapter recompute `current_turn` from the
--     NON-archived chapters and turns, so hiding a trailing chapter steps the
--     header back and restoring it steps forward again.
--   * delete_chapter, in the same transaction, also deletes the `turns` row at
--     the purged chapter's own `turn_number` when no other chapter shares it —
--     folding delete_orphan_turn's job in for the common case. The archive-view
--     orphan-turn cleanup stays for orphans from any other cause.
--
-- No renumbering of existing `turns` rows (that would move a number a live
-- session may hold); the sequence simply closes when the trailing turn is the
-- one removed.

-- ---------------------------------------------------------------------------
-- Shared: recompute current_turn from what is visible now.
-- `p_include_archived = false` ignores archived chapters, so an archived
-- trailing chapter no longer holds the counter up.
-- ---------------------------------------------------------------------------
create or replace function _recompute_current_turn(p_story_id uuid, p_include_archived boolean)
returns void
language plpgsql
volatile
set search_path = public, pg_temp
as $$
begin
  update stories s
  set current_turn = coalesce((
    select max(turn_number) from (
      select turn_number from turns where story_id = p_story_id
      union all
      select turn_number from chapters
      where story_id = p_story_id
        and (p_include_archived or archived_at is null)
    ) known
  ), 0)
  where s.id = p_story_id;
end;
$$;

revoke execute on function _recompute_current_turn(uuid, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- delete_chapter: also drop the now-orphan turns row at this chapter's
-- turn_number, then recompute. Body otherwise unchanged from 20260905000003.
-- ---------------------------------------------------------------------------
create or replace function delete_chapter(p_chapter_id uuid, p_user_id uuid)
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
  r record;
  v_reversed int := 0;
  v_conflicts int := 0;
  v_story_id uuid;
  v_turn_number int;
begin
  select * into chapter_row from chapters where id = p_chapter_id for update;

  if not found then
    raise exception 'chapter % not found', p_chapter_id
      using errcode = 'no_data_found';
  end if;

  if chapter_row.archived_at is null then
    raise exception 'chapter % must be archived before it can be purged', p_chapter_id
      using errcode = 'check_violation';
  end if;

  v_story_id := chapter_row.story_id;
  v_turn_number := chapter_row.turn_number;

  -- 1. Reverse entity effects, unless rollback_chapter already did.
  if chapter_row.rolled_back_at is null then
    for r in
      select * from _reverse_chapter_diffs(
        p_chapter_id, p_user_id, 'Reversal on delete of chapter ' || p_chapter_id::text || ' field '
      )
    loop
      if r.outcome = 'reversed' then
        v_reversed := v_reversed + 1;
      else
        v_conflicts := v_conflicts + 1;
      end if;
    end loop;
  end if;

  -- 2. Delete the chapter (dependent rows cascade; entity_history.chapter_id
  --    is SET NULL so the ledger survives).
  delete from chapters where id = p_chapter_id;

  -- 3. Drop the now-orphan turns row this chapter belonged to — a `published`
  --    turns row with no remaining chapter at that turn_number. This is
  --    delete_orphan_turn's job, done here so archive->purge needs no
  --    follow-up. A non-`published` turn (open / generating) at this number is
  --    a live turn, not an orphan, and is left intact.
  delete from turns
  where story_id = v_story_id
    and turn_number = v_turn_number
    and status = 'published'
    and not exists (
      select 1 from chapters
      where chapters.story_id = v_story_id
        and chapters.turn_number = v_turn_number
    );

  -- 4. Recompute current_turn from what remains (archived chapters still
  --    count here — a purge removed the row entirely, an archive did not).
  perform _recompute_current_turn(v_story_id, true);

  reversed_count := v_reversed;
  conflict_count := v_conflicts;
  return next;
end;
$$;

revoke execute on function delete_chapter(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- archive_chapter / restore_chapter: step current_turn with visibility.
-- ---------------------------------------------------------------------------
create or replace function archive_chapter(p_chapter_id uuid, p_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  chapter_row chapters;
begin
  select * into chapter_row from chapters where id = p_chapter_id for update;

  if not found then
    raise exception 'chapter % not found', p_chapter_id
      using errcode = 'no_data_found';
  end if;

  if chapter_row.archived_at is not null then
    raise exception 'chapter % is already archived', p_chapter_id
      using errcode = 'check_violation';
  end if;

  update chapters
  set archived_at = now(), archived_by = p_user_id
  where id = p_chapter_id;

  perform _recompute_current_turn(chapter_row.story_id, false);
end;
$$;

revoke execute on function archive_chapter(uuid, uuid) from public, anon, authenticated;

create or replace function restore_chapter(p_chapter_id uuid, p_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  chapter_row chapters;
begin
  select * into chapter_row from chapters where id = p_chapter_id for update;

  if not found then
    raise exception 'chapter % not found', p_chapter_id
      using errcode = 'no_data_found';
  end if;

  if chapter_row.archived_at is null then
    raise exception 'chapter % is not archived', p_chapter_id
      using errcode = 'check_violation';
  end if;

  update chapters
  set archived_at = null, archived_by = null
  where id = p_chapter_id;

  perform _recompute_current_turn(chapter_row.story_id, false);
end;
$$;

revoke execute on function restore_chapter(uuid, uuid) from public, anon, authenticated;
