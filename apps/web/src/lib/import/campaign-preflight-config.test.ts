import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, relative } from 'node:path';
import { expect, it } from 'vitest';
import { campaignImportConfigSchema, loadCampaignImportConfig, matchesCampaignSelector } from './campaign-import-config';
import { preflightCampaign } from './campaign-preflight';
import { assertCampaignWriteReady } from './campaign-cli';
import { readCampaignFolder } from './campaign-folder';
import { buildNarutoLarpEntitySchema } from './universe-builder';
function config() { return { version: 1, universe: { name: 'Test', entitySchema: buildNarutoLarpEntitySchema(), progressionModel: 'gated_capability_ladder', progressionConfig: { causeTags: ['training'] }, resolutionModel: 'none', resolutionConfig: {} }, allowEmptyTranscript: true, sources: { exclude: ['excluded/**'], extraPublicRules: [{ path: '../extra.md', id: 'extra' }], entitySources: [] }, storyDefaults: { title: 'Test', chapterFormat: 'campaign', combatPause: 'before_first_blow', resourceRegen: 'none' } }; }
function fixture() { const parent = mkdtempSync(join(tmpdir(), 'campaign-preflight-')); const folder = join(parent, 'campaign'); mkdirSync(join(folder, 'rules'), { recursive: true }); mkdirSync(join(folder, 'excluded')); writeFileSync(join(folder, 'OGFile.md'), 'Introduction'); writeFileSync(join(folder, 'rules', 'world.md'), '## Law\nPublic rule.'); writeFileSync(join(folder, 'excluded', 'secret.md'), 'Excluded'); writeFileSync(join(parent, 'extra.md'), '## Extra\nA rule.'); writeFileSync(join(folder, 'storyforge-import.json'), JSON.stringify(config())); return folder; }
it('validates configuration and registry names and portable selectors', () => { expect(campaignImportConfigSchema.safeParse(config()).success).toBe(true); expect(campaignImportConfigSchema.safeParse({ ...config(), extra: true }).success).toBe(false); const bad = config(); bad.universe.progressionModel = 'bogus'; expect(campaignImportConfigSchema.safeParse(bad).success).toBe(false); expect(() => campaignImportConfigSchema.parse({ ...config(), sources: { exclude: ['../outside/**'] } })).toThrow(/path/i); expect(matchesCampaignSelector('threads/a.md', 'threads/**')).toBe(true); expect(matchesCampaignSelector('threads-other/a.md', 'threads/**')).toBe(false); });
it('excludes sources, loads extra rules, accepts empty transcripts, and refuses writes', () => { const plan = preflightCampaign(fixture()); expect(plan.chapters.chapters).toHaveLength(0); expect(plan.chapters.issues).toEqual([]); expect(plan.contents.sourceDocuments['excluded/secret.md']).toBeUndefined(); expect(plan.extraRules.map((r) => r.sourcePath)).toEqual(['extra-rules/extra.md']); expect(plan.intendedCounts.extraRuleSources).toBe(1); expect(plan.audienceReady).toBe(true); expect(plan.configuredSinks).toBeDefined(); expect(() => assertCampaignWriteReady(plan)).not.toThrow(); expect(plan.configDigest).toMatch(/^[a-f0-9]{64}$/); });
it('rejects missing external sources, unknown severity, malformed headers and explicit missing configuration', () => { const folder = fixture(); const missing = config(); missing.sources.extraPublicRules[0]!.path = '../missing.md'; writeFileSync(join(folder, 'storyforge-import.json'), JSON.stringify(missing)); expect(() => preflightCampaign(folder)).toThrow(/sources.extraPublicRules/); writeFileSync(join(folder, 'storyforge-import.json'), JSON.stringify({ ...config(), ruleSeverity: { unknown: 'log' } })); expect(() => preflightCampaign(folder)).toThrow(/ruleSeverity/); writeFileSync(join(folder, 'storyforge-import.json'), JSON.stringify(config())); writeFileSync(join(folder, 'OGFile.md'), '# Chapter 1 - Bad'); expect(() => preflightCampaign(folder)).toThrow(/transcript/); expect(() => loadCampaignImportConfig(folder, join(folder, 'no.json'))).toThrow(/config/); });
it('keeps unconfigured real fixture inputs exactly', () => { const folder = resolve(__dirname, '../../../../../NarutoLarp'); expect(preflightCampaign(folder).contents).toEqual(readCampaignFolder(folder)); }, 30000);
it('freezes the plan and reports unmatched selectors', () => {
  const folder = fixture(); const value = config();
  value.sources.exclude.push('missing/**');
  writeFileSync(join(folder, 'storyforge-import.json'), JSON.stringify(value));
  const plan = preflightCampaign(folder);
  expect(Object.isFrozen(plan)).toBe(true);
  expect(Object.isFrozen(plan.diagnostics)).toBe(true);
  expect(Object.isFrozen(plan.extraRules)).toBe(true);
  expect(plan.diagnostics).toContain('unmatched selector: exclude: missing/**');
});
it.each(['../escape.md', '/absolute.md', 'C:/absolute.md'])('rejects unsafe selector and entity path %s', (path) => {
  expect(campaignImportConfigSchema.safeParse({ ...config(), sources: { exclude: [path] } }).success).toBe(false);
  expect(campaignImportConfigSchema.safeParse({ ...config(), sources: { private: [path] } }).success).toBe(false);
  expect(campaignImportConfigSchema.safeParse({ ...config(), sources: { publicArchive: [path] } }).success).toBe(false);
  expect(campaignImportConfigSchema.safeParse({ ...config(), sources: { entitySources: [{ path, type: 'location' }] } }).success).toBe(false);
});
it.each(['/absolute.md', 'C:/absolute.md'])('rejects absolute external rule path %s', (path) => {
  expect(campaignImportConfigSchema.safeParse({ ...config(), sources: { extraPublicRules: [{ path, id: 'extra' }] } }).success).toBe(false);
});
it('rejects an external rule realpath outside the campaign parent', () => {
  const folder = fixture();
  const outside = mkdtempSync(join(tmpdir(), 'outside-campaign-'));
  const external = join(outside, 'rules.md'); writeFileSync(external, 'rule');
  const value = config(); value.sources.extraPublicRules[0]!.path = relative(folder, external).replaceAll('\\', '/');
  writeFileSync(join(folder, 'storyforge-import.json'), JSON.stringify(value));
  expect(() => preflightCampaign(folder)).toThrow(/sources.extraPublicRules/);
});

