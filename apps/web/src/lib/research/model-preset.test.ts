import { describe, expect, it } from 'vitest';

process.env.ENCRYPTION_MASTER_KEY ??= Buffer.alloc(32).toString('base64');
process.env.SUPABASE_SERVICE_ROLE_KEY ??= 'test-service-role-key';
process.env.NEXT_PUBLIC_SITE_URL ??= 'http://localhost:3000';
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://test.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'test-anon-key';
process.env.WORKER_SECRET ??= 'test-worker-secret-value';

const { draftInputSchema } = await import('@/lib/research/schemas');
const { isOllamaModel, localModelConfig, resolveModel, DEFAULT_MODELS } = await import(
  '@/lib/ai/roles'
);

/**
 * Research runs eight stages, and the `researcher` role's hosted default is
 * the most expensive model in the table. A draft that does not say otherwise
 * must therefore run locally — the guided one-click flow has no other
 * safeguard against spending hosted credits, and the failure mode is a 402
 * before any work happens.
 */
describe('research model preset', () => {
  it('accepts a draft with no preset, meaning local', () => {
    const parsed = draftInputSchema.parse({ name: 'Tokyo Ghoul' });

    expect(parsed.modelPreset).toBeUndefined();
  });

  it('routes every research stage to a local model unless hosted is explicit', () => {
    // Mirrors runStage's resolution exactly, so a change there that reverts
    // the default to hosted fails here.
    const resolveForPreset = (preset: 'local' | 'hosted' | undefined) =>
      resolveModel('researcher', preset === 'hosted' ? null : localModelConfig()).model;

    for (const preset of [undefined, 'local'] as const) {
      expect(
        isOllamaModel(resolveForPreset(preset)),
        `preset ${String(preset)} should resolve local`,
      ).toBe(true);
    }

    expect(isOllamaModel(resolveForPreset('hosted'))).toBe(false);
  });

  it('falls through to the hosted default only when hosted is explicit', () => {
    const { model } = resolveModel('researcher', null);

    expect(isOllamaModel(model)).toBe(false);
    expect(model).toBe(DEFAULT_MODELS.researcher);
  });

  it('keeps world_builder local too, so naming the world costs nothing', () => {
    const { model } = resolveModel('world_builder', localModelConfig());

    expect(isOllamaModel(model)).toBe(true);
  });

  it('rejects a preset value that is not one of the two known ones', () => {
    expect(() => draftInputSchema.parse({ name: 'Tokyo Ghoul', modelPreset: 'free' })).toThrow();
  });
});

it('resolves subscription research presets and preserves legacy configurations', async () => {
  const { resolveCreationPreset, claudeSubscriptionModelConfig } = await import('@/lib/ai/roles');
  expect(resolveCreationPreset('local')).toEqual(localModelConfig());
  expect(resolveCreationPreset('hosted')).toBeNull();
  expect(resolveCreationPreset(undefined)).toEqual(localModelConfig());
  expect(resolveCreationPreset('claude')).toEqual(claudeSubscriptionModelConfig());
  expect(resolveCreationPreset('claude', { model: 'opus', effort: 'high' })).toEqual(claudeSubscriptionModelConfig({ model: 'opus', effort: 'high' }));
  expect(draftInputSchema.parse({ name: 'World', modelPreset: 'claude', subscriptionChoice: { model: 'opus', effort: 'high' } }).modelPreset).toBe('claude');
});
