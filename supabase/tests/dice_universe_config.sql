-- Rolls back on its own; run with psql -v ON_ERROR_STOP=1 -q < supabase/tests/dice_universe_config.sql. An outer BEGIN only warns; this file's ROLLBACK ends the outer transaction too.
begin;
do $$
declare
  owner_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
  v1 universe_versions;
  v2 universe_versions;
  v3 universe_versions;
  forked universe_versions;
  priv universe_versions;
  fn text;
  n integer;
  sig regprocedure;
  code text;
begin
  insert into auth.users (id, email, encrypted_password, email_confirmed_at, aud, role)
  select x, x::text || '@dice-universe.invalid', '', now(), 'authenticated', 'authenticated'
  from unnest(array[owner_id, other_id]) x;

  -- 1. No old overload: exactly one callable signature per changed function, with the new tail.
  foreach fn in array array['create_universe_with_version', 'publish_universe_version'] loop
    select count(*) into n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
      where s.nspname = 'public' and p.proname = fn;
    if n <> 1 then raise exception '% has % overloads, expected 1', fn, n; end if;
    select count(*) into n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
      where s.nspname = 'public' and p.proname = fn and p.pronargs = 11
        and pg_get_function_identity_arguments(p.oid) like '%p_resolution_model text, p_resolution_config jsonb';
    if n <> 1 then raise exception '% does not end with the dice settings', fn; end if;
  end loop;
  foreach fn in array array['save_universe_version', 'clone_universe'] loop
    select count(*) into n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
      where s.nspname = 'public' and p.proname = fn;
    if n <> 1 then raise exception '% has % overloads, expected 1', fn, n; end if;
  end loop;

  -- 2. Security definer, fixed search_path, grants (service role only; clone also authenticated).
  for sig in
    select p.oid::regprocedure from pg_proc p join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'public' and p.proname in
      ('create_universe_with_version','publish_universe_version','save_universe_version','clone_universe')
  loop
    if not (select prosecdef from pg_proc where oid = sig) then raise exception '% is not security definer', sig; end if;
    if (select proconfig from pg_proc where oid = sig) is distinct from array['search_path=public, pg_temp'] then
      raise exception '% search_path is %', sig, (select proconfig from pg_proc where oid = sig);
    end if;
    if has_function_privilege('anon', sig, 'execute') then raise exception '% callable by anon', sig; end if;
    if not has_function_privilege('service_role', sig, 'execute') then raise exception '% not callable by service_role', sig; end if;
    if has_function_privilege('authenticated', sig, 'execute') <> (sig::text like 'clone_universe%') then
      raise exception '% authenticated grant is wrong', sig;
    end if;
    if exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
               where p.oid = sig and a.grantee = 0) then
      raise exception '% is executable by PUBLIC', sig;
    end if;
  end loop;

  -- Exercise grants with actual caller roles and JWT claims.
  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  foreach fn in array array[
    format($q$select create_universe_with_version(%L, 'x', '{}'::jsonb, 'none')$q$, owner_id),
    format($q$select publish_universe_version(%L, %L, '{}'::jsonb, 'none')$q$, owner_id, owner_id),
    format($q$select save_universe_version(%L, null, '{}'::jsonb, '{}'::jsonb)$q$, owner_id)
  ] loop
    foreach code in array array['authenticated', 'anon'] loop
      execute format('set local role %I', code);
      begin
        execute fn;
        raise exception 'forbidden call succeeded: %', fn;
      exception when insufficient_privilege then null;
      end;
      reset role;
    end loop;
  end loop;
  set local role anon;
  begin
    perform clone_universe(owner_id, owner_id);
    raise exception 'anon clone succeeded';
  exception when insufficient_privilege then null;
  end;
  reset role;

  -- 3. Callers that pass nothing get none / {}.
  select * into v1 from create_universe_with_version(owner_id, 'Dice cfg', '{"entity_types":{}}'::jsonb, 'none');
  if v1.resolution_model <> 'none' or v1.resolution_config <> '{}'::jsonb then raise exception 'create default is not none'; end if;
  select * into v2 from publish_universe_version(v1.universe_id, owner_id, '{"entity_types":{}}'::jsonb, 'none');
  if v2.version <> 2 or v2.resolution_model <> 'none' or v2.resolution_config <> '{}'::jsonb then
    raise exception 'publish default is not none'; end if;
  -- An explicit null means not set.
  select * into v3 from publish_universe_version(v1.universe_id, owner_id, '{"entity_types":{}}'::jsonb, 'none',
    p_resolution_model => null, p_resolution_config => null);
  if v3.resolution_model <> 'none' or v3.resolution_config <> '{}'::jsonb then raise exception 'null did not become none'; end if;

  -- 4. Settings are stored on create and on a new version; old versions are untouched.
  select * into v1 from create_universe_with_version(owner_id, 'Dice cfg 2', '{"entity_types":{}}'::jsonb, 'none',
    p_resolution_model => 'some_model', p_resolution_config => '{"a":1}'::jsonb);
  if v1.resolution_model <> 'some_model' or v1.resolution_config <> '{"a":1}'::jsonb then raise exception 'create did not store settings'; end if;
  select * into v2 from publish_universe_version(v1.universe_id, owner_id, '{"entity_types":{}}'::jsonb, 'none',
    p_resolution_model => 'other_model', p_resolution_config => '{"b":2}'::jsonb);
  if v2.version <> 2 or v2.resolution_model <> 'other_model' or v2.resolution_config <> '{"b":2}'::jsonb then
    raise exception 'publish did not store settings'; end if;
  if (select resolution_model from universe_versions where universe_id = v1.universe_id and version = 1) <> 'some_model' then
    raise exception 'version 1 was changed'; end if;

  -- 5. Fork copies the latest version's settings, still without any private row.
  insert into universe_version_private (universe_id, version, canon_documents) values (v1.universe_id, v2.version, '{"secret":"private"}'::jsonb);
  update universes set is_public = true where id = v1.universe_id;
  select * into forked from clone_universe(v1.universe_id, other_id);
  if forked.resolution_model <> 'other_model' or forked.resolution_config <> '{"b":2}'::jsonb then
    raise exception 'fork did not copy settings'; end if;
  if forked.universe_id = v1.universe_id or (select forked_from from universes where id = forked.universe_id) <> v1.universe_id then
    raise exception 'fork lineage lost'; end if;
  if exists (select 1 from universe_version_private where universe_id = forked.universe_id) then
    raise exception 'fork has a private row'; end if;

  -- 6. The private wrapper passes the settings through, and defaults when they are absent.
  select * into priv from save_universe_version(owner_id, null,
    '{"name":"Wrapped","entity_schema":{"entity_types":{}},"progression_model":"none","progression_config":{},"context_policy":{},"validation_rules":[],"resolution_model":"wrapped_model","resolution_config":{"c":3}}'::jsonb,
    '{"canon_documents":{"s":"p"}}'::jsonb);
  if priv.resolution_model <> 'wrapped_model' or priv.resolution_config <> '{"c":3}'::jsonb then
    raise exception 'wrapper create did not pass settings'; end if;
  select * into priv from save_universe_version(owner_id, priv.universe_id,
    '{"entity_schema":{"entity_types":{}},"progression_model":"none","progression_config":{},"context_policy":{},"validation_rules":[]}'::jsonb,
    '{"canon_documents":{"s":"p2"}}'::jsonb);
  if priv.resolution_model <> 'none' or priv.resolution_config <> '{}'::jsonb then
    raise exception 'wrapper publish default is not none'; end if;
  if not exists (select 1 from universe_version_private where universe_id = priv.universe_id and version = 2) then
    raise exception 'wrapper lost its private row'; end if;
  -- Behaviour documented: version 1 above had wrapped_model, and this save omitted the keys,
  -- so the wrapper RESETS to none (it never inherits the previous version, same as the plain
  -- RPC and as the TypeScript path when it omits them). schema-editing.ts therefore passes the
  -- previous settings explicitly. Passing them carries them forward:
  select * into priv from save_universe_version(owner_id, priv.universe_id,
    '{"entity_schema":{"entity_types":{}},"progression_model":"none","progression_config":{},"context_policy":{},"validation_rules":[],"resolution_model":"wrapped_model","resolution_config":{"c":3}}'::jsonb,
    '{"canon_documents":{"s":"p3"}}'::jsonb);
  if priv.resolution_model <> 'wrapped_model' or priv.resolution_config <> '{"c":3}'::jsonb then
    raise exception 'wrapper publish with keys did not carry settings'; end if;

  -- 7. Shape refusals (DR422), and the existing ownership refusal still comes first.
  foreach fn in array array[
    $q$select create_universe_with_version(%L, 'x', '{}'::jsonb, 'none', p_resolution_model => 'Bad Model')$q$,
    $q$select create_universe_with_version(%L, 'x', '{}'::jsonb, 'none', p_resolution_config => '[]'::jsonb)$q$,
    $q$select create_universe_with_version(%L, 'x', '{}'::jsonb, 'none', p_resolution_config => jsonb_build_object('k', repeat('x', 17000)))$q$
  ] loop
    begin
      execute format(fn, owner_id);
      raise exception 'create accepted bad settings: %', fn;
    exception when others then
      get stacked diagnostics code = returned_sqlstate;
      if code <> 'DR422' then raise exception 'create gave % (%) for %', code, sqlerrm, fn; end if;
    end;
  end loop;
  foreach fn in array array[
    $q$select publish_universe_version(%L, %L, '{}'::jsonb, 'none', p_resolution_model => '9bad')$q$,
    $q$select publish_universe_version(%L, %L, '{}'::jsonb, 'none', p_resolution_config => '"s"'::jsonb)$q$,
    $q$select publish_universe_version(%L, %L, '{}'::jsonb, 'none', p_resolution_config => jsonb_build_object('k', repeat('x', 17000)))$q$
  ] loop
    begin
      execute format(fn, v1.universe_id, owner_id);
      raise exception 'publish accepted bad settings: %', fn;
    exception when others then
      get stacked diagnostics code = returned_sqlstate;
      if code <> 'DR422' then raise exception 'publish gave % (%) for %', code, sqlerrm, fn; end if;
    end;
  end loop;
  begin
    perform publish_universe_version(v1.universe_id, other_id, '{}'::jsonb, 'none',
      p_resolution_model => 'Bad Model');
    raise exception 'non-owner publish succeeded';
  exception when others then
    get stacked diagnostics code = returned_sqlstate;
    if code <> '42501' then raise exception 'non-owner publish gave % (%)', code, sqlerrm; end if;
  end;
  select count(*) into n from universe_versions where universe_id = v1.universe_id;
  if n <> 2 then raise exception 'a refused call left a version behind (% rows)', n; end if;

  raise notice 'dice_universe_config.sql: all assertions passed';
end;
$$;
rollback;
