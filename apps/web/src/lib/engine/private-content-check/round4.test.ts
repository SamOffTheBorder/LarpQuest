import { describe, expect, it } from 'vitest';
import { matchPrivateContent } from './index';

// Invented content only. Deterministic generators, no clock, no randomness.
const FILLER = 'The tide bell rang twice and the ferry crews coiled wet rope along the pier until dusk. ';
const SECRET = 'Beneath the lantern vault Hesper Quill keeps the cobalt ledger and a spare brass compass.';
const repeatTo = (unit: string, chars: number): string => unit.repeat(Math.ceil(chars / unit.length)).slice(0, chars);

describe('round 4: B1 secret after repetitive text in the same note', () => {
  for (const privateChars of [50_000, 200_000, 1_000_000]) {
    it(`private note ${privateChars} chars, secret last, 5k repetitive prose`, () => {
      const prose = repeatTo(FILLER, 5_000) + ' ' + SECRET;
      // Sized so the whole note, secret included, fits under the input cap.
      const noteChars = privateChars === 1_000_000 ? 1_000_000 - SECRET.length - 1 : privateChars;
      const text = repeatTo(FILLER, noteChars) + ' ' + SECRET;
      if (privateChars === 1_000_000) expect(text.length).toBe(1_000_000);
      const t0 = performance.now();
      const r = matchPrivateContent({
        prose,
        gmOnlySources: [{ id: 'note', text }],
        publicTexts: ['Harbor days are long. Nothing else is written here.'],
        publicEntityNames: [],
      });
      const ms = performance.now() - t0;
      console.log(`round4 B1 private=${privateChars}: ${ms.toFixed(0)}ms status=${r.status} reasons=${r.truncationReasons.join(',')}`);
      expect(r.status).not.toBe('check-failed');
      expect(r.status).not.toBe('clean');
      const found = r.findings.some((f) => f.sourceIds.includes('note') && f.passage.includes('cobalt ledger'));
      if (privateChars === 50_000) {
        expect(found).toBe(true);
        expect(r.truncationReasons).toEqual([]);
      } else if (privateChars === 200_000) {
        expect(found).toBe(true);
      } else {
        // At 1M the verbatim walk runs out of budget ('verbatim-steps' is recorded), so this find comes
        // from the phrase tier. It guards the phrase-tier cap fix, not the verbatim chunking.
        expect(found).toBe(true);
        expect(r.truncationReasons).toContain('verbatim-steps');
      }
      expect(ms).toBeLessThan(20_000);
    }, 60_000);
  }

  // Verbatim-only secret: every word is public (scattered, never in this order), no new capitalised
  // name, so only the verbatim tier can flag it.
  const VSECRET = 'ferry crews coiled lantern ropes beneath harbor bells until dusk fell';
  const VPUBLIC = [
    'Ferry stories are told. Crews gather at noon. Coiled shells line the beach. A lantern hangs high.',
    'Ropes dry in the sun. Beneath the boards water moves. Harbor gulls cry. Bells ring for supper.',
    'Until morning nobody sails. Dusk comes early. Fell winds blow in autumn. Ferry crews rest.',
  ].join(' ');
  for (const privateChars of [50_000, 200_000]) {
    it(`verbatim-only secret after ${privateChars} chars of repetitive text is found`, () => {
      const r = matchPrivateContent({
        prose: repeatTo(FILLER, 5_000) + ' ' + VSECRET,
        gmOnlySources: [{ id: 'note', text: repeatTo(FILLER, privateChars) + ' ' + VSECRET }],
        publicTexts: [VPUBLIC],
        publicEntityNames: [],
      });
      console.log(`round4 B1 verbatim-only private=${privateChars}: status=${r.status} reasons=${r.truncationReasons.join(',')}`);
      expect(r.status).not.toBe('check-failed');
      expect(r.findings.some((f) => f.sourceIds.includes('note') && f.passage.includes('lantern ropes beneath'))).toBe(true);
      if (privateChars === 50_000) expect(r.truncationReasons).toEqual([]);
    }, 60_000);
  }

  it('finds the secret in the middle of a 200k note too', () => {
    const half = repeatTo(FILLER, 100_000);
    const r = matchPrivateContent({
      prose: repeatTo(FILLER, 5_000) + ' ' + SECRET,
      gmOnlySources: [{ id: 'note', text: half + ' ' + SECRET + ' ' + half }],
      publicTexts: [],
      publicEntityNames: [],
    });
    expect(r.findings.some((f) => f.passage.includes('cobalt ledger'))).toBe(true);
  }, 60_000);
});

const FUNCTION_WORDS = 'the of and to a in was he it that his her she had with for on at as but they you not be is from by this have were one all we there an so said what out up them if into then no more could some when would about like time over down only'.split(' ');
const CONTENT_WORDS = Array.from({ length: 20_000 }, (_, i) => 'ka' + i.toString(36) + 'ro');

describe('round 4: B2 repetitive shared passages: the phrase cap counts distinct keys', () => {
  // What this guards: the public text, the prose and every note are rotations of one invented passage,
  // repeated to length, so each text repeats its own phrase keys many times over. Round 3 counted every
  // repeated position against the phrase cap and went incomplete ('phrase-matches'); round 4 counts
  // distinct keys per source and stays clean. Real English-like text with no such repetition did not
  // reach the round 3 cap in probing, so this test is about repetition, not about English.
  //
  // mulberry32: a sound 32-bit integer PRNG, deterministic, no cycle at this scale.
  let state = 4242;
  const rnd = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const zipf = (n: number): number => Math.max(0, Math.min(n - 1, Math.floor(Math.pow(n, rnd())) - 1));
  const czipf = (): number => {
    const r = rnd();
    return Math.min(CONTENT_WORDS.length - 1, Math.floor(Math.pow(CONTENT_WORDS.length + 50, r) * Math.pow(50, 1 - r)) - 50);
  };
  const makePassage = (chars: number): string => {
    let out = '';
    while (out.length < chars) {
      const len = 8 + Math.floor(rnd() * 12);
      const w: string[] = [];
      for (let i = 0; i < len; i++) w.push(rnd() < 0.55 ? FUNCTION_WORDS[zipf(FUNCTION_WORDS.length)]! : CONTENT_WORDS[czipf()]!);
      w[0] = w[0]!.charAt(0).toUpperCase() + w[0]!.slice(1);
      out += w.join(' ') + '. ';
    }
    return out;
  };
  const rotated = (passage: string, offset: number, chars: number): string => {
    const unit = passage.slice(offset % passage.length) + passage;
    return unit.repeat(Math.ceil(chars / unit.length) + 1).slice(0, chars);
  };

  for (const [notes, chars, proseChars] of [
    [150, 4_500, 20_000],
    [199, 4_900, 60_000],
  ] as const) {
    it(`${notes} notes of ${chars} chars, ${proseChars} prose, repetitive, no secret: clean`, () => {
      state = 4242;
      const passage = makePassage(1_000);
      expect(passage.length).toBeGreaterThan(900);
      const t0 = performance.now();
      const r = matchPrivateContent({
        prose: rotated(passage, 7, proseChars),
        gmOnlySources: Array.from({ length: notes }, (_, i) => ({ id: 'n' + i, text: rotated(passage, i * 37, chars) })),
        publicTexts: [rotated(passage, 0, 100_000)],
        publicEntityNames: [],
      });
      const ms = performance.now() - t0;
      console.log(`round4 B2 ${notes}x${chars} prose=${proseChars}: ${ms.toFixed(0)}ms status=${r.status} findings=${r.findings.length} reasons=${r.truncationReasons.join(',')}`);
      expect(r.status).toBe('clean');
      expect(r.findings).toEqual([]);
      expect(r.truncationReasons).toEqual([]);
      expect(ms).toBeLessThan(20_000);
    }, 60_000);
  }
});
