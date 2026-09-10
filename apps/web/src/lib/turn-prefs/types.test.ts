import { describe, expect, it } from 'vitest';

import {
  characterActionHeading,
  DEFAULT_CHARACTER_ACTION_LABEL,
  parseCharacterActionLabel,
} from '@/lib/turn-prefs/types';

describe('characterActionHeading', () => {
  it('player-prefixed', () => {
    expect(characterActionHeading('player-prefixed', 'Sammy Uchiha')).toBe(
      'Player — Character action · Sammy Uchiha',
    );
  });

  it('plain', () => {
    expect(characterActionHeading('plain', 'Sammy Uchiha')).toBe('Character action · Sammy Uchiha');
  });

  it('name-only', () => {
    expect(characterActionHeading('name-only', 'Sammy Uchiha')).toBe('Sammy Uchiha');
  });
});

describe('parseCharacterActionLabel', () => {
  it('accepts the three valid values', () => {
    expect(parseCharacterActionLabel('player-prefixed')).toBe('player-prefixed');
    expect(parseCharacterActionLabel('plain')).toBe('plain');
    expect(parseCharacterActionLabel('name-only')).toBe('name-only');
  });

  it('falls back to the default for anything else', () => {
    expect(parseCharacterActionLabel('gm-prefixed')).toBe(DEFAULT_CHARACTER_ACTION_LABEL);
    expect(parseCharacterActionLabel(null)).toBe(DEFAULT_CHARACTER_ACTION_LABEL);
    expect(parseCharacterActionLabel(42)).toBe(DEFAULT_CHARACTER_ACTION_LABEL);
  });
});
