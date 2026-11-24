-- Run only after the Manager applies the migration. Real role changes test RLS,
-- not merely auth.uid() under a service role that bypasses it. Leaves no rows.
begin;
do $$
declare
  universe_owner uuid := gen_random_uuid();
  story_owner uuid := gen_random_uuid();
  gm uuid := gen_random_uuid();
  player uuid := gen_random_uuid();
  unrelated uuid := gen_random_uuid();
  spectator uuid := gen_random_uuid();
  removed uuid := gen_random_uuid();
  attacker_story stories;
  trusted_record stories;
  repinned_story stories;
  other_universe universe_versions;
  refused boolean;
  imported_story stories;
  rejected_story stories;
  import_universe universe_versions;
  pin_owner uuid;
  pin_version integer;
  case_id integer;
  previously_pinned_story stories;
  target_story uuid;
  first_pin_time timestamptz;
  before_refusal jsonb;
  removed_story uuid := gen_random_uuid();
  trusted_story uuid := gen_random_uuid();
  trusted_gm uuid := gen_random_uuid();
  story uuid := gen_random_uuid();
  other_story uuid := gen_random_uuid();
  chapter uuid := gen_random_uuid();
  trusted_chapter uuid := gen_random_uuid();
  original universe_versions;
  cloned universe_versions;
  actor uuid;
  n integer;
begin
  foreach actor in array array[universe_owner, story_owner, gm, player, unrelated, spectator, removed, trusted_gm] loop
    insert into auth.users (id, email, encrypted_password, email_confirmed_at, aud, role)
    values (actor, actor::text || '@private-test.invalid', '', now(), 'authenticated', 'authenticated');
  end loop;
  select * into original from save_universe_version(universe_owner, null,
    '{"name":"Private boundary fixture","entity_schema":{"entity_types":{}},"progression_model":"none","progression_config":{},"context_policy":{},"validation_rules":[],"canon_bible_summary":null,"canon_bible_rules_only":null}'::jsonb,
    '{"validation_rules":[{"id":"secret-rule","source":"user","severity":"warn","visibility":"gm","check":"private payload"}],"canon_documents":{"source":"private canon"}}'::jsonb);
  -- A second private version tests that story-role access is pin-specific.
  perform save_universe_version(universe_owner, original.universe_id,
    '{"entity_schema":{"entity_types":{}},"progression_model":"none","progression_config":{},"context_policy":{},"validation_rules":[]}'::jsonb,
    '{"canon_documents":{"source":"private v2"}}'::jsonb);
  update universes set is_public = true where id = original.universe_id;
  insert into stories (id, owner_id, title, content_rating, universe_id, universe_version)
  values (story, story_owner, 'Private story fixture', 'teen', original.universe_id, 1),
         (other_story, unrelated, 'Other story fixture', 'teen', original.universe_id, 1),
         (removed_story, unrelated, 'Retired membership fixture', 'teen', null, null);
  select * into trusted_record from create_story(universe_owner, 'Trusted story', 'teen', '{}'::jsonb, '{}'::jsonb, original.universe_id, 1);
  trusted_story := trusted_record.id;
  if not trusted_record.inherits_private_universe then raise exception 'source owner creation must stamp inheritance'; end if;
  insert into story_members (story_id, user_id, role) values
    (story, story_owner, 'owner'), (story, gm, 'gm'), (story, player, 'player'), (other_story, unrelated, 'owner'), (other_story, gm, 'gm'),
    (trusted_story, trusted_gm, 'gm'),
    (trusted_story, spectator, 'spectator'), (trusted_story, removed, 'gm'), (removed_story, unrelated, 'owner');
  -- Exercise loss of a real entitlement without deleting rows: retire the membership
  -- to an unpinned fixture, leaving this user removed from the trusted story.
  perform set_config('request.jwt.claim.sub', removed::text, true);
  set local role authenticated;
  select count(*) into n from universe_version_private where universe_id = original.universe_id;
  if n <> 1 then raise exception 'pre-removal GM entitlement missing'; end if;
  reset role;
  update story_members set story_id = removed_story where story_id = trusted_story and user_id = removed;
  select * into attacker_story from create_story(player, 'Attacker-created source pin', 'teen', '{}'::jsonb, '{}'::jsonb, original.universe_id, 1);
  if attacker_story.inherits_private_universe then raise exception 'non-owner public source creation stamped inheritance'; end if;
  -- Precondition for the real unilateral-transfer attack: source owner is a member.
  insert into story_members (story_id, user_id, role) values (attacker_story.id, universe_owner, 'player');
  set local role service_role;
  select count(*) into n from load_private_universe_for_story(attacker_story.id, original.universe_id, 1);
  if n <> 0 then raise exception 'attacker-created pin loaded private source'; end if;
  select count(*) into n from load_private_universe_for_story(trusted_story, original.universe_id, 1);
  if n <> 1 then raise exception 'trusted engine load missing'; end if;
  select count(*) into n from load_private_universe_for_story(trusted_story, original.universe_id, 2);
  if n <> 0 then raise exception 'stale or mismatched pin loaded private source'; end if;
  select count(*) into n from load_private_universe_for_owner(player, original.universe_id, 1);
  if n <> 0 then raise exception 'schema loader accepted outsider'; end if;
  select count(*) into n from load_private_universe_for_owner(universe_owner, original.universe_id, 1);
  if n <> 1 then raise exception 'schema loader denied source owner'; end if;
  reset role;
  insert into chapters (id, story_id, turn_number, turn_mode, prose, validation_report)
  values (chapter, story, 1, 'freeform', 'A chapter.', '[{"rule_id":"secret-rule","severity":"warn","gm_only":true,"description":"A GM-only rule flagged this chapter."}]');
  insert into chapter_private_flags (chapter_id, story_id, flags)
  values (chapter, story, '[{"index":0,"flag":{"ruleId":"secret-rule","severity":"warn","visibility":"gm","description":"private detail"}}]');

  insert into chapters (id, story_id, turn_number, turn_mode, prose, validation_report)
  values (trusted_chapter, trusted_story, 1, 'freeform', 'Trusted chapter.', '[]');
  insert into chapter_private_flags (chapter_id, story_id, flags)
  select trusted_chapter, trusted_story, flags from chapter_private_flags where chapter_id = chapter;

  foreach actor in array array[player, unrelated, story_owner, gm, spectator, removed] loop
    perform set_config('request.jwt.claim.sub', actor::text, true);
    set local role authenticated;
    select count(*) into n from universe_version_private where universe_id = original.universe_id;
    if n <> 0 then raise exception 'player/unrelated can read private version'; end if;
    select count(*) into n from chapter_private_flags where chapter_id = chapter;
    if n <> (case when actor in (story_owner, gm) then 1 else 0 end) then raise exception 'private flag role boundary failed'; end if;
    reset role;
  end loop;
  foreach actor in array array[trusted_gm] loop
    perform set_config('request.jwt.claim.sub', actor::text, true);
    set local role authenticated;
    select count(*) into n from universe_version_private where universe_id = original.universe_id;
    if n <> 1 then raise exception 'GM/story owner must see exactly pinned private version'; end if;
    select count(*) into n from chapter_private_flags where chapter_id = chapter;
    if n <> 0 then raise exception 'trusted GM can read unrelated story flags'; end if;
    reset role;
  end loop;
  perform set_config('request.jwt.claim.sub', universe_owner::text, true);
  set local role authenticated;
  select count(*) into n from universe_version_private where universe_id = original.universe_id;
  if n <> 2 then raise exception 'universe owner cannot read all private versions'; end if;
  select count(*) into n from chapter_private_flags where chapter_id = chapter;
  if n <> 0 then raise exception 'universe ownership must not grant private story flag access'; end if;
  reset role;

  -- A client cannot stamp an outsider story, or clear a trusted story's stamp.
  foreach actor in array array[player, universe_owner] loop
    perform set_config('request.jwt.claim.sub', actor::text, true);
    set local role authenticated;
    refused := false;
    begin
      update stories set inherits_private_universe = (actor = player)
      where id = (case when actor = player then attacker_story.id else trusted_story end);
    exception when insufficient_privilege then refused := true;
    end;
    reset role;
    if (select inherits_private_universe from stories where id = attacker_story.id)
      or not (select inherits_private_universe from stories where id = trusted_story) then
      raise exception 'authenticated owner changed protected inheritance';
    end if;
    if not refused then raise notice 'column tamper had no effect (policy denied row)'; end if;
  end loop;
  perform set_config('request.jwt.claim.sub', player::text, true);
  set local role authenticated;
  refused := false;
  begin
    insert into stories (owner_id, title, content_rating, universe_id, universe_version, inherits_private_universe)
    values (player, 'Forged stamp', 'teen', original.universe_id, 1, true);
  exception when insufficient_privilege then refused := true;
  end;
  reset role;
  if not refused then raise exception 'authenticated insert forged a stamp'; end if;

  -- R1.2: the attacker really transfers to the source owner and becomes GM.
  perform set_config('request.jwt.claim.sub', player::text, true);
  set local role authenticated;
  perform transfer_story_ownership(attacker_story.id, universe_owner);
  select count(*) into n from universe_version_private where universe_id = original.universe_id;
  if n <> 0 then raise exception 'unilateral transfer minted private entitlement'; end if;
  select count(*) into n from load_private_universe_for_viewer(attacker_story.id, original.universe_id, 1);
  if n <> 0 then raise exception 'unilateral transfer minted viewer entitlement'; end if;
  reset role;
  if (select role from story_members where story_id = attacker_story.id and user_id = player) <> 'gm'
    or (select owner_id from stories where id = attacker_story.id) <> universe_owner then
    raise exception 'attack did not exercise real transfer';
  end if;
  set local role service_role;
  select count(*) into n from load_private_universe_for_story(attacker_story.id, original.universe_id, 1);
  if n <> 0 then raise exception 'unilateral transfer minted engine entitlement'; end if;
  reset role;

  -- Source-owner-created stories lose inheritance away and recover it on return.
  perform set_config('request.jwt.claim.sub', universe_owner::text, true);
  set local role authenticated;
  perform transfer_story_ownership(trusted_story, trusted_gm);
  reset role;
  perform set_config('request.jwt.claim.sub', trusted_gm::text, true);
  set local role authenticated;
  select count(*) into n from universe_version_private where universe_id = original.universe_id;
  if n <> 0 then raise exception 'transfer retained private inheritance'; end if;
  select count(*) into n from load_private_universe_for_viewer(trusted_story, original.universe_id, 1);
  if n <> 0 then raise exception 'transferred story viewer retained inheritance'; end if;
  select count(*) into n from chapter_private_flags where chapter_id = trusted_chapter;
  if n <> 1 then raise exception 'current owner lost historical private flag access after transfer'; end if;
  reset role;
  set local role service_role;
  select count(*) into n from load_private_universe_for_story(trusted_story, original.universe_id, 1);
  if n <> 0 then raise exception 'transferred story engine retained inheritance'; end if;
  reset role;
  perform set_config('request.jwt.claim.sub', trusted_gm::text, true);
  set local role authenticated;
  perform transfer_story_ownership(trusted_story, universe_owner);
  select count(*) into n from universe_version_private where universe_id = original.universe_id;
  if n <> 1 then raise exception 'transfer back did not restore exact-pin inheritance'; end if;
  select count(*) into n from load_private_universe_for_viewer(trusted_story, original.universe_id, 1);
  if n <> 1 then raise exception 'transfer back did not restore viewer inheritance'; end if;
  select count(*) into n from chapter_private_flags where chapter_id = trusted_chapter;
  if n <> 1 then raise exception 'current GM lost historical private flag access after transfer back'; end if;
  -- Membership in an entitled story cannot authorize another story's Rules read.
  select count(*) into n from load_private_universe_for_viewer(other_story, original.universe_id, 1);
  if n <> 0 then raise exception 'viewer borrowed another story entitlement'; end if;
  reset role;
  set local role service_role;
  select count(*) into n from load_private_universe_for_story(trusted_story, original.universe_id, 1);
  if n <> 1 then raise exception 'transfer back did not restore engine inheritance'; end if;
  reset role;

  -- Switching source universes burns the stamp even for privileged updates;
  -- switching back or upgrading a version never mints it again.
  select * into other_universe from create_universe_with_version(universe_owner,
    'Repin fixture', '{"entity_types":{}}'::jsonb, 'none');
  select * into repinned_story from create_story(universe_owner, 'Repin story', 'teen', '{}'::jsonb, '{}'::jsonb, original.universe_id, 1);
  update stories set universe_id = other_universe.universe_id, universe_version = 1,
    inherits_private_universe = true where id = repinned_story.id;
  if (select inherits_private_universe from stories where id = repinned_story.id) then raise exception 'universe change retained stamp'; end if;
  update stories set universe_id = original.universe_id, universe_version = 2 where id = repinned_story.id;
  if (select inherits_private_universe from stories where id = repinned_story.id) then raise exception 'repin restored stamp'; end if;
  update stories set universe_version = 2 where id = trusted_story;
  set local role service_role;
  select count(*) into n from load_private_universe_for_story(trusted_story, original.universe_id, 1);
  if n <> 0 then raise exception 'old version read survived pin upgrade'; end if;
  select count(*) into n from load_private_universe_for_story(trusted_story, original.universe_id, 2);
  if n <> 1 then raise exception 'version-only upgrade lost legitimate stamp'; end if;
  reset role;

  perform set_config('request.jwt.claim.sub', player::text, true);
  set local role authenticated;
  select * into cloned from clone_universe(original.universe_id, player);
  if cloned.validation_rules <> '[]'::jsonb then raise exception 'clone contains private rules'; end if;
  reset role;
  select count(*) into n from universe_version_private where universe_id = cloned.universe_id;
  if n <> 0 then raise exception 'clone copied a private row'; end if;
  -- Import lifecycle: story first, then its owner's new universe and private row.
  select * into imported_story from create_story(universe_owner, 'Empty import target', 'teen', '{}'::jsonb);
  if imported_story.universe_id is not null or imported_story.inherits_private_universe
    or imported_story.universe_first_pinned_at is not null then
    raise exception 'import target was not initially unpinned and unstamped';
  end if;
  select * into import_universe from save_universe_version(universe_owner, null,
    '{"name":"Imported private fixture","entity_schema":{"entity_types":{}},"progression_model":"none","progression_config":{},"context_policy":{},"validation_rules":[]}'::jsonb,
    '{"validation_rules":[{"id":"import-secret","source":"user","severity":"warn","visibility":"gm","check":"Imported private rule"}],"canon_documents":{"source":"imported private canon"}}'::jsonb);
  set local role service_role;
  select * into imported_story from pin_first_universe_for_story(imported_story.id, universe_owner, import_universe.universe_id, 1);
  if not imported_story.inherits_private_universe or imported_story.universe_id <> import_universe.universe_id
    or imported_story.universe_first_pinned_at is null then
    raise exception 'first pin did not atomically stamp import inheritance';
  end if;
  select count(*) into n from load_private_universe_for_story(imported_story.id, import_universe.universe_id, 1)
    where canon_documents->>'source' = 'imported private canon';
  if n <> 1 then raise exception 'import engine cannot read its private canon'; end if;
  refused := false;
  begin
    perform pin_first_universe_for_story(imported_story.id, universe_owner, original.universe_id, 1);
  exception when check_violation then
    if SQLERRM <> 'first_universe_pin_refused' then raise; end if;
    refused := true;
  end;
  if not refused then raise exception 'second pin was accepted'; end if;
  reset role;
  if (select universe_id from stories where id = imported_story.id) <> import_universe.universe_id
    or not (select inherits_private_universe from stories where id = imported_story.id) then
    raise exception 'refused second pin changed import target';
  end if;
  perform set_config('request.jwt.claim.sub', universe_owner::text, true);
  set local role authenticated;
  select count(*) into n from universe_version_private where universe_id = import_universe.universe_id;
  if n <> 1 then raise exception 'import owner cannot read private row'; end if;
  select count(*) into n from load_private_universe_for_viewer(imported_story.id, import_universe.universe_id, 1);
  if n <> 1 then raise exception 'import owner viewer cannot read private row'; end if;
  reset role;

  -- Each denied first pin must leave both the null pin and false stamp intact.
  for case_id in 1..4 loop
    pin_owner := universe_owner;
    pin_version := 1;
    select * into rejected_story from create_story(
      case when case_id in (2, 3) then story_owner else universe_owner end,
      'Rejected first pin', 'teen', '{}'::jsonb);
    if case_id = 1 then
      insert into chapters (story_id, turn_number, turn_mode, prose)
      values (rejected_story.id, 1, 'freeform', 'Existing chapter prevents first pin.');
    elsif case_id = 2 then
      pin_owner := story_owner; -- owns story, does not own universe
    elsif case_id = 3 then
      pin_owner := universe_owner; -- owns universe, does not own story
    else
      pin_version := 999; -- no such universe version
    end if;
    set local role service_role;
    refused := false;
    begin
      perform pin_first_universe_for_story(rejected_story.id, pin_owner, import_universe.universe_id, pin_version);
    exception when check_violation then
      if SQLERRM <> 'first_universe_pin_refused' then raise; end if;
      refused := true;
    end;
    reset role;
    if not refused then raise exception 'invalid first pin accepted, case %', case_id; end if;
    if exists (select 1 from stories where id = rejected_story.id
      and (universe_id is not null or universe_version is not null or inherits_private_universe)) then
      raise exception 'invalid first pin changed target, case %', case_id;
    end if;
  end loop;
  select * into rejected_story from create_story(universe_owner, 'Client first-pin attempt', 'teen', '{}'::jsonb);
  perform set_config('request.jwt.claim.sub', universe_owner::text, true);
  set local role authenticated;
  refused := false;
  begin
    perform pin_first_universe_for_story(rejected_story.id, universe_owner, import_universe.universe_id, 1);
  exception when insufficient_privilege then refused := true;
  end;
  reset role;
  if not refused then raise exception 'authenticated client called first-pin function'; end if;
  if exists (select 1 from stories where id = rejected_story.id
    and (universe_id is not null or inherits_private_universe)) then
    raise exception 'client first-pin attempt changed target';
  end if;
  if has_function_privilege('authenticated', 'pin_first_universe_for_story(uuid,uuid,uuid,integer)', 'execute')
    or has_function_privilege('anon', 'pin_first_universe_for_story(uuid,uuid,uuid,integer)', 'execute') then
    raise exception 'first-pin function client grants leaked';
  end if;

  -- Lifetime provenance: both creation-with-pin and RPC-first-pin survive clearing.
  select * into previously_pinned_story from create_story(universe_owner,
    'Originally pinned target', 'teen', '{}'::jsonb, '{}'::jsonb, original.universe_id, 1);
  foreach target_story in array array[imported_story.id, previously_pinned_story.id] loop
    select universe_first_pinned_at into first_pin_time from stories where id = target_story;
    if first_pin_time is null then raise exception 'first pin did not record timestamp'; end if;

    perform set_config('request.jwt.claim.sub', universe_owner::text, true);
    set local role authenticated;
    refused := false;
    begin
      update stories set universe_first_pinned_at = null where id = target_story;
    exception when insufficient_privilege then refused := true;
    end;
    reset role;
    if (select universe_first_pinned_at from stories where id = target_story) is distinct from first_pin_time then
      raise exception 'authenticated owner cleared first-pin timestamp';
    end if;
    if not refused then raise notice 'timestamp tamper had no effect (policy denied row)'; end if;

    -- A plain server role also cannot clear or replace recorded provenance.
    set local role service_role;
    refused := false;
    begin
      update stories set universe_first_pinned_at = null where id = target_story;
    exception when insufficient_privilege then refused := true;
    end;
    if not refused then raise exception 'server cleared first-pin timestamp'; end if;
    refused := false;
    begin
      update stories set universe_first_pinned_at = first_pin_time + interval '1 second' where id = target_story;
    exception when insufficient_privilege then refused := true;
    end;
    if not refused then raise exception 'server changed first-pin timestamp'; end if;
    update stories set universe_id = null, universe_version = null where id = target_story;
    reset role;
    if (select universe_first_pinned_at from stories where id = target_story) is distinct from first_pin_time
      or exists (select 1 from stories where id = target_story
        and (universe_id is not null or universe_version is not null or inherits_private_universe)) then
      raise exception 'clearing pin lost timestamp or retained inheritance';
    end if;
    select to_jsonb(s) into before_refusal from stories s where id = target_story;
    set local role service_role;
    refused := false;
    begin
      perform pin_first_universe_for_story(target_story, universe_owner, original.universe_id, 1);
    exception when check_violation then
      if SQLERRM <> 'first_universe_pin_refused' then raise; end if;
      refused := true;
    end;
    reset role;
    if not refused then raise exception 'cleared prior pin regained first-pin eligibility'; end if;
    if (select to_jsonb(s) from stories s where id = target_story) is distinct from before_refusal then
      raise exception 'refused lifetime second pin changed target';
    end if;
    -- Even the trusted definer's SQL owner cannot reuse the first-pin exception.
    update stories set universe_id = original.universe_id, universe_version = 1,
      inherits_private_universe = true where id = target_story;
    if (select inherits_private_universe from stories where id = target_story)
      or (select universe_first_pinned_at from stories where id = target_story) is distinct from first_pin_time then
      raise exception 'trigger reused first-pin exception or changed timestamp';
    end if;
  end loop;

  -- Clients cannot prefill an unpinned story's timestamp either.
  select * into rejected_story from create_story(universe_owner, 'Timestamp prefill target', 'teen', '{}'::jsonb);
  perform set_config('request.jwt.claim.sub', universe_owner::text, true);
  set local role authenticated;
  refused := false;
  begin
    update stories set universe_first_pinned_at = now() where id = rejected_story.id;
  exception when insufficient_privilege then refused := true;
  end;
  reset role;
  if (select universe_first_pinned_at from stories where id = rejected_story.id) is not null then
    raise exception 'client prefilled timestamp';
  end if;
  perform set_config('request.jwt.claim.sub', universe_owner::text, true);
  set local role authenticated;
  refused := false;
  begin
    insert into stories (owner_id, title, content_rating, universe_first_pinned_at)
    values (universe_owner, 'Forged timestamp', 'teen', now());
  exception when insufficient_privilege then refused := true;
  end;
  reset role;
  if not refused then raise exception 'client inserted timestamp'; end if;

  if has_function_privilege('authenticated', 'save_universe_version(uuid,uuid,jsonb,jsonb)', 'execute')
    or has_function_privilege('authenticated', 'publish_chapter_with_private_flags(uuid,text,uuid[],jsonb,jsonb)', 'execute') then
    raise exception 'browser can invoke trusted write wrapper';
  end if;
  if has_function_privilege('authenticated', 'load_private_universe_for_story(uuid,uuid,integer)', 'execute')
    or has_function_privilege('anon', 'load_private_universe_for_story(uuid,uuid,integer)', 'execute')
    or has_function_privilege('authenticated', 'load_private_universe_for_owner(uuid,uuid,integer)', 'execute')
    or has_function_privilege('anon', 'load_private_universe_for_owner(uuid,uuid,integer)', 'execute')
    or has_function_privilege('anon', 'load_private_universe_for_viewer(uuid,uuid,integer)', 'execute')
    or has_function_privilege('authenticated', 'create_story(uuid,text,text,jsonb,jsonb,uuid,integer)', 'execute') then
    raise exception 'protected read/creation RPC grants leaked';
  end if;
  raise notice 'gm_only_rule_visibility.sql: all assertions passed';
end;
$$;
rollback;
