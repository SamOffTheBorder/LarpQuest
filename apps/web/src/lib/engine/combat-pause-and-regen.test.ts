import { describe, expect, it } from 'vitest';

import {
  DEFAULT_COMBAT_PAUSE,
  DEFAULT_RESOURCE_REGEN,
  readCombatPause,
  readResourceRegen,
  registeredCombatPauseValues,
  registeredResourceRegenValues,
  resolveTurnMode,
} from '@/lib/engine/turn-modes';

const base = { contentRating: 'teen', conflictPolicy: 'narrative_priority' };

function actionPrompt(extra: Record<string, unknown>): string {
  return resolveTurnMode('action').systemPrompt({ ...base, ...extra });
}

describe('combat pause setting', () => {
  it('defaults to the turning-point behavior shipped before this setting existed', () => {
    expect(DEFAULT_COMBAT_PAUSE).toBe('turning_point');
    expect(readCombatPause(null)).toBe('turning_point');
    expect(readCombatPause({})).toBe('turning_point');
  });

  it('reads the configured value', () => {
    expect(readCombatPause({ combat_pause: 'before_first_blow' })).toBe('before_first_blow');
  });

  it('falls back for a malformed value rather than throwing', () => {
    expect(readCombatPause({ combat_pause: 42 })).toBe('turning_point');
    expect(readCombatPause({ combat_pause: '' })).toBe('turning_point');
  });

  it('tells the narrator to stop before the first blow when asked to', () => {
    const prompt = actionPrompt({ combatPause: 'before_first_blow' });

    expect(prompt).toContain('STOP BEFORE THE FIRST BLOW LANDS');
    expect(prompt).toContain('one exchange at a time');
    expect(prompt).toContain('2 to 5 player stops');
  });

  it('tells the narrator to resolve fights outright when set to never', () => {
    const prompt = actionPrompt({ combatPause: 'never' });

    expect(prompt).toContain('Resolve fights to their conclusion');
    expect(prompt).not.toContain('STOP BEFORE THE FIRST BLOW LANDS');
  });

  it('applies to every registered turn mode, not just action', () => {
    for (const mode of ['freeform', 'scene', 'investigation', 'dialogue', 'montage']) {
      expect(
        resolveTurnMode(mode).systemPrompt({ ...base, combatPause: 'before_first_blow' }),
      ).toContain('STOP BEFORE THE FIRST BLOW LANDS');
    }
  });

  it('falls back to the default instruction for an unregistered value', () => {
    expect(actionPrompt({ combatPause: 'nonsense' })).toContain('genuine dramatic turning point');
  });

  it('registers exactly the four documented values', () => {
    expect([...registeredCombatPauseValues()].sort()).toEqual([
      'before_first_blow',
      'never',
      'opening_call',
      'turning_point',
    ]);
  });
});

describe('passive resource regeneration setting', () => {
  it('defaults to off, so existing stories generate as they did before', () => {
    expect(DEFAULT_RESOURCE_REGEN).toBe('none');
    expect(readResourceRegen(null)).toBe('none');
    expect(readResourceRegen({})).toBe('none');
  });

  it('reads the configured value', () => {
    expect(readResourceRegen({ resource_regen: 'standard' })).toBe('standard');
  });

  it('adds no regeneration line at all when off', () => {
    const prompt = actionPrompt({ resourceRegen: 'none' });

    expect(prompt).not.toContain('Tracked pools recover');
    // An empty instruction must not leave a dangling bullet behind.
    expect(prompt).not.toContain('- \n');
  });

  it('describes the rate, and no-regen-during-fights, when on', () => {
    const prompt = actionPrompt({ resourceRegen: 'standard' });

    expect(prompt).toContain('roughly 10%');
    expect(prompt).toContain('none at all during a fight');
    expect(prompt).toContain('status block');
  });

  it('distinguishes the three rates', () => {
    expect(actionPrompt({ resourceRegen: 'slow' })).toContain('roughly 5%');
    expect(actionPrompt({ resourceRegen: 'standard' })).toContain('roughly 10%');
    expect(actionPrompt({ resourceRegen: 'fast' })).toContain('roughly 25%');
  });

  it('registers exactly the four documented values', () => {
    expect([...registeredResourceRegenValues()].sort()).toEqual(['fast', 'none', 'slow', 'standard']);
  });
});

describe('prompt stability', () => {
  it('leaves a story that sets neither byte-identical to before', () => {
    // Both settings absent must produce the same prompt as passing their
    // defaults explicitly — otherwise adding these settings would silently
    // change generation for every existing story.
    expect(actionPrompt({})).toBe(
      actionPrompt({ combatPause: DEFAULT_COMBAT_PAUSE, resourceRegen: DEFAULT_RESOURCE_REGEN }),
    );
  });
});
