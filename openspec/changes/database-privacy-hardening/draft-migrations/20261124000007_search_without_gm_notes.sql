-- DRAFT (database-privacy-hardening, slice 7). Not applied. Needs slice 1
-- (can_read_story). Needs Postgres 17 (ALTER COLUMN ... SET EXPRESSION); the
-- local stack is 17. Check the hosted project's major version before promotion.
--
-- 20260823000003:14-19 indexes the full chapters.prose, GM-note paragraphs
-- included, and search_story (last redefined in 20261122000001) builds the
-- snippet from coalesce(summary, prose). search.ts drops GM-note snippets in
-- the app, but a player can still learn that a term occurs in a GM note
-- because the chapter matches at all (existence oracle). This slice removes
-- GM-note paragraphs from the vector and the snippet in the database.
--
-- SIBLING COORDINATION: player-privacy-and-profiles also redefines
-- search_story (entities branch, "Private material is never indexed"). Whichever
-- change lands second must start from the other's create or replace.

-- ---------------------------------------------------------------------------
-- strip_gm_note_paragraphs: SQL mirror of stripGmNotes
-- (apps/web/src/lib/markdown/gm-notes.ts:33-83).
--   * \r\n becomes \n; split on two or more newlines;
--   * each paragraph is trimmed; empty paragraphs are dropped;
--   * a paragraph whose trimmed text matches ^\*\*\s*GM note[^\n*]*:\s*\*\*
--     (case-insensitive) is dropped;
--   * the rest are joined with a blank line.
-- Immutable, so it can drive a stored generated column. No table access.
-- Parity caveat: JS trim() and \s also cover some Unicode spaces (NBSP, BOM)
-- that Postgres [[:space:]] may not, depending on the database locale. The
-- Builder's parity test (tasks.md 7.4) includes such fixtures and records the
-- result; a mismatch there only affects whitespace at a paragraph's edge.
-- Changing this body later does NOT recompute stored vectors: the migration
-- that changes it must also re-run the SET EXPRESSION below.
-- ---------------------------------------------------------------------------
create or replace function public.strip_gm_note_paragraphs(p_prose text)
returns text
language sql
immutable
parallel safe
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(string_agg(t.para, E'\n\n' order by t.ord), '')
  from (
    select regexp_replace(s.part, '^\s+|\s+$', '', 'g') as para, s.ord
    from regexp_split_to_table(
           replace(coalesce(p_prose, ''), E'\r\n', E'\n'),
           E'\n{2,}'
         ) with ordinality as s(part, ord)
  ) t
  where t.para <> ''
    and t.para !~* '^\*\*\s*GM note[^\n*]*:\s*\*\*';
$$;

revoke all on function public.strip_gm_note_paragraphs(text) from public, anon, authenticated;
grant execute on function public.strip_gm_note_paragraphs(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Re-derive the stored vector without GM-note paragraphs. Rewrites the table
-- and rebuilds chapters_search_idx. Re-runnable. Takes an ACCESS EXCLUSIVE lock
-- on chapters for the rewrite; apply in a quiet window on the hosted project.
-- ---------------------------------------------------------------------------
alter table public.chapters
  alter column search_vector set expression as (
    setweight(to_tsvector('english', coalesce(summary, '')), 'A')
    || setweight(to_tsvector('english', public.strip_gm_note_paragraphs(prose)), 'B')
  );

-- ---------------------------------------------------------------------------
-- search_story: same signature, return type and grant as 20261122000001.
-- Changes: membership through the granted can_read_story (the revoked
-- is_story_member still works inside a security definer body, but this keeps
-- one helper family); chapter snippet built from stripped prose. Visibility
-- filters (archived, hidden, rolled back) are kept unchanged.
-- ---------------------------------------------------------------------------
create or replace function public.search_story(p_story_id uuid, p_query text)
returns setof story_search_result
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  q tsquery := websearch_to_tsquery('english', p_query);
begin
  if not public.can_read_story(p_story_id) then
    raise exception 'not a member of story %', p_story_id;
  end if;

  return query
    select
      'chapter'::text as kind,
      chapters.id,
      ('Chapter ' || chapters.turn_number)::text as title,
      ts_headline('english',
        coalesce(chapters.summary, public.strip_gm_note_paragraphs(chapters.prose)), q,
        'MaxFragments=1, MaxWords=35, MinWords=15') as snippet,
      ts_rank(chapters.search_vector, q) as rank
    from chapters
    where chapters.story_id = p_story_id
      and chapters.archived_at is null
      and chapters.hidden_at is null
      and chapters.rolled_back_at is null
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

revoke execute on function public.search_story(uuid, text) from public, anon;
grant execute on function public.search_story(uuid, text) to authenticated;
