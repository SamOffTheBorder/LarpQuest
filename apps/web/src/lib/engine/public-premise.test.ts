import { describe, expect, it } from 'vitest';

import { premiseBlurb, publicPremise } from './public-premise';

const SECRET = 'SECRET-TRIGGER-TEXT';

const ledger = {
  otherKey: 'x',
  premise: {
    title: 'A Title',
    tldr: 'Short.',
    setting: 'A place.',
    openingSituation: 'It begins.',
    toneGuidance: 'Grim.',
    hooks: [{ description: 'hook', gate: SECRET }],
    unknownField: SECRET,
    cast: [
      {
        name: 'Ann',
        description: 'Public bio',
        role: 'npc',
        privateTrigger: { summary: SECRET, trigger: SECRET },
        extra: SECRET,
      },
      { name: 'Bad' },
      'junk',
    ],
  },
};

describe('publicPremise', () => {
  it('returns only the allowlisted fields and drops triggers and unknown keys', () => {
    const result = publicPremise(ledger);
    expect(result).toEqual({
      title: 'A Title',
      tldr: 'Short.',
      setting: 'A place.',
      openingSituation: 'It begins.',
      toneGuidance: 'Grim.',
      cast: [{ name: 'Ann', description: 'Public bio' }],
    });
    expect(JSON.stringify(result)).not.toContain(SECRET);
  });

  it('returns null for a missing or malformed ledger', () => {
    for (const bad of [null, undefined, 'x', 3, [], {}, { premise: null }, { premise: 'x' }, { premise: [] }, { premise: {} }]) {
      expect(publicPremise(bad)).toBeNull();
    }
  });

  it('omits rejected (absent) sections and malformed fields without failing the rest', () => {
    const result = publicPremise({ premise: { tldr: 'Only this', setting: 42, toneGuidance: '   ' } });
    expect(result).toEqual({
      title: null,
      tldr: 'Only this',
      setting: null,
      openingSituation: null,
      toneGuidance: null,
      cast: [],
    });
  });

  it('blurb prefers the tldr, falls back to a truncated setting', () => {
    expect(premiseBlurb(publicPremise({ premise: { tldr: 'T', setting: 'S' } }))).toBe('T');
    const long = 'a'.repeat(400);
    const blurb = premiseBlurb(publicPremise({ premise: { setting: long } }), 50)!;
    expect(blurb.length).toBeLessThanOrEqual(51);
    expect(premiseBlurb(null)).toBeNull();
  });
});
