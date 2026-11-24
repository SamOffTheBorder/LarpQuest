import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { extractEntityBlocks, mergeEntityBlocks, extractConfiguredEntityBlocks } from './entity-block-parser';
import { splitCampaignAudience } from './campaign-audience';
import { loadCampaignImportConfig } from './campaign-import-config';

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

  it('skips warnings and prose notes, separates paired people, and recognizes collective names', () => {
    const result = extractEntityBlocks(`### ⚠ THIS CAMPAIGN DIVERGES HERE — ruling
Not a person.
### What roaming means in practice — guidance
Not a person.
| Name | Role | Notes |
|---|---|---|
| **Ada North & Bea South** | Council elders | Friends. |
| **The Azure Four / Five** | Elite fighters | A named group. |
| **The North Brothers** | Fighters | Two siblings. |
| **Mercenaries generally** | Fighters | A category. |
`, 'entities/npcs/allies.md');
    expect(result.entities.map((entity) => entity.name)).toEqual(['Ada North', 'Bea South', 'The Azure Four / Five', 'The North Brothers']);
    expect(result.entities[2]?.type).toBe('faction');
    expect(result.entities[3]?.type).toBe('faction');
    expect(result.entities[0]?.description).toContain('Council elders');
    expect(result.skipped).toHaveLength(3);
  });

  it('does not skip people or groups merely because their notes reference another character sheet', () => {
    const result = extractEntityBlocks(`| Name | Role | Notes |
|---|---|---|
| **Ada** | Leader | Friend of Bo: \`../characters/bo.md\`. |
| **Team Ten** | Ada and Bo | Full campaign sheets: \`../characters/bo.md\`. |
| **Bo** | Scout | Full sheet: \`../characters/bo.md\`. |
`, 'entities/npcs/allies.md');
    expect(result.entities.map((entity) => entity.name)).toEqual(['Ada', 'Team Ten']);
    expect(result.entities[1]?.type).toBe('faction');
    expect(result.skipped).toContainEqual(expect.objectContaining({ name: 'Bo', reason: 'character-sheet-cross-reference' }));
  });

  it('reads bold bullets and Place/Notes tables without treating example code or field labels as entities', () => {
    const result = extractEntityBlocks(`## Places
- **Amber Gate** — an old town.
- **Description:** ordinary field.
| Place | Notes |
|---|---|
| **Blue Island** | A **rocky** shore. |

\`\`\`md
### Example Person — fake
\`\`\`
`, 'entities/locations.md');
    expect(result.entities.map((entity) => entity.name)).toEqual(['Amber Gate', 'Blue Island']);
    expect(result.entities[1]?.description).toContain('**rocky**');
  });

  it('captures the campaign organizations, hidden villages and established places without prose-label junk', () => {
    const factions = extractEntityBlocks(read('entities/factions.md'), 'entities/factions.md');
    expect(factions.entities.map((entity) => entity.name)).toEqual(expect.arrayContaining([
      'ANBU (Ansatsu Senjutsu Tokushu Butai)', 'Root (Ne)', 'The Konoha Council', 'The Military Police Force',
      'Medical Corps', 'Intelligence Division / Torture and Interrogation Force', 'The Akatsuki', 'The Seven Ninja Swordsmen of the Mist',
    ]));
    expect(factions.entities.some((entity) => /THIS CAMPAIGN|They inhabit|Shinobi War|branch family/u.test(entity.name))).toBe(false);
    expect(factions.entities.find((entity) => entity.name === 'Konan')?.type).toBe('character');
    const locations = extractEntityBlocks(read('entities/locations.md'), 'entities/locations.md');
    expect(locations.entities.map((entity) => entity.name)).toEqual(expect.arrayContaining([
      'Konohagakure', 'Kirigakure', 'Kumogakure', 'Sunagakure', 'Iwagakure',
      'Otogakure (Sound) — Land of Rice Fields', 'Amegakure (Rain) — Land of Rain',
      'Otafuku Gate', 'Daikoku Island', 'Kannazuki relay station', 'Nakano river valley farms',
      'Unnamed relay station, northeast Fire Country line', 'Training Ground Nine', 'sealed Uchiha district',
    ]));
    expect(locations.entities.some((entity) => ['Sammy', 'Gino', 'Noah', 'David', 'Tamarii'].includes(entity.name))).toBe(false);
    expect(locations.entities.find((entity) => entity.name === 'Clan compounds')?.type).toBeUndefined();
  });
});


describe('structural entity merges', () => {
  const block = (name: string, sourcePath = 'entities/npcs/one.md', description = 'Short.') => ({ name, sourcePath, description });

  it('merges a unique single-token prefix, keeping the full name and longer description', () => {
    const result = mergeEntityBlocks([block('Alex', undefined, 'A longer cross-reference description.'), block('Alex Vale')]);
    expect(result.entities).toHaveLength(1);
    expect(result.entities[0]).toMatchObject({ name: 'Alex Vale', aliases: ['Alex'], description: expect.stringContaining('longer cross-reference') });
  });

  it('does not merge ambiguous prefixes, including fuller names in different files', () => {
    const first = extractEntityBlocks('| Name | Notes |\n|---|---|\n| Alex | Short |\n| Alex Vale | Full |', 'entities/npcs/one.md');
    const result = mergeEntityBlocks([...first.entities, block('Alex Stone', 'entities/npcs/two.md')]);
    expect(result.entities.map((entity) => entity.name)).toEqual(['Alex', 'Alex Vale', 'Alex Stone']);
  });

  it.each(['Alex Vale / Raven', 'Alex Vale (as "Raven")', 'Alex Vale ("Raven")'])('preserves explicit aliases in %s', (name) => {
    const result = mergeEntityBlocks([block(name), block('Raven', 'entities/npcs/two.md')]);
    expect(result.entities).toHaveLength(1);
    expect(result.entities[0]!.name).toBe('Alex Vale');
    expect(result.entities[0]!.description).toContain('Aliases: Raven');
    expect(result.merges.at(-1)!.sourcePaths).toEqual(['entities/npcs/one.md', 'entities/npcs/two.md']);
  });

  it('keeps the explicit primary name when a bare alias appeared first', () => {
    const result = mergeEntityBlocks([block('Raven'), block('Alex Vale / Raven')]);
    expect(result.entities).toHaveLength(1);
    expect(result.entities[0]!.name).toBe('Alex Vale');
  });

  it('resolves transitive aliases even when their linking entry appears last', () => {
    const result = mergeEntityBlocks([block('Alex Vale'), block('Raven'), block('Alex Vale / Raven')]);
    expect(result.entities).toHaveLength(1);
    expect(result.entities[0]!.name).toBe('Alex Vale');
  });

  it('reports cross-file prefix merges in the dry run and preserves collective slash names', async () => {
    const { buildDryRunReport, formatDryRunReport } = await import('./dry-run-report');
    const report = buildDryRunReport('', {}, {
      'entities/npcs/one.md': '| Name | Notes |\n|---|---|\n| Alex | Short |',
      'entities/npcs/two.md': '| Name | Notes |\n|---|---|\n| Alex Vale | Full |',
    });
    expect(report.nonCharacterEntities.map((entity) => entity.name)).toEqual(['Alex Vale']);
    expect(formatDryRunReport(report)).toContain('Alex Vale <- Alex');
    expect(report.entityMerges[0]!.sourcePaths).toEqual(['entities/npcs/two.md', 'entities/npcs/one.md']);
    expect(mergeEntityBlocks([{ ...block('Land of One / Land of Two', 'entities/locations.md'), type: 'location' }]).entities[0]!.name).toBe('Land of One / Land of Two');
  });

  it('merges real campaign short names and reversed aliases across source files', () => {
    const parsed = ['entities/npcs/allies.md', 'entities/npcs/antagonists.md', 'entities/factions.md'].flatMap((path) => extractEntityBlocks(read(path), path).entities);
    const result = mergeEntityBlocks(parsed);
    expect(result.entities.filter((entity) => entity.name === 'Tsunade Senju')).toHaveLength(1);
    expect(result.entities.some((entity) => entity.name === 'Tsunade')).toBe(false);
    expect(result.entities.filter((entity) => [entity.name, ...(entity.aliases ?? [])].includes('Obito Uchiha'))).toHaveLength(1);
  });
});


describe('aggregate labels', () => {
  it('keeps ambiguous list names and counted inline rosters without standalone entries', () => {
    const result = extractEntityBlocks(`- **Three Regions** - Amber (north), Blue (south), Copper (west). Each has a governor.
- **Amber / Blue / Copper** - regions.
- **Other lands and others** - regions.
- **Other lands etc.** - regions.
- **Gate / Monument** - two names for one place.`, 'entities/locations.md');
    expect(result.entities).toHaveLength(5);
    expect(result.possibleAggregates).toHaveLength(4);
    expect(result.skipped.filter((entry) => entry.reason.startsWith('aggregate'))).toHaveLength(0);
  });
  it('drops same-type roster headings but preserves factions with character members', () => {
    const result = extractEntityBlocks(`## The Clans
| Clan | Notes |
|---|---|
| Amber | First |
| Blue | Second |
## The Council
| Member | Notes |
|---|---|
| Ada | Chair |
| Bea | Deputy |`, 'entities/factions.md');
    expect(result.entities.map((entry) => entry.name)).toEqual(expect.arrayContaining(['Amber', 'Blue', 'Ada', 'Bea', 'The Council']));
    expect(result.entities.some((entry) => entry.name === 'The Clans')).toBe(false);
    expect(result.skipped).toContainEqual(expect.objectContaining({ name: 'The Clans', reason: 'aggregate-same-type-roster' }));
  });
  it('reports real aggregate labels while retaining member organizations', () => {
    const factions = extractEntityBlocks(read('entities/factions.md'), 'entities/factions.md');
    expect(factions.entities.some((entry) => entry.name === 'Five Great Shinobi Villages')).toBe(true);
    expect(factions.possibleAggregates).toContainEqual(expect.objectContaining({ name: 'Five Great Shinobi Villages' }));
    expect(factions.entities.some((entry) => entry.name === 'The Akatsuki')).toBe(true);
    const places = extractEntityBlocks(read('entities/locations.md'), 'entities/locations.md');
    expect(places.entities.some((entry) => entry.name.startsWith('Land of Snow / Land of Iron /'))).toBe(true);
  });
});

it('F5 drops a literal same-type inline roster only when its entries exist independently', () => {
  const result = extractEntityBlocks('- **Three Regions** - Amber (north), Blue (south), Copper (west).\n- **Amber** - Northern region.\n- **Blue** - Southern region.\n- **Copper** - Western region.', 'entities/locations.md');
  expect(result.entities.map(entry => entry.name)).toEqual(['Amber', 'Blue', 'Copper']);
  expect(result.skipped).toContainEqual({ name: 'Three Regions', sourcePath: 'entities/locations.md', reason: 'aggregate-counted-enumeration' });
});

describe('extractConfiguredEntityBlocks', () => {
  const options = { type: 'character' as const, collectiveHeadings: ['The Guild'] };
  it('recognizes tagged entries, preserves provenance and exact body, and reports ambiguity', () => {
    const markdown = '## 1. Group\n### **1a. A and B** `[C?]`\nbody\n#### Detail\ntext\n### The Guild [O]\nguild\n## 2. **Place (Old)** `[F]`\nplace\n## Untagged\n### Missing\n';
    const result = extractConfiguredEntityBlocks(markdown, 'source.md', options);
    expect(result.entities).toEqual([
      { name: 'A and B', sourcePath: 'source.md', description: 'body\n#### Detail\ntext\n', type: 'character', provenance: 'C?', number: '1a', groupHeading: '1. Group', originalHeading: '**1a. A and B** `[C?]`' },
      { name: 'The Guild', sourcePath: 'source.md', description: 'guild\n', type: 'faction', provenance: 'O', groupHeading: '1. Group', originalHeading: 'The Guild [O]' },
      { name: 'Place (Old)', sourcePath: 'source.md', description: 'place\n', type: 'character', provenance: 'F', number: '2', originalHeading: '2. **Place (Old)** `[F]`' },
    ]);
    expect(result.needsApproval.map(({ reason }) => reason)).toEqual(['sub-entry', 'paired']);
    expect(result.skipped.map(({ reason }) => reason)).toEqual(['missing provenance tag', 'missing provenance tag', 'missing provenance tag']);
  });
  it('rejects duplicate cleaned names and ignores headings inside fences', () => {
    expect(() => extractConfiguredEntityBlocks('## 1. Name [C]\n### **Name** `[O]`\n', 's', options)).toThrow('Duplicate entity name');
    expect(extractConfiguredEntityBlocks('```md\n### Fake [C]\n```\n### The person [C]\n', 's', options).entities.map(e => [e.name, e.type])).toEqual([['The person', 'character']]);
  });
  it('parses configured real sources', () => {
    const fixture = (path: string, type: 'location' | 'faction' | 'character', collectiveHeadings: string[] = []) =>
      extractConfiguredEntityBlocks(readFileSync(join(ROOT, 'HunterXHunterLarp', path), 'utf8'), path, { type, collectiveHeadings });
    const locations = fixture('entities/locations.md', 'location');
    expect(locations.entities).toHaveLength(25);
    expect(locations.entities.every(e => e.type === 'location' && !!e.number && !e.name.includes('[C'))).toBe(true);
    expect(locations.skipped).toContainEqual(expect.objectContaining({ name: 'The Verrow Reach `[O]`', reason: 'unnumbered group heading' }));
    const factions = fixture('entities/factions.md', 'faction');
    expect(factions.entities.filter(e => /^\d+$/u.test(e.number ?? ''))).toHaveLength(16);
    expect(factions.needsApproval).toContainEqual(expect.objectContaining({ name: 'Internal factions', reason: 'sub-entry' }));
    expect(factions.entities.every(e => e.type === 'faction')).toBe(true);
    const collectives = ['The Spiders (rank and file)', 'The Ten Dons and the Shadow Beasts', 'The surviving Ants: Meleoron, Ikalgo, Colt, Welfin and others', 'The Zodiacs as a body', 'The Kakin princes'];
    const people = fixture('entities/npcs/canon.md', 'character', collectives);
    const source = readFileSync(join(ROOT, 'HunterXHunterLarp/entities/npcs/canon.md'), 'utf8');
    expect(people.entities).toHaveLength((source.match(/^### .+\[(?:C\??|O|F)\]\s*$/gmu) ?? []).length);
    expect(people.entities.filter(e => e.type === 'faction').map(e => e.name)).toEqual(collectives);
    expect(people.entities.filter(e => !collectives.includes(e.name)).every(e => e.type === 'character')).toBe(true);
    expect(people.needsApproval).toContainEqual(expect.objectContaining({ name: 'Silva and Zeno Zoldyck', reason: 'paired' }));
    expect(people.skipped).toContainEqual(expect.objectContaining({ name: '1. Hunter Association and examiners', reason: 'missing provenance tag' }));
  });
});

describe('split then configured parse', () => {
  const folder = join(ROOT, 'HunterXHunterLarp');
  const loaded = loadCampaignImportConfig(folder)!;
  const sources = loaded.config.sources.entitySources;
  const raw = Object.fromEntries(sources.map(s => [s.path, readFileSync(join(folder, s.path), 'utf8')]));
  const parse = (input: Record<string, string>) => {
    const split = splitCampaignAudience(input, loaded.config);
    return { split, parsed: Object.fromEntries(sources.map(s => [s.path, extractConfiguredEntityBlocks(split.publicSources[s.path] ?? '', s.path, { type: s.type, collectiveHeadings: s.collectiveHeadings })])) };
  };
  it('keeps the reviewed entity counts on public text and leaves no private text in descriptions', () => {
    const { split, parsed } = parse(raw);
    const counts = Object.fromEntries(sources.map(s => [s.path, [parsed[s.path]!.entities.length, parsed[s.path]!.skipped.length, parsed[s.path]!.needsApproval.length]]));
    expect(counts).toEqual({ 'entities/locations.md': [25, 1, 3], 'entities/factions.md': [17, 1, 4], 'entities/npcs/canon.md': [37, 11, 9] });
    for (const doc of split.privateDocuments) {
      const firstLine = doc.markdown.split('\n').find(l => l.trim())?.trim();
      if (!firstLine || firstLine.length < 12) continue;
      for (const result of Object.values(parsed)) expect(result.entities.some(e => e.description.includes(firstLine))).toBe(false);
    }
  });
  it('removes a private child heading and its body from the described entity', () => {
    const path = sources[0]!.path;
    const input = { [path]: '## 1. Hall [C]\npublic body\n#### GM-private notes\nSECRET-TEXT\n### Next place [C]\nmore\n' };
    const { split, parsed } = parse(input);
    const out = parsed[path]!.entities.map(e => e.description).join('\n');
    expect(out).toContain('public body');
    expect(out).not.toContain('SECRET-TEXT');
    expect(split.privateDocuments.map(d => d.markdown).join('')).toContain('SECRET-TEXT');
  });
});
