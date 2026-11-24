import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { readCampaignFolder, readCampaignRuleFiles } from './campaign-folder';

const REPO_ROOT = join(__dirname, '..', '..', '..', '..', '..');

describe('readCampaignRuleFiles', () => {
  it('reads every Markdown rule file from a campaign folder', () => {
    const files = readCampaignRuleFiles(join(REPO_ROOT, 'NarutoLarp'));
    expect(Object.keys(files)).toEqual(expect.arrayContaining([
      'chakra-tracking.md',
      'house-rules.md',
      'progression.md',
      'universe.md',
    ]));
    expect(files['universe.md']).toMatch(/Canon Bible/i);
  });

  it('rejects a missing rules directory rather than creating a partial import', () => {
    expect(() => readCampaignRuleFiles(join(REPO_ROOT, 'folder-that-does-not-exist'))).toThrow();
  });

  it('recursively includes nested Markdown files with normalized, stable paths', () => {
    const campaign = mkdtempSync(join(tmpdir(), 'larpquest-rules-'));
    try {
      mkdirSync(join(campaign, 'rules', 'optional'), { recursive: true });
      writeFileSync(join(campaign, 'rules', 'z-last.md'), 'Z rule');
      writeFileSync(join(campaign, 'rules', 'optional', 'a-first.md'), 'A rule');

      expect(readCampaignRuleFiles(campaign)).toEqual({
        'optional/a-first.md': 'A rule',
        'z-last.md': 'Z rule',
      });
    } finally {
      rmSync(campaign, { recursive: true, force: true });
    }
  });

  it('preserves every Markdown document and image, not only parser-specific files', () => {
    const contents = readCampaignFolder(join(REPO_ROOT, 'NarutoLarp'));

    expect(contents.transcript).toBe(contents.sourceDocuments['OGFile.md']);
    expect(contents.canonExceptions).toBe(contents.sourceDocuments['canon-exceptions.md']);
    expect(Object.keys(contents.sourceDocuments)).toEqual(expect.arrayContaining([
      'GM.md',
      'GMTestingOGFile.md',
      'canon-exceptions.md',
      'entity-history.md',
      'audit/dead-canon.md',
      'chapters/state-at-7.md',
      'entities/npcs/antagonists.md',
    ]));
    expect(Object.keys(contents.sourceDocuments)).toHaveLength(35);
    expect(contents.imageAssets.map((asset) => asset.sourcePath)).toEqual([
      'ImagesSent/,/David.jpg',
      'ImagesSent/,/Gino.jpg',
      'ImagesSent/,/Noah.jpg',
      'ImagesSent/,/Sammy.png',
      'ImagesSent/,/Tamarii.jpg',
    ]);
  });
});
