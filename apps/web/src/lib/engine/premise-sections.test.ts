import { describe, expect, it } from 'vitest';

import { rawPremiseSections } from './premise-sections';

describe('rawPremiseSections', () => {
  it('returns stored strings without any length filter, and empty for the rest', () => {
    const long = 'y'.repeat(30_000);
    expect(
      rawPremiseSections({ premise: { tldr: long, setting: 5, hooks: [{ gate: 'g' }] } }),
    ).toEqual({ tldr: long, setting: '', openingSituation: '', toneGuidance: '' });
  });

  it('handles missing or malformed ledgers', () => {
    const empty = { tldr: '', setting: '', openingSituation: '', toneGuidance: '' };
    expect(rawPremiseSections(null)).toEqual(empty);
    expect(rawPremiseSections({ premise: [] })).toEqual(empty);
  });
});
