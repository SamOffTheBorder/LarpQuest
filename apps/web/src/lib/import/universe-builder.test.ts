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

  it('declares one stable blocking rule for each supplied source', () => {
    const all = buildCampaignValidationRules(files);
    expect(all).toHaveLength(3);
    expect(new Set(all.map((rule) => rule.id)).size).toBe(all.length);
    expect(all.every((rule) => rule.source === 'user' && rule.severity === 'block')).toBe(true);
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
});
