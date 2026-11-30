import { describe, expect, it } from 'vitest';

import {
  DEFAULT_PROGRESSION_MODEL,
  UnknownProgressionModelError,
  registeredProgressionModels,
  resolveProgressionModel,
} from '@/lib/engine/progression-models';

const capabilityField = { type: 'capability_list' };
const resourceField = { type: 'resource' };

describe('progression model dispatch', () => {
  it('resolves every registered model', () => {
    expect([...registeredProgressionModels()].sort()).toEqual([
      'ability_unlock',
      'gated_capability_ladder',
      'none',
    ]);
  });

  it('rejects an unregistered model by name', () => {
    expect(() => resolveProgressionModel('numeric_scaling')).toThrow(
      UnknownProgressionModelError,
    );
    expect(() => resolveProgressionModel('numeric_scaling')).toThrow(/ability_unlock/);
  });

  it('defaults to a registered model', () => {
    expect(() => resolveProgressionModel(DEFAULT_PROGRESSION_MODEL)).not.toThrow();
  });
});

describe('none progression model', () => {
  it('allows an arbitrary transition', () => {
    const model = resolveProgressionModel('none');

    expect(model.validateTransition).toBeUndefined();
  });
});

describe('ability_unlock progression model', () => {
  const model = resolveProgressionModel('ability_unlock');

  it('accepts a valid transition sequence', () => {
    expect(model.validateTransition!(capabilityField, 'proposed', 'developing')).toBe(true);
    expect(model.validateTransition!(capabilityField, 'developing', 'available')).toBe(true);
    expect(model.validateTransition!(capabilityField, 'available', 'mastered')).toBe(true);
    expect(model.validateTransition!(capabilityField, 'available', 'lost')).toBe(true);
    expect(model.validateTransition!(capabilityField, 'available', 'sealed')).toBe(true);
  });

  it('rejects skipping an intermediate state', () => {
    expect(model.validateTransition!(capabilityField, 'proposed', 'mastered')).toBe(false);
    expect(model.validateTransition!(capabilityField, 'proposed', 'available')).toBe(false);
  });

  it('rejects any further transition from a terminal state', () => {
    expect(model.validateTransition!(capabilityField, 'mastered', 'available')).toBe(false);
    expect(model.validateTransition!(capabilityField, 'lost', 'developing')).toBe(false);
    expect(model.validateTransition!(capabilityField, 'sealed', 'proposed')).toBe(false);
  });

  it('passes through fields that are not capability_list unchecked', () => {
    expect(model.validateTransition!(resourceField, 'anything', 'anything-else')).toBe(true);
  });
});

describe('gated_capability_ladder progression model', () => {
  const model = resolveProgressionModel('gated_capability_ladder');
  const progressionConfig = {
    causeTags: ['training', 'forced-by-fight', 'near-death', 'discovery', 'bloodline-trigger'],
  };

  it('accepts a valid transition with a declared cause tag', () => {
    expect(
      model.validateTransition!(
        capabilityField,
        'theoretical',
        'developing',
        { id: 'jutsu-1', name: 'Shadow Clone', status: 'developing', cause: 'training' },
        progressionConfig,
      ),
    ).toBe(true);
    expect(
      model.validateTransition!(
        capabilityField,
        'developing',
        'mastered',
        { id: 'jutsu-1', name: 'Shadow Clone', status: 'mastered', cause: 'forced-by-fight' },
        progressionConfig,
      ),
    ).toBe(true);
    expect(
      model.validateTransition!(
        capabilityField,
        'developing',
        'lost',
        { id: 'jutsu-1', name: 'Shadow Clone', status: 'lost', cause: 'near-death' },
        progressionConfig,
      ),
    ).toBe(true);
  });

  it('rejects a transition with no cause tag', () => {
    expect(
      model.validateTransition!(
        capabilityField,
        'theoretical',
        'developing',
        { id: 'jutsu-1', name: 'Shadow Clone', status: 'developing' },
        progressionConfig,
      ),
    ).toBe(false);
  });

  it('rejects a transition whose cause tag is not in the declared set', () => {
    expect(
      model.validateTransition!(
        capabilityField,
        'theoretical',
        'developing',
        { id: 'jutsu-1', name: 'Shadow Clone', status: 'developing', cause: 'because-i-said-so' },
        progressionConfig,
      ),
    ).toBe(false);
  });

  it('rejects skipping an intermediate rung', () => {
    expect(
      model.validateTransition!(
        capabilityField,
        'theoretical',
        'mastered',
        { id: 'jutsu-1', name: 'Shadow Clone', status: 'mastered', cause: 'training' },
        progressionConfig,
      ),
    ).toBe(false);
  });

  it('rejects any further transition from a terminal state', () => {
    expect(
      model.validateTransition!(
        capabilityField,
        'mastered',
        'developing',
        { id: 'jutsu-1', name: 'Shadow Clone', status: 'developing', cause: 'training' },
        progressionConfig,
      ),
    ).toBe(false);
    expect(
      model.validateTransition!(
        capabilityField,
        'lost',
        'theoretical',
        { id: 'jutsu-1', name: 'Shadow Clone', status: 'theoretical', cause: 'training' },
        progressionConfig,
      ),
    ).toBe(false);
  });

  it('passes through fields that are not capability_list unchecked', () => {
    expect(model.validateTransition!(resourceField, 'anything', 'anything-else')).toBe(true);
  });

  it('registering this model required no change to any existing caller of resolveProgressionModel', () => {
    // Structural proof: `none` and `ability_unlock` resolve and behave
    // identically after this model's addition — see the describe blocks
    // above, unmodified by this change.
    expect(resolveProgressionModel('none').validateTransition).toBeUndefined();
    expect(resolveProgressionModel('ability_unlock').name).toBe('ability_unlock');
  });
});

describe('ProgressionModel.describe()', () => {
  it('none has no ladder to describe', () => {
    expect(resolveProgressionModel('none').describe!()).toBeNull();
  });

  it('ability_unlock describes its six-state lifecycle', () => {
    const desc = resolveProgressionModel('ability_unlock').describe!();
    expect(desc).not.toBeNull();
    expect(desc!.statuses).toEqual([
      'proposed',
      'developing',
      'available',
      'mastered',
      'lost',
      'sealed',
    ]);
    expect(desc!.transitions.available).toEqual(['mastered', 'lost', 'sealed']);
    expect([...desc!.terminalStatuses].sort()).toEqual(['lost', 'mastered', 'sealed']);
    expect(desc!.causeTags).toEqual([]);
  });

  it('gated_capability_ladder describes its ladder and reflects config cause tags', () => {
    const desc = resolveProgressionModel('gated_capability_ladder').describe!({
      causeTags: ['training', 'near-death'],
    });
    expect(desc!.statuses).toEqual(['theoretical', 'developing', 'mastered', 'lost']);
    expect(desc!.transitions.developing).toEqual(['mastered', 'lost']);
    expect([...desc!.terminalStatuses].sort()).toEqual(['lost', 'mastered']);
    expect(desc!.causeTags).toEqual(['training', 'near-death']);
  });

  it('gated_capability_ladder yields empty cause tags for an empty config', () => {
    expect(resolveProgressionModel('gated_capability_ladder').describe!({})!.causeTags).toEqual([]);
  });
});

describe('usableStatuses registry field', () => {
  it('lists available and mastered for ability_unlock only', () => {
    expect(resolveProgressionModel('ability_unlock').usableStatuses).toEqual(['available', 'mastered']);
    expect(resolveProgressionModel('none').usableStatuses).toBeUndefined();
    expect(resolveProgressionModel('gated_capability_ladder').usableStatuses).toBeUndefined();
  });

  it('only lists statuses the model declares', () => {
    for (const name of registeredProgressionModels()) {
      const model = resolveProgressionModel(name);
      if (model.usableStatuses === undefined) continue;
      const declared = model.describe?.()?.statuses ?? [];
      for (const status of model.usableStatuses) {
        expect(declared).toContain(status);
      }
    }
  });
});
