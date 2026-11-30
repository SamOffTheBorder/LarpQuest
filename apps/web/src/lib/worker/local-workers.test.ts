import { afterEach, expect, it, vi } from 'vitest';
import { localWorkersEnabled } from './local-workers';

afterEach(() => vi.unstubAllEnvs());

it('is on for local non-production runs', () => {
  vi.stubEnv('VERCEL', '');
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('STORYFORGE_LOCAL_WORKERS', '');
  expect(localWorkersEnabled()).toBe(true);
});

it('is off on Vercel or in production', () => {
  vi.stubEnv('STORYFORGE_LOCAL_WORKERS', '');
  vi.stubEnv('VERCEL', '1');
  vi.stubEnv('NODE_ENV', 'development');
  expect(localWorkersEnabled()).toBe(false);
  vi.stubEnv('VERCEL', '');
  vi.stubEnv('NODE_ENV', 'production');
  expect(localWorkersEnabled()).toBe(false);
});

it('the flag forces it on', () => {
  vi.stubEnv('VERCEL', '1');
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('STORYFORGE_LOCAL_WORKERS', '1');
  expect(localWorkersEnabled()).toBe(true);
});
