import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import { preflightCampaign } from './campaign-preflight';
import { configuredManifest, formatConfiguredPreflight } from './dry-run-report';
import { buildNarutoLarpEntitySchema } from './universe-builder';

it('keeps private fragments out of every public plan and report sink', () => {
  const folder = mkdtempSync(join(tmpdir(), 'sink-canary-'));
  const put = (path: string, content: string) => { const target = join(folder, path); mkdirSync(join(target, '..'), { recursive: true }); writeFileSync(target, content); };
  put('OGFile.md', 'Introduction\n');
  put('GM.md', 'wholeSecret\n');
  put('entities/locations.md', '## 1. Harbor [C]\nPublic harbor.\n### GM-private\nheadingSecret\n');
  put('rules/law.md', '## Law\n- GM-private: listSecret\n\n| Name | Value |\n| --- | --- |\n| GM-private: rowSecret | x |\n\nNext, if nobody interferes: labelSecret\n');
  put('excluded/file.md', 'excludedContentSecret\n');
  put('private/imageSecret.png', 'image');
  put('entities/characters/alice.md', '# Alice\n\n## Description\nPublic description\n\n## Current State\nPublic state\n\nGM-private: sheetSecret\n');
  put('storyforge-import.json', JSON.stringify({
    version: 1,
    universe: { name: 'Test', entitySchema: buildNarutoLarpEntitySchema(), progressionModel: 'gated_capability_ladder', progressionConfig: { causeTags: ['training'] }, resolutionModel: 'none', resolutionConfig: {} },
    allowEmptyTranscript: true,
    sources: {
      exclude: ['excluded/**'],
      private: ['GM.md', 'private/**'],
      privateLabels: ['Next, if nobody interferes'],
      characterSheets: {
        directory: 'entities/characters',
        exclude: ['_TEMPLATE.md'],
        type: 'character',
        preambleField: 'description',
        sections: [
          { heading: 'Description', field: 'description' },
          { heading: 'Current State', field: 'current_state_notes' },
        ],
      },
      entitySources: [{ path: 'entities/locations.md', type: 'location' }],
    },
    storyDefaults: { title: 'Test', chapterFormat: 'campaign', combatPause: 'before_first_blow', resourceRegen: 'none' },
  }));
  const plan = preflightCampaign(folder);
  const sinks = plan.configuredSinks!;
  const publicData = JSON.stringify([sinks.publicRuleFiles, sinks.rules, sinks.publicCanonSources, sinks.entities, sinks.sheetEntities, sinks.archiveSources, sinks.assets, plan.contents]);
  const report = formatConfiguredPreflight(plan);
  const json = JSON.stringify(configuredManifest(plan));
  for (const secret of ['wholeSecret', 'headingSecret', 'listSecret', 'rowSecret', 'labelSecret', 'sheetSecret']) {
    expect(publicData).not.toContain(secret);
    expect(report).not.toContain(secret);
    expect(json).not.toContain(secret);
    expect(JSON.stringify(sinks.partition.privateDocuments)).toContain(secret);
  }
  expect(publicData).not.toContain('excludedContentSecret');
  expect(report).not.toContain('excludedContentSecret');
  expect(json).not.toContain('excludedContentSecret');
  expect(JSON.stringify(sinks.partition.privateDocuments)).not.toContain('excludedContentSecret');
  expect(report).toContain('excluded: excluded/file.md');

  expect(publicData).not.toContain('imageSecret');
  expect(JSON.stringify(sinks.partition.privateDocuments)).not.toContain('imageSecret');
  expect(report).toContain('private/imageSecret.png');
  expect(json).toContain('private/imageSecret.png');

  expect(sinks.sheetEntities).toHaveLength(1);
  expect(sinks.sheetEntities[0]?.name).toBe('Alice');
  expect(sinks.sheetEntities[0]?.data.current_state_notes).toBe('Public state');
});

it('keeps campaign private markers out of saved evidence', () => {
  for (const ext of ['txt', 'json']) {
    const contents = readFileSync(resolve(__dirname, `../../../../../handoffs/evidence/hxh-import/dry-run-campaign-import-config-2026-11-23.${ext}`), 'utf8');
    expect(contents).not.toContain('GM-private:');
    expect(contents).not.toContain('Next, if nobody interferes:');
  }
});
