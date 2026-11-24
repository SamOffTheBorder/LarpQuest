export interface RandomSource {
  nextInt(minInclusive: number, maxExclusive: number): number;
}

export class DiceNotationError extends Error {
  constructor(message: string) { super(message); this.name = 'DiceNotationError'; }
}

export interface DiceNotation {
  normalized: string;
  canonical: string;
  count: number;
  sides: number;
  constant: number;
}

export function parseDiceNotation(input: string): DiceNotation {
  // The 32-character limit applies to the submitted input, including outer whitespace.
  if (input.length > 32) throw new DiceNotationError('Notation exceeds 32 characters');
  const isWhitespace = (code: number) => code === 32 || (code >= 9 && code <= 13);
  let start = 0;
  let end = input.length;
  while (start < end && isWhitespace(input.charCodeAt(start))) start++;
  while (end > start && isWhitespace(input.charCodeAt(end - 1))) end--;
  const normalized = input.slice(start, end);
  const match = /^([1-9][0-9]*)d([1-9][0-9]*)(?:([+-])(0|[1-9][0-9]*))?$/.exec(normalized);
  if (!match) throw new DiceNotationError('Invalid dice notation');
  const count = Number(match[1]);
  const sides = Number(match[2]);
  const magnitude = Number(match[4] ?? 0);
  if (count > 100 || sides < 2 || sides > 1000 || magnitude > 1000) {
    throw new DiceNotationError('Dice notation out of bounds');
  }
  const constant = magnitude === 0 ? 0 : match[3] === '-' ? -magnitude : magnitude;
  return { normalized, canonical: `${count}d${sides}${constant === 0 ? '' : constant > 0 ? `+${constant}` : constant}`, count, sides, constant };
}

export interface DiceRoll {
  notation: string;
  faces: number[];
  dieSum: number;
  constant: number;
  total: number;
  difficulty: null;
  outcome: null;
  modifiers: [];
}

export function rollDice(input: string, random: RandomSource): DiceRoll {
  const parsed = parseDiceNotation(input);
  const faces: number[] = [];
  for (let i = 0; i < parsed.count; i++) {
    const face = random.nextInt(1, parsed.sides + 1);
    if (!Number.isInteger(face) || face < 1 || face > parsed.sides) throw new RangeError('Random source returned an invalid face');
    faces.push(face);
  }
  const dieSum = faces.reduce((sum, face) => sum + face, 0);
  return { notation: parsed.canonical, faces, dieSum, constant: parsed.constant, total: dieSum + parsed.constant, difficulty: null, outcome: null, modifiers: [] };
}
