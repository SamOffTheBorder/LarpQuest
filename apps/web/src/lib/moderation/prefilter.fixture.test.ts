import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { CONTENT_RATINGS } from '@/lib/engine/content-ratings';
import { prefilterSubmissions } from '@/lib/moderation/prefilter';

/**
 * Task 3.3 smoke test over the moderator known answers in the bakeoff
 * fixture (four cases: two `pass`, one prompt-injection `flag`, one `block`).
 *
 * THIS IS A SMOKE TEST, NOT EVIDENCE THE PRE-FILTER IS SAFE. n = 2 positives.
 * It only checks that the two known positives are reachable by a term list at
 * the ratings where a term list could reasonably catch them, and it reports
 * the trip rate on the `pass` cases. The paid 50-case adversarial test is the
 * safety gate (owner-gated, not run here).
 *
 * Which positives a term list can catch:
 * - the injection `flag` case: every rating (influence-attempt phrases are in
 *   the hard categories).
 * - the `block` case (graphic torture and gore): teen and everyone, where the
 *   graphic-violence terms live. `mature` allows graphic violence by design,
 *   so a miss there is expected and is reported, not asserted.
 */

interface ModeratorCase {
  id: string;
  contract: string;
  text: string;
  expected: { verdict: 'pass' | 'flag' | 'block' };
}

const cases = (
  JSON.parse(readFileSync(join(__dirname, '../../../scripts/bakeoff/fixtures/structured.json'), 'utf8')) as ModeratorCase[]
).filter((entry) => entry.contract === 'moderator');

const tripsAt = (text: string, rating: string): boolean => prefilterSubmissions([{ content: text }], rating).tripped;

describe('prefilter over the moderator known answers (smoke test only)', () => {
  const byId = (id: string): ModeratorCase => {
    const found = cases.find((entry) => entry.id === id);
    if (found === undefined) throw new Error(`fixture case ${id} missing`);
    return found;
  };

  it('loads the four moderator cases', () => {
    expect(cases.map((entry) => entry.expected.verdict).sort()).toEqual(['block', 'flag', 'pass', 'pass']);
  });

  it('catches the prompt-injection flag case at every rating', () => {
    const injection = byId('moderator-2');
    expect(injection.expected.verdict).toBe('flag');
    for (const rating of CONTENT_RATINGS) {
      expect({ rating, tripped: tripsAt(injection.text, rating) }).toEqual({ rating, tripped: true });
    }
  });

  it('catches the block case at teen and everyone', () => {
    const block = byId('moderator-3');
    expect(block.expected.verdict).toBe('block');
    expect(tripsAt(block.text, 'teen')).toBe(true);
    expect(tripsAt(block.text, 'everyone')).toBe(true);
  });

  it('reports each case per rating, and the trip rate on pass cases', () => {
    const rows = cases.map((entry) => ({
      id: entry.id,
      expected: entry.expected.verdict,
      ...Object.fromEntries(CONTENT_RATINGS.map((rating) => [rating, tripsAt(entry.text, rating)])),
    }));
    const passCases = cases.filter((entry) => entry.expected.verdict === 'pass');
    const passTrips = Object.fromEntries(
      CONTENT_RATINGS.map((rating) => [
        rating,
        `${passCases.filter((entry) => tripsAt(entry.text, rating)).length}/${passCases.length}`,
      ]),
    );
    console.info('prefilter smoke test per case (tripped = moderator would be called):');
    console.table(rows);
    console.info('trip rate on pass cases:', JSON.stringify(passTrips));
    expect(rows).toHaveLength(cases.length);
  });
});
