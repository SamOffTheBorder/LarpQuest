import { describe, expect, it } from 'vitest';
import { buildMemberArchiveDocuments } from './public-archive';
import { extractEntityBlocks } from './entity-block-parser';
import { buildDryRunReport, formatDryRunReport } from './dry-run-report';

describe('import review regressions', () => {
  it('F4 omits documents referencing any known private source', () => {
    expect(buildMemberArchiveDocuments({ 'canon-exceptions.md': 'SECRET', 'nested/GM.md': 'SECRET', 'notes.md': 'See canon-exceptions.md #1. SECRET', 'other.md': 'See nested/GM.md. SECRET', 'public.md': 'Public.' })).toEqual({ 'public.md': 'Public.' });
  });
  it('F5 keeps a counted named guild whose comma list names people', () => {
    const parsed = extractEntityBlocks('- **The Three Wardens** - A named guild led by Ada, Bea, and Cyra.', 'entities/factions.md');
    expect(parsed.entities.map(entry => entry.name)).toEqual(['The Three Wardens']);
  });
  it('F5 keeps ambiguous collection descriptions and reports their source', () => {
    const report = buildDryRunReport('', {}, { 'entities/locations.md': '| Place | Notes |\n|---|---|\n| Training Grounds (numbered) | A set of designated fields. |\n| Clan compounds | Each clan has its own district. |' });
    const output = formatDryRunReport(report);
    expect(report.nonCharacterEntities).toHaveLength(2);
    expect(output).toContain('Possible aggregate, kept: 2');
    expect(output).toContain('Training Grounds (numbered)');
    expect(output).toContain('Clan compounds');
    expect(output).toContain('entities/locations.md');
  });
  it('F6 preserves visibility and prints audience, severity, skipped source and reason', () => {
    const report = buildDryRunReport('', {}, { 'entities/factions.md': '## The Clans\n| Clan | Notes |\n|---|---|\n| Amber | First |\n| Blue | Second |' }, { 'rules.md': '## Public\nStay consistent.' }, '## 1. Secret\nHidden fact.');
    expect(report.rules.map(rule => rule.visibility ?? 'members').sort()).toEqual(['gm', 'members']);
    const output = formatDryRunReport(report);
    expect(output).toContain('members: 1'); expect(output).toContain('gm: 1');
    expect(output).toContain('block: 1'); expect(output).toContain('warn: 1');
    expect(output).toMatch(/The Clans.*entities\/factions.md.*aggregate-same-type-roster/u);
  });
});
