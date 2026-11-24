-- Reviewer probe for creator polls part 1. Everything rolls back; nothing is committed.
begin;

-- 1. Catalog facts.
select 'helper_exec' as probe, p.oid::regprocedure as fn,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_exec
from pg_proc p where p.proname in ('is_story_member','is_story_owner') and p.pronamespace='public'::regnamespace;

select 'profiles_update_grant' as probe,
  has_table_privilege('authenticated','profiles','UPDATE') as table_update,
  has_column_privilege('authenticated','profiles','creator_enabled','UPDATE') as col_update;

select 'submissions_update_grant' as probe,
  has_table_privilege('authenticated','submissions','UPDATE') as table_update,
  has_column_privilege('authenticated','submissions','source_creator_poll_id','UPDATE') as col_source,
  has_column_privilege('authenticated','submissions','content','UPDATE') as col_content;

select 'fk_triggers' as probe, c.conname, t.tgname, t.tgfoid::regproc as fn, t.tgdeferrable, t.tginitdeferred
from pg_trigger t join pg_constraint c on c.oid=t.tgconstraint
where c.conname in ('submissions_source_creator_poll_id_fkey','creator_polls_turn_fkey',
  'creator_polls_entity_fkey','creator_polls_submission_fkey')
order by c.conname, t.tgname;

select 'submissions_triggers' as probe, tgname, tgfoid::regproc
from pg_trigger where tgrelid='submissions'::regclass and not tgisinternal order by tgname;

select 'submissions_policies' as probe, polname, polcmd, pg_get_expr(polqual, polrelid) as using_expr,
  pg_get_expr(polwithcheck, polrelid) as check_expr
from pg_policy where polrelid='submissions'::regclass;

select 'turns_select_policy' as probe, polname, pg_get_expr(polqual, polrelid) as using_expr
from pg_policy where polrelid='turns'::regclass and polcmd in ('r','*');

select 'profiles_policies' as probe, polname, polcmd, pg_get_expr(polqual, polrelid) as using_expr
from pg_policy where polrelid='profiles'::regclass;

-- 2. Behaviour.
do $$
declare
  owner_id uuid:=gen_random_uuid(); creator uuid:=gen_random_uuid(); player uuid:=gen_random_uuid();
  story uuid:=gen_random_uuid(); entity uuid:=gen_random_uuid();
  target turns; poll creator_polls; poll2 creator_polls; response jsonb; accepted uuid;
  n integer; v boolean; txt text; st text;
begin
  insert into auth.users(id,email) select u,u::text||'@probe.invalid' from unnest(array[owner_id,creator,player]) u;
  insert into profiles(id,username,creator_enabled) values(creator,'pc_'||left(creator::text,8),true)
    on conflict (id) do update set creator_enabled=true;
  insert into profiles(id,username) values(player,'pp_'||left(player::text,8)) on conflict (id) do nothing;
  insert into stories(id,owner_id,title,content_rating) values(story,owner_id,'Probe','teen');
  insert into story_members(story_id,user_id,role) values(story,owner_id,'owner'),(story,creator,'player'),(story,player,'player');
  insert into entities(id,story_id,type,name,data,controlled_by) values(entity,story,'character','Actor','{}',creator);
  insert into turns(story_id,turn_number) values(story,1) returning * into target;

  -- A. Confirm with a nonexistent poll id.
  response:=confirm_creator_poll(gen_random_uuid(),creator,entity,'Nope.');
  raise notice 'A nonexistent poll -> %', response;

  -- B. Dangling source with the immutability trigger disabled: does a commit-equivalent check catch it?
  begin
    execute 'alter table submissions disable trigger submissions_poll_immutable';
    insert into submissions(story_id,turn_id,user_id,entity_id,content,proposals,source_creator_poll_id)
      values(story,target.id,creator,entity,'Dangle.','{"text":"Dangle."}',gen_random_uuid());
    raise notice 'B insert with dangling source accepted while deferred (expected)';
    begin
      set constraints all immediate;
      raise notice 'B set constraints all immediate: NO ERROR (dangling reference would commit)';
    exception when foreign_key_violation then
      get stacked diagnostics txt = message_text;
      raise notice 'B set constraints all immediate raised 23503: %', txt;
    end;
    raise exception 'rollback-B';
  exception when raise_exception then
    if sqlerrm <> 'rollback-B' then raise; end if;
  end;
  set constraints all deferred;

  -- C. Late votes: open poll whose deadline passed; DB accepts a vote after closes_at? Tally counts it?
  begin
    insert into creator_polls(story_id,creator_id,turn_id,entity_id,title,options,status,opened_at,closes_at)
      values(story,creator,target.id,entity,'Late','[{"id":"a","text":"Act"},{"id":"b","text":"Wait"}]','open',
        now()-interval '10 minutes', now()-interval '5 minutes') returning * into poll2;
    insert into creator_poll_votes(poll_id,voter_digest,option_id,created_at)
      values(poll2.id,repeat('1',64),'a',poll2.closes_at-interval '1 minute');
    insert into creator_poll_votes(poll_id,voter_digest,option_id) values(poll2.id,repeat('2',64),'b');
    insert into creator_poll_votes(poll_id,voter_digest,option_id) values(poll2.id,repeat('3',64),'b');
    insert into creator_poll_votes(poll_id,voter_digest,option_id) values(poll2.id,repeat('4',64),'zzz-not-an-option');
    raise notice 'C late votes and an unknown option_id were accepted by the database';
    response:=confirm_creator_poll(poll2.id,creator,entity,'Wait it out.');
    select status, winning_option, counts::text into st, txt, txt from creator_polls where id=poll2.id;
    select winning_option into st from creator_polls where id=poll2.id;
    raise notice 'C confirm -> outcome %, winning_option % (a=only on-time vote, b=late votes), counts %',
      response->>'outcome', st, (select counts from creator_polls where id=poll2.id);
    raise exception 'rollback-C';
  exception when raise_exception then
    if sqlerrm <> 'rollback-C' then raise; end if;
  end;

  -- D. Accept a poll action on the open turn, then try client detach-then-edit as the creator.
  insert into creator_polls(story_id,creator_id,turn_id,entity_id,title,options,status)
    values(story,creator,target.id,entity,'Choose','[{"id":"a","text":"Act"},{"id":"b","text":"Wait"}]','closed') returning * into poll;
  insert into creator_poll_votes(poll_id,voter_digest,option_id) values(poll.id,repeat('5',64),'a');
  response:=confirm_creator_poll(poll.id,creator,entity,'Viewers chose to act.');
  accepted:=(response->'submission'->>'id')::uuid;
  raise notice 'D confirm -> %', response->>'outcome';

  perform set_config('request.jwt.claim.sub',creator::text,true);
  set local role authenticated;
  begin
    select count(*) into n from turns where id=target.id;
    raise notice 'D creator can read turn rows: %', n;
  exception when others then
    get stacked diagnostics txt = message_text; raise notice 'D creator turn read error: % %', sqlstate, txt;
  end;
  begin
    update submissions set source_creator_poll_id=null where id=accepted;
    get diagnostics n=row_count;
    raise notice 'D creator detach row_count=%', n;
  exception when others then
    get stacked diagnostics txt = message_text; raise notice 'D creator detach error: % %', sqlstate, txt;
  end;
  begin
    update submissions set content='Creator rewrote it.', proposals='{"text":"Creator rewrote it."}' where id=accepted;
    get diagnostics n=row_count;
    raise notice 'D creator content edit row_count=%', n;
  exception when others then
    get stacked diagnostics txt = message_text; raise notice 'D creator edit error: % %', sqlstate, txt;
  end;
  reset role;
  select content, source_creator_poll_id::text into txt, st from submissions where id=accepted;
  raise notice 'D after client attempts: content=%, source=%, poll.submission_id still=%', txt, st,
    (select submission_id from creator_polls where id=poll.id);

  -- E. Service-role (postgres here) detach then edit on the open turn: does the DB stop the second step?
  begin
    update submissions set source_creator_poll_id=null where id=accepted;
    update submissions set content='Service rewrote it.', proposals='{"text":"Service rewrote it."}' where id=accepted;
    raise notice 'E privileged detach-then-edit on open turn SUCCEEDED; poll.submission_id=% source now null',
      (select submission_id from creator_polls where id=poll.id);
    raise exception 'rollback-E';
  exception when raise_exception then
    if sqlerrm <> 'rollback-E' then raise; end if;
  when others then
    get stacked diagnostics txt = message_text; raise notice 'E privileged detach-then-edit refused: % %', sqlstate, txt;
  end;

  -- F. Player self-grant of creator_enabled through profiles RLS.
  perform set_config('request.jwt.claim.sub',player::text,true);
  set local role authenticated;
  begin
    update profiles set creator_enabled=true where id=player;
    get diagnostics n=row_count;
    raise notice 'F player self-update creator_enabled row_count=%', n;
  exception when others then
    get stacked diagnostics txt = message_text; raise notice 'F self-update error: % %', sqlstate, txt;
  end;
  reset role;
  select creator_enabled into v from profiles where id=player;
  raise notice 'F player creator_enabled now=%', v;
end $$;

rollback;
