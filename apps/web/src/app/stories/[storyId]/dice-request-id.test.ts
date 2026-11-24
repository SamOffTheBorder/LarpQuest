import { expect, it } from 'vitest';
import { nextRequestId } from './dice-request-id';
it('retains uncertain requests and replaces definite results', () => {
  expect(nextRequestId('old', 'unknown', () => 'new')).toBe('old');
  expect(nextRequestId('old', 'ok', () => 'new')).toBe('new');
  expect(nextRequestId('old', 'refused', () => 'new')).toBe('new');
});
