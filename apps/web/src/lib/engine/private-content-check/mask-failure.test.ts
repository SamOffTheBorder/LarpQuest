import { describe, expect, it, vi } from 'vitest';

vi.mock('../../markdown/gm-notes', () => ({
  extractGmNotes: () => ({ notes: [{ text: 'a note that is not in the prose' }] }),
}));

import { matchPrivateContent } from './index';

describe('fail closed', () => {
  it('returns check-failed when a GM note cannot be located', () => {
    const r = matchPrivateContent({ prose: 'Some prose.', gmOnlySources: [{ id: 'a', text: 'x' }], publicTexts: [], publicEntityNames: [] });
    expect(r.status).toBe('check-failed');
    expect(r.failure).toBe('gm-note-mask');
    expect(r.findings).toEqual([]);
  });
});
