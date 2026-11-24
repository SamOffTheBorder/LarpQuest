import { expect, it } from 'vitest';
import { DICE_OUTCOME_BINDING_RULE_ID, isReservedEngineRuleId, RESERVED_ENGINE_RULE_IDS } from './reserved';
it('registers only the binding rule', () => {
  expect([...RESERVED_ENGINE_RULE_IDS]).toEqual(['dice.outcome_binding']);
  expect(isReservedEngineRuleId(DICE_OUTCOME_BINDING_RULE_ID)).toBe(true);
  expect(isReservedEngineRuleId('ordinary')).toBe(false);
});
