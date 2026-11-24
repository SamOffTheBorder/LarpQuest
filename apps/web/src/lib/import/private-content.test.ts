import { describe, expect, it } from 'vitest';
import { stripPrivateSections } from './private-content';
import { buildCampaignCanonBible, buildCampaignValidationRules } from './universe-builder';
import { buildDryRunReport, formatDryRunReport } from './dry-run-report';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('private import blocks', () => {
  it('drops heading sections through the next equal or higher heading', () => {
    const { markdown } = stripPrivateSections('## Public\nKeep.\n\n### GM-PRIVATE plans\nSecret.\n\n#### Nested\nAlso secret.\n\n### Public again\nVisible.');
    expect(markdown).toContain('Keep.');
    expect(markdown).toContain('Visible.');
    expect(markdown).not.toMatch(/secret|gm-private/iu);
  });

  it('removes whole list items and whole paragraphs, including multiline text', () => {
    const { markdown } = stripPrivateSections('## Public\n- Keep.\n- Intro GM-private secret.\n  Continued secret.\n  - Nested secret.\n- Visible.\n\nParagraph intro GM-private secret\ncontinued secret.\n\nSurvives.');
    expect(markdown).toContain('Keep.');
    expect(markdown).toContain('Visible.');
    expect(markdown).toContain('Survives.');
    expect(markdown).not.toMatch(/intro|secret|gm-private/iu);
  });

  it('drops a private bold label and following sibling blocks until the next label or heading', () => {
    const { markdown } = stripPrivateSections('## Mixed\nKeep.\n\n**Mechanism (GM-private):**\n\nSecret.\n\n- More secret.\n\n**Public:**\n\nVisible.\n\n**Another GM-private:**\n\nSecret again.\n\n## Next\nSurvives.');
    expect(markdown).toContain('Keep.');
    expect(markdown).toContain('Visible.');
    expect(markdown).toContain('Survives.');
    expect(markdown).not.toMatch(/secret|gm-private/iu);
  });

  it('keeps the public item beneath an audience-contrast label', () => {
    const { markdown } = stripPrivateSections('## Mixed\n**Concealment (player-facing vs. GM-private):**\n- **Player-facing:** Visible.\n- **GM-private:** Secret.');
    expect(markdown).toContain('Visible.');
    expect(markdown).not.toMatch(/secret|gm-private/iu);
  });

  it('fails closed when a contrast label has no separate audience list', () => {
    const { markdown } = stripPrivateSections('## Mixed\nKeep.\n\n**Concealment (player-facing vs. GM-private):**\n\nSecret explanation.\n\n**Public:**\nVisible.');
    expect(markdown).toContain('Visible.');
    expect(markdown).not.toMatch(/secret|gm-private/iu);
  });

  it('emits no empty rules and applies the same filter to canon sources and report metadata', () => {
    const files = { 'rules.md': '## Empty\nGM-private secret.\n\n## Mixed\nKeep.\n\n**GM-private:**\n\nSecret again.' };
    const rules = buildCampaignValidationRules(files);
    expect(rules).toHaveLength(1);
    expect(rules[0]!.check).toContain('Keep.');
    const bible = JSON.stringify(buildCampaignCanonBible(files));
    const report = buildDryRunReport('', {}, {}, files);
    expect(report.privateRemovals).toEqual([{ sourcePath: 'rules.md', heading: 'Empty' }, { sourcePath: 'rules.md', heading: 'Mixed' }]);
    expect([bible, formatDryRunReport(report), ...rules.map((rule) => rule.check)].join('\n')).not.toMatch(/gm-private|secret/iu);
  });

  it('excludes real private passages from every builder sink while preserving unmarked text', () => {
    const content = readFileSync(join(__dirname, '../../../../../NarutoLarp/canon-exceptions.md'), 'utf8');
    const rules = buildCampaignValidationRules({}, content);
    const bible = buildCampaignCanonBible({ 'canon-exceptions.md': content });
    const report = formatDryRunReport(buildDryRunReport('', {}, {}, {}, content));
    for (const output of [...rules.map((rule) => rule.check), JSON.stringify(bible), report]) {
      expect(output).not.toMatch(/gm-private/iu);
      expect(output).not.toMatch(/Scheduled arc|FULL LINEAGE MECHANISM/u);
    }
    const visible = JSON.stringify(bible);
    expect(visible).not.toContain('Player-facing / on the character sheet');
    expect(visible).not.toContain('Relationship to the Uchiha Massacre');
    expect(rules.every((rule) => rule.visibility === 'gm')).toBe(true);
    expect(rules.some((rule) => rule.check.includes('The compound is sealed'))).toBe(true);
  });
});
