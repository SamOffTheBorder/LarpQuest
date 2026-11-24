export const DICE_OUTCOME_BINDING_RULE_ID = 'dice.outcome_binding';
export const RESERVED_ENGINE_RULE_IDS: ReadonlySet<string> = new Set([DICE_OUTCOME_BINDING_RULE_ID]);
export const isReservedEngineRuleId = (id: string): boolean => RESERVED_ENGINE_RULE_IDS.has(id);
