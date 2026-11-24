import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildNarutoLarpEntitySchema,
  buildNarutoLarpProgressionConfig,
  buildCampaignCanonBible,
  buildCampaignValidationRules,
  NARUTOLARP_CAUSE_TAGS,
  NARUTOLARP_PROGRESSION_MODEL,
} from './universe-builder';
import { parseCharacterSheet, toEntityData } from './entity-sheet-parser';
import { buildEntityDataValidator } from '../engine/schema';
import { resolveProgressionModel } from '../engine/progression-models';

const REPO_ROOT = join(__dirname, '..', '..', '..', '..', '..');
const CHARACTERS_DIR = join(REPO_ROOT, 'NarutoLarp', 'entities', 'characters');

const REAL_CHARACTER_FILES = [
  'choji',
  'david',
  'gino',
  'ino',
  'noah',
  'sammy',
  'shikamaru',
  'tamarii',
  'ty',
] as const;

describe('buildNarutoLarpEntitySchema', () => {
  it('declares character, faction, and location entity types using only engine primitives', () => {
    const schema = buildNarutoLarpEntitySchema();
    expect(Object.keys(schema.entity_types)).toEqual(['character', 'faction', 'location']);
    const fieldTypes = schema.entity_types.character!.fields.map((f) => f.type);
    expect(fieldTypes).toEqual([
      'text',
      'text',
      'text',
      'text',
      'text',
      'text',
      'string',
      'string',
      'string',
      'string',
      'capability_list',
      'resource',
      'relationship_map',
      'string',
      'string',
      'string',
      'text',
    ]);
    expect(schema.entity_types.faction?.fields.map((field) => field.type)).toEqual(['text', 'text']);
    expect(schema.entity_types.location?.fields.map((field) => field.type)).toEqual(['text', 'text']);
  });

  it('accepts a sparse NPC character entity', () => {
    const validator = buildEntityDataValidator(buildNarutoLarpEntitySchema(), 'character');
    expect(validator.safeParse({ description: 'x' }).success).toBe(true);
  });

  it('every one of the 9 real character files maps to data that validates against the built schema', () => {
    const schema = buildNarutoLarpEntitySchema();
    const validator = buildEntityDataValidator(schema, 'character');

    for (const fileName of REAL_CHARACTER_FILES) {
      const markdown = readFileSync(join(CHARACTERS_DIR, `${fileName}.md`), 'utf8');
      const { sheet } = parseCharacterSheet(markdown);
      expect(sheet, `${fileName} should parse`).not.toBeNull();

      const data = toEntityData(sheet!);
      const result = validator.safeParse(data);
      expect(result.success, `${fileName} entity data should validate: ${JSON.stringify(result.success ? null : result.error.issues)}`).toBe(true);
    }
  });
});

describe('buildNarutoLarpProgressionConfig', () => {
  it('declares the 5 cause tags from progression.md', () => {
    const config = buildNarutoLarpProgressionConfig();
    expect(config.causeTags).toEqual(['training', 'forced-by-fight', 'near-death', 'discovery', 'bloodline-trigger']);
    expect(NARUTOLARP_CAUSE_TAGS).toEqual(config.causeTags);
  });
});

describe('NARUTOLARP_PROGRESSION_MODEL', () => {
  it('resolves to the gated_capability_ladder model registered in section 1', () => {
    expect(NARUTOLARP_PROGRESSION_MODEL).toBe('gated_capability_ladder');
    const model = resolveProgressionModel(NARUTOLARP_PROGRESSION_MODEL);
    expect(model.name).toBe('gated_capability_ladder');
  });
});

describe('campaign canon and validation-rule builders', () => {
  const files = {
    'universe.md': '# Canon\nEveryone uses chakra.',
    'house-rules.md': '# House Rules\nIntent is not outcome.',
    'progression.md': '# Progression\nPower must be earned.',
  };

  it('preserves supplied files under stable canon-bible paths and omits missing files', () => {
    expect(buildCampaignCanonBible(files)).toEqual({
      rule_files: {
        'house-rules.md': files['house-rules.md'],
        'progression.md': files['progression.md'],
        'universe.md': files['universe.md'],
      },
    });
    expect(buildCampaignCanonBible({ 'universe.md': files['universe.md'] })).toEqual({
      rule_files: { 'universe.md': files['universe.md'] },
    });
  });

  it('declares one stable warning rule for each supplied source', () => {
    const all = buildCampaignValidationRules(files);
    expect(all).toHaveLength(3);
    expect(new Set(all.map((rule) => rule.id)).size).toBe(all.length);
    expect(all.every((rule) => rule.source === 'user' && rule.severity === 'warn')).toBe(true);
    expect(all.map((rule) => rule.id)).toEqual([
      'campaign-source-house-rules-md',
      'campaign-source-progression-md',
      'campaign-source-universe-md',
    ]);
    expect(all[0]?.check).toContain(files['house-rules.md']);
    expect(buildCampaignValidationRules({ 'universe.md': files['universe.md'] })).toEqual([
      expect.objectContaining({ id: 'campaign-source-universe-md', check: expect.stringContaining(files['universe.md']) }),
    ]);
  });

  it('splits H2 sections, preserves nested headings, GFM and preamble, and ignores fenced headings', () => {
    const rules = buildCampaignValidationRules({ 'guide.md': '# Guide\nPreamble.\n\n## Turn structure\n- **Choose**.\n\n```md\n## Example only\n```\n\n### Details\nKeep details.\n\n## Costs\n| Cost | Value |\n|---|---|\n| Move | 2 |' });
    expect(rules.map((rule) => rule.id)).toEqual(['campaign-source-guide-md-turn-structure', 'campaign-source-guide-md-costs']);
    expect(rules[0]?.check).toContain('Preamble.');
    expect(rules[0]?.check).toContain('### Details');
    expect(rules[0]?.check).toContain('## Example only');
    expect(rules[1]?.check).toContain('| Move | 2 |');
    expect(rules.every((rule) => rule.source === 'user' && rule.severity === 'warn')).toBe(true);
  });

  it('keeps duplicate section IDs unique and stable', () => {
    const files = { 'guide.md': '## Same\nOne.\n## Same\nTwo.' };
    const rules = buildCampaignValidationRules(files);
    expect(rules.map((rule) => rule.id)).toEqual(['campaign-source-guide-md-same', 'campaign-source-guide-md-same-2']);
    expect(buildCampaignValidationRules(files)).toEqual(rules);
  });

  it('imports numbered exceptions without unratified prose or splitting nested routes', () => {
    const rules = buildCampaignValidationRules({}, '# Canon Exceptions\n## Ratified\n### #1 — A truth\nKept.\n#### Route A\nAlso kept.\n### #2 — Another truth\nKept too.\n## Not ratified\nNever imported.');
    expect(rules).toHaveLength(2);
    expect(rules.every((rule) => rule.severity === 'block')).toBe(true);
    expect(rules[0]?.check).toContain('#### Route A');
    expect(rules[1]?.check).not.toContain('Never imported.');
    expect(buildCampaignValidationRules({}, '# Canon Exceptions\nNo numbered exceptions.')).toEqual([]);
  });

  it('produces 30 rule-file sections plus 12 numbered real campaign exceptions', () => {
    const dir = join(REPO_ROOT, 'NarutoLarp');
    const files = Object.fromEntries(['universe.md', 'house-rules.md', 'progression.md', 'chakra-tracking.md']
      .map((name) => [name, readFileSync(join(dir, 'rules', name), 'utf8')]));
    const exceptions = readFileSync(join(dir, 'canon-exceptions.md'), 'utf8');
    expect(buildCampaignValidationRules(files)).toHaveLength(30);
    expect(buildCampaignValidationRules(files, exceptions)).toHaveLength(42);
  });
});
