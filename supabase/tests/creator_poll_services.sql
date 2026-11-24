-- Manager only, after migration 20261123000018. Everything here rolls back.
-- Run: (echo "begin;"; cat <migration>; cat <this file>; echo "rollback;") | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres -q
-- Or, once the migration is applied, run this file alone.
\set ON_ERROR_STOP on
begin;

create function pg_temp.ks(j jsonb) returns text language sql as $f$ select coalesce(string_agg(k,',' order by k),'') from jsonb_object_keys(j) k $f$;

do $$
declare
  owner_id uuid:=gen_random_uuid(); creator uuid:=gen_random_uuid(); creator2 uuid:=gen_random_uuid();
  outsider uuid:=gen_random_uuid();
  story uuid:=gen_random_uuid(); foreign_story uuid:=gen_random_uuid();
  entity uuid:=gen_random_uuid(); entity2 uuid:=gen_random_uuid(); foreign_entity uuid:=gen_random_uuid();
  t1 turns; t2 turns; t3 turns; t4 turns; ft turns;
  r jsonb; r2 jsonb; pid uuid; pid2 uuid; p creator_polls; fn regprocedure; n integer; n2 integer; s text;
  d1 text:=encode(sha256('d1'::bytea),'hex'); d2 text:=encode(sha256('d2'::bytea),'hex');
  d3 text:=encode(sha256('d3'::bytea),'hex'); d4 text:=encode(sha256('d4'::bytea),'hex');
  tok_viewer text:=encode(sha256('viewer-token-1'::bytea),'hex'); tok_overlay text:=encode(sha256('overlay-token-1'::bytea),'hex');
  tok_viewer2 text:=encode(sha256('viewer-token-2'::bytea),'hex'); tok_overlay2 text:=encode(sha256('overlay-token-2'::bytea),'hex');
  opts jsonb:='[{"id":"a","text":"Act"},{"id":"b","text":"Wait"}]';
  polls_before bigint; votes_before bigint; links_before bigint; polls_mid bigint; votes_mid bigint;
begin
  set constraints all immediate;
  insert into auth.users(id,email) select u,u::text||'@creator.invalid' from unnest(array[owner_id,creator,creator2,outsider]) u;
  insert into profiles(id,username,creator_enabled) values(creator,'creator_'||left(creator::text,8),true),
    (creator2,'creator_'||left(creator2::text,8),true);
  insert into stories(id,owner_id,title,content_rating) values(story,owner_id,'Creator','teen'),(foreign_story,outsider,'Other','teen');
  insert into story_members(story_id,user_id,role) values(story,owner_id,'owner'),(story,creator,'player'),(story,creator2,'player'),
    (foreign_story,outsider,'owner');
  insert into entities(id,story_id,type,name,data,controlled_by) values(entity,story,'character','Actor','{}',creator),
    (entity2,story,'character','Actor2','{}',creator2),(foreign_entity,foreign_story,'character','Other','{}',outsider);
  insert into turns(story_id,turn_number) values(story,1) returning * into t1;
  insert into turns(story_id,turn_number) values(foreign_story,1) returning * into ft;
  set local role service_role;

  -- Grants and search_path: every new function is definer, service-only, fixed path.
  foreach fn in array array[
    'creator_is_active(uuid,uuid,boolean)'::regprocedure,'creator_poll_tally(creator_polls)'::regprocedure,
    'creator_poll_winner(jsonb)'::regprocedure,'creator_poll_json(creator_polls,boolean)'::regprocedure,
    'creator_settle_poll(uuid)'::regprocedure,'creator_poll_lock(uuid,uuid,uuid)'::regprocedure,
    'creator_poll_state_outcome(creator_polls)'::regprocedure,'creator_poll_needs_change(creator_polls)'::regprocedure,
    'rotate_creator_link_token(uuid,uuid,text,text)'::regprocedure,'revoke_creator_link_token(uuid,uuid,text,uuid)'::regprocedure,
    'resolve_creator_link_token(text)'::regprocedure,'create_creator_poll_draft(uuid,uuid,uuid,uuid,text,jsonb)'::regprocedure,
    'open_creator_poll(uuid,uuid,uuid,integer,boolean)'::regprocedure,'cast_creator_poll_vote(uuid,uuid,uuid,text,text,boolean)'::regprocedure,
    'close_creator_poll(uuid,uuid,uuid)'::regprocedure,'cancel_creator_poll(uuid,uuid,uuid)'::regprocedure,
    'read_creator_poll_for_creator(uuid,uuid,uuid)'::regprocedure,'read_creator_poll_snapshot(uuid,uuid,uuid)'::regprocedure,
    'confirm_creator_poll(uuid,uuid,uuid,text)'::regprocedure] loop
    if not exists(select 1 from pg_proc where oid=fn and proconfig @> array['search_path=public, pg_temp']) then raise exception 'search_path: %',fn; end if;
    if has_function_privilege('anon',fn,'EXECUTE') or has_function_privilege('authenticated',fn,'EXECUTE') then raise exception 'client execute: %',fn; end if;
    if not has_function_privilege('service_role',fn,'EXECUTE') then raise exception 'service_role cannot execute: %',fn; end if;
    if fn <> 'creator_poll_winner(jsonb)'::regprocedure and not exists(select 1 from pg_proc where oid=fn and prosecdef) then raise exception 'not definer: %',fn; end if;
  end loop;

  -- No old overload remains: exactly one function per name.
  foreach s in array array['open_creator_poll','cast_creator_poll_vote','close_creator_poll','cancel_creator_poll',
      'read_creator_poll_for_creator','read_creator_poll_snapshot','revoke_creator_link_token','resolve_creator_link_token',
      'creator_poll_lock','creator_poll_needs_change'] loop
    if (select count(*) from pg_proc where proname=s and pronamespace='public'::regnamespace)<>1 then raise exception 'overload of %',s; end if;
  end loop;

  select count(*) into polls_before from creator_polls;
  select count(*) into votes_before from creator_poll_votes;
  select count(*) into links_before from creator_viewer_links;

  -- Tokens: rotate stores only hashes; kinds are independent; stale hash is not current.
  r:=rotate_creator_link_token(story,creator,'viewer',tok_viewer);
  if r->>'outcome'<>'success' then raise exception 'rotate viewer: %',r; end if;
  r:=resolve_creator_link_token(tok_viewer);
  if r->>'kind'<>'viewer' or (r->>'current')::boolean is not true or (r->>'creator_id')::uuid<>creator then raise exception 'resolve viewer: %',r; end if;
  r:=rotate_creator_link_token(story,creator,'overlay',tok_overlay);
  if r->>'outcome'<>'success' then raise exception 'rotate overlay: %',r; end if;
  r:=resolve_creator_link_token(tok_overlay);
  if r->>'kind'<>'overlay' or (r->>'current')::boolean is not true then raise exception 'resolve overlay: %',r; end if;
  if (resolve_creator_link_token(tok_viewer)->>'current')::boolean is not true then raise exception 'overlay rotate touched viewer'; end if;
  if rotate_creator_link_token(story,creator,'other',tok_viewer)->>'outcome'<>'invalid_kind' then raise exception 'kind not validated'; end if;
  if rotate_creator_link_token(story,creator,'viewer','not-a-hash')->>'outcome'<>'invalid_hash' then raise exception 'hash not validated'; end if;
  if rotate_creator_link_token(story,outsider,'viewer',tok_viewer2)->>'outcome'<>'refused_actor' then raise exception 'non-member rotated'; end if;
  if rotate_creator_link_token(foreign_story,creator,'viewer',tok_viewer2)->>'outcome'<>'refused_actor' then raise exception 'cross-story rotate'; end if;
  if exists(select 1 from creator_viewer_links where story_id=story and creator_id=creator
      and (viewer_token_hash='viewer-token-1' or overlay_token_hash='overlay-token-1')) then raise exception 'raw token stored'; end if;
  if (select viewer_token_hash from creator_viewer_links where story_id=story and creator_id=creator)<>tok_viewer then raise exception 'viewer hash not stored'; end if;

  -- Polls and votes must not move when links rotate (checked further down against these counts).
  r:=create_creator_poll_draft(story,creator,t1.id,entity,'  Choose  ',opts);
  if r->>'outcome'<>'success' then raise exception 'draft: %',r; end if;
  pid:=(r->'poll'->>'id')::uuid;
  if (select title from creator_polls where id=pid)<>'Choose' then raise exception 'title not trimmed'; end if;
  -- A draft is never public.
  if read_creator_poll_snapshot(story,creator,pid)->'poll' is distinct from 'null'::jsonb then raise exception 'draft leaked: %',read_creator_poll_snapshot(story,creator,pid); end if;
  if read_creator_poll_snapshot(story,creator)->'poll' is distinct from 'null'::jsonb then raise exception 'draft leaked (latest)'; end if;

  -- Rejections: shapes, ownership, scope.
  if create_creator_poll_draft(story,creator,t1.id,entity,'x','[{"id":"a","text":"Only"}]')->>'outcome'<>'invalid_poll' then raise exception 'one option accepted'; end if;
  if create_creator_poll_draft(story,creator,t1.id,entity,'x','[{"id":"a","text":"A"},{"id":"b","text":"A"}]')->>'outcome'<>'invalid_poll' then raise exception 'duplicate text accepted'; end if;
  if create_creator_poll_draft(story,creator,t1.id,entity,'x','[{"id":"a","text":"A"},{"id":"a","text":"B"}]')->>'outcome'<>'invalid_poll' then raise exception 'duplicate id accepted'; end if;
  if create_creator_poll_draft(story,creator,t1.id,entity,'x',
      '[{"id":"a","text":"A"},{"id":"b","text":"B"},{"id":"c","text":"C"},{"id":"d","text":"D"},{"id":"e","text":"E"},{"id":"f","text":"F"}]')->>'outcome'<>'invalid_poll' then raise exception 'six options accepted'; end if;
  if create_creator_poll_draft(story,creator,t1.id,entity,'x',jsonb_build_array(jsonb_build_object('id','a','text',repeat('z',201)),jsonb_build_object('id','b','text','B')))->>'outcome'<>'invalid_poll' then raise exception 'long option accepted'; end if;
  if create_creator_poll_draft(story,creator,t1.id,entity,repeat('t',201),opts)->>'outcome'<>'invalid_poll' then raise exception 'long title accepted'; end if;
  if create_creator_poll_draft(story,creator,t1.id,entity,'   ',opts)->>'outcome'<>'invalid_poll' then raise exception 'blank title accepted'; end if;
  if create_creator_poll_draft(story,creator,t1.id,entity2,'x',opts)->>'outcome'<>'refused_actor' then raise exception 'foreign entity accepted'; end if;
  if create_creator_poll_draft(story,creator,ft.id,entity,'x',opts)->>'outcome'<>'refused_poll' then raise exception 'cross-story turn accepted'; end if;
  if create_creator_poll_draft(foreign_story,creator,ft.id,foreign_entity,'x',opts)->>'outcome'<>'refused_actor' then raise exception 'cross-story creator accepted'; end if;
  foreach n in array array[14,1801,0,-5] loop
    if open_creator_poll(pid,story,creator,n,false)->>'outcome'<>'invalid_duration' then raise exception 'duration % accepted',n; end if;
  end loop;
  if open_creator_poll(pid,story,creator,null,false)->>'outcome'<>'invalid_duration' then raise exception 'null duration accepted'; end if;
  if open_creator_poll(pid,story,creator2,60,false)->>'outcome'<>'refused_poll' then raise exception 'other creator opened'; end if;
  if (select status from creator_polls where id=pid)<>'draft' then raise exception 'refusals changed draft'; end if;

  -- Open freezes content and sign-in mode from database time.
  r:=open_creator_poll(pid,story,creator,60,true);
  if r->>'outcome'<>'success' or r->'poll'->>'status'<>'open' then raise exception 'open: %',r; end if;
  select * into p from creator_polls where id=pid;
  if p.require_sign_in is not true or p.opened_at is null or p.closes_at<=p.opened_at
     or p.closes_at-p.opened_at<>interval '60 seconds' then raise exception 'open did not freeze mode/deadline'; end if;
  update story_members set creator_settings='{"plugins":{"x":{"requireSignIn":false,"defaultDurationSeconds":900}}}'
    where story_id=story and user_id=creator;
  if (select require_sign_in from creator_polls where id=pid) is not true or (select options from creator_polls where id=pid)<>opts then raise exception 'settings change altered poll'; end if;
  -- A second open poll on the same turn and entity is refused.
  r2:=create_creator_poll_draft(story,creator,t1.id,entity,'Second',opts);
  pid2:=(r2->'poll'->>'id')::uuid;
  if open_creator_poll(pid2,story,creator,60,false)->>'outcome'<>'conflict' then raise exception 'second open poll accepted'; end if;
  if cancel_creator_poll(pid2,story,creator)->>'outcome'<>'success' then raise exception 'cancel draft'; end if;
  if (select status from creator_polls where id=pid2)<>'cancelled' then raise exception 'draft not cancelled'; end if;
  if open_creator_poll(pid,story,creator,60,false)->>'outcome'<>'refused_state' then raise exception 'reopen accepted'; end if;

  -- Votes: first per digest counts; same choice repeat; different choice conflict; scope and option checks.
  if cast_creator_poll_vote(pid,story,creator,d1,'a',true)->>'outcome'<>'success' then raise exception 'first vote'; end if;
  if cast_creator_poll_vote(pid,story,creator,d1,'a',true)->>'outcome'<>'repeat' then raise exception 'same choice not idempotent'; end if;
  if cast_creator_poll_vote(pid,story,creator,d1,'b',true)->>'outcome'<>'conflict' then raise exception 'changed choice not conflict'; end if;
  if cast_creator_poll_vote(pid,story,creator,d2,'zzz',true)->>'outcome'<>'invalid_option' then raise exception 'unknown option accepted'; end if;
  if cast_creator_poll_vote(pid,story,creator,'nothex','a',true)->>'outcome'<>'invalid_digest' then raise exception 'bad digest accepted'; end if;
  if cast_creator_poll_vote(pid,foreign_story,creator,d2,'a',true)->>'outcome'<>'refused_poll' then raise exception 'cross-story vote'; end if;
  if cast_creator_poll_vote(pid,story,creator2,d2,'a',true)->>'outcome'<>'refused_poll' then raise exception 'wrong creator vote'; end if;
  if cast_creator_poll_vote(gen_random_uuid(),story,creator,d2,'a',true)->>'outcome'<>'refused_poll' then raise exception 'unknown poll vote'; end if;
  if (select count(*) from creator_poll_votes where poll_id=pid)<>1 then raise exception 'vote count'; end if;
  r:=cast_creator_poll_vote(pid,story,creator,d2,'b',true);
  if r->>'outcome'<>'success' then raise exception 'second voter'; end if;
  if jsonb_path_query_array(r->'poll'->'tallies','$[*].count')<>'[1,1]'::jsonb then raise exception 'tallies %',r->'poll'->'tallies'; end if;
  -- Public snapshot of an open poll holds no ids beyond the options and no creator fields.
  r:=read_creator_poll_snapshot(story,creator,pid)->'poll';
  if r ? 'creator_id' or r ? 'turn_id' or r ? 'entity_id' or r ? 'winning_option' or r ? 'submission_id' or r ? 'story_id' then raise exception 'snapshot leaks creator fields: %',r; end if;
  -- No voter digest ever appears in a function result.
  if r::text like '%'||d1||'%' then raise exception 'digest in snapshot'; end if;

  -- Rotation changes no poll or vote.
  select count(*) into polls_mid from creator_polls; select count(*) into votes_mid from creator_poll_votes;
  perform rotate_creator_link_token(story,creator,'viewer',tok_viewer2);
  perform rotate_creator_link_token(story,creator,'overlay',tok_overlay2);
  if (select count(*) from creator_polls)<>polls_mid or (select count(*) from creator_poll_votes)<>votes_mid then raise exception 'rotation changed polls/votes'; end if;
  if (select status from creator_polls where id=pid)<>'open' then raise exception 'rotation changed status'; end if;
  if (resolve_creator_link_token(tok_viewer)->>'current')::boolean is not false then raise exception 'stale viewer hash current'; end if;
  if resolve_creator_link_token(tok_viewer)->>'outcome'<>'unknown' then raise exception 'stale hash not unknown'; end if;
  if (resolve_creator_link_token(tok_overlay)->>'current')::boolean is not false then raise exception 'stale overlay hash current'; end if;
  if (resolve_creator_link_token(tok_viewer2)->>'current')::boolean is not true then raise exception 'new viewer hash not current'; end if;
  if (resolve_creator_link_token('zz')->>'current')::boolean is not false then raise exception 'garbage hash current'; end if;
  -- Revoke each kind independently.
  if revoke_creator_link_token(story,creator,'viewer',creator)->>'outcome'<>'success' then raise exception 'revoke viewer'; end if;
  if (resolve_creator_link_token(tok_viewer2)->>'current')::boolean is not false then raise exception 'revoked viewer current'; end if;
  if (resolve_creator_link_token(tok_overlay2)->>'current')::boolean is not true then raise exception 'viewer revoke touched overlay'; end if;
  if revoke_creator_link_token(story,creator,'viewer',creator)->>'outcome'<>'repeat' then raise exception 'revoke not idempotent'; end if;
  if revoke_creator_link_token(story,creator,'overlay',creator)->>'outcome'<>'success' then raise exception 'revoke overlay'; end if;
  if (resolve_creator_link_token(tok_overlay2)->>'current')::boolean is not false then raise exception 'revoked overlay current'; end if;
  if revoke_creator_link_token(story,creator2,'viewer',creator2)->>'outcome'<>'not_found' then raise exception 'revoke unknown'; end if;
  -- Rotating after revoke makes the kind current again, again independently.
  perform rotate_creator_link_token(story,creator,'viewer',encode(sha256('viewer-token-3'::bytea),'hex'));
  if (resolve_creator_link_token(encode(sha256('viewer-token-3'::bytea),'hex'))->>'current')::boolean is not true then raise exception 'rotate after revoke'; end if;
  if (resolve_creator_link_token(tok_overlay2)->>'current')::boolean is not false then raise exception 'viewer rotate revived overlay'; end if;
  -- A first rotation of one kind leaves the other kind unusable.
  perform rotate_creator_link_token(story,creator2,'overlay',tok_overlay);
  if (select viewer_token_hash from creator_viewer_links where story_id=story and creator_id=creator2) !~ '^[0-9a-f]{64}$'
    or (select revoked_at from creator_viewer_links where story_id=story and creator_id=creator2) is null then raise exception 'filler viewer hash not revoked'; end if;

  -- Past deadline: a vote is refused and the next read closes with the same totals.
  reset role;
  alter table creator_polls disable trigger user;
  alter table creator_poll_votes disable trigger user;
  update creator_poll_votes set created_at=now()-interval '1 hour' where poll_id=pid;
  update creator_polls set opened_at=now()-interval '2 hours', closes_at=now()-interval '1 minute' where id=pid;
  alter table creator_polls enable trigger user;
  alter table creator_poll_votes enable trigger user;
  set local role service_role;
  r:=cast_creator_poll_vote(pid,story,creator,d3,'a',true);
  if r->>'outcome'<>'closed' then raise exception 'late vote not refused: %',r; end if;
  if (select count(*) from creator_poll_votes where poll_id=pid)<>2 then raise exception 'late vote stored'; end if;
  select * into p from creator_polls where id=pid;
  if p.status<>'closed' or p.counts<>'{"a":1,"b":1}'::jsonb or p.winning_option is not null or p.closed_at is null then raise exception 'lazy close wrong: %',row_to_json(p); end if;
  r:=read_creator_poll_snapshot(story,creator,pid)->'poll';
  if r->>'status'<>'closed' or jsonb_path_query_array(r->'tallies','$[*].count')<>'[1,1]'::jsonb then raise exception 'closed snapshot %',r; end if;
  if close_creator_poll(pid,story,creator)->>'outcome'<>'repeat' then raise exception 'close of closed'; end if;
  if cancel_creator_poll(pid,story,creator)->>'outcome'<>'refused_state' then raise exception 'closed poll cancelled'; end if;
  if cast_creator_poll_vote(pid,story,creator,d3,'a',true)->>'outcome'<>'closed' then raise exception 'vote on closed'; end if;
  -- confirm_creator_poll agrees with this tally and with the null winner (tie requires a choice).
  r:=confirm_creator_poll(pid,creator,entity,'Chosen anyway.');
  if r->>'outcome'<>'success' then raise exception 'confirm outcome: %',r; end if;
  r:=confirm_creator_poll(pid,creator,entity,'Chosen anyway.');
  if r->>'outcome'<>'repeat' then raise exception 'confirm repeat: %',r; end if;
  if confirm_creator_poll(pid,creator,entity,'Different text.')->>'outcome'<>'conflict' then raise exception 'confirm conflict'; end if;
  if confirm_creator_poll(pid,creator2,entity,'x')->>'outcome'<>'refused_actor' then raise exception 'confirm wrong creator'; end if;

  -- Unique positive winner and the agreement of my tally with confirm's.
  update turns set status='published' where story_id=story and status<>'published';
  insert into turns(story_id,turn_number) values(story,5) returning * into t4;
  r:=create_creator_poll_draft(story,creator,t4.id,entity,'Winner',opts); pid2:=(r->'poll'->>'id')::uuid;
  if open_creator_poll(pid2,story,creator,60,false)->>'outcome'<>'success' then raise exception 'open winner poll'; end if;
  perform cast_creator_poll_vote(pid2,story,creator,d1,'b',true);
  perform cast_creator_poll_vote(pid2,story,creator,d2,'b',true);
  perform cast_creator_poll_vote(pid2,story,creator,d3,'a',true);
  r:=close_creator_poll(pid2,story,creator);
  if r->>'outcome'<>'success' or r->'poll'->>'winning_option'<>'b' then raise exception 'early close winner: %',r; end if;
  select * into p from creator_polls where id=pid2;
  if p.counts<>'{"a":1,"b":2}'::jsonb then raise exception 'close counts %',p.counts; end if;
  if creator_poll_winner('{"a":0,"b":0}')is not null or creator_poll_winner('{"a":2,"b":2}') is not null
     or creator_poll_winner('{"a":1,"b":3}')<>'b' then raise exception 'winner function'; end if;

  -- Zero votes: closes with a null winner.
  update turns set status='published' where story_id=story and status<>'published';
  insert into turns(story_id,turn_number) values(story,6) returning * into t4;
  r:=create_creator_poll_draft(story,creator,t4.id,entity,'Empty',opts); pid2:=(r->'poll'->>'id')::uuid;
  perform open_creator_poll(pid2,story,creator,60,false);
  r:=close_creator_poll(pid2,story,creator);
  if r->'poll'->>'winning_option' is not null or (select counts from creator_polls where id=pid2)<>'{"a":0,"b":0}'::jsonb then raise exception 'zero votes winner %',r; end if;

  update turns set status='published' where story_id=story and status<>'published';
  insert into turns(story_id,turn_number) values(story,20) returning * into t2;
  -- Locked turn: open refused; an already open poll keeps collecting votes.
  r:=create_creator_poll_draft(story,creator,t2.id,entity,'Locked',opts); pid2:=(r->'poll'->>'id')::uuid;
  r:=create_creator_poll_draft(story,creator,t2.id,entity,'Locked B',opts); pid:=(r->'poll'->>'id')::uuid;
  if open_creator_poll(pid2,story,creator,60,false)->>'outcome'<>'success' then raise exception 'open on open turn'; end if;
  update turns set status='locked' where id=t2.id;
  if open_creator_poll(pid,story,creator,60,false)->>'outcome'<>'refused_state' then raise exception 'open on locked turn'; end if;
  if create_creator_poll_draft(story,creator,t2.id,entity,'Locked2',opts)->>'outcome'<>'refused_state' then raise exception 'draft on locked turn'; end if;
  if cast_creator_poll_vote(pid2,story,creator,d1,'a',true)->>'outcome'<>'success' then raise exception 'vote refused on locked turn'; end if;
  if (select status from creator_polls where id=pid2)<>'open' then raise exception 'lock cancelled poll'; end if;
  -- Published turn cancels on read.
  update turns set status='published' where id=t2.id;
  r:=read_creator_poll_snapshot(story,creator,pid2);
  if r->'poll' is distinct from 'null'::jsonb or (select status from creator_polls where id=pid2)<>'cancelled' then raise exception 'published turn did not cancel'; end if;
  if cast_creator_poll_vote(pid2,story,creator,d2,'a',true)->>'outcome' not in ('refused_state','refused_actor') then raise exception 'vote on cancelled'; end if;

  update turns set status='published' where story_id=story and status<>'published';
  insert into turns(story_id,turn_number) values(story,21) returning * into t3;
  -- Creator loses the flag: votes refused and the poll cancels on read.
  r:=create_creator_poll_draft(story,creator2,t3.id,entity2,'Flag',opts); pid2:=(r->'poll'->>'id')::uuid;
  perform open_creator_poll(pid2,story,creator2,60,false);
  update profiles set creator_enabled=false where id=creator2;
  r:=cast_creator_poll_vote(pid2,story,creator2,d1,'a',true);
  if r->>'outcome'<>'refused_state' and r->>'outcome'<>'refused_actor' then raise exception 'vote after flag loss %',r; end if;
  if (select status from creator_polls where id=pid2)<>'cancelled' then raise exception 'flag loss did not cancel'; end if;
  update profiles set creator_enabled=true where id=creator2;
  -- Creator loses membership.
  update turns set status='published' where story_id=story and status<>'published';
  insert into turns(story_id,turn_number) values(story,7) returning * into t4;
  r:=create_creator_poll_draft(story,creator2,t4.id,entity2,'Member',opts); pid2:=(r->'poll'->>'id')::uuid;
  perform open_creator_poll(pid2,story,creator2,60,false);
  delete from story_members where story_id=story and user_id=creator2;
  if read_creator_poll_for_creator(pid2,story,creator2)->'poll'->>'status'<>'cancelled' then raise exception 'membership loss did not cancel'; end if;
  if (resolve_creator_link_token(tok_overlay)->>'current')::boolean is not false then raise exception 'link of ex-member current'; end if;
  if rotate_creator_link_token(story,creator2,'viewer',tok_viewer)->>'outcome'<>'refused_actor' then raise exception 'ex-member rotated'; end if;
  -- Creator loses control of the entity.
  update turns set status='published' where story_id=story and status<>'published';
  insert into turns(story_id,turn_number) values(story,8) returning * into t4;
  r:=create_creator_poll_draft(story,creator,t4.id,entity,'Control',opts); pid2:=(r->'poll'->>'id')::uuid;
  perform open_creator_poll(pid2,story,creator,60,false);
  update entities set controlled_by=owner_id where id=entity;
  if cast_creator_poll_vote(pid2,story,creator,d4,'a',true)->>'outcome' not in ('refused_state','refused_actor') then raise exception 'vote after control loss'; end if;
  if (select status from creator_polls where id=pid2)<>'cancelled' then raise exception 'control loss did not cancel'; end if;

  -- Raw tokens are in no table. The digests above are the only stored identifiers.
  for s in select format('%I.%I',schemaname,tablename) from pg_tables where tablename in ('creator_viewer_links','creator_polls','creator_poll_votes') loop
    execute format('select count(*) from %s t where t::text like %L or t::text like %L',s,'%viewer-token-%','%overlay-token-%') into n;
    if n<>0 then raise exception 'raw token in %',s; end if;
  end loop;
end
$$;

-- Round 2 cases: result key sets, story scope, sign-in mode, sibling expiry, unique-key
-- answers, revoked hashes, revoke actor, null turn, no-write snapshot, vote trigger alone.
do $$
declare
  owner_id uuid:=gen_random_uuid(); c1 uuid:=gen_random_uuid(); c2 uuid:=gen_random_uuid();
  st uuid:=gen_random_uuid(); st2 uuid:=gen_random_uuid(); e1 uuid:=gen_random_uuid(); e2 uuid:=gen_random_uuid();
  tA turns; tB turns; r jsonb; pa uuid; pb uuid; pc uuid; pd uuid; x1 xid; x2 xid; y1 xid; y2 xid;
  d1 text:=encode(sha256('r2d1'::bytea),'hex'); d2 text:=encode(sha256('r2d2'::bytea),'hex');
  tv text:=encode(sha256('r2-viewer'::bytea),'hex'); to_ text:=encode(sha256('r2-overlay'::bytea),'hex');
  opts jsonb:='[{"id":"a","text":"Act"},{"id":"b","text":"Wait"}]';
  pub text:='closes_at,id,options,require_sign_in,server_time,status,tallies,title';
  cre text:='closes_at,creator_id,entity_id,id,options,require_sign_in,server_time,status,story_id,submission_id,tallies,title,turn_id,winning_option';
begin
  reset role;
  insert into auth.users(id,email) select u,u::text||'@r2.invalid' from unnest(array[owner_id,c1,c2]) u;
  insert into profiles(id,username,creator_enabled) values(c1,'r2a_'||left(c1::text,8),true),(c2,'r2b_'||left(c2::text,8),true);
  insert into stories(id,owner_id,title,content_rating) values(st,owner_id,'R2','teen'),(st2,owner_id,'R2b','teen');
  insert into story_members(story_id,user_id,role) values(st,owner_id,'owner'),(st,c1,'player'),(st,c2,'player'),
    (st2,owner_id,'owner'),(st2,c1,'player');
  insert into entities(id,story_id,type,name,data,controlled_by) values(e1,st,'character','E1','{}',c1),(e2,st,'character','E2','{}',c2);
  insert into turns(story_id,turn_number) values(st,1) returning * into tA;
  set local role service_role;

  r:=create_creator_poll_draft(st,c1,tA.id,e1,'Keys',opts); pa:=(r->'poll'->>'id')::uuid;
  if pg_temp.ks(r)<>'outcome,poll' or pg_temp.ks(r->'poll')<>cre then raise exception 'draft keys: %',r; end if;
  r:=open_creator_poll(pa,st,c1,60,true);
  if pg_temp.ks(r)<>'outcome,poll' or pg_temp.ks(r->'poll')<>cre then raise exception 'open keys: %',r; end if;
  r:=cast_creator_poll_vote(pa,st,c1,d1,'a',true);
  if r->>'outcome'<>'success' or pg_temp.ks(r)<>'outcome,poll' or pg_temp.ks(r->'poll')<>pub then raise exception 'vote keys: %',r; end if;
  foreach r in array array[cast_creator_poll_vote(pa,st,c1,d1,'a',true),cast_creator_poll_vote(pa,st,c1,d1,'b',true)] loop
    if pg_temp.ks(r)<>'outcome,poll' or pg_temp.ks(r->'poll')<>pub then raise exception 'repeat/conflict keys: %',r; end if;
  end loop;
  r:=cast_creator_poll_vote(pa,st,c1,d2,'a',false);
  if r<>'{"outcome":"sign_in_required"}'::jsonb then raise exception 'sign_in_required shape: %',r; end if;
  if pg_temp.ks(cast_creator_poll_vote(pa,st,c1,d2,'zz',true))<>'outcome' then raise exception 'invalid_option keys'; end if;
  r:=read_creator_poll_snapshot(st,c1,pa);
  if pg_temp.ks(r)<>'outcome,poll' or pg_temp.ks(r->'poll')<>pub then raise exception 'snapshot keys: %',r; end if;
  if read_creator_poll_snapshot(st,c1,gen_random_uuid())<>'{"outcome":"ok","poll":null}'::jsonb then raise exception 'empty snapshot shape'; end if;
  r:=read_creator_poll_for_creator(pa,st,c1);
  if pg_temp.ks(r)<>'outcome,poll' or pg_temp.ks(r->'poll')<>cre then raise exception 'read keys: %',r; end if;
  if read_creator_poll_for_creator(pa,st,c2)<>'{"outcome":"refused_poll"}'::jsonb then raise exception 'refused shape'; end if;

  if (select count(*) from creator_poll_votes where poll_id=pa and voter_digest=d2)<>0 then raise exception 'unsigned vote stored'; end if;
  if cast_creator_poll_vote(pa,st,c1,d2,'b',true)->>'outcome'<>'success' then raise exception 'signed vote refused'; end if;

  -- N1: a draft nothing in this transaction has locked or written since creation, so a lock
  -- by the snapshot would move xmax (a second lock on an already-locked row would not).
  r:=create_creator_poll_draft(st,c2,tA.id,e2,'Untouched',opts); pd:=(r->'poll'->>'id')::uuid;
  select xmin,xmax into x1,x2 from creator_polls where id=pd;
  perform read_creator_poll_snapshot(st,c2,pd); perform read_creator_poll_snapshot(st,c2);
  select xmin,xmax into y1,y2 from creator_polls where id=pd;
  if x1<>y1 or x2<>y2 then raise exception 'snapshot wrote to the poll row'; end if;

  -- N4: the same for an open, not-yet-due poll. Opening through the function locks the row,
  -- so insert an open copy directly; its tuple has never been locked (xmax = 0).
  reset role;
  insert into creator_polls select (jsonb_populate_record(null::creator_polls, to_jsonb(cp)
    || jsonb_build_object('id',gen_random_uuid(),'status','open','opened_at',clock_timestamp(),
       'closes_at',clock_timestamp()+interval '10 minutes'))).*
    from creator_polls cp where cp.id=pd returning id into pc;
  delete from creator_polls where id=pd;
  set local role service_role;
  select xmin,xmax into x1,x2 from creator_polls where id=pc;
  if x2<>'0'::xid then raise exception 'N4: open poll already locked, xmax=%',x2; end if;
  r:=read_creator_poll_snapshot(st,c2,pc);
  if r->'poll'->>'status'<>'open' then raise exception 'N4: snapshot did not show open poll: %',r; end if;
  perform read_creator_poll_snapshot(st,c2);
  select xmin,xmax into y1,y2 from creator_polls where id=pc;
  if x1<>y1 or x2<>y2 then raise exception 'N4: snapshot wrote to the open poll row'; end if;
  perform cancel_creator_poll(pc,st,c2);

  foreach r in array array[open_creator_poll(pa,st2,c1,60,false),close_creator_poll(pa,st2,c1),cancel_creator_poll(pa,st2,c1),
      read_creator_poll_for_creator(pa,st2,c1),cast_creator_poll_vote(pa,st2,c1,d2,'a',true),
      close_creator_poll(pa,gen_random_uuid(),c1),close_creator_poll(pa,null,c1),read_creator_poll_for_creator(pa,null,c1)] loop
    if r<>'{"outcome":"refused_poll"}'::jsonb then raise exception 'cross-story act: %',r; end if;
  end loop;
  if (select status from creator_polls where id=pa)<>'open' then raise exception 'cross-story call changed poll'; end if;
  if read_creator_poll_snapshot(st2,c1,pa)->'poll' is distinct from 'null'::jsonb then raise exception 'cross-story snapshot'; end if;

  reset role;
  alter table creator_polls disable trigger user; alter table creator_poll_votes disable trigger user;
  update creator_polls set opened_at=now()-interval '2 hours', closes_at=now()-interval '1 minute' where id=pa;
  alter table creator_polls enable trigger user; alter table creator_poll_votes enable trigger user;
  set local role service_role;
  r:=create_creator_poll_draft(st,c1,tA.id,e1,'Next',opts); pb:=(r->'poll'->>'id')::uuid;
  r:=open_creator_poll(pb,st,c1,60,false);
  if r->>'outcome'<>'success' then raise exception 'expired sibling blocked open: %',r; end if;
  if (select status from creator_polls where id=pa)<>'closed' then raise exception 'sibling not closed'; end if;
  r:=create_creator_poll_draft(st,c1,tA.id,e1,'Third',opts); pc:=(r->'poll'->>'id')::uuid;
  if open_creator_poll(pc,st,c1,60,false)->>'outcome'<>'conflict' then raise exception 'live sibling did not conflict'; end if;

  if cast_creator_poll_vote(pb,st,c1,d1,'a',false)->>'outcome'<>'success' then raise exception 'f8 first'; end if;
  if cast_creator_poll_vote(pb,st,c1,d1,'a',false)->>'outcome'<>'repeat' then raise exception 'f8 repeat'; end if;
  if cast_creator_poll_vote(pb,st,c1,d1,'b',false)->>'outcome'<>'conflict' then raise exception 'f8 conflict'; end if;

  reset role;
  alter table creator_polls disable trigger user; alter table creator_poll_votes disable trigger user;
  update creator_polls set opened_at=now()-interval '2 hours', closes_at=now()-interval '1 minute' where id=pb;
  alter table creator_polls enable trigger user; alter table creator_poll_votes enable trigger user;
  set local role service_role;
  begin
    insert into creator_poll_votes(poll_id,voter_digest,option_id) values(pb,d2,'a');
    raise exception 'late direct insert accepted';
  exception when check_violation then null; end;
  perform creator_settle_poll(pb); perform creator_settle_poll(pc);

  perform rotate_creator_link_token(st,c1,'viewer',tv); perform rotate_creator_link_token(st,c1,'overlay',to_);
  if revoke_creator_link_token(st,c1,'viewer',c2)->>'outcome'<>'refused_actor' then raise exception 'other actor revoked'; end if;
  if (resolve_creator_link_token(tv)->>'outcome')<>'ok' then raise exception 'refused revoke revoked'; end if;
  reset role; update profiles set creator_enabled=false where id=c1; set local role service_role;
  if revoke_creator_link_token(st,c1,'viewer',c1)->>'outcome'<>'success' then raise exception 'inactive creator could not revoke'; end if;
  r:=resolve_creator_link_token(tv);
  if r<>'{"outcome":"unknown","current":false}'::jsonb then raise exception 'revoked hash not unknown: %',r; end if;
  reset role; update profiles set creator_enabled=true where id=c1; set local role service_role;

  reset role;
  update turns set status='published' where story_id=st and status<>'published';
  insert into turns(story_id,turn_number) values(st,2) returning * into tB;
  set local role service_role;
  r:=create_creator_poll_draft(st,c1,tB.id,e1,'Gone',opts); pa:=(r->'poll'->>'id')::uuid;
  reset role; delete from turns where id=tB.id; set local role service_role;
  r:=read_creator_poll_for_creator(pa,st,c1);
  if r->>'outcome'<>'ok' or r->'poll'->>'turn_id' is not null then raise exception 'null turn read: %',r; end if;
  if cancel_creator_poll(pa,st,c1)->>'outcome'<>'success' then raise exception 'null turn cancel'; end if;

  raise notice 'creator_poll_services.sql: all checks passed';
end
$$;

rollback;
