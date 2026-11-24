import { expect, it, vi } from 'vitest';

vi.mock('@/lib/env', () => ({ serverEnv: () => ({}), clientEnv: {} }));

it('rejects malformed Claude values at creation and model update schemas', async () => {
  const { createStoryInputSchema } = await import('@/lib/engine/stories');
  const { modelConfigSchema } = await import('./roles');
  expect(createStoryInputSchema.safeParse({ title: 'Story', contentRating: 'teen', modelConfig: { narrator: 'claude-code/sonnet' } }).success).toBe(true);
  expect(createStoryInputSchema.safeParse({ title: 'Story', contentRating: 'teen', modelConfig: { narrator: 'claude-code/' } }).success).toBe(false);
  expect(modelConfigSchema.safeParse({ tiers: { writer: 'claude-code/sonnet@turbo' } }).success).toBe(false);
});
