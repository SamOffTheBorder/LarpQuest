import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripPrivateSections } from './private-content';
import { parseCharacterSheet } from './entity-sheet-parser';

it('keeps public sheet paragraphs and item prefixes but drops multiline private tails', () => {
  const markdown = stripPrivateSections('## Public\nPublic paragraph. GM-private secret\ncontinued secret.\n\n- **Friend** — Public relationship. GM-private secret\n  continued secret.\n- **Sibling** — Visible.\n\n## Next\nStill public.', true).markdown;
  expect(markdown).toContain('Public paragraph.');
  expect(markdown).toContain('**Friend** — Public relationship.');
  expect(markdown).toContain('**Sibling** — Visible.');
  expect(markdown).toContain('Still public.');
  expect(markdown).not.toMatch(/gm-private|secret/iu);
});

it('removes a private child without removing its public parent or siblings', () => {
  const markdown = stripPrivateSections('## Relationships\n- **Parent** — Public.\n  - **GM-private:** secret\n    continuation secret\n    - private descendant\n  - **Sibling** — Visible.\n- **Next parent** — Public too.', true).markdown;
  expect(markdown).toContain('**Parent** — Public.');
  expect(markdown).toContain('**Sibling** — Visible.');
  expect(markdown).toContain('**Next parent** — Public too.');
  expect(markdown).not.toMatch(/gm-private|secret|descendant/iu);
});

it('keeps public child blocks following an inline annotation on their parent', () => {
  const markdown = stripPrivateSections('## Relationships\n- **Parent** — Public. GM-private secret\n  continued secret\n  - **Child** — Also public.\n  - **Other child** — Visible.\n- **Next** — Public too.', true).markdown;
  expect(markdown).toContain('**Parent** — Public.');
  expect(markdown).toContain('**Child** — Also public.');
  expect(markdown).toContain('**Other child** — Visible.');
  expect(markdown).toContain('**Next** — Public too.');
  expect(markdown).not.toMatch(/gm-private|secret/iu);
});

it('still removes whole private heading sections in sheet mode', () => {
  const markdown = stripPrivateSections('## Public\nVisible.\n\n### GM-private\nSecret.\n\n#### Nested\nAlso secret.\n\n## Next\nPublic again.', true).markdown;
  expect(markdown).toContain('Visible.');
  expect(markdown).toContain('Public again.');
  expect(markdown).not.toMatch(/gm-private|secret/iu);
});

it('treats replacement-like text in a public prefix literally', () => {
  const markdown = stripPrivateSections('## Public\n- Public $& text. GM-private secret', true).markdown;
  expect(markdown).toContain('Public $& text.');
  expect(markdown).not.toMatch(/gm-private|secret/iu);
});

const directory = join(__dirname, '../../../../../NarutoLarp/entities/characters');
it('preserves the real relationships and their public prefixes without private suffixes', () => {
  for (const [name, keys] of [
    ['gino', ['Sammy Uchiha', 'Amaya', 'Hoshiko Amagai']],
    ['tamarii', ['Chiyo Tsurugi']],
  ] as const) {
    const source = readFileSync(join(directory, `${name}.md`), 'utf8');
    const sheet = parseCharacterSheet(source).sheet!;
    for (const key of keys) expect(sheet.relationships).toHaveProperty(key);
    if (name === 'gino') {
      const publicState = source.split('\n').find((line) => line.startsWith('- **Open threads, updated:**'))!;
      expect(publicState).toBeTruthy();
      expect(sheet.currentStateNotes).toContain(publicState.trim());
    }
    // Cover every real inline annotation, including public current-state prose.
    for (const line of source.split('\n').filter((line) => /gm-private/iu.test(line) && /^\s*-\s/u.test(line))) {
      const index = line.search(/gm-private/iu);
      const publicPrefix = line.slice(0, index).trim();
      expect(sheet.description).toContain(publicPrefix);
      expect(sheet.description).not.toContain(line.slice(index).trim());
      if (line.includes('SA-1 STEP 5 FIRED') || line.includes('Open threads:')) {
        expect(sheet.currentStateNotes).toContain(publicPrefix);
      }
    }
    expect(JSON.stringify(sheet)).not.toMatch(/gm-private/iu);
  }
});
