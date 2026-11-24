import { describe, expect, it } from 'vitest';
import { assertCampaignWriteReady, assertSupabaseLocality, campaignStoryInput, formatCampaignWriteCounts, formatConfiguredCampaignWriteCounts, parseCampaignCli, selectCampaignImporter } from './campaign-cli';
import type { PreparedCampaignImport } from './campaign-plan-types';
import type { ImportResult } from './campaign-importer';
import type { ConfiguredImportResult } from './campaign-importer-configured';

describe('campaign CLI safety helpers', () => {
  it.each(['local', 'hosted', 'claude'] as const)('accepts preset %s', (modelPreset) => {
    expect(parseCampaignCli(['owner', '--model-preset', modelPreset], 'write').modelPreset).toBe(modelPreset);
  });
  it('validates Claude overrides using the existing schema', () => {
    expect(parseCampaignCli(['owner', '--model-preset', 'claude', '--claude-model', 'opus', '--claude-effort', 'high'], 'write').subscriptionChoice).toEqual({ model: 'opus', effort: 'high' });
    expect(() => parseCampaignCli(['owner', '--model-preset', 'claude', '--claude-model', 'bogus'], 'write')).toThrow();
    expect(() => parseCampaignCli(['owner', '--model-preset', 'claude', '--claude-effort', 'bogus'], 'write')).toThrow();
  });
  it('rejects model flags for supplied stories and malformed flags', () => {
    expect(() => parseCampaignCli(['owner', 'folder', 'story', '--model-preset', 'local'], 'write')).toThrow(/already has models/);
    for (const args of [['owner', '--config'], ['owner', '--unknown'], ['owner', '--config', 'a', '--config', 'b'], ['owner', '--claude-model', 'opus']]) expect(() => parseCampaignCli(args, 'write')).toThrow();
    expect(() => parseCampaignCli(['--allow-remote'], 'dry')).toThrow();
  });
  it.each(['http://localhost:55321', 'http://127.1.2.3:55321', 'http://[::1]:55321'])('accepts loopback %s', (url) => expect(() => assertSupabaseLocality(url, false)).not.toThrow());
  it.each(['http://localhost.example.org', 'http://128.0.0.1'])('rejects remote %s unless explicitly allowed', (url) => {
    expect(() => assertSupabaseLocality(url, false)).toThrow();
    expect(() => assertSupabaseLocality(url, true)).not.toThrow();
  });
  it('rejects credentials and invalid URLs even with override', () => {
    for (const url of ['http://user:secret@localhost', 'invalid', 'ftp://localhost']) expect(() => assertSupabaseLocality(url, true)).toThrow();
  });
  it('refuses configured writes before any story operation and constructs created-story defaults', () => {
    const plan = { mode: 'configured', config: { storyDefaults: { title: 'World', chapterFormat: 'campaign', combatPause: 'never', resourceRegen: 'none' } } } as PreparedCampaignImport;
    expect(() => assertCampaignWriteReady(plan)).toThrow('configured_audience_not_ready');
    expect(() => assertCampaignWriteReady({ ...plan, configuredSinks: {} } as unknown as PreparedCampaignImport)).not.toThrow();
    expect(() => assertCampaignWriteReady({ mode: 'legacy' } as PreparedCampaignImport)).not.toThrow();
    expect(selectCampaignImporter(plan)).toBe('configured');
    expect(selectCampaignImporter({ mode: 'legacy' } as PreparedCampaignImport)).toBe('legacy');
    expect(campaignStoryInput(parseCampaignCli(['owner', '--model-preset', 'claude', '--claude-model', 'opus'], 'write'), plan)).toMatchObject({ title: 'World', chapterFormat: 'campaign', useLocalModelPreset: false, subscriptionChoice: { model: 'opus' } });
    expect(campaignStoryInput(parseCampaignCli(['owner', '--model-preset', 'hosted'], 'write'), plan).useLocalModelPreset).toBe(false);
    expect(campaignStoryInput(parseCampaignCli(['owner'], 'write'), plan).useLocalModelPreset).toBe(true);
  });
  it('formats configured write counts', () => {
    const result = { counts: { referenceEntities: 2, sheetEntities: 1, historyRows: 3, chapters: 1, replayDiffs: 0, archiveDocuments: 4, images: 1, privateDocuments: 2, privatePieces: 5 } } as unknown as ConfiguredImportResult;
    const output = formatConfiguredCampaignWriteCounts(result, true);
    expect(output).toContain('5');
    expect(output).toMatch(/extracted state/i);
  });
  it('labels unknown write counts and formats confirmed outcomes', () => {
    const result = { entitiesCreated: 3, diffsApplied: 2, chaptersCreated: 0, sourceDocumentsSynced: 4, imageAssetsSynced: 1 } as ImportResult;
    const output = formatCampaignWriteCounts(result, false);
    expect(output).toContain('story_members=0');
    expect(output).toContain('entity_history=5');
    expect(output).toContain('universe_version_private=unknown');
    expect(output).toContain('usage_log=unknown');
  });
});
