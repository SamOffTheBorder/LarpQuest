-- The lifecycle redefinition lost the earlier hidden filter; no prior version excluded rolled-back chapters.
-- Preserve all three visibility filters for direct RPC callers.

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

revoke execute on function search_story(uuid, text) from public, anon;
grant execute on function search_story(uuid, text) to authenticated;
