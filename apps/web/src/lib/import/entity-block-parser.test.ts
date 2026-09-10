import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { extractEntityBlocks } from './entity-block-parser';

const ROOT = join(__dirname, '..', '..', '..', '..', '..');
const read = (relative: string) => readFileSync(join(ROOT, 'NarutoLarp', relative), 'utf8');

describe('extractEntityBlocks', () => {
  it('extracts named cell subsections and skips reference headings', () => {
    const result = extractEntityBlocks(read('entities/npcs/cells.md'), 'entities/npcs/cells.md');
    expect(result.entities.map((entity) => entity.name)).toEqual(expect.arrayContaining([
      'Rin Kaji', 'Hoshiko Amagai', 'Jūzō Mikazuki', 'Kanna Suiren', 'Osamu Raidon', 'Chiyo Tsurugi',
    ]));
    expect(result.skipped).toContainEqual(expect.objectContaining({ name: 'Cross-Cell Notes for the GM', reason: 'reference' }));
  });

  it('reports placeholders, character-sheet references, and unnamed rows', () => {
    const antagonists = extractEntityBlocks(read('entities/npcs/antagonists.md'), 'entities/npcs/antagonists.md');
    expect(antagonists.skipped).toContainEqual(expect.objectContaining({ reason: 'placeholder' }));
    const allies = extractEntityBlocks(read('entities/npcs/allies.md'), 'entities/npcs/allies.md');
    expect(allies.skipped).toContainEqual(expect.objectContaining({ name: 'Ty', reason: 'character-sheet-cross-reference' }));
    expect(allies.skipped).toContainEqual(expect.objectContaining({ name: 'Ino Yamanaka', reason: 'character-sheet-cross-reference' }));
    expect(allies.entities.map((entity) => entity.name)).toEqual(expect.arrayContaining(['Reiko', 'Yuriko', 'Renga', 'Amaya']));
  });

  it('extracts source-path entities from faction and location tables', () => {
    const factions = extractEntityBlocks(read('entities/factions.md'), 'entities/factions.md');
    expect(factions.entities.map((entity) => entity.name)).toEqual(expect.arrayContaining(['Uchiha']));
    const locations = extractEntityBlocks(read('entities/locations.md'), 'entities/locations.md');
    expect(locations.entities.map((entity) => entity.name)).toEqual(expect.arrayContaining(['Land of Fire (Hi no Kuni)', 'Hokage Rock / Hokage Monument']));
    expect(locations.skipped).toContainEqual(expect.objectContaining({ name: 'The Five Great Shinobi Countries', reason: 'reference' }));
  });
});
