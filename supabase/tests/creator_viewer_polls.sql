-- Manager only, after migrations 000014 and 000015. All fixtures and real deletes roll back.
\set ON_ERROR_STOP on
begin;

do $$
declare
  owner_id uuid:=gen_random_uuid(); creator uuid:=gen_random_uuid(); gm uuid:=gen_random_uuid();
  player uuid:=gen_random_uuid(); spectator uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid();
  story uuid:=gen_random_uuid(); foreign_story uuid:=gen_random_uuid();
  entity uuid:=gen_random_uuid(); foreign_entity uuid:=gen_random_uuid();
  target turns; other_turn turns; claim turns; poll creator_polls; live creator_polls; pending creator_polls;
  response jsonb; accepted uuid; ordinary uuid; foreign_submission uuid; original jsonb; proof text;
  client uuid; tbl text; r text; desired text; col text; fn regprocedure; n integer; denied boolean;
begin
  insert into auth.users(id,email) select u,u::text||'@creator.invalid'
    from unnest(array[owner_id,creator,gm,player,spectator,outsider]) u;
  insert into profiles(id,username,creator_enabled) values(creator,'creator_'||left(creator::text,8),true);
  insert into stories(id,owner_id,title,content_rating) values(story,owner_id,'Creator','teen'),(foreign_story,outsider,'Other','teen');
  insert into story_members(story_id,user_id,role) values(story,owner_id,'owner'),(story,creator,'player'),
    (story,gm,'gm'),(story,player,'player'),(story,spectator,'spectator'),(foreign_story,outsider,'owner');
  insert into entities(id,story_id,type,name,data,controlled_by) values(entity,story,'character','Actor','{}',creator),
    (foreign_entity,foreign_story,'character','Other','{}',outsider);
  insert into turns(story_id,turn_number) values(story,1) returning * into target;
  insert into turns(story_id,turn_number) values(foreign_story,1) returning * into other_turn;
  insert into creator_viewer_links(story_id,creator_id,viewer_token_hash,overlay_token_hash)
    values(story,creator,repeat('a',64),repeat('b',64));
  insert into creator_polls(story_id,creator_id,turn_id,entity_id,title,options,status)
    values(story,creator,target.id,entity,'Choose','[{"id":"a","text":"Act"},{"id":"b","text":"Wait"}]','closed') returning * into poll;

  -- Assert the intended deferred checks, independently of fixture ordering.
  if (select count(*) from pg_constraint where condeferrable and condeferred and
      ((conrelid='submissions'::regclass and conname='submissions_source_creator_poll_id_fkey')
        or (conrelid='creator_polls'::regclass and conname in
          ('creator_polls_turn_fkey','creator_polls_entity_fkey','creator_polls_submission_fkey')))) <> 4 then
    raise exception 'missing initially deferred poll pointer constraint'; end if;
  -- A missing source must be refused by the confirmation boundary immediately,
  -- without relying on the now-deferred FK or a subsequent commit.
  select count(*) into n from submissions;
  response:=confirm_creator_poll(gen_random_uuid(),creator,entity,'Missing poll.');
  if response->>'outcome' is distinct from 'refused_actor'
    or (select count(*) from submissions) <> n then raise exception 'missing poll was not refused before commit'; end if;

  denied:=false;
  begin
    insert into submissions(story_id,turn_id,user_id,entity_id,content,proposals,source_creator_poll_id)
      values(story,target.id,creator,entity,'Missing poll.','{"text":"Missing poll."}',gen_random_uuid());
  exception when check_violation then denied:=true; end;
  if not denied or (select count(*) from submissions) <> n then
    raise exception 'missing source insert was not refused by immediate trigger'; end if;

  foreach fn in array array['can_read_creator_data(uuid,uuid)'::regprocedure,'guard_creator_poll()'::regprocedure,
    'guard_poll_submission()'::regprocedure,'confirm_creator_poll(uuid,uuid,uuid,text)'::regprocedure] loop
    if not exists(select 1 from pg_proc where oid=fn and proconfig @> array['search_path=public, pg_temp']) then raise exception 'search_path: %',fn; end if;
    if has_function_privilege('anon',fn,'EXECUTE') then raise exception 'anon execute: %',fn; end if;
    if has_function_privilege('authenticated',fn,'EXECUTE') is distinct from (fn='can_read_creator_data(uuid,uuid)'::regprocedure) then raise exception 'client execute: %',fn; end if;
  end loop;
  foreach fn in array array['can_read_creator_data(uuid,uuid)'::regprocedure,'confirm_creator_poll(uuid,uuid,uuid,text)'::regprocedure] loop
    if not exists(select 1 from pg_proc where oid=fn and prosecdef) or not has_function_privilege('service_role',fn,'EXECUTE') then raise exception 'service definer: %',fn; end if;
  end loop;
  foreach tbl in array array['creator_viewer_links','creator_polls','creator_poll_votes'] loop
    if not (select relrowsecurity from pg_class where oid=tbl::regclass) then raise exception 'RLS: %',tbl; end if;
    if exists(select 1 from pg_policy where polrelid=tbl::regclass and polcmd<>'r') then raise exception 'write policy'; end if;
    foreach r in array array['anon','authenticated'] loop
      if has_table_privilege(r,tbl,'INSERT') or has_table_privilege(r,tbl,'UPDATE') or has_table_privilege(r,tbl,'DELETE') then raise exception 'write grant'; end if;
    end loop;
  end loop;
  if exists(select 1 from pg_policy where polrelid='creator_poll_votes'::regclass) then raise exception 'ballot policy'; end if;
  foreach client in array array[owner_id,creator,gm,player,spectator,outsider] loop
    perform set_config('request.jwt.claim.sub',client::text,true);
    set local role authenticated;
    select count(*) into n from creator_polls where story_id=story;
    if n<>(case when client in (owner_id,creator,gm) then 1 else 0 end) then raise exception 'poll read matrix'; end if;
    select count(*) into n from creator_viewer_links where story_id=story;
    if n<>(case when client in (owner_id,creator,gm) then 1 else 0 end) then raise exception 'link read matrix'; end if;
    denied:=false;
    begin perform 1 from creator_poll_votes; exception when insufficient_privilege then denied:=true; end;
    if not denied then raise exception 'ballot read'; end if;
    denied:=false;
    begin update creator_polls set title='Forged'; exception when insufficient_privilege then denied:=true; end;
    if not denied then raise exception 'client write'; end if;
    reset role;
  end loop;
  set local role anon;
  foreach tbl in array array['creator_polls','creator_viewer_links','creator_poll_votes'] loop
    denied:=false;
    begin execute format('select 1 from %I',tbl); exception when insufficient_privilege then denied:=true; end;
    if not denied then raise exception 'anon read'; end if;
  end loop;
  reset role;
  perform set_config('request.jwt.claim.sub',creator::text,true);
  set local role authenticated;
  denied:=false;
  begin update story_members set role='owner',user_id=outsider,story_id=foreign_story,
    creator_settings='{"viewer_polls":{"approved":true}}' where story_id=story and user_id=creator;
    get diagnostics n=row_count; denied:=n=0;
  exception when insufficient_privilege then denied:=true; end;
  if not denied then raise exception 'member escalation'; end if;
  reset role;
  denied:=false;
  begin update story_members set creator_settings='[]' where story_id=story;
  exception when check_violation then denied:=true; end;
  if not denied then raise exception 'settings must be object'; end if;

  -- Fixture votes on a closed poll: the vote guard (tested in block 4) is off here.
  alter table creator_poll_votes disable trigger creator_poll_votes_guard;
  insert into creator_poll_votes(poll_id,voter_digest,option_id) values(poll.id,repeat('c',64),'a');
  denied:=false;
  begin insert into creator_poll_votes(poll_id,voter_digest,option_id) values(poll.id,repeat('c',64),'b');
  exception when unique_violation then denied:=true; end;
  if not denied then raise exception 'duplicate vote'; end if;
  alter table creator_poll_votes enable trigger creator_poll_votes_guard;
  denied:=false;
  begin insert into creator_polls(story_id,creator_id,turn_id,entity_id,title,options)
    values(story,creator,other_turn.id,entity,'Wrong turn',poll.options);
    set constraints all immediate;
  exception when foreign_key_violation then denied:=true; end;
  set constraints all deferred;
  if not denied then raise exception 'foreign turn'; end if;
  denied:=false;
  begin insert into creator_polls(story_id,creator_id,turn_id,entity_id,title,options)
    values(story,creator,target.id,foreign_entity,'Wrong entity',poll.options);
    set constraints all immediate;
  exception when foreign_key_violation then denied:=true; end;
  set constraints all deferred;
  if not denied then raise exception 'foreign entity'; end if;
  insert into submissions(story_id,turn_id,user_id,content)
    values(foreign_story,other_turn.id,outsider,'Foreign action') returning id into foreign_submission;
  denied:=false;
  begin update creator_polls set submission_id=foreign_submission where id=poll.id;
    set constraints all immediate;
  exception when foreign_key_violation then denied:=true; end;
  set constraints all deferred;
  if not denied then raise exception 'foreign submission'; end if;
  denied:=false;
  begin insert into submissions(story_id,turn_id,user_id,entity_id,content,proposals,source_creator_poll_id)
    values(foreign_story,other_turn.id,outsider,foreign_entity,'Forged','{"text":"Forged"}',poll.id);
  exception when check_violation then denied:=true; end;
  if not denied then raise exception 'foreign source poll'; end if;
  insert into creator_polls(story_id,creator_id,turn_id,entity_id,title,options,status,opened_at,closes_at)
    values(story,creator,target.id,entity,'Live',poll.options,'open',clock_timestamp(),clock_timestamp()+interval '60 seconds') returning * into live;
  denied:=false;
  begin insert into creator_polls(story_id,creator_id,turn_id,entity_id,title,options,status,opened_at,closes_at)
    values(story,creator,target.id,entity,'Duplicate',poll.options,'open',clock_timestamp(),clock_timestamp()+interval '60 seconds');
  exception when unique_violation then denied:=true; end;
  if not denied then raise exception 'duplicate open'; end if;
  foreach col in array array['title','options','require_sign_in'] loop
    denied:=false;
    begin execute format('update creator_polls set %I=%s where id=$1',col,
      case col when 'title' then quote_literal('Changed') when 'options' then quote_literal('[{"id":"c","text":"New"},{"id":"b","text":"Wait"}]')||'::jsonb' else 'true' end) using live.id;
    exception when check_violation then denied:=true; end;
    if not denied then raise exception 'open field changed: %',col; end if;
  end loop;
  if confirm_creator_poll(live.id,creator,entity,'Act.')->>'outcome' is distinct from 'refused_poll' then raise exception 'live poll'; end if;
  update creator_polls set status='cancelled' where id=live.id;
  if confirm_creator_poll(live.id,creator,entity,'Act.')->>'outcome' is distinct from 'refused_poll' then raise exception 'cancelled poll'; end if;
  if confirm_creator_poll(poll.id,owner_id,entity,'Act.')->>'outcome' is distinct from 'refused_actor' then raise exception 'wrong actor'; end if;
  update profiles set creator_enabled=false where id=creator;
  if confirm_creator_poll(poll.id,creator,entity,'Act.')->>'outcome' is distinct from 'refused_actor' then raise exception 'disabled'; end if;
  update profiles set creator_enabled=true where id=creator;
  delete from story_members where story_id=story and user_id=creator;
  if confirm_creator_poll(poll.id,creator,entity,'Act.')->>'outcome' is distinct from 'refused_actor' then raise exception 'lost membership'; end if;
  insert into story_members(story_id,user_id,role) values(story,creator,'player');
  update entities set controlled_by=owner_id where id=entity;
  if confirm_creator_poll(poll.id,creator,entity,'Act.')->>'outcome' is distinct from 'refused_actor' then raise exception 'lost control'; end if;
  update entities set controlled_by=creator where id=entity;
  set local role service_role;
  response:=confirm_creator_poll(poll.id,creator,entity,'Act.');
  reset role;
  accepted:=(response->'submission'->>'id')::uuid;
  if response->>'outcome' is distinct from 'success' or not exists(select 1 from submissions where id=accepted and content='Act.'
    and proposals='{"text":"Act."}' and not take_as_fact and source_creator_poll_id=poll.id)
    or (select submission_id from creator_polls where id=poll.id) is distinct from accepted then raise exception 'atomic acceptance'; end if;
  if confirm_creator_poll(poll.id,creator,entity,'Act.')->>'outcome' is distinct from 'repeat' then raise exception 'open repeat'; end if;
  if confirm_creator_poll(poll.id,creator,entity,'Changed.')->>'outcome' is distinct from 'conflict'
    or confirm_creator_poll(poll.id,creator,foreign_entity,'Act.')->>'outcome' is distinct from 'conflict' then raise exception 'conflict'; end if;
  select to_jsonb(s) into original from submissions s where id=accepted;
  set local role service_role;
  foreach col in array array['content','proposals','take_as_fact','turn_id','entity_id','user_id','source_creator_poll_id','updated_at','id'] loop
    denied:=false;
    begin execute format('update submissions set %I=%s where id=$1',col,
      case col when 'content' then quote_literal('Changed') when 'proposals' then quote_literal('{"text":"Changed"}')||'::jsonb'
      when 'take_as_fact' then 'true' when 'updated_at' then 'updated_at + interval ''1 second''' else 'gen_random_uuid()' end) using accepted;
    exception when check_violation then denied:=true; end;
    if not denied then raise exception 'service edited poll field: %',col; end if;
  end loop;
  reset role;
  foreach client in array array[owner_id,gm,creator] loop
    perform set_config('request.jwt.claim.sub',client::text,true);
    set local role authenticated;
    denied:=false;
    begin update submissions set content='Changed' where id=accepted; get diagnostics n=row_count; denied:=n=0;
    exception when check_violation or insufficient_privilege then denied:=true; end;
    if not denied then raise exception 'client edited poll'; end if;
    reset role;
  end loop;
  if (select to_jsonb(s) from submissions s where id=accepted) is distinct from original then raise exception 'intent changed'; end if;
  insert into submissions(story_id,turn_id,user_id,content) values(story,target.id,creator,'Ordinary') returning id into ordinary;
  denied:=false;
  begin update submissions set source_creator_poll_id=live.id where id=ordinary;
  exception when check_violation then denied:=true; end;
  if not denied then raise exception 'ordinary acquired source'; end if;
  select * into claim from begin_turn_moderation(target.id,owner_id,true);
  perform complete_turn_moderation(target.id,owner_id,claim.moderation_claim,'pass','Safe.');
  response:=confirm_creator_poll(poll.id,creator,entity,'Act.');
  if response->>'outcome' is distinct from 'repeat' or (response->'submission'->>'id')::uuid<>accepted then raise exception 'locked repeat'; end if;
  insert into creator_polls(story_id,creator_id,turn_id,entity_id,title,options,status)
    values(story,creator,target.id,entity,'New result',poll.options,'closed') returning * into pending;
  foreach desired in array array['locked','generating','validating','published'] loop
    if desired='generating' then perform claim_moderated_generation(target.id,owner_id);
    elsif desired<>'locked' then update turns set status=desired where id=target.id; end if;
    if confirm_creator_poll(pending.id,creator,entity,'New.')->>'outcome' is distinct from 'refused_state' then raise exception 'frozen state: %',desired; end if;
  end loop;
  proof:=moderation_submission_hash(target.id);
  -- The source clears only when its poll is gone (round 3): delete the poll.
  delete from creator_polls where id=poll.id;
  if not exists(select 1 from submissions where id=accepted and source_creator_poll_id is null) then raise exception 'source not cleared by poll delete'; end if;
  if moderation_submission_hash(target.id)<>proof then raise exception 'source in hash'; end if;
  -- ROLLBACK does not execute deferred constraints: exercise them explicitly.
  set constraints all immediate;
  if exists(select 1 from submissions s where s.source_creator_poll_id is not null
    and not exists(select 1 from creator_polls p where p.id=s.source_creator_poll_id)) then
    raise exception 'dangling poll source at block end'; end if;
  set constraints all deferred;
  raise notice 'Creator schema, grants, RLS read matrix, scope, immutability and confirmation OK.';
end;
$$;

do $$
declare actor uuid:=gen_random_uuid(); story uuid:=gen_random_uuid(); entity uuid:=gen_random_uuid();
  target turns; claim turns; poll creator_polls; response jsonb;
begin
  insert into auth.users(id,email) values(actor,actor::text||'@failed.invalid');
  insert into profiles(id,username,creator_enabled) values(actor,'failed_'||left(actor::text,8),true);
  insert into stories(id,owner_id,title,content_rating) values(story,actor,'Failed','teen');
  insert into story_members(story_id,user_id,role) values(story,actor,'owner');
  insert into entities(id,story_id,type,name,data,controlled_by) values(entity,story,'character','Actor','{}',actor);
  insert into turns(story_id,turn_number) values(story,1) returning * into target;
  insert into submissions(story_id,turn_id,user_id,content) values(story,target.id,actor,'Original');
  select * into claim from begin_turn_moderation(target.id,actor,true);
  perform complete_turn_moderation(target.id,actor,claim.moderation_claim,'pass','Safe.');
  update turns set status='failed' where id=target.id;
  select * into claim from begin_turn_moderation(target.id,actor,false);
  insert into creator_polls(story_id,creator_id,turn_id,entity_id,title,options,status,opened_at,closes_at)
    values(story,actor,target.id,entity,'Expired','[{"id":"a","text":"Act"},{"id":"b","text":"Wait"}]','open',
      clock_timestamp()-interval '120 seconds',clock_timestamp()-interval '60 seconds') returning * into poll;
  alter table creator_poll_votes disable trigger creator_poll_votes_guard;
  insert into creator_poll_votes(poll_id,voter_digest,option_id,created_at) values
    (poll.id,repeat('d',64),'a',clock_timestamp()-interval '90 seconds'),(poll.id,repeat('e',64),'b',clock_timestamp()-interval '90 seconds');
  alter table creator_poll_votes enable trigger creator_poll_votes_guard;
  if confirm_creator_poll(poll.id,actor,entity,'New.')->>'outcome' is distinct from 'refused_state' then raise exception 'live claim bypass'; end if;
  if not exists(select 1 from creator_polls where id=poll.id and status='closed' and counts='{"a":1,"b":1}' and winning_option is null) then raise exception 'lazy close tie'; end if;
  perform complete_turn_moderation(target.id,actor,claim.moderation_claim,'pass','Safe.');
  response:=confirm_creator_poll(poll.id,actor,entity,'New.');
  if response->>'outcome' is distinct from 'success' then raise exception 'failed acceptance'; end if;
  if not exists(select 1 from turns where id=target.id and status='failed' and moderation_status is null
    and moderation_input_hash is null and failure_reason='moderation_pending') then raise exception 'failed proof retained'; end if;
  if confirm_creator_poll(poll.id,actor,entity,'New.')->>'outcome' is distinct from 'repeat' then raise exception 'failed repeat'; end if;
  -- ROLLBACK does not execute deferred constraints: exercise them explicitly.
  set constraints all immediate;
  if exists(select 1 from submissions s where s.source_creator_poll_id is not null
    and not exists(select 1 from creator_polls p where p.id=s.source_creator_poll_id)) then
    raise exception 'dangling poll source at block end'; end if;
  set constraints all deferred;
  raise notice 'Failed acceptance/invalidation, live moderation claim refusal and lazy close tie OK.';
end;
$$;

-- Every cell starts with an accepted poll action and an independent story.
do $$
declare owner_id uuid:=gen_random_uuid(); creator uuid; story uuid; entity uuid; desired text; operation text;
  target turns; claim turns; poll creator_polls; chapter chapters; response jsonb; accepted uuid; snapshot jsonb;
begin
  insert into auth.users(id,email) values(owner_id,owner_id::text||'@lifecycle.invalid');
  foreach desired in array array['open','failed','locked','published'] loop
    foreach operation in array array['account','entity','story','orphan_turn','archive_delete'] loop
      creator:=gen_random_uuid(); story:=gen_random_uuid(); entity:=gen_random_uuid();
      insert into auth.users(id,email) values(creator,creator::text||'@lifecycle.invalid');
      insert into profiles(id,username,creator_enabled) values(creator,'delete_'||left(creator::text,8),true);
      insert into stories(id,owner_id,title,content_rating) values(story,owner_id,'Lifecycle '||desired||operation,'teen');
      insert into story_members(story_id,user_id,role) values(story,owner_id,'owner'),(story,creator,'player');
      insert into entities(id,story_id,type,name,data,controlled_by) values(entity,story,'character','Actor','{}',creator);
      insert into turns(story_id,turn_number) values(story,1) returning * into target;
      insert into creator_viewer_links(story_id,creator_id,viewer_token_hash,overlay_token_hash)
        values(story,creator,encode(sha256(convert_to(story::text||'viewer','UTF8')),'hex'),encode(sha256(convert_to(story::text||'overlay','UTF8')),'hex'));
      insert into creator_polls(story_id,creator_id,turn_id,entity_id,title,options,status)
        values(story,creator,target.id,entity,'Remove parent','[{"id":"a","text":"Act"},{"id":"b","text":"Wait"}]','closed') returning * into poll;
      response:=confirm_creator_poll(poll.id,creator,entity,'Keep this action.');
      if response->>'outcome' is distinct from 'success' then raise exception 'fixture acceptance'; end if;
      accepted:=(response->'submission'->>'id')::uuid;
      alter table creator_poll_votes disable trigger creator_poll_votes_guard;
      insert into creator_poll_votes(poll_id,voter_digest,option_id) values(poll.id,repeat('f',64),'a');
      alter table creator_poll_votes enable trigger creator_poll_votes_guard;
      if desired<>'open' then
        select * into claim from begin_turn_moderation(target.id,owner_id,true);
        perform complete_turn_moderation(target.id,owner_id,claim.moderation_claim,'pass','Safe.');
      end if;
      if desired='failed' then update turns set status='failed' where id=target.id; end if;
      if desired='published' then
        perform claim_moderated_generation(target.id,owner_id);
        update turns set status='validating' where id=target.id;
        select * into chapter from publish_chapter(target.id,'Published action.');
      end if;
      select to_jsonb(t) into snapshot from turns t where id=target.id;
      if operation='account' then delete from auth.users where id=creator;
        -- Force deferred checks after the complete delete statement/cascade,
        -- before another fixture or rollback could conceal a dangling pointer.
        set constraints all immediate;
        if exists(select 1 from submissions s where s.source_creator_poll_id is not null
          and not exists(select 1 from creator_polls p where p.id=s.source_creator_poll_id)) then
          raise exception 'dangling poll source after delete: % %',desired,operation; end if;
        set constraints all deferred;

      elsif operation='entity' then delete from entities where id=entity;
        -- Force deferred checks after the complete delete statement/cascade,
        -- before another fixture or rollback could conceal a dangling pointer.
        set constraints all immediate;
        if exists(select 1 from submissions s where s.source_creator_poll_id is not null
          and not exists(select 1 from creator_polls p where p.id=s.source_creator_poll_id)) then
          raise exception 'dangling poll source after delete: % %',desired,operation; end if;
        set constraints all deferred;

      elsif operation='story' then delete from stories where id=story;
        -- Force deferred checks after the complete delete statement/cascade,
        -- before another fixture or rollback could conceal a dangling pointer.
        set constraints all immediate;
        if exists(select 1 from submissions s where s.source_creator_poll_id is not null
          and not exists(select 1 from creator_polls p where p.id=s.source_creator_poll_id)) then
          raise exception 'dangling poll source after delete: % %',desired,operation; end if;
        set constraints all deferred;

      elsif operation='orphan_turn' then
        if desired='published' then
          delete from chapters where id=chapter.id;
          -- Force deferred checks after the complete delete statement/cascade,
          -- before another fixture or rollback could conceal a dangling pointer.
          set constraints all immediate;
          if exists(select 1 from submissions s where s.source_creator_poll_id is not null
            and not exists(select 1 from creator_polls p where p.id=s.source_creator_poll_id)) then
            raise exception 'dangling poll source after delete: % %',desired,operation; end if;
          set constraints all deferred;

          perform delete_orphan_turn(target.id,owner_id);
          -- Force deferred checks after the complete delete statement/cascade,
          -- before another fixture or rollback could conceal a dangling pointer.
          set constraints all immediate;
          if exists(select 1 from submissions s where s.source_creator_poll_id is not null
            and not exists(select 1 from creator_polls p where p.id=s.source_creator_poll_id)) then
            raise exception 'dangling poll source after delete: % %',desired,operation; end if;
          set constraints all deferred;

        else
          -- The public cleanup RPC requires published; test the underlying FK
          -- action directly for chapterless turns in the other three states.
          delete from turns where id=target.id;
          -- Force deferred checks after the complete delete statement/cascade,
          -- before another fixture or rollback could conceal a dangling pointer.
          set constraints all immediate;
          if exists(select 1 from submissions s where s.source_creator_poll_id is not null
            and not exists(select 1 from creator_polls p where p.id=s.source_creator_poll_id)) then
            raise exception 'dangling poll source after delete: % %',desired,operation; end if;
          set constraints all deferred;

        end if;
      else
        if desired<>'published' then
          -- Imported/legacy chapter at a live turn: chapter deletion preserves
          -- nonpublished turns, so their original action must survive.
          insert into chapters(story_id,turn_id,turn_number,turn_mode,prose)
            values(story,target.id,1,'action','Imported.') returning * into chapter;
        end if;
        perform archive_chapter(chapter.id,owner_id);
        perform delete_chapter(chapter.id,owner_id);
        -- Force deferred checks after the complete delete statement/cascade,
        -- before another fixture or rollback could conceal a dangling pointer.
        set constraints all immediate;
        if exists(select 1 from submissions s where s.source_creator_poll_id is not null
          and not exists(select 1 from creator_polls p where p.id=s.source_creator_poll_id)) then
          raise exception 'dangling poll source after delete: % %',desired,operation; end if;
        set constraints all deferred;

      end if;
      if operation in ('account','entity') or (operation='archive_delete' and desired<>'published') then
        if not exists(select 1 from submissions where id=accepted and content='Keep this action.'
          and proposals='{"text":"Keep this action."}' and not take_as_fact) then raise exception 'intent removed: % %',desired,operation; end if;
        if operation in ('account','entity') and (select to_jsonb(t) from turns t where id=target.id) is distinct from snapshot then raise exception 'proof/turn changed: % %',desired,operation; end if;
        if operation='account' and not exists(select 1 from submissions where id=accepted and user_id is null and source_creator_poll_id is null) then raise exception 'account detach'; end if;
        if operation='entity' and not exists(select 1 from submissions where id=accepted and entity_id is null and source_creator_poll_id=poll.id) then raise exception 'entity detach'; end if;
      else
        if exists(select 1 from submissions where id=accepted) then raise exception 'deleted turn retained action'; end if;
      end if;
      if operation='orphan_turn' or (operation='archive_delete' and desired='published') then
        if not exists(select 1 from creator_polls where id=poll.id and turn_id is null and submission_id is null) then raise exception 'nonowning poll pointers'; end if;
      end if;
      if operation in ('account','story') and (exists(select 1 from creator_polls where id=poll.id)
        or exists(select 1 from creator_poll_votes where poll_id=poll.id)
        or exists(select 1 from creator_viewer_links where story_id=story)) then raise exception 'owned data survived'; end if;
    end loop;
  end loop;
  -- ROLLBACK does not execute deferred constraints: exercise them explicitly.
  set constraints all immediate;
  if exists(select 1 from submissions s where s.source_creator_poll_id is not null
    and not exists(select 1 from creator_polls p where p.id=s.source_creator_poll_id)) then
    raise exception 'dangling poll source at block end'; end if;
  set constraints all deferred;
  raise notice 'Real account/entity/story/orphan/archive-delete matrix in open/failed/locked/published OK.';
end;
$$;

-- Block 4 (round 3): detach rule, vote validation, deadline-filtered tally, hash columns.
do $$
declare owner_id uuid:=gen_random_uuid(); creator uuid:=gen_random_uuid(); gm uuid:=gen_random_uuid();
  player uuid:=gen_random_uuid(); spectator uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid();
  story uuid:=gen_random_uuid(); entity uuid:=gen_random_uuid(); client uuid; col text; n integer;
  target turns; poll creator_polls; vp creator_polls; sub uuid; response jsonb; denied boolean; opts jsonb;
begin
  opts:='[{"id":"a","text":"Act"},{"id":"b","text":"Wait"}]';
  insert into auth.users(id,email) select u,u::text||'@round3.invalid' from unnest(array[owner_id,creator,gm,player,spectator,outsider]) u;
  insert into profiles(id,username,creator_enabled) values(creator,'r3_'||left(creator::text,8),true);
  insert into stories(id,owner_id,title,content_rating) values(story,owner_id,'Round3','teen');
  insert into story_members(story_id,user_id,role) values(story,owner_id,'owner'),(story,creator,'player'),
    (story,gm,'gm'),(story,player,'player'),(story,spectator,'spectator');
  insert into entities(id,story_id,type,name,data,controlled_by) values(entity,story,'character','Actor','{}',creator);
  insert into turns(story_id,turn_number) values(story,1) returning * into target;
  insert into creator_viewer_links(story_id,creator_id,viewer_token_hash,overlay_token_hash)
    values(story,creator,repeat('7',64),repeat('8',64));

  -- Finding 1: privileged detach while the poll exists is refused; after delete it is null.
  insert into creator_polls(story_id,creator_id,turn_id,entity_id,title,options,status)
    values(story,creator,target.id,entity,'Detach',opts,'closed') returning * into poll;
  response:=confirm_creator_poll(poll.id,creator,entity,'Keep this.');
  sub:=(response->'submission'->>'id')::uuid;
  if response->>'outcome' is distinct from 'success' then raise exception 'r3 fixture acceptance'; end if;
  denied:=false;
  begin update submissions set source_creator_poll_id=null where id=sub;
  exception when check_violation then denied:=true; end;
  if not denied then raise exception 'r3 detach while poll exists'; end if;
  denied:=false;
  begin update submissions set source_creator_poll_id=null,user_id=null,entity_id=null where id=sub;
  exception when check_violation then denied:=true; end;
  if not denied then raise exception 'r3 combined detach while poll exists'; end if;
  update submissions set user_id=null,entity_id=null where id=sub;
  delete from creator_polls where id=poll.id;
  set constraints all immediate;
  if not exists(select 1 from submissions where id=sub and source_creator_poll_id is null and content='Keep this.'
    and proposals='{"text":"Keep this."}') then raise exception 'r3 source after poll delete'; end if;
  set constraints all deferred;

  -- Finding 2a: vote validation.
  for col in select unnest(array['draft','closed','cancelled']) loop
    insert into creator_polls(story_id,creator_id,turn_id,entity_id,title,options,status)
      values(story,creator,target.id,entity,'V '||col,opts,'draft') returning * into vp;
    if col='closed' then
      update creator_polls set status='open',opened_at=clock_timestamp(),closes_at=clock_timestamp()+interval '60 seconds' where id=vp.id;
      update creator_polls set status='closed' where id=vp.id;
    elsif col='cancelled' then update creator_polls set status='cancelled' where id=vp.id; end if;
    denied:=false;
    begin insert into creator_poll_votes(poll_id,voter_digest,option_id) values(vp.id,repeat('1',64),'a');
    exception when check_violation then denied:=true; end;
    if not denied then raise exception 'r3 vote accepted on % poll',col; end if;
  end loop;
  insert into creator_polls(story_id,creator_id,turn_id,entity_id,title,options,status,opened_at,closes_at)
    values(story,creator,target.id,entity,'Open',opts,'open',clock_timestamp(),clock_timestamp()+interval '60 seconds') returning * into vp;
  denied:=false;
  begin insert into creator_poll_votes(poll_id,voter_digest,option_id) values(vp.id,repeat('2',64),'zzz');
  exception when check_violation then denied:=true; end;
  if not denied then raise exception 'r3 unknown option accepted'; end if;
  insert into creator_poll_votes(poll_id,voter_digest,option_id) values(vp.id,repeat('3',64),'a');
  denied:=false;
  begin update creator_poll_votes set option_id='b' where poll_id=vp.id;
  exception when check_violation then denied:=true; end;
  if not denied then raise exception 'r3 vote updated'; end if;
  -- A separate poll whose deadline has already passed: a late vote is refused.
  update creator_polls set status='cancelled' where id=vp.id;
  insert into creator_polls(story_id,creator_id,turn_id,entity_id,title,options,status,opened_at,closes_at)
    values(story,creator,target.id,entity,'Late',opts,'open',clock_timestamp()-interval '120 seconds',
      clock_timestamp()-interval '60 seconds') returning * into vp;
  denied:=false;
  begin insert into creator_poll_votes(poll_id,voter_digest,option_id) values(vp.id,repeat('4',64),'b');
  exception when check_violation then denied:=true; end;
  if not denied then raise exception 'r3 late vote accepted'; end if;

  -- Finding 2b: rows written by another path (trigger off): late and unknown rows do not count.
  alter table creator_poll_votes disable trigger creator_poll_votes_guard;
  insert into creator_poll_votes(poll_id,voter_digest,option_id,created_at) values
    (vp.id,repeat('5',64),'b',clock_timestamp()),(vp.id,repeat('6',64),'b',clock_timestamp()),
    (vp.id,repeat('7',64),'zzz',clock_timestamp()-interval '90 seconds'),
    (vp.id,repeat('9',64),'a',clock_timestamp()-interval '90 seconds');
  alter table creator_poll_votes enable trigger creator_poll_votes_guard;
  response:=confirm_creator_poll(vp.id,creator,entity,'Tally.');
  if response->>'outcome' is distinct from 'success' then raise exception 'r3 tally confirm: %',response; end if;
  if not exists(select 1 from creator_polls where id=vp.id and status='closed' and counts='{"a":1,"b":0}' and winning_option='a')
    then raise exception 'r3 tally counted late/unknown votes: %',(select counts::text||coalesce(winning_option,'null') from creator_polls where id=vp.id); end if;

  -- Finding 3: hash columns unreadable by authenticated; other columns readable by creator, owner, GM.
  foreach client in array array[owner_id,creator,gm] loop
    perform set_config('request.jwt.claim.sub',client::text,true);
    set local role authenticated;
    select count(*) into n from (select story_id,creator_id,created_at,rotated_at,revoked_at,overlay_rotated_at,overlay_revoked_at
      from creator_viewer_links where story_id=story) q;
    if n<>1 then raise exception 'r3 link columns read'; end if;
    foreach col in array array['viewer_token_hash','overlay_token_hash','*'] loop
      denied:=false;
      begin execute format('select %s from creator_viewer_links where story_id=$1',col) using story;
      exception when insufficient_privilege then denied:=true; end;
      if not denied then raise exception 'r3 hash column readable: %',col; end if;
    end loop;
    reset role;
  end loop;
  foreach client in array array[player,spectator,outsider] loop
    perform set_config('request.jwt.claim.sub',client::text,true);
    set local role authenticated;
    select count(*) into n from creator_viewer_links where story_id=story;
    if n<>0 then raise exception 'r3 non-reader sees links'; end if;
    reset role;
  end loop;
  set local role anon;
  denied:=false;
  begin perform 1 from creator_viewer_links; exception when insufficient_privilege then denied:=true; end;
  reset role;
  if not denied then raise exception 'r3 anon link read'; end if;

  set constraints all immediate;
  set constraints all deferred;
  raise notice 'Round 3: source detach rule, vote validation, deadline tally and hash column privileges OK.';
end;
$$;
rollback;

-- Optional two-session checks: Manager prepares disposable COMMITTED fixtures
-- and replaces :poll/:creator/:entity/:turn/:owner (rolled-back UUIDs above
-- cannot be used). No concurrent test has been run by the Builder.
-- A: BEGIN; SELECT id FROM creator_polls WHERE id=:'poll' FOR UPDATE;
-- B: SELECT confirm_creator_poll(:'poll', :'creator', :'entity', 'Action.'); -- waits
-- A: COMMIT; -- B succeeds; identical B repeats; different text conflicts.
-- Turn-first, closed unaccepted poll and an open turn with an ordinary action:
-- A: BEGIN; SELECT begin_turn_moderation(:'turn', :'owner', true);
-- B: SELECT confirm_creator_poll(:'poll', :'creator', :'entity', 'Action.'); -- waits
-- A: COMMIT; -- B returns refused_state, no pointer installed.
-- Insert-first, another open turn and closed unaccepted poll:
-- A: BEGIN; SELECT confirm_creator_poll(:'poll', :'creator', :'entity', 'Action.');
-- B: SELECT begin_turn_moderation(:'turn', :'owner', true); -- waits
-- A: COMMIT; -- B hashes the accepted action; no insertion occurs after lock.
