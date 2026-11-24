import { describe, expect, it } from 'vitest';
import { DiceNotationError, parseDiceNotation, rollDice } from './dice-notation';

describe('dice notation', () => {
  it.each(['1d2', '100d1000+1000', '1d6-1000', '2d6+0', '2d6-0', '\t2d6+3\r\n'])('round trips %s', value => {
    const parsed = parseDiceNotation(value);
    expect(parseDiceNotation(parsed.canonical).canonical).toBe(parsed.canonical);
  });
  it.each(['', 'd20', '0d6', '01d6', '1d01', '1d0', '1d6+01', '2D6', '2d6+1d4', '2 d6', '2d6 +1', '2d6.5', '2d6*2', '2d6!', '2d6kh1', '2d6\u00a0', 'process.exit()', '1d6++1', '1d6+-1', '1d6+1+1', '1d6+', '+1d6', '-1d6', '1d6-00', '1d6+0001', '１d6', '1d\t6', '1d\n6', '1d6\0'])('rejects syntax %s without drawing', input => {
    let draws = 0;
    expect(() => rollDice(input, { nextInt: () => { draws++; return 1; } })).toThrow('Invalid dice notation');
    expect(draws).toBe(0);
  });
  it('preserves normalized input and canonicalizes signed zero', () => {
    expect(parseDiceNotation(' 2d6-0 ').normalized).toBe('2d6-0');
    expect(parseDiceNotation('2d6-0').canonical).toBe('2d6');
  });
  it('records ordered faces and unbound outcome', () => {
    const faces = [2, 5];
    expect(rollDice('2d6+3', { nextInt: () => faces.shift()! })).toEqual({ notation: '2d6+3', faces: [2, 5], dieSum: 7, constant: 3, total: 10, difficulty: null, outcome: null, modifiers: [] });
  });
  it.each([['100d1000+1000', 100, 1000, 1000], ['100d1000-1000', 100, 1000, -1000], ['1d2', 1, 2, 0], ['1d6+1000', 1, 6, 1000], ['1d6-1000', 1, 6, -1000]] as const)('parses exact boundaries %s', (input, count, sides, constant) => {
    expect(parseDiceNotation(input)).toEqual({ normalized: input, canonical: input, count, sides, constant });
  });
  it.each(['1d1', '101d6', '1d1001', '1d6+1001', '1d6-1001'])('reports bounds specifically for %s', input => {
    expect(() => parseDiceNotation(input)).toThrow('Dice notation out of bounds');
    try { parseDiceNotation(input); } catch (e) { expect(e).toBeInstanceOf(DiceNotationError); expect((e as Error).name).toBe('DiceNotationError'); }
  });
  it('limits raw input before trimming and handles ASCII edge whitespace including VT', () => {
    expect(parseDiceNotation(' '.repeat(29) + '1d2').canonical).toBe('1d2');
    expect(() => parseDiceNotation(' '.repeat(30) + '1d2')).toThrow('Notation exceeds 32 characters');
    for (const c of ['\t', '\n', '\v', '\f', '\r', ' ']) {
      expect(parseDiceNotation(c + '2d6').canonical).toBe('2d6');
      expect(parseDiceNotation('2d6' + c).canonical).toBe('2d6');
    }
    for (const c of ['\u00a0', '\u2003', '\u001c']) expect(() => parseDiceNotation(c + '2d6')).toThrow('Invalid dice notation');
    const long = '2d6' + ' \t'.repeat(30000) + 'x';
    const start = performance.now();
    expect(() => parseDiceNotation(long)).toThrow('Notation exceeds 32 characters');
    expect(performance.now() - start).toBeLessThan(50);
  });
  it('draws exactly in order with the right bounds and rejects bad faces without returning a partial result', () => {
    const calls: number[][] = []; const values = [3, 1, 5];
    expect(rollDice('3d6', { nextInt(min, max) { calls.push([min, max]); return values.shift()!; } }).faces).toEqual([3, 1, 5]);
    expect(calls).toEqual([[1, 7], [1, 7], [1, 7]]);
    for (const bad of [0, 7, 1.5, NaN]) {
      let calls = 0;
      expect(() => rollDice('3d6', { nextInt() { calls++; return calls === 2 ? bad : 1; } })).toThrow('Random source returned an invalid face');
      expect(calls).toBe(2);
    }
  });
});
