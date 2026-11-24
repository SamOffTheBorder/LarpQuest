import { describe, expect, it, vi } from 'vitest';

// deployment-preflight.ts reads serverEnv()/clientEnv, which eagerly parse
// process.env at import time — set the full env before the dynamic import
// below pulls env.ts in transitively, same as gateway.test.ts.
process.env.ENCRYPTION_MASTER_KEY ??= Buffer.alloc(32).toString('base64');
process.env.SUPABASE_SERVICE_ROLE_KEY ??= 'test-service-role-key';
process.env.NEXT_PUBLIC_SITE_URL ??= 'http://localhost:3000';
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://test.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'test-anon-key';
process.env.WORKER_SECRET ??= 'test-worker-secret-value';

const { buildDeploymentPreflight } = await import('./deployment-preflight');

it('checks bridge health only when a text role uses it', async () => {
  const { checkClaudeBridgeHealth } = await import('./deployment-preflight');
  const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ ok: true, version: '1.2.3' })));
  expect(await checkClaudeBridgeHealth(buildDeploymentPreflight({}, localDeps), { claudeBridgeUrl: 'http://bridge', fetchImpl })).toBeUndefined();
  expect(fetchImpl).not.toHaveBeenCalled();
  const report = buildDeploymentPreflight({ narrator: 'claude-code/sonnet' }, localDeps);
  expect(await checkClaudeBridgeHealth(report, { claudeBridgeUrl: 'http://bridge', fetchImpl })).toEqual({ available: true, version: '1.2.3' });
  expect(fetchImpl).toHaveBeenCalledOnce();
  expect(await checkClaudeBridgeHealth(report, { claudeBridgeUrl: 'http://bridge', fetchImpl: vi.fn(async () => { throw new Error('down'); }) })).toEqual({ available: false, step: 'Start StoryForge with storyforge-local.bat, or run node scripts/claude-bridge.mjs in apps/web' });
});
it('reports the agy image bridge as running or not running', async () => {
  const { checkAgyBridgeHealth } = await import('./deployment-preflight');
  expect(await checkAgyBridgeHealth({ agyBridgeUrl: 'http://bridge', fetchImpl: vi.fn(async () => new Response(JSON.stringify({ ok: true, kind: 'agy-image' }))) })).toEqual({ available: true });
  const down = await checkAgyBridgeHealth({ agyBridgeUrl: 'http://bridge', fetchImpl: vi.fn(async () => { throw new Error('down'); }) });
  expect(down.available).toBe(false);
  expect(down).toMatchObject({ step: expect.stringMatching(/image bridge is not running/) });
});
const { CONFIGURABLE_TEXT_ROLES, MODEL_ROLES } = await import('./roles');
const textRoles = (report: ReturnType<typeof buildDeploymentPreflight>) => report.roles.filter((r) => (CONFIGURABLE_TEXT_ROLES as readonly string[]).includes(r.role));

const LOCAL_MODEL = 'ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M';
const REMOTE_MODEL = 'anthropic/claude-sonnet-4.5';

const allLocalConfig = {
  researcher: LOCAL_MODEL,
  voice_caster: LOCAL_MODEL,
  arc_planner: LOCAL_MODEL,
  beat_checker: LOCAL_MODEL,
  character_designer: LOCAL_MODEL,
  world_builder: LOCAL_MODEL,
  narrator: LOCAL_MODEL,
  validator: LOCAL_MODEL,
  extractor: LOCAL_MODEL,
  summarizer: LOCAL_MODEL,
  gatekeeper: LOCAL_MODEL,
  moderator: LOCAL_MODEL,
};

const localDeps = {
  ollamaBaseUrl: 'http://localhost:11434',
  supabaseUrl: 'http://localhost:54321',
  siteUrl: 'http://localhost:3000',
};

describe('deployment preflight', () => {
  it('reports fully local when every role, the database, and the origin are all local', () => {
    const report = buildDeploymentPreflight(allLocalConfig, localDeps);

    expect(report.fullyLocal).toBe(true);
    expect(textRoles(report).every((r) => r.locality === 'local')).toBe(true);
    expect(report.databaseIsLocal).toBe(true);
    expect(report.siteOriginIsLocal).toBe(true);
  });

  it('names a specific remote role rather than reporting one aggregate status', () => {
    const report = buildDeploymentPreflight(
      { ...allLocalConfig, gatekeeper: REMOTE_MODEL },
      localDeps,
    );

    expect(report.fullyLocal).toBe(false);
    const gatekeeper = report.roles.find((r) => r.role === 'gatekeeper');
    expect(gatekeeper?.locality).toBe('remote');
    expect(textRoles(report).filter((r) => r.locality === 'remote')).toHaveLength(1);
  });

  it('surfaces a role resolved by fallback to a remote default', () => {
    const report = buildDeploymentPreflight({}, localDeps);

    const narrator = report.roles.find((r) => r.role === 'narrator');
    expect(narrator?.locality).toBe('remote');
    expect(narrator?.usedFallback).toBe(true);
  });

  it('distinguishes a local-provider model on a non-loopback host as self-hosted-remote', () => {
    const report = buildDeploymentPreflight(allLocalConfig, {
      ...localDeps,
      ollamaBaseUrl: 'http://192.168.1.50:11434',
    });

    expect(textRoles(report).every((r) => r.locality === 'self-hosted-remote')).toBe(true);
    expect(report.fullyLocal).toBe(false);
  });

  it('reports not fully private when models are local but the database is hosted', () => {
    const report = buildDeploymentPreflight(allLocalConfig, {
      ...localDeps,
      supabaseUrl: 'https://myproject.supabase.co',
    });

    expect(textRoles(report).every((r) => r.locality === 'local')).toBe(true);
    expect(report.databaseIsLocal).toBe(false);
    expect(report.fullyLocal).toBe(false);
  });

  it('always reports embedder as remote, regardless of other roles', () => {
    const report = buildDeploymentPreflight(allLocalConfig, localDeps);

    expect(report.embedderIsRemote).toBe(true);
  });
});

it('reports an ineligible role instead of throwing', async () => {
  const { EXPERIMENTAL_MODELS } = await import('./roles');
  const report = buildDeploymentPreflight({ narrator: EXPERIMENTAL_MODELS[0].id }, localDeps);
  expect(report.roles.find((r) => r.role === 'narrator')?.refusal).toMatch(/experimental.*role narrator/i);
});


it('reports every role and surfaces a refused hidden embedder override', () => {
  const report = buildDeploymentPreflight({ embedder: 'TYPESAFE/JEV-ROUTER', narrator: 'ordinary/writer' }, localDeps);
  expect(report.roles.map((r) => r.role)).toEqual([...MODEL_ROLES]);
  expect(report.roles.find((r) => r.role === 'embedder')?.refusal).toMatch(/experimental.*role embedder/i);
});
