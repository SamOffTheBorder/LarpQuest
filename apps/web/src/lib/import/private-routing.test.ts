import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildCampaignCanonBible, buildCampaignValidationRules } from './universe-builder';
import { buildMemberArchiveDocuments } from './public-archive';
import { readCampaignFolder } from './campaign-folder';
import { buildRulesReference, privateUniverseSchema, splitValidationRules } from '../engine/rule-visibility';

const campaign = join(__dirname, '../../../../../NarutoLarp');
describe('private import routing', () => {
  it('routes exception rules privately and omits their source from public canon/archive', () => {
    const ordinary = { 'guide.md': '## Movement\nA step costs time.' };
    const exceptions = '### #1 - Hidden lineage\nSecret father.\n### #2 - Hidden plan\nSecret arc.';
    const rules = buildCampaignValidationRules(ordinary, exceptions);
    expect(rules.filter((rule) => rule.visibility === 'gm')).toHaveLength(2);
    expect(rules.filter((rule) => rule.visibility === 'gm').every((rule) => rule.severity === 'block')).toBe(true);
    expect(rules.filter((rule) => rule.visibility !== 'gm').every((rule) => rule.severity === 'warn')).toBe(true);
    const documents = { ...ordinary, 'canon-exceptions.md': exceptions };
    expect(JSON.stringify(buildCampaignCanonBible(documents))).not.toContain('Secret');
    expect(JSON.stringify(buildMemberArchiveDocuments(documents))).not.toContain('Secret');
  });
  it('keeps the real secret phrases out of every member rule, canon value and archived document', () => {
    const folder = readCampaignFolder(campaign);
    const exceptions = readFileSync(join(campaign, 'canon-exceptions.md'), 'utf8');
    const routed = splitValidationRules(buildCampaignValidationRules(folder.rulesFiles, exceptions));
    expect(routed.gm.every((rule) => /^campaign-source-canon-exceptions-md-exception-\d+(?:-\d+)?$/u.test(rule.id))).toBe(true);
    const publicCanon = buildCampaignCanonBible({ ...folder.rulesFiles, 'canon-exceptions.md': exceptions });
    const privateContent = privateUniverseSchema.parse({ validation_rules: routed.gm, canon_documents: { 'canon-exceptions.md': exceptions } });
    const reference = buildRulesReference(routed.members, publicCanon, privateContent, false);
    const archive = buildMemberArchiveDocuments(folder.sourceDocuments);
    expect(Object.keys(archive).length).toBeGreaterThan(0);
    for (const text of [JSON.stringify(reference), ...Object.values(archive)]) expect(text).not.toMatch(/Senju father|eye arc|SA-1/iu);
    expect(JSON.stringify(buildRulesReference(routed.members, publicCanon, privateContent, true))).toContain('Senju father');
  });
});
