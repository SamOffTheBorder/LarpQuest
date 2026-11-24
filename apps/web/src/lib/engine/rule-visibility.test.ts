import { describe, expect, it } from 'vitest';
import { ruleSchema, type Rule } from './rules/types';
import { applicableRules, evaluateRules } from './rule-engine';
import { buildRulesReference, splitPrivateFlags, splitValidationRules, buildConsistencyFlags, privateUniverseSchema, PRIVATE_FLAG_DESCRIPTION } from './rule-visibility';

const publicRule = { id: 'public', source: 'user', severity: 'warn', check: 'A public rule.' } as const;
const gmRule: Rule = { id: 'private', source: 'user', severity: 'warn', check: 'Secret heading and check.', visibility: 'gm' };
const privateContent = privateUniverseSchema.parse({ validation_rules: [gmRule], canon_documents: { source: 'Secret canon document.' } });

describe('private rule boundaries', () => {
  it('keeps legacy rules member-visible and routes private rules out of the public store', () => {
    expect(ruleSchema.parse(publicRule).visibility).toBeUndefined();
    const routed = splitValidationRules([publicRule, gmRule]);
    expect(routed.members).toEqual([publicRule]);
    expect(routed.gm).toEqual([gmRule]);
    expect(JSON.stringify(routed.members)).not.toContain('Secret');
    expect(buildRulesReference(routed.members, null, privateContent, false).rules).toEqual([publicRule]);
  });
  it('evaluates private rules alongside public ones using their original severity', () => {
    const rules = applicableRules([publicRule, gmRule], 'none');
    expect(rules).toContainEqual(gmRule);
    const flags = evaluateRules({ rules, violations: [{ rule_id: 'private', violated: true, description: 'Secret violation.', entity_id: 'hidden-entity' }], canonExceptions: [] });
    expect(flags).toEqual([{ ruleId: 'private', severity: 'warn', visibility: 'gm', description: 'Secret violation.', entityId: 'hidden-entity' }]);
  });
  it('builds role-safe rule and canon references even with private data in memory', () => {
    const player = buildRulesReference([publicRule, gmRule], { text: 'Public canon.' }, privateContent, false);
    const gm = buildRulesReference([publicRule], { text: 'Public canon.' }, privateContent, true);
    expect(JSON.stringify(player)).not.toContain('Secret');
    expect(player.rules).toHaveLength(1);
    expect(JSON.stringify(gm)).toContain('Secret heading');
    expect(JSON.stringify(gm)).toContain('Secret canon');
  });
  it('splits flag detail and scoped IDs, restoring full detail only for a GM', () => {
    const flags = [{ ruleId: 'public', severity: 'warn' as const, description: 'Public detail.' }, { ruleId: 'private', severity: 'block' as const, visibility: 'gm' as const, description: 'Secret violation.', entityId: 'hidden-entity', capabilityId: 'hidden-capability' }];
    const split = splitPrivateFlags(flags);
    expect(split.memberFlags[1]).toEqual({ ruleId: 'private', severity: 'block', visibility: 'gm', description: PRIVATE_FLAG_DESCRIPTION });
    expect(split.privateFlags).toEqual([{ index: 1, flag: flags[1] }]);
    const wire = split.memberFlags.map((flag) => ({ rule_id: flag.ruleId, severity: flag.severity, description: flag.description, gm_only: flag.visibility === 'gm' }));
    const player = buildConsistencyFlags(wire, split.privateFlags, false);
    const gm = buildConsistencyFlags(wire, split.privateFlags, true);
    expect(JSON.stringify(player)).not.toMatch(/Secret|hidden-/u);
    expect(gm[1]).toMatchObject({ description: 'Secret violation.', entityId: 'hidden-entity', capabilityId: 'hidden-capability' });
    expect(buildConsistencyFlags([{ ...wire[1], description: 'Secret accidental value.' }], [], false)[0]!.description).toBe(PRIVATE_FLAG_DESCRIPTION);
  });
  it('keeps multiple violations of the same private rule attached to their original indices', () => {
    const split = splitPrivateFlags([1, 2].map((number) => ({ ruleId: 'same', severity: 'warn', visibility: 'gm', description: `Secret ${number}` })));
    const wire = split.memberFlags.map((flag) => ({ rule_id: flag.ruleId, severity: flag.severity, description: flag.description, gm_only: true }));
    expect(buildConsistencyFlags(wire, split.privateFlags, true).map((flag) => flag.description)).toEqual(['Secret 1', 'Secret 2']);
  });
});
