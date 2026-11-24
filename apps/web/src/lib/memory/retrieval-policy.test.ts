import { describe, expect, it } from 'vitest';
import { shouldSkipRetrieval } from './retrieval-policy';

describe('shouldSkipRetrieval', () => {
  it.each([
    ['openai/text-embedding-3-small', false, true],
    ['openai/text-embedding-3-small', true, false],
    ['ollama/example', false, false],
    ['ollama/example', true, false],
  ])('%s with key %s: %s', (model, hasKey, expected) => {
    expect(shouldSkipRetrieval(model, hasKey)).toBe(expected);
  });
});
