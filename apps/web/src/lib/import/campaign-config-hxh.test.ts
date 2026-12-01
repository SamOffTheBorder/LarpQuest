import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { campaignImportConfigSchema, loadCampaignImportConfig, loadExtraPublicRules } from './campaign-import-config';
import { extractConfiguredCharacterSheets } from './character-sheet-sections';
import { extractConfiguredEntityBlocks } from './entity-block-parser';
import { buildCampaignValidationRules } from './universe-builder';
import { FIELD_VOCABULARY } from '../engine/field-vocabulary';
import { registeredProgressionModels } from '../engine/progression-models';
import { registeredResolutionModels } from '../engine/resolution-models';
import { registeredCombatPauseValues, registeredResourceRegenValues } from '../engine/turn-modes';
import { CHAPTER_FORMATS } from '../engine/chapter-formats';

const folder = resolve(process.cwd(), '../../HunterXHunterLarp');
const read = (path: string) => readFileSync(resolve(folder, path), 'utf8');
const loaded = loadCampaignImportConfig(folder)!;
const config = loaded.config;
const collectives = ['The Spiders (rank and file)', 'The Ten Dons and the Shadow Beasts', 'The surviving Ants: Meleoron, Ikalgo, Colt, Welfin and others', 'The Zodiacs as a body', 'The Kakin princes'];

it('accepts opening_call in an import config', () => {
  expect(campaignImportConfigSchema.safeParse({ ...config, storyDefaults: { ...config.storyDefaults, combatPause: 'opening_call' } }).success).toBe(true);
});

it('discovers and validates the settings and registered options', () => {
  expect(loaded.path).toBe(resolve(folder, 'storyforge-import.json'));
  expect(campaignImportConfigSchema.parse(JSON.parse(read('storyforge-import.json')))).toEqual(config);
  expect(loadExtraPublicRules(folder, config)).toEqual([expect.objectContaining({ id: 'universal-gm-rules-v2', originalPath: '../gm-rules/UNIVERSAL_GM_RULES_v2.md', markdown: read('../gm-rules/UNIVERSAL_GM_RULES_v2.md') })]);
  expect(config.version).toBe(1);
  expect(config.universe.name).toBe('Hunter x Hunter LARP');
  expect(config.allowEmptyTranscript).toBe(true);
  expect(config.universe.progressionModel).toBe('gated_capability_ladder');
  expect(registeredProgressionModels()).toContain(config.universe.progressionModel);
  expect(config.universe.progressionConfig).toEqual({ causeTags: ['training', 'real-use', 'discovery', 'vow', 'breakthrough'] });
  expect(config.universe.resolutionModel).toBe('none');
  expect(registeredResolutionModels()).toContain(config.universe.resolutionModel);
  expect(config.universe.resolutionConfig).toEqual({});
  expect(config.storyDefaults).toEqual({ title: 'Hunter x Hunter LARP', chapterFormat: 'campaign', combatPause: 'before_first_blow', resourceRegen: 'none' });
  expect(CHAPTER_FORMATS).toContain(config.storyDefaults.chapterFormat);
  expect(registeredCombatPauseValues()).toContain(config.storyDefaults.combatPause);
  expect(registeredResourceRegenValues()).toContain(config.storyDefaults.resourceRegen);
  expect(JSON.stringify(config)).not.toMatch(/(?:claude|openai|gpt-|ollama|openrouter)/i);
});

it('contains the optional sheet fields and provenance', () => {
  const types = config.universe.entitySchema.entity_types;
  expect(Object.keys(types).sort()).toEqual(['character', 'faction', 'location']);
  const expected: Record<string, string> = {};
  for (const [kind, keys] of Object.entries({ text: 'hunter_standing nen_profile relationship_notes table_secret description quick_reference identity ties money_debts contacts category_discovery aura_appearance capacity_notes hatsu_worksheets skills_without_nen gear goals_next_steps sheet_history recovery_notes', string: 'hunts reputation origin licence speciality current_state_location current_state_condition provenance number group_heading source_path', number: 'age stars capacity_used capacity_available', enum: 'nen_status nen_category aura_band', capability_list: 'techniques hatsu', relationship_map: 'relationships' })) for (const key of keys.split(' ')) expected[key] = kind;
  const fields = types.character!.fields;
  expect(Object.fromEntries(fields.map(f => [f.key, f.type]))).toEqual(expected);
  expect(fields.every(f => f.required !== true && f.type in FIELD_VOCABULARY)).toBe(true);
  expect(fields.find(f => f.key === 'stars')).toMatchObject({ min: 0, max: 3 });
  for (const key of ['capacity_used', 'capacity_available']) expect(fields.find(f => f.key === key)).toMatchObject({ min: 0 });
  expect(fields.find(f => f.key === 'nen_status')).toMatchObject({ values: ['ordinary', 'nodes_opened', 'principles_learned', 'hatsu'] });
  expect(fields.find(f => f.key === 'nen_category')).toMatchObject({ values: ['unknown', 'enhancement', 'emission', 'manipulation', 'transmutation', 'conjuration', 'specialization'] });
  expect(fields.find(f => f.key === 'aura_band')).toMatchObject({ values: ['Fresh', 'Working', 'Strained', 'Spent'] });
  for (const type of ['faction', 'location']) expect(types[type]!.fields.map(f => [f.key, f.type, f.required])).toEqual([['description', 'text', undefined], ...['provenance', 'number', 'group_heading', 'source_path'].map(key => [key, 'string', undefined])]);
});

it('declares all sources and parses the raw entity files', () => {
  expect(config.sources).toEqual({ characterSheets: { directory: 'entities/characters', exclude: ['_TEMPLATE.md'], type: 'character', preambleField: 'description', sections: [['Quick Reference', 'quick_reference'], ['Identity', 'identity'], ['Ties', 'ties'], ['Hunter Standing', 'hunter_standing'], ['Nen Profile', 'nen_profile'], ['Hatsu', 'hatsu_worksheets'], ['Skills Without Nen', 'skills_without_nen'], ['Gear', 'gear'], ['Goals and Next Steps', 'goals_next_steps'], ['Relationships', 'relationship_notes'], ['Secret', 'table_secret'], ['Sheet History', 'sheet_history']].map(([heading, field]) => ({ heading, field })) }, exclude: ['obsidian/**', 'tools/**', 'visuals/_smoke-test/**'], private: ['GM.md', 'threads/**', 'entities/npcs/original.md'], publicArchive: ['canon-exceptions.md', 'STATE.md', 'rules/universe.md', 'rules/house-rules.md'], privateLabels: ['Next, if nobody interferes'], extraPublicRules: [{ path: '../gm-rules/UNIVERSAL_GM_RULES_v2.md', id: 'universal-gm-rules-v2' }], entitySources: [{ path: 'entities/locations.md', type: 'location', collectiveHeadings: [] }, { path: 'entities/factions.md', type: 'faction', collectiveHeadings: [] }, { path: 'entities/npcs/canon.md', type: 'character', collectiveHeadings: collectives }] });
  const parsed = config.sources.entitySources.map(source => extractConfiguredEntityBlocks(read(source.path), source.path, source).entities);
  expect(parsed[0]!.filter(e => e.type === 'location')).toHaveLength(25);
  expect(parsed[1]!.filter(e => e.type === 'faction')).toHaveLength(17);
  expect(parsed[2]!.filter(e => e.type === 'character')).toHaveLength(32);
  expect(parsed[2]!.filter(e => e.type === 'faction').map(e => e.name)).toEqual(collectives);
});

it('uses the rule builder IDs for the four requested sections', () => {
  const paths = ['rules/house-rules.md', 'rules/universe.md'];
  const rules = buildCampaignValidationRules(Object.fromEntries(paths.map(path => [path, read(path)])));
  const sections = [['rules/house-rules.md', 'Tags used in every world file'], ['rules/house-rules.md', 'Images'], ['rules/house-rules.md', 'Check-in'], ['rules/universe.md', 'Confidence report']];
  const ids = sections.map(([path, heading]) => {
    const found = rules.filter(rule => rule.check.startsWith(`## ${heading}\n`) && rule.check.endsWith(`Source: ${path}`));
    expect(found).toHaveLength(1);
    return found[0]!.id;
  });
  expect(Object.keys(config.ruleSeverity).sort()).toEqual(ids.sort());
  expect(Object.values(config.ruleSeverity)).toEqual(['log', 'log', 'log', 'log']);
  expect(Object.values(config.ruleSeverity)).not.toContain('block');
});

it('extracts the four configured sheets and excludes the template', () => {
  const dir = 'entities/characters';
  const sources = Object.fromEntries(readdirSync(resolve(folder, dir)).filter(f => f.endsWith('.md')).map(f => [`${dir}/${f}`, read(`${dir}/${f}`)]));
  const result = extractConfiguredCharacterSheets(sources, config.sources.characterSheets!);
  expect(result.entities.map(e => e.name).sort()).toEqual(['Noah', 'Vanitas', 'Yuma Idris Calder', 'Zyaire']);
  expect(result.unmapped).toEqual([]);
  expect(result.issues).toEqual([]);
  expect(extractConfiguredCharacterSheets({ [`${dir}/_TEMPLATE.md`]: sources[`${dir}/_TEMPLATE.md`]! }, config.sources.characterSheets!).entities).toEqual([]);
});
