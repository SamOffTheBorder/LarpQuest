import { describe, expect, it } from 'vitest';

import {
  applyWorldLedgerOperations,
  worldAdvisorResponseSchema,
} from './world-advisor-schema';

describe('World Advisor ledger patches', () => {
  it('applies bounded top-level set and remove operations copy-on-write', () => {
    const result = applyWorldLedgerOperations(
      { threat: 'quiet', unresolved: ['the gate'], oldFact: true },
      [
        { op: 'set', key: 'threat', value: 'active' },
        { op: 'remove', key: 'oldFact' },
      ],
    );

    expect(result).toEqual({ threat: 'active', unresolved: ['the gate'] });
  });

  it('rejects duplicate keys and malformed operations', () => {
    expect(() =>
      worldAdvisorResponseSchema.parse({
        answer: 'x',
        grounding: 'grounded',
        proposedPatch: [
          { op: 'set', key: 'x', value: 1 },
          { op: 'remove', key: 'x' },
        ],
      }),
    ).toThrow();

    expect(() =>
      worldAdvisorResponseSchema.parse({
        answer: 'x',
        grounding: 'grounded',
        proposedPatch: [{ op: 'set', key: '', value: 1 }],
      }),
    ).toThrow();
  });
});
