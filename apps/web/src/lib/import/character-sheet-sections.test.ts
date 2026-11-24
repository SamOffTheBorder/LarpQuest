import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { campaignImportConfigSchema } from './campaign-import-config';
import { extractConfiguredCharacterSheets, type CharacterSheetSettings } from './character-sheet-sections';
import { splitCampaignAudience } from './campaign-audience';
import { preflightCampaign } from './campaign-preflight';
import { buildNarutoLarpEntitySchema } from './universe-builder';

const schema = buildNarutoLarpEntitySchema();

const baseConfig = {
  version: 1 as const,
  universe: {
    name: 'Test',
    entitySchema: schema,
    progressionModel: 'gated_capability_ladder',
    progressionConfig: { causeTags: ['training'] },
    resolutionModel: 'none' as const,
    resolutionConfig: {},
  },
  allowEmptyTranscript: true,
  sources: {
    exclude: [],
    private: [],
    publicArchive: [],
    privateLabels: [],
    extraPublicRules: [],
    entitySources: [],
    characterSheets: {
      directory: 'entities/characters',
      exclude: ['_TEMPLATE.md'],
      type: 'character',
      preambleField: 'description',
      sections: [
        { heading: 'Quick Reference', field: 'description' },
        { heading: 'Current State', field: 'current_state_notes' },
      ],
    },
  },
  ruleSeverity: {},
  storyDefaults: {
    title: 'Test',
    chapterFormat: 'campaign' as const,
    combatPause: 'before_first_blow' as const,
    resourceRegen: 'none' as const,
  },
};

const defaultSettings: CharacterSheetSettings = baseConfig.sources.characterSheets;

describe('Configured character sheets become character entities', () => {
  it('Sheet sections map to fields', () => {
    const markdown = [
      '# Noah',
      '',
      'A rookie hunter with high aspirations.',
      '',
      '## Quick Reference',
      'Brief profile notes.',
      '',
      '## Current State',
      'In good shape.',
    ].join('\n');

    const result = extractConfiguredCharacterSheets(
      { 'entities/characters/noah.md': markdown },
      defaultSettings,
    );

    expect(result.issues).toEqual([]);
    expect(result.unmapped).toEqual([]);
    expect(result.entities).toHaveLength(1);
    expect(result.entities[0]).toEqual({
      name: 'Noah',
      sourcePath: 'entities/characters/noah.md',
      type: 'character',
      data: {
        description: 'Brief profile notes.',
        current_state_notes: 'In good shape.',
      },
    });
  });

  it('Heading with a parenthetical', () => {
    const markdown = [
      '# Vanitas',
      '',
      '## Quick Reference (Player Facing)',
      'Parenthetical profile details.',
      '',
      '## Current State',
      'Healthy and ready.',
    ].join('\n');

    const result = extractConfiguredCharacterSheets(
      { 'entities/characters/vanitas.md': markdown },
      defaultSettings,
    );

    expect(result.issues).toEqual([]);
    expect(result.unmapped).toEqual([]);
    expect(result.entities).toHaveLength(1);
    expect(result.entities[0]?.data.description).toBe('Parenthetical profile details.');
  });

  it('Unmapped section', () => {
    const markdown = [
      '# Zyaire',
      '',
      '## Quick Reference',
      'Profile information.',
      '',
      '## Unknown Customs',
      'This section is not configured in settings.',
    ].join('\n');

    const result = extractConfiguredCharacterSheets(
      { 'entities/characters/zyaire.md': markdown },
      defaultSettings,
    );

    expect(result.issues).toEqual([]);
    expect(result.unmapped).toEqual([
      { sourcePath: 'entities/characters/zyaire.md', heading: 'Unknown Customs' },
    ]);
    expect(result.entities).toHaveLength(1);
    expect(result.entities[0]?.data).not.toHaveProperty('Unknown Customs');
  });

  it('Private text inside a sheet', () => {
    const rawMarkdown = [
      '# Yuma',
      '',
      '## Quick Reference',
      'Public info line.',
      '',
      'GM-private: Secret ability notes',
      '',
      '## Current State',
      'Active status.',
    ].join('\n');

    const partition = splitCampaignAudience(
      { 'entities/characters/yuma.md': rawMarkdown },
      baseConfig,
    );

    expect(partition.publicSources['entities/characters/yuma.md']).toBeDefined();
    expect(partition.publicSources['entities/characters/yuma.md']).not.toContain('Secret ability notes');
    expect(JSON.stringify(partition.privateDocuments)).toContain('Secret ability notes');

    const result = extractConfiguredCharacterSheets(
      partition.publicSources,
      defaultSettings,
    );

    expect(result.entities).toHaveLength(1);
    expect(result.entities[0]?.data.description).toContain('Public info line');
    expect(result.entities[0]?.data.description).not.toContain('Secret ability notes');
  });

  it('Template and duplicate names', () => {
    const template = '# Template Character\n\n## Quick Reference\nExample';
    const sheet1 = '# Twin\n\n## Quick Reference\nTwin 1';
    const sheet2 = '# Twin\n\n## Quick Reference\nTwin 2';

    const sources = {
      'entities/characters/_TEMPLATE.md': template,
      'entities/characters/twin1.md': sheet1,
      'entities/characters/twin2.md': sheet2,
    };

    const result = extractConfiguredCharacterSheets(sources, defaultSettings);
    expect(result.entities.some((e) => e.sourcePath.includes('_TEMPLATE.md'))).toBe(false);
    expect(result.issues).toEqual([
      {
        sourcePaths: ['entities/characters/twin1.md', 'entities/characters/twin2.md'],
        message: 'Duplicate sheet name',
      },
    ]);

    // Verify preflight fails naming both paths
    const folder = mkdtempSync(join(tmpdir(), 'preflight-dup-'));
    mkdirSync(join(folder, 'entities', 'characters'), { recursive: true });
    writeFileSync(join(folder, 'OGFile.md'), 'Transcript');
    writeFileSync(join(folder, 'entities', 'characters', '_TEMPLATE.md'), template);
    writeFileSync(join(folder, 'entities', 'characters', 'twin1.md'), sheet1);
    writeFileSync(join(folder, 'entities', 'characters', 'twin2.md'), sheet2);
    writeFileSync(join(folder, 'storyforge-import.json'), JSON.stringify(baseConfig));

    expect(() => preflightCampaign(folder)).toThrow(/entities\/characters\/twin1\.md.*entities\/characters\/twin2\.md/);
  });

  it('Mapped field missing from the schema', () => {
    const badConfig = {
      ...baseConfig,
      sources: {
        ...baseConfig.sources,
        characterSheets: {
          ...defaultSettings,
          sections: [{ heading: 'Bio', field: 'nonexistent_field' }],
        },
      },
    };
    const parsed = campaignImportConfigSchema.safeParse(badConfig);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0]?.path).toEqual(['sources', 'characterSheets', 'sections', 0, 'field']);
      expect(parsed.error.issues[0]?.message).toMatch(/text or string/i);
    }
  });

  it('heading inside a fenced code block (not a heading)', () => {
    const markdown = [
      '# Hero',
      '',
      '## Quick Reference',
      'Here is an example:',
      '```markdown',
      '## Fake Heading',
      'Code content',
      '```',
      'Still in quick reference.',
      '',
      '## Current State',
      'Ready.',
    ].join('\n');

    const result = extractConfiguredCharacterSheets(
      { 'entities/characters/hero.md': markdown },
      defaultSettings,
    );

    expect(result.issues).toEqual([]);
    expect(result.unmapped).toEqual([]);
    expect(result.entities).toHaveLength(1);
    expect(result.entities[0]?.data.description).toContain('## Fake Heading');
    expect(result.entities[0]?.data.description).toContain('Still in quick reference.');
  });

  it('an empty section (no value, not an empty string)', () => {
    const markdown = [
      '# Hero',
      '',
      '## Quick Reference',
      '',
      '   ',
      '  ',
      '',
      '## Current State',
      'Active.',
    ].join('\n');

    const result = extractConfiguredCharacterSheets(
      { 'entities/characters/hero.md': markdown },
      defaultSettings,
    );

    expect(result.issues).toEqual([]);
    expect(result.entities).toHaveLength(1);
    expect(result.entities[0]?.data).not.toHaveProperty('description');
    expect(result.entities[0]?.data.current_state_notes).toBe('Active.');
  });

  it('a sheet with no level-one heading (an issue)', () => {
    const markdown = [
      '## Quick Reference',
      'No H1 title provided.',
    ].join('\n');

    const result = extractConfiguredCharacterSheets(
      { 'entities/characters/no-h1.md': markdown },
      defaultSettings,
    );

    expect(result.issues).toEqual([
      { sourcePaths: ['entities/characters/no-h1.md'], message: 'Missing level-one heading' },
    ]);
    expect(result.entities).toHaveLength(0);

    const folder = mkdtempSync(join(tmpdir(), 'preflight-noh1-'));
    mkdirSync(join(folder, 'entities', 'characters'), { recursive: true });
    writeFileSync(join(folder, 'OGFile.md'), 'Transcript');
    writeFileSync(join(folder, 'entities', 'characters', 'no-h1.md'), markdown);
    writeFileSync(join(folder, 'storyforge-import.json'), JSON.stringify(baseConfig));

    expect(() => preflightCampaign(folder)).toThrow(/entities\/characters\/no-h1\.md/);
  });

  it('CRLF line endings', () => {
    const markdown = [
      '# Hero',
      '',
      'Preamble text here.',
      '',
      '## Quick Reference',
      'Line one.',
      'Line two.',
      '',
      '## Current State',
      'Fine.',
    ].join('\r\n');

    const result = extractConfiguredCharacterSheets(
      { 'entities/characters/hero.md': markdown },
      defaultSettings,
    );

    expect(result.issues).toEqual([]);
    expect(result.entities).toHaveLength(1);
    expect(result.entities[0]?.name).toBe('Hero');
    expect(result.entities[0]?.data.description).toBe('Line one.\r\nLine two.');
    expect(result.entities[0]?.data.current_state_notes).toBe('Fine.');
  });
});

describe('sources.characterSheets load-time validation failures', () => {
  it('unknown type', () => {
    const bad = {
      ...baseConfig,
      sources: {
        ...baseConfig.sources,
        characterSheets: { ...defaultSettings, type: 'unknown_type' },
      },
    };
    const parsed = campaignImportConfigSchema.safeParse(bad);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.some((i) => i.path.join('.') === 'sources.characterSheets.type')).toBe(true);
      expect(parsed.error.issues.find((i) => i.path.join('.') === 'sources.characterSheets.type')?.message).toMatch(/unknown entity type/i);
    }
  });

  it('a mapped field missing from the type or not text or string', () => {
    const bad = {
      ...baseConfig,
      sources: {
        ...baseConfig.sources,
        characterSheets: {
          ...defaultSettings,
          sections: [{ heading: 'Pool', field: 'chakra_pool' }], // chakra_pool is resource
        },
      },
    };
    const parsed = campaignImportConfigSchema.safeParse(bad);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.some((i) => i.path.join('.') === 'sources.characterSheets.sections.0.field')).toBe(true);
      expect(parsed.error.issues.find((i) => i.path.join('.') === 'sources.characterSheets.sections.0.field')?.message).toMatch(/text or string/i);
    }
  });

  it('the preamble field missing from the type or not text or string', () => {
    const bad = {
      ...baseConfig,
      sources: {
        ...baseConfig.sources,
        characterSheets: {
          ...defaultSettings,
          preambleField: 'chakra_pool',
        },
      },
    };
    const parsed = campaignImportConfigSchema.safeParse(bad);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.some((i) => i.path.join('.') === 'sources.characterSheets.preambleField')).toBe(true);
      expect(parsed.error.issues.find((i) => i.path.join('.') === 'sources.characterSheets.preambleField')?.message).toMatch(/text or string/i);
    }
  });

  it('the same heading twice ignoring case', () => {
    const bad = {
      ...baseConfig,
      sources: {
        ...baseConfig.sources,
        characterSheets: {
          ...defaultSettings,
          sections: [
            { heading: 'Quick Reference', field: 'description' },
            { heading: 'quick reference', field: 'current_state_notes' },
          ],
        },
      },
    };
    const parsed = campaignImportConfigSchema.safeParse(bad);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.some((i) => i.path.join('.') === 'sources.characterSheets.sections.1.heading')).toBe(true);
      expect(parsed.error.issues.find((i) => i.path.join('.') === 'sources.characterSheets.sections.1.heading')?.message).toMatch(/duplicate heading/i);
    }
  });

  it('one field targeted by two headings', () => {
    const bad = {
      ...baseConfig,
      sources: {
        ...baseConfig.sources,
        characterSheets: {
          ...defaultSettings,
          sections: [
            { heading: 'Quick Reference', field: 'description' },
            { heading: 'Other Heading', field: 'description' },
          ],
        },
      },
    };
    const parsed = campaignImportConfigSchema.safeParse(bad);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.some((i) => i.path.join('.') === 'sources.characterSheets.sections.1.field')).toBe(true);
      expect(parsed.error.issues.find((i) => i.path.join('.') === 'sources.characterSheets.sections.1.field')?.message).toMatch(/duplicate target field/i);
    }
  });

  it('a path with traversal or a wildcard', () => {
    const badDirTraversal = {
      ...baseConfig,
      sources: {
        ...baseConfig.sources,
        characterSheets: { ...defaultSettings, directory: '../characters' },
      },
    };
    const p1 = campaignImportConfigSchema.safeParse(badDirTraversal);
    expect(p1.success).toBe(false);
    if (!p1.success) {
      expect(p1.error.issues.some((i) => i.path.join('.') === 'sources.characterSheets.directory')).toBe(true);
    }

    const badDirWildcard = {
      ...baseConfig,
      sources: {
        ...baseConfig.sources,
        characterSheets: { ...defaultSettings, directory: 'entities/**' },
      },
    };
    const p2 = campaignImportConfigSchema.safeParse(badDirWildcard);
    expect(p2.success).toBe(false);
    if (!p2.success) {
      expect(p2.error.issues.some((i) => i.path.join('.') === 'sources.characterSheets.directory')).toBe(true);
    }

    const badExclude = {
      ...baseConfig,
      sources: {
        ...baseConfig.sources,
        characterSheets: { ...defaultSettings, exclude: ['sub/file.md'] },
      },
    };
    const p3 = campaignImportConfigSchema.safeParse(badExclude);
    expect(p3.success).toBe(false);
    if (!p3.success) {
      expect(p3.error.issues.some((i) => i.path.join('.') === 'sources.characterSheets.exclude.0')).toBe(true);
    }
  });

  it('fails preflight when an entry name appears both in sheets and in entitySources', () => {
    const folder = mkdtempSync(join(tmpdir(), 'preflight-collision-'));
    mkdirSync(join(folder, 'entities', 'characters'), { recursive: true });
    writeFileSync(join(folder, 'OGFile.md'), 'Transcript');
    writeFileSync(join(folder, 'entities', 'locations.md'), '## 1. Harbor [C]\nHarbor details.\n\n## 2. Alice [C]\nLocation named Alice.\n');
    writeFileSync(join(folder, 'entities', 'characters', 'alice.md'), '# Alice\n\n## Quick Reference\nSheet Alice.\n');
    const cfg = {
      ...baseConfig,
      sources: {
        ...baseConfig.sources,
        entitySources: [{ path: 'entities/locations.md', type: 'location' as const }],
      },
    };
    writeFileSync(join(folder, 'storyforge-import.json'), JSON.stringify(cfg));
    expect(() => preflightCampaign(folder)).toThrow(/duplicate entity name between entities\/characters\/alice\.md and entities\/locations\.md/);
  });
});
