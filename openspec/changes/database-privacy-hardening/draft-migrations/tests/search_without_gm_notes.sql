-- DRAFT test (database-privacy-hardening, slice 7, task 7.3). Copy into
-- supabase/tests/ with the slice. Fails before 20261124000007 (the stored
-- search_vector indexes GM-note paragraphs, so a GM-note-only term matches a
-- chapter, and strip_gm_note_paragraphs does not exist) and passes after.
-- Needs slice 1 (can_read_story). Real role switches; synthetic prose only;
-- rolled back.
begin;
do $$
declare
  story_owner uuid := gen_random_uuid();
  gm uuid := gen_random_uuid();
  player uuid := gen_random_uuid();
  outsider uuid := gen_random_uuid();
  story uuid := gen_random_uuid();
  ch1 uuid := gen_random_uuid();
  ch_hidden uuid := gen_random_uuid();
  actor uuid;
  n integer;
  r record;
begin
  foreach actor in array array[story_owner, gm, player, outsider] loop
    insert into auth.users (id, email, encrypted_password, email_confirmed_at, aud, role)
    values (actor, actor::text || '@private-test.invalid', '', now(), 'authenticated', 'authenticated');
  end loop;
  insert into stories (id, owner_id, title, content_rating)
  values (story, story_owner, 'Search fixture', 'teen');
  insert into story_members (story_id, user_id, role) values
    (story, story_owner, 'owner'), (story, gm, 'gm'), (story, player, 'player');

  -- Visible chapter: one ordinary paragraph and one GM-note paragraph whose
  -- only distinctive term is "marigold". Hidden chapter: also says "lantern".
  insert into chapters (id, story_id, turn_number, turn_mode, prose, hidden_at) values
    (ch1, story, 1, 'fixture',
     E'A lantern swung above the fixture pier while the tide came in.\n\n'
     || E'**GM note:** The marigold token decides the next scene.',
     null),
    (ch_hidden, story, 2, 'fixture',
     E'A second lantern burned in the fixture tower.', now());

  -- Pure helper checks (as postgres).
  if public.strip_gm_note_paragraphs(E'Alpha.\r\n\r\n**GM note:** hidden.\r\n\r\nBeta.')
     is distinct from E'Alpha.\n\nBeta.' then
    raise exception 'strip_gm_note_paragraphs mishandles CRLF input';
  end if;
  if public.strip_gm_note_paragraphs(E'**gm Note (pacing):** hidden.\n\nKept.')
     is distinct from 'Kept.' then
    raise exception 'strip_gm_note_paragraphs is case-sensitive or misses a qualified lead-in';
  end if;
  if public.strip_gm_note_paragraphs('The GM note was lost.')
     is distinct from 'The GM note was lost.' then
    raise exception 'strip_gm_note_paragraphs dropped a paragraph that only mentions a GM note';
  end if;
  if public.strip_gm_note_paragraphs(null) is distinct from '' then
    raise exception 'strip_gm_note_paragraphs(null) should be empty text';
  end if;

  -- Stored vector (as postgres): GM-note term absent, ordinary term present.
  select count(id) into n from chapters
   where id = ch1 and search_vector @@ to_tsquery('english', 'marigold');
  if n <> 0 then raise exception 'stored search_vector still indexes the GM-note paragraph'; end if;
  select count(id) into n from chapters
   where id = ch1 and search_vector @@ to_tsquery('english', 'lantern');
  if n <> 1 then raise exception 'stored search_vector lost the ordinary paragraph'; end if;

  -- Player: the GM-note term finds nothing (no existence oracle); the
  -- ordinary term finds only the visible chapter, with a clean snippet.
  perform set_config('request.jwt.claim.sub', player::text, true);
  set local role authenticated;
  select count(*) into n from public.search_story(story, 'marigold');
  if n <> 0 then raise exception 'player search for a GM-note-only term returned % rows', n; end if;
  select count(*) into n from public.search_story(story, 'lantern');
  if n <> 1 then raise exception 'player search for lantern should return 1 row, returned %', n; end if;
  select * into r from public.search_story(story, 'lantern') limit 1;
  if r.kind <> 'chapter' or r.id <> ch1 then
    raise exception 'player search returned the wrong result';
  end if;
  if r.snippet ~* 'GM note' or r.snippet ~* 'marigold' then
    raise exception 'player search snippet carries GM-note text';
  end if;
  reset role;

  -- GM: same visible result (search is a member surface; the GM reads notes
  -- through the manager store, not search).
  perform set_config('request.jwt.claim.sub', gm::text, true);
  set local role authenticated;
  select count(*) into n from public.search_story(story, 'lantern');
  if n <> 1 then raise exception 'gm search for lantern should return 1 row, returned %', n; end if;
  reset role;

  -- Non-member: refused. search_story raises a plain exception (P0001), so the
  -- "should fail" marker uses a different code to avoid being swallowed.
  perform set_config('request.jwt.claim.sub', outsider::text, true);
  set local role authenticated;
  begin
    perform 1 from public.search_story(story, 'lantern');
    raise exception using errcode = 'P0002', message = 'non-member search should fail';
  exception when raise_exception then
    null;
  end;
  reset role;

  raise notice 'search_without_gm_notes: pass';
end
$$;
rollback;
