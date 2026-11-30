-- DRAFT test (database-privacy-hardening, slice 4, task 4.2). Copy into
-- supabase/tests/ with the slice. Fails before 20261124000004 (usage_log_select
-- calls the revoked is_story_member, so every read raises 42501) and passes
-- after. Real role switches; synthetic rows only; rolled back.
begin;
do $$
declare
  story_owner uuid := gen_random_uuid();
  gm uuid := gen_random_uuid();
  player uuid := gen_random_uuid();
  other_player uuid := gen_random_uuid();
  other_owner uuid := gen_random_uuid();
  outsider uuid := gen_random_uuid();
  story uuid := gen_random_uuid();
  other_story uuid := gen_random_uuid();
  r_player_story uuid := gen_random_uuid();
  r_player_none uuid := gen_random_uuid();
  r_player_elsewhere uuid := gen_random_uuid();
  r_other_story uuid := gen_random_uuid();
  ids uuid[];
  actor uuid;
  n integer;
begin
  foreach actor in array array[story_owner, gm, player, other_player, other_owner, outsider] loop
    insert into auth.users (id, email, encrypted_password, email_confirmed_at, aud, role)
    values (actor, actor::text || '@private-test.invalid', '', now(), 'authenticated', 'authenticated');
  end loop;
  insert into stories (id, owner_id, title, content_rating) values
    (story, story_owner, 'Usage fixture', 'teen'),
    (other_story, other_owner, 'Usage fixture elsewhere', 'teen');
  insert into story_members (story_id, user_id, role) values
    (story, story_owner, 'owner'), (story, gm, 'gm'),
    (story, player, 'player'), (story, other_player, 'player'),
    (other_story, other_owner, 'owner');

  -- The player's row in the story, their row with no story, their row in a
  -- story they are not a member of (for example one they left), and another
  -- player's row in the story.
  insert into usage_log (id, story_id, user_id, role, model) values
    (r_player_story, story, player, 'narrator', 'fixture-model'),
    (r_player_none, null, player, 'narrator', 'fixture-model'),
    (r_player_elsewhere, other_story, player, 'narrator', 'fixture-model'),
    (r_other_story, story, other_player, 'narrator', 'fixture-model');
  ids := array[r_player_story, r_player_none, r_player_elsewhere, r_other_story];

  select count(id) into n from usage_log where id = any (ids);
  if n <> 4 then raise exception 'fixture rows not inserted, found %', n; end if;

  -- The player sees exactly their own three rows.
  perform set_config('request.jwt.claim.sub', player::text, true);
  set local role authenticated;
  select count(id) into n from usage_log where id = any (ids);
  if n <> 3 then raise exception 'player should see 3 own rows, saw %', n; end if;
  select count(id) into n from usage_log where id = r_player_none;
  if n <> 1 then raise exception 'player cannot see own row with no story'; end if;
  select count(id) into n from usage_log where id = r_player_elsewhere;
  if n <> 1 then raise exception 'player cannot see own row from another story'; end if;
  select count(id) into n from usage_log where id = r_other_story;
  if n <> 0 then raise exception 'player sees another player''s row'; end if;
  reset role;

  -- GM and owner see the story's two rows, not the player's other rows.
  foreach actor in array array[gm, story_owner] loop
    perform set_config('request.jwt.claim.sub', actor::text, true);
    set local role authenticated;
    select count(id) into n from usage_log where id = any (ids);
    if n <> 2 then raise exception 'owner/gm should see the story''s 2 rows, saw %', n; end if;
    select count(id) into n from usage_log where id in (r_player_none, r_player_elsewhere);
    if n <> 0 then raise exception 'owner/gm sees the player''s rows outside the story'; end if;
    reset role;
  end loop;

  -- The other story's owner sees only the row in their story.
  perform set_config('request.jwt.claim.sub', other_owner::text, true);
  set local role authenticated;
  select count(id) into n from usage_log where id = any (ids);
  if n <> 1 then raise exception 'other story owner should see 1 row, saw %', n; end if;
  reset role;

  -- A non-member with no rows of their own sees nothing.
  perform set_config('request.jwt.claim.sub', outsider::text, true);
  set local role authenticated;
  select count(id) into n from usage_log where id = any (ids);
  if n <> 0 then raise exception 'non-member sees % usage rows', n; end if;
  reset role;

  -- Browser writes are refused.
  perform set_config('request.jwt.claim.sub', player::text, true);
  set local role authenticated;
  begin
    insert into usage_log (story_id, user_id, role, model)
    values (story, player, 'narrator', 'fixture-model');
    raise exception 'player usage_log insert should fail';
  exception when insufficient_privilege then
    null;
  end;
  reset role;

  raise notice 'usage_log_own_rows: pass';
end
$$;
rollback;
