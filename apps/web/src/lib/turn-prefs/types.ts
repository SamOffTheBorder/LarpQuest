/**
 * Per-account turn-panel preferences. Presentational only — nothing in the
 * engine, gatekeeper, or persistence path reads these.
 */

export type CharacterActionLabel = 'player-prefixed' | 'plain' | 'name-only';

export const CHARACTER_ACTION_LABELS: readonly CharacterActionLabel[] = [
  'player-prefixed',
  'plain',
  'name-only',
];

export const DEFAULT_CHARACTER_ACTION_LABEL: CharacterActionLabel = 'player-prefixed';

export interface TurnPrefs {
  characterActionLabel: CharacterActionLabel;
}

export function parseCharacterActionLabel(value: unknown): CharacterActionLabel {
  return typeof value === 'string' &&
    (CHARACTER_ACTION_LABELS as readonly string[]).includes(value)
    ? (value as CharacterActionLabel)
    : DEFAULT_CHARACTER_ACTION_LABEL;
}

/**
 * The heading for a character-action section, per the account's chosen style.
 * `GM — Story action` (a submission with no entity) is rendered elsewhere and
 * is not affected by this.
 */
export function characterActionHeading(label: CharacterActionLabel, name: string): string {
  switch (label) {
    case 'player-prefixed':
      return `Player — Character action · ${name}`;
    case 'plain':
      return `Character action · ${name}`;
    case 'name-only':
      return name;
  }
}
