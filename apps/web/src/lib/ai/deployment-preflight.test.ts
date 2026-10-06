import { describe, expect, it } from 'vitest';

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

const LOCAL_MODEL = 'ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M';
const REMOTE_MODEL = 'anthropic/claude-sonnet-4.5';

const allLocalConfig = {
  researcher: LOCAL_MODEL,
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
    expect(report.roles.every((r) => r.locality === 'local')).toBe(true);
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
    expect(report.roles.filter((r) => r.locality === 'remote')).toHaveLength(1);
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

    expect(report.roles.every((r) => r.locality === 'self-hosted-remote')).toBe(true);
    expect(report.fullyLocal).toBe(false);
  });

  it('reports not fully private when models are local but the database is hosted', () => {
    const report = buildDeploymentPreflight(allLocalConfig, {
      ...localDeps,
      supabaseUrl: 'https://myproject.supabase.co',
    });

    expect(report.roles.every((r) => r.locality === 'local')).toBe(true);
    expect(report.databaseIsLocal).toBe(false);
    expect(report.fullyLocal).toBe(false);
  });

  it('always reports embedder as remote, regardless of other roles', () => {
    const report = buildDeploymentPreflight(allLocalConfig, localDeps);

    expect(report.embedderIsRemote).toBe(true);
  });
});
