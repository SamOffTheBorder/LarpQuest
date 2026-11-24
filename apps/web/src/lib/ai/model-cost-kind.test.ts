import { describe, expect, it } from 'vitest';

import { modelCostKind } from './model-cost-kind';

describe('modelCostKind', () => {
  it('marks a plain OpenRouter slug as paid', () => {
    const info = modelCostKind('anthropic/claude-sonnet-4.5');
    expect(info.kind).toBe('paid');
    expect(info.route).toBe('openrouter');
  });
  it('marks a :free OpenRouter slug as free, distinct from paid', () => {
    const info = modelCostKind('meta-llama/llama-3.3-70b-instruct:free');
    expect(info.kind).toBe('free');
    expect(info.tag).not.toBe(modelCostKind('openai/gpt-5').tag);
  });
  it('marks the free router as free', () => {
    expect(modelCostKind('openrouter/free').kind).toBe('free');
  });
  it('marks an id in the live free catalog as free even without :free', () => {
    expect(modelCostKind('vendor/zero-priced', ['vendor/zero-priced']).kind).toBe('free');
    expect(modelCostKind('vendor/zero-priced').kind).toBe('paid');
  });
  it('marks claude-code/ as subscription', () => {
    expect(modelCostKind('claude-code/sonnet@medium')).toMatchObject({ kind: 'subscription', route: 'claude-subscription' });
  });
  it('marks ollama/ as local', () => {
    expect(modelCostKind('ollama/qwen3:8b')).toMatchObject({ kind: 'local', route: 'ollama' });
  });
  it('never shows an unknown prefix or empty id as free', () => {
    expect(modelCostKind('mystery').kind).toBe('unknown');
    expect(modelCostKind('').kind).toBe('unknown');
    expect(modelCostKind('weird:free').kind).toBe('unknown');
  });
});
