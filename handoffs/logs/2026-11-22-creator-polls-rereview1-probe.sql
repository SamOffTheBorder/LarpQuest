-- Reviewer re-review 1 probe for creator polls part 1 (after 20261123000017). Everything rolls back.
begin;

-- Catalog: functions, trigger, grants.
select 'fn' as probe, p.oid::regprocedure, p.prosecdef, p.proconfig,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
  has_function_privilege('service_role', p.oid, 'EXECUTE') as svc_exec
from pg_proc p where p.proname in ('confirm_creator_poll','guard_creator_vote','guard_poll_submission','guard_frozen_submission')
  and p.pronamespace='public'::regnamespace order by 2;
select 'vote_trigger' as probe, tgname, tgenabled, pg_get_triggerdef(oid) from pg_trigger
  where tgrelid='creator_poll_votes'::regclass and not tgisinternal;
select 'link_cols' as probe, a.attname,
  has_column_privilege('authenticated','creator_viewer_links',a.attname,'SELECT') as auth_sel,
  has_column_privilege('service_role','creator_viewer_links',a.attname,'SELECT') as svc_sel
from pg_attribute a where a.attrelid='creator_viewer_links'::regclass and a.attnum>0 and not a.attisdropped order by a.attnum;
select 'link_table_privs' as probe,
  has_table_privilege('authenticated','creator_viewer_links','SELECT') as auth_table_sel,
  has_table_privilege('authenticated','creator_viewer_links','INSERT') as auth_ins,
  has_table_privilege('authenticated','creator_viewer_links','UPDATE') as auth_upd,
  has_table_privilege('anon','creator_viewer_links','SELECT') as anon_sel,
  has_table_privilege('authenticated','creator_poll_votes','INSERT') as auth_vote_ins;

do $$
declare
  owner_id uuid:=gen_random_uuid(); creator uuid:=gen_random_uuid(); gm uuid:=gen_random_uuid(); player uuid:=gen_random_uuid();
  story uuid:=gen_random_uuid(); entity uuid:=gen_random_uuid(); client uuid;
  target turns; poll creator_polls; vp creator_polls; response jsonb; accepted uuid; n integer; txt text; c text;
  opts jsonb:='[{"id":"a","text":"Act"},{"id":"b","text":"Wait"}]';
begin
  insert into auth.users(id,email) select u,u::text||'@rr1.invalid' from unnest(array[owner_id,creator,gm,player]) u;
  insert into profiles(id,username,creator_enabled) values(creator,'rr_'||left(creator::text,8),true)
    on conflict (id) do update set creator_enabled=true;
  insert into stories(id,owner_id,title,content_rating) values(story,owner_id,'RR1','teen');
  insert into story_members(story_id,user_id,role) values(story,owner_id,'owner'),(story,creator,'player'),(story,gm,'gm'),(story,player,'player');
  insert into entities(id,story_id,type,name,data,controlled_by) values(entity,story,'character','Actor','{}',creator);
  insert into turns(story_id,turn_number) values(story,1) returning * into target;
  insert into creator_viewer_links(story_id,creator_id,viewer_token_hash,overlay_token_hash) values(story,creator,repeat('7',64),repeat('8',64));

  insert into creator_polls(story_id,creator_id,turn_id,entity_id,title,options,status)
    values(story,creator,target.id,entity,'Choose',opts,'closed') returning * into poll;
  response:=confirm_creator_poll(poll.id,creator,entity,'Viewers chose to act.');
  accepted:=(response->'submission'->>'id')::uuid;
  raise notice 'setup confirm -> %', response->>'outcome';

  -- E (rerun). Privileged detach then edit on the open turn, as postgres (table owner) and as service_role.
  begin
    update submissions set source_creator_poll_id=null where id=accepted;
    update submissions set content='Service rewrote it.', proposals='{"text":"Service rewrote it."}' where id=accepted;
    raise notice 'E postgres detach-then-edit SUCCEEDED (hole still open)';
  exception when others then
    get stacked diagnostics txt = message_text; raise notice 'E postgres detach refused: % %', sqlstate, txt;
  end;
  set local role service_role;
  begin
    update submissions set source_creator_poll_id=null where id=accepted;
    raise notice 'E service_role detach SUCCEEDED (hole still open)';
  exception when others then
    get stacked diagnostics txt = message_text; raise notice 'E service_role detach refused: % %', sqlstate, txt;
  end;
  begin
    update submissions set source_creator_poll_id=null, user_id=null where id=accepted;
    raise notice 'E service_role combined detach SUCCEEDED (hole still open)';
  exception when others then
    get stacked diagnostics txt = message_text; raise notice 'E service_role combined detach refused: % %', sqlstate, txt;
  end;
  begin
    update submissions set content='Edit with source kept.' where id=accepted;
    raise notice 'E service_role content edit SUCCEEDED';
  exception when others then
    get stacked diagnostics txt = message_text; raise notice 'E service_role content edit refused: % %', sqlstate, txt;
  end;
  reset role;
  -- Pointing the source at a different, already-deleted-looking value is not a null change: still refused?
  begin
    update submissions set source_creator_poll_id=gen_random_uuid() where id=accepted;
    raise notice 'E repoint source SUCCEEDED';
  exception when others then
    get stacked diagnostics txt = message_text; raise notice 'E repoint source refused: % %', sqlstate, txt;
  end;

  -- Direct poll delete on the open turn clears the source and keeps the text.
  delete from creator_polls where id=poll.id;
  set constraints all immediate;
  select content||' | '||proposals::text||' | source='||coalesce(source_creator_poll_id::text,'null') into txt from submissions where id=accepted;
  raise notice 'DEL direct poll delete on open turn -> %', txt;
  set constraints all deferred;
  -- After the poll is gone, the row is ordinary again: the open-turn edit is allowed (as before for ordinary rows).
  begin
    update submissions set content='Now ordinary.', proposals='{"text":"Now ordinary."}' where id=accepted;
    raise notice 'DEL edit after poll gone: allowed (row is ordinary)';
  exception when others then
    get stacked diagnostics txt = message_text; raise notice 'DEL edit after poll gone refused: % %', sqlstate, txt;
  end;

  -- C (rerun). Late votes, unknown option, draft/closed/cancelled, update.
  insert into creator_polls(story_id,creator_id,turn_id,entity_id,title,options,status,opened_at,closes_at)
    values(story,creator,target.id,entity,'Late',opts,'open',clock_timestamp()-interval '10 minutes', clock_timestamp()-interval '5 minutes')
    returning * into vp;
  begin insert into creator_poll_votes(poll_id,voter_digest,option_id) values(vp.id,repeat('2',64),'b');
    raise notice 'C late vote ACCEPTED';
  exception when others then get stacked diagnostics txt = message_text; raise notice 'C late vote refused: % %', sqlstate, txt; end;
  -- Simulate another writer: on-time a, two late b, unknown option.
  alter table creator_poll_votes disable trigger creator_poll_votes_guard;
  insert into creator_poll_votes(poll_id,voter_digest,option_id,created_at) values
    (vp.id,repeat('1',64),'a',vp.closes_at-interval '1 minute'),(vp.id,repeat('3',64),'b',clock_timestamp()),
    (vp.id,repeat('4',64),'b',vp.closes_at),(vp.id,repeat('5',64),'zzz',vp.closes_at-interval '1 minute');
  alter table creator_poll_votes enable trigger creator_poll_votes_guard;
  response:=confirm_creator_poll(vp.id,creator,entity,'Act now.');
  raise notice 'C confirm -> %, winning_option %, counts % (b votes at/after closes_at must not count)', response->>'outcome',
    (select winning_option from creator_polls where id=vp.id), (select counts from creator_polls where id=vp.id);

  foreach c in array array['draft','closed','cancelled'] loop
    insert into creator_polls(story_id,creator_id,turn_id,entity_id,title,options,status)
      values(story,creator,target.id,entity,'S '||c,opts,'draft') returning * into vp;
    if c='closed' then
      update creator_polls set status='open',opened_at=clock_timestamp(),closes_at=clock_timestamp()+interval '60 seconds' where id=vp.id;
      update creator_polls set status='closed' where id=vp.id;
    elsif c='cancelled' then update creator_polls set status='cancelled' where id=vp.id; end if;
    begin insert into creator_poll_votes(poll_id,voter_digest,option_id) values(vp.id,repeat('6',64),'a');
      raise notice 'C % vote ACCEPTED', c;
    exception when others then get stacked diagnostics txt = message_text; raise notice 'C % vote refused: % %', c, sqlstate, txt; end;
  end loop;

  -- Vote and close in one transaction (clock vs transaction time).
  insert into creator_polls(story_id,creator_id,turn_id,entity_id,title,options,status,opened_at,closes_at)
    values(story,creator,target.id,entity,'Same tx',opts,'open',clock_timestamp()-interval '20 seconds', clock_timestamp()+interval '2 seconds')
    returning * into vp;
  insert into creator_poll_votes(poll_id,voter_digest,option_id) values(vp.id,repeat('a',64),'a');
  begin update creator_poll_votes set option_id='b' where poll_id=vp.id;
    raise notice 'T vote update ACCEPTED';
  exception when others then get stacked diagnostics txt = message_text; raise notice 'T vote update refused: % %', sqlstate, txt; end;
  begin update creator_poll_votes set created_at=created_at where poll_id=vp.id;
    raise notice 'T no-op vote update ACCEPTED';
  exception when others then get stacked diagnostics txt = message_text; raise notice 'T no-op vote update refused: % %', sqlstate, txt; end;
  raise notice 'T before deadline: confirm -> % (expect refused_poll: still open)', confirm_creator_poll(vp.id,creator,entity,'Too early.')->>'outcome';
  perform pg_sleep(2.5);
  begin insert into creator_poll_votes(poll_id,voter_digest,option_id) values(vp.id,repeat('b',64),'b');
    raise notice 'T vote after deadline (same tx, now() before deadline) ACCEPTED';
  exception when others then get stacked diagnostics txt = message_text; raise notice 'T vote after deadline (same tx) refused: % %', sqlstate, txt; end;
  response:=confirm_creator_poll(vp.id,creator,entity,'Same tx close.');
  raise notice 'T confirm after deadline -> %, counts % (vote written earlier in this tx with created_at=now() counted)',
    response->>'outcome', (select counts from creator_polls where id=vp.id);
  begin delete from creator_poll_votes where poll_id=vp.id;
    get diagnostics n=row_count; raise notice 'T service delete of votes row_count=% (cascade path unaffected)', n;
  exception when others then get stacked diagnostics txt = message_text; raise notice 'T vote delete refused: % %', sqlstate, txt; end;

  -- Hash columns.
  foreach client in array array[owner_id,creator,gm,player] loop
    perform set_config('request.jwt.claim.sub',client::text,true);
    set local role authenticated;
    begin
      select count(*) into n from (select story_id,creator_id,created_at,rotated_at,revoked_at,overlay_rotated_at,overlay_revoked_at
        from creator_viewer_links where story_id=story) q;
      txt:='non-hash rows='||n;
    exception when others then txt:='non-hash error '||sqlstate; end;
    foreach c in array array['viewer_token_hash','overlay_token_hash','*'] loop
      begin execute format('select %s from creator_viewer_links where story_id=$1',c) using story; txt:=txt||', '||c||'=READ';
      exception when insufficient_privilege then txt:=txt||', '||c||'=42501'; end;
    end loop;
    reset role;
    raise notice 'H % -> %', case client when owner_id then 'owner' when creator then 'creator' when gm then 'gm' else 'player' end, txt;
  end loop;
  set local role service_role;
  select count(*) into n from creator_viewer_links where story_id=story and viewer_token_hash=repeat('7',64) and overlay_token_hash=repeat('8',64);
  reset role;
  raise notice 'H service_role reads hashes: rows=%', n;
end $$;

rollback;
