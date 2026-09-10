-- chapter-management: owner lifecycle controls over a chapter after publication.
--
-- Adds a reversible archive flag, a shared diff-reversal helper the three
-- reversal call sites (rollback, purge, in-place edit) all use so they cannot
-- drift, an archive/restore/orphan-turn-delete function set, and an in-place
-- prose editor that reconciles the extraction queue.
--
-- Every function here is security-definer with EXECUTE revoked from every role
-- but the service role, mirroring rollback_chapter / delete_chapter. Ownership
-- (or owner|gm for the prose edit) is checked in application code before the
-- call, exactly as rollback_chapter already documents.

-- ---------------------------------------------------------------------------
-- 1.1  Archive flag on chapters.
-- ---------------------------------------------------------------------------

alter table chapters
  add column archived_at timestamptz,
  add column archived_by uuid references auth.users(id) on delete set null;

-- The archive view lists only archived chapters for one story.
create index chapters_archived_idx on chapters (story_id)
  where archived_at is not null;

-- ---------------------------------------------------------------------------
-- 1.2  Shared diff-reversal helper.
--
-- Lifted verbatim from rollback_chapter's loop body: reverse every non-reversal
-- entity_history row this chapter produced, newest first; a field whose current
-- value no longer equals what this chapter set it to is left alone and reported
-- as a conflict; every reversal is a new append-only compensating row. Does NOT
-- set rolled_back_at — that is rollback_chapter's concern alone. `p_evidence`
-- is the text prefix for the compensating rows' evidence string so each caller
-- says why the reversal happened.
-- ---------------------------------------------------------------------------

create function _reverse_chapter_diffs(
  p_chapter_id uuid,
  p_user_id uuid,
  p_evidence text
)
returns table (
  entity_id uuid,
  field text,
  outcome text -- 'reversed' | 'conflict'
)
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  history_row entity_history;
  current_value jsonb;
  claimed_from jsonb;
  restore_to jsonb;
begin
  for history_row in
    select * from entity_history
    where chapter_id = p_chapter_id
      and is_reversal = false
    order by created_at desc
  loop
    -- diff column shape matches Diff in diff.ts: {entity_id, field, from, to, evidence}.
    claimed_from := history_row.diff -> 'to'; -- the value THIS diff produced
    restore_to := history_row.diff -> 'from'; -- the value to restore

    select data -> (history_row.diff ->> 'field')
    into current_value
    from entities
    where id = history_row.entity_id
    for update;

    if not found then
      entity_id := history_row.entity_id;
      field := history_row.diff ->> 'field';
      outcome := 'conflict';
      return next;
      continue;
    end if;

    -- A later change moved this field away from what this chapter set it to.
    -- Restoring the pre-chapter value would clobber that newer information.
    if current_value is distinct from claimed_from then
      entity_id := history_row.entity_id;
      field := history_row.diff ->> 'field';
      outcome := 'conflict';
      return next;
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
        'evidence', p_evidence || (history_row.diff ->> 'field')
      ),
      p_user_id,
      p_chapter_id,
      true
    );

    entity_id := history_row.entity_id;
    field := history_row.diff ->> 'field';
    outcome := 'reversed';
    return next;
  end loop;

  return;
end;
$$;

revoke execute on function _reverse_chapter_diffs(uuid, uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1.3  rollback_chapter and delete_chapter now call the shared helper.
--      Behaviour is unchanged except delete_chapter gains an "archived first"
--      guard so purge is only ever reachable from the archive view.
-- ---------------------------------------------------------------------------

create or replace function rollback_chapter(p_chapter_id uuid, p_user_id uuid)
returns table (
  entity_history_id uuid,
  entity_id uuid,
  field text,
  outcome text -- 'reversed' | 'conflict'
)
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  chapter_row chapters;
  r record;
begin
  select * into chapter_row from chapters where id = p_chapter_id for update;

  if not found then
    raise exception 'chapter % not found', p_chapter_id
      using errcode = 'no_data_found';
  end if;

  if chapter_row.rolled_back_at is not null then
    raise exception 'chapter % was already rolled back', p_chapter_id
      using errcode = 'check_violation';
  end if;

  for r in
    select * from _reverse_chapter_diffs(
      p_chapter_id, p_user_id, 'Reversal of chapter ' || p_chapter_id::text || ' field '
    )
  loop
    -- entity_history_id is no longer surfaced by the shared helper; the caller
    -- contract kept it nullable and only used it for display, so null is fine.
    entity_history_id := null;
    entity_id := r.entity_id;
    field := r.field;
    outcome := r.outcome;
    return next;
  end loop;

  update chapters set rolled_back_at = now() where id = p_chapter_id;

  return;
end;
$$;

revoke execute on function rollback_chapter(uuid, uuid) from public, anon, authenticated;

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
begin
  select * into chapter_row from chapters where id = p_chapter_id for update;

  if not found then
    raise exception 'chapter % not found', p_chapter_id
      using errcode = 'no_data_found';
  end if;

  -- Purge is a second step after archive — the archive view is the only entry
  -- point by construction.
  if chapter_row.archived_at is null then
    raise exception 'chapter % must be archived before it can be purged', p_chapter_id
      using errcode = 'check_violation';
  end if;

  v_story_id := chapter_row.story_id;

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

  -- 2. Delete the chapter. FK cascades remove extraction_queue, memory_queue,
  --    story_reports, chapter_images, chapter_videos, image_prompt_queue;
  --    entity_history.chapter_id is SET NULL so the ledger survives.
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

-- ---------------------------------------------------------------------------
-- 1.4  archive_chapter / restore_chapter — the reversible visibility flag.
-- ---------------------------------------------------------------------------

create function archive_chapter(p_chapter_id uuid, p_user_id uuid)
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
end;
$$;

revoke execute on function archive_chapter(uuid, uuid) from public, anon, authenticated;

create function restore_chapter(p_chapter_id uuid, p_user_id uuid)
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
end;
$$;

revoke execute on function restore_chapter(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1.5  delete_orphan_turn — drop a published turns row whose chapter is gone.
-- ---------------------------------------------------------------------------

create function delete_orphan_turn(p_turn_id uuid, p_user_id uuid)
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
    raise exception 'turn % not found', p_turn_id
      using errcode = 'no_data_found';
  end if;

  if turn_row.status <> 'published' then
    raise exception 'turn % is %, only a published turn row can be deleted here', p_turn_id, turn_row.status
      using errcode = 'check_violation';
  end if;

  if exists (
    select 1 from chapters
    where story_id = turn_row.story_id
      and turn_number = turn_row.turn_number
  ) then
    raise exception 'turn % still has a chapter at turn_number %', p_turn_id, turn_row.turn_number
      using errcode = 'check_violation';
  end if;

  delete from turns where id = p_turn_id;

  -- Keep the story header honest: current_turn otherwise only moves forward.
  update stories s
  set current_turn = coalesce((
    select max(turn_number) from (
      select turn_number from turns where story_id = turn_row.story_id
      union all
      select turn_number from chapters where story_id = turn_row.story_id
    ) known
  ), 0)
  where s.id = turn_row.story_id;
end;
$$;

revoke execute on function delete_orphan_turn(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1.6  edit_chapter_prose — swap prose in place, reconcile extracted state.
--
-- In one transaction: reject an archived chapter; no-op on byte-identical
-- prose; otherwise reverse this chapter's still-clean diffs (via the shared
-- helper — the chapter stays live, only its stale extraction is being undone,
-- so rolled_back_at is NOT set), overwrite prose, clear extracted_diffs, mark
-- extraction pending, and re-arm the extraction_queue row. The edited prose is
-- committed and readable immediately; re-extraction runs after via the queue
-- worker and can never block or reverse the save.
-- ---------------------------------------------------------------------------

create function edit_chapter_prose(
  p_chapter_id uuid,
  p_user_id uuid,
  p_new_prose text
)
returns table (
  reversed_count int,
  conflict_count int,
  changed boolean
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
begin
  select * into chapter_row from chapters where id = p_chapter_id for update;

  if not found then
    raise exception 'chapter % not found', p_chapter_id
      using errcode = 'no_data_found';
  end if;

  if chapter_row.archived_at is not null then
    raise exception 'chapter % is archived — restore it before editing', p_chapter_id
      using errcode = 'check_violation';
  end if;

  if chapter_row.prose = p_new_prose then
    reversed_count := 0;
    conflict_count := 0;
    changed := false;
    return next;
    return;
  end if;

  for r in
    select * from _reverse_chapter_diffs(
      p_chapter_id, p_user_id, 'Reversal on prose edit of chapter ' || p_chapter_id::text || ' field '
    )
  loop
    if r.outcome = 'reversed' then
      v_reversed := v_reversed + 1;
    else
      v_conflicts := v_conflicts + 1;
    end if;
  end loop;

  update chapters
  set prose = p_new_prose,
      extraction_status = 'pending',
      extracted_diffs = null
  where id = p_chapter_id;

  insert into extraction_queue (chapter_id, story_id)
  values (p_chapter_id, chapter_row.story_id)
  on conflict (chapter_id) do update
  set status = 'queued',
      attempt_count = 0,
      claimed_at = null,
      last_error = null,
      updated_at = now();

  reversed_count := v_reversed;
  conflict_count := v_conflicts;
  changed := true;
  return next;
end;
$$;

revoke execute on function edit_chapter_prose(uuid, uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 9.3  search_story excludes archived chapters.
--
-- Unchanged from 20260823000003 except for `and chapters.archived_at is null`
-- on the chapter branch — an archived chapter is out of the reading flow
-- everywhere, and search is one of those places.
-- ---------------------------------------------------------------------------

create or replace function search_story(p_story_id uuid, p_query text)
returns setof story_search_result
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  q tsquery := websearch_to_tsquery('english', p_query);
begin
  if not is_story_member(p_story_id) then
    raise exception 'not a member of story %', p_story_id;
  end if;

  return query
    select
      'chapter'::text as kind,
      chapters.id,
      ('Chapter ' || chapters.turn_number)::text as title,
      ts_headline('english', coalesce(chapters.summary, chapters.prose), q,
        'MaxFragments=1, MaxWords=35, MinWords=15') as snippet,
      ts_rank(chapters.search_vector, q) as rank
    from chapters
    where chapters.story_id = p_story_id
      and chapters.archived_at is null
      and chapters.search_vector @@ q
    union all
    select
      'entity'::text as kind,
      entities.id,
      entities.name as title,
      ts_headline('english', coalesce(entities.data #>> '{}', ''), q,
        'MaxFragments=1, MaxWords=35, MinWords=15') as snippet,
      ts_rank(entities.search_vector, q) as rank
    from entities
    where entities.story_id = p_story_id
      and entities.search_vector @@ q
    order by rank desc;
end;
$$;

revoke execute on function search_story(uuid, text) from public, anon;
grant execute on function search_story(uuid, text) to authenticated;
