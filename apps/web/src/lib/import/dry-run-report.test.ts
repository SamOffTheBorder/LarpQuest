import { describe, expect, it } from 'vitest';
import { buildDryRunReport, formatDryRunReport } from './dry-run-report';

const CLEAN_TRANSCRIPT = `# Chapter 1 — The Start

Some narrative text.

## STATUS
| Character | Chakra | Condition | Location | Notable Change |
|---|---|---|---|---|
| Test | Full (55/55) | Healthy | Testville | — |
`;

const CLEAN_SHEET = `# Test Character

**Type:** Player Character
**Village / Team:** Testville
**Rank:** Genin
**Age:** 12
**Clan:** No clan

## Jutsu

| Jutsu | Class | Status | Notes |
|---|---|---|---|
| Clone (Bunshin) | Ninjutsu | Mastered | Academy Three. |

## Chakra Budget

- **Chakra Pool: 55 CP** (Standard).

## Current State (as of campaign start)

- **Location:** Testville
- **Condition:** Healthy.
`;

describe('buildDryRunReport', () => {
  it('touches no external state — pure function over provided strings', () => {
    const report = buildDryRunReport(CLEAN_TRANSCRIPT, { 'test.md': CLEAN_SHEET });
    expect(report.chapterCount).toBe(1);
    expect(report.chapterNumbers).toEqual([1]);
  });

  it('reports a clean import when everything parses with no issues', () => {
    const report = buildDryRunReport(CLEAN_TRANSCRIPT, { 'test.md': CLEAN_SHEET });
    expect(report.chapterIssues).toEqual([]);
    expect(report.characterSheets).toHaveLength(1);
    expect(report.characterSheets[0]!.parsed).toBe(true);
    expect(report.characterSheets[0]!.schemaValidationError).toBeNull();
    expect(report.cleanImport).toBe(true);
  });

  it('surfaces chapter parse issues without throwing', () => {
    const transcriptMissingStatus = `# Chapter 1 — No Status\n\nJust narrative, no STATUS section.\n`;
    const report = buildDryRunReport(transcriptMissingStatus, { 'test.md': CLEAN_SHEET });
    expect(report.chapterIssues).toContainEqual(
      expect.objectContaining({ kind: 'missing-status', chapterNumber: 1 }),
    );
    expect(report.cleanImport).toBe(false);
  });

  it('surfaces a character sheet that fails to parse entirely', () => {
    const report = buildDryRunReport(CLEAN_TRANSCRIPT, { 'broken.md': 'not a character sheet at all' });
    expect(report.characterSheets[0]!.parsed).toBe(false);
    expect(report.cleanImport).toBe(false);
  });

  it('sorts character sheets by file name for stable output', () => {
    const report = buildDryRunReport(CLEAN_TRANSCRIPT, {
      'zeta.md': CLEAN_SHEET,
      'alpha.md': CLEAN_SHEET,
    });
    expect(report.characterSheets.map((e) => e.fileName)).toEqual(['alpha.md', 'zeta.md']);
  });

  it('reports unique reference entities with the write-path types and section-rule inventory', () => {
    const report = buildDryRunReport(CLEAN_TRANSCRIPT, {}, {
      'entities/npcs/allies.md': '| Name | Role |\n|---|---|\n| **The Azure Four / Five** | Guards |',
      'entities/npcs/cells.md': '| Name | Role |\n|---|---|\n| **The Azure Four / Five** | Guards |',
    }, { 'rules.md': '## Turn\nChoose.\n## Cost\nPay.' }, '### #1 — Departure\nKeep it.');
    expect(report.nonCharacterEntities).toEqual([
      { name: 'The Azure Four / Five', type: 'faction', sourcePath: 'entities/npcs/allies.md' },
    ]);
    expect(report.rules).toHaveLength(3);
    expect(formatDryRunReport(report)).toContain('Campaign rules: 3');
  });
});

describe('formatDryRunReport', () => {
  it('renders a clean report', () => {
    const report = buildDryRunReport(CLEAN_TRANSCRIPT, { 'test.md': CLEAN_SHEET });
    const text = formatDryRunReport(report);
    expect(text).toContain('Chapters parsed: 1');
    expect(text).toContain('Chapter issues: none');
    expect(text).toContain('Result: clean — no issues found.');
  });

  it('renders issues when present', () => {
    const report = buildDryRunReport(`# Chapter 1 — X\n\nNo status here.\n`, { 'test.md': CLEAN_SHEET });
    const text = formatDryRunReport(report);
    expect(text).toContain('missing-status');
    expect(text).toContain('Result: issues found — review before writing.');
  });

  it('reports extracted entities and skipped source blocks', () => {
    const report = buildDryRunReport(CLEAN_TRANSCRIPT, { 'ty.md': CLEAN_SHEET }, {
      'entities/npcs/cells.md': '## Cross-Cell Notes for the GM\n\n### Rin Kaji — NPC genin\nA scout.',
      'entities/npcs/allies.md': '| Name | Role | Notes |\n|---|---|---|\n| **Ty** | Rival | Full sheet: `../characters/ty.md` |',
    });
    expect(report.nonCharacterEntities).toContainEqual({ name: 'Rin Kaji', type: 'character', sourcePath: 'entities/npcs/cells.md' });
    expect(report.skippedBlocks).toContainEqual(expect.objectContaining({ name: 'Cross-Cell Notes for the GM', reason: 'reference' }));
    expect(report.skippedBlocks).toContainEqual(expect.objectContaining({ name: 'Ty', reason: 'character-sheet-cross-reference' }));
  });
});
