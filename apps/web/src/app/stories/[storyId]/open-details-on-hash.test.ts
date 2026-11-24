import { describe, expect, it } from 'vitest';
import { safeHashId } from './open-details-on-hash';

describe('safeHashId', () => {
  it('strips the # and decodes', () => {
    expect(safeHashId('#my%20section')).toBe('my section');
  });
  it('returns empty for empty hash', () => {
    expect(safeHashId('')).toBe('');
    expect(safeHashId('#')).toBe('');
  });
  it('ignores a malformed hash instead of throwing', () => {
    expect(safeHashId('#%')).toBe('');
    expect(safeHashId('#%E0%A4%A')).toBe('');
  });
});
