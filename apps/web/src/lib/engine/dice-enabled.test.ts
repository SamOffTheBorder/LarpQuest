import { describe, expect, it } from 'vitest';

import { DICE_OFF_MESSAGE, isDiceEnabled } from './dice-enabled';

describe('isDiceEnabled', () => {
  it.each([undefined, null, {}, { dice: {} }, { dice: { enabled: 'true' } }, { dice: { enabled: 1 } }, { dice: null }, { dice: { enabled: false } }, 'on', []])('is off for %j', (config) => {
    expect(isDiceEnabled(config)).toBe(false);
  });
  it('is on only for dice.enabled === true and ignores other keys', () => {
    expect(isDiceEnabled({ dice: { enabled: true } })).toBe(true);
    expect(isDiceEnabled({ media: { illustration: true }, dice: { hiddenAudience: 'gm_only', enabled: true } })).toBe(true);
  });
  it('has the agreed refusal message', () => expect(DICE_OFF_MESSAGE).toBe('Dice is turned off for this story'));
});
