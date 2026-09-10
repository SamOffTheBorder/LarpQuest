import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCharacterSheet, normalizeJutsuStatus, toEntityData } from './entity-sheet-parser';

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

describe('parseCharacterSheet — synthetic fixtures', () => {
  const fixture = `# Test Character

**Type:** Player Character (player: Test)
**Village / Team:** Testville — Team 1
**Rank:** Genin
**Age:** 12
**Clan:** No clan

## Jutsu

| Jutsu | Class | Status | Notes |
|---|---|---|---|
| Clone (Bunshin) | Ninjutsu | Mastered | Academy Three. |
| Fireball | Ninjutsu | **Developing** | Learned in training. |

**Status ladder:** Mastered / Developing / Theoretical.

## Chakra Budget

- **Chakra Pool: 55 CP** (Standard).
- **Bands:** Fresh 55-39.

## Relationships

- **Ally One** — a teammate, trusts them.
- **Rival** — complicated history.

## Current State (as of campaign start)

- **Location:** Testville
- **Condition:** Healthy.
- **Chakra:** Full (55/55).
`;

  it('parses header fields', () => {
    const { sheet, issues } = parseCharacterSheet(fixture);
    expect(issues).toEqual([]);
    expect(sheet).not.toBeNull();
    expect(sheet!.name).toBe('Test Character');
    expect(sheet!.type).toContain('Player Character');
    expect(sheet!.villageOrTeam).toBe('Testville — Team 1');
    expect(sheet!.rank).toBe('Genin');
    expect(sheet!.age).toBe('12');
    expect(sheet!.clan).toBe('No clan');
  });

  it('parses the jutsu table', () => {
    const { sheet } = parseCharacterSheet(fixture);
    expect(sheet!.jutsu).toHaveLength(2);
    expect(sheet!.jutsu[0]).toEqual({ name: 'Clone (Bunshin)', class: 'Ninjutsu', status: 'Mastered', notes: 'Academy Three.' });
    expect(sheet!.jutsu[1]!.status).toBe('Developing');
  });

  it('parses the chakra pool number', () => {
    const { sheet } = parseCharacterSheet(fixture);
    expect(sheet!.chakraPoolMax).toBe(55);
  });

  it('preserves the rich player-visible sections and excludes GM-private sections', () => {
    const md = `# Rich Character

**Type:** Player Character
**Village / Team:** X
**Rank:** Genin
**Age:** 12
**Clan:** None

## Identity

- **Appearance:** **Tall** and quick.

## Chakra Profile

- **Nature affinity:** Fire.

## Chakra Budget

- **Chakra Pool: 60 CP** (Standard).

## Awakening Condition (GM-private)

Do not expose this.

## Gear

- Kunai.

## Current State (as of campaign start)

- **Location:** X
- **Chakra:** Full (60/60).
`;
    const { sheet } = parseCharacterSheet(md);
    expect(sheet!.identity).toContain('**Tall**');
    expect(sheet!.chakraProfile).toContain('Nature affinity');
    expect(sheet!.chakraBudget).toContain('60 CP');
    expect(sheet!.gear).toContain('Kunai');
    expect(sheet!.description).toContain('## Identity');
    expect(sheet!.description).not.toContain('Do not expose this');
    expect(toEntityData(sheet!)).toMatchObject({
      description: expect.stringContaining('## Chakra Profile'),
      chakra_profile: expect.stringContaining('Nature affinity'),
      chakra_budget: expect.stringContaining('60 CP'),
      current_state_chakra: 'Full (60/60).',
    });
  });

  it('parses relationships as free text', () => {
    const { sheet } = parseCharacterSheet(fixture);
    expect(sheet!.relationships).toEqual({
      'Ally One': 'a teammate, trusts them.',
      Rival: 'complicated history.',
    });
  });

  it('parses the clean-shape current state bullets', () => {
    const { sheet } = parseCharacterSheet(fixture);
    expect(sheet!.currentStateLocation).toBe('Testville');
    expect(sheet!.currentStateCondition).toBe('Healthy.');
    expect(sheet!.currentStateChakra).toBe('Full (55/55).');
  });

  it('last jutsu row wins when a jutsu name repeats', () => {
    const md = `# Dup

**Type:** Player Character
**Village / Team:** X
**Rank:** Genin
**Age:** 12
**Clan:** None

## Jutsu

| Jutsu | Class | Status | Notes |
|---|---|---|---|
| Old Move | Taijutsu | Mastered | First entry. |
| Old Move | Taijutsu | **Lost** | Retired later in the sheet. |

## Current State (as of campaign start)

- **Location:** X
- **Condition:** Healthy.
`;
    const { sheet } = parseCharacterSheet(md);
    expect(sheet!.jutsu).toHaveLength(1);
    expect(sheet!.jutsu[0]!.status).toBe('Lost');
  });

  it('takes the LAST of multiple Current State sections, not the first', () => {
    const md = `# Superseded

**Type:** Player Character
**Village / Team:** X
**Rank:** Genin
**Age:** 12
**Clan:** None

## Jutsu

| Jutsu | Class | Status | Notes |
|---|---|---|---|
| Move | Taijutsu | Mastered | — |

## Current State (end of the timeskip)

- **Location:** Old Place
- **Condition:** Healthy.

---

## ⚠⚠ CURRENT STATE — END OF CHAPTER 40 (supersedes the timeskip block above)

- **Location:** New Place
- **Condition:** Injured.
`;
    const { sheet, issues } = parseCharacterSheet(md);
    expect(issues.filter((i) => i.kind === 'missing-current-state')).toEqual([]);
    expect(sheet!.currentStateLocation).toBe('New Place');
    expect(sheet!.currentStateCondition).toBe('Injured.');
  });

  it('reports missing header fields rather than guessing', () => {
    const md = `# No Header Fields

## Jutsu

| Jutsu | Class | Status | Notes |
|---|---|---|---|
| Move | Taijutsu | Mastered | — |

## Current State (as of campaign start)

- **Location:** Nowhere
`;
    const { issues } = parseCharacterSheet(md);
    expect(issues.filter((i) => i.kind === 'missing-header-field').length).toBeGreaterThan(0);
  });

  it('reports a missing Jutsu section rather than an empty guess', () => {
    const md = `# No Jutsu

**Type:** NPC
**Village / Team:** X
**Rank:** Genin
**Age:** 12
**Clan:** None

## Current State (as of campaign start)

- **Location:** X
`;
    const { issues } = parseCharacterSheet(md);
    expect(issues).toContainEqual({ kind: 'missing-jutsu-table', detail: 'No Jutsu: no "## Jutsu" section found.' });
  });

  it('NPC sheets with no Chakra Budget section leave chakraPoolMax null, not guessed', () => {
    const md = `# NPC Char

**Type:** Canon NPC
**Village / Team:** X
**Rank:** Genin
**Age:** 12
**Clan:** None

## Jutsu

| Jutsu | Class | Status | Notes |
|---|---|---|---|
| Move | Taijutsu | Mastered | — |

## Current State (as of campaign start)

- **Location:** X
- **Chakra:** Fresh.
`;
    const { sheet } = parseCharacterSheet(md);
    expect(sheet!.chakraPoolMax).toBeNull();
  });
});

describe('normalizeJutsuStatus', () => {
  it.each([
    ['Mastered', 'mastered'],
    ['**Developing**', 'developing'],
    ['Theoretical', 'theoretical'],
    ['**Not learned**', 'lost'],
    ['❌ RETIRED ch. 33', 'lost'],
    ['Developing (well-drilled)', 'developing'],
  ] as const)('normalizes %s to %s', (raw, expected) => {
    expect(normalizeJutsuStatus(raw)).toBe(expected);
  });
});

describe('toEntityData', () => {
  it('maps a parsed sheet to entity data with capability_list/resource/relationship_map shapes', () => {
    const { sheet } = parseCharacterSheet(`# Mapped

**Type:** Player Character
**Village / Team:** X
**Rank:** Genin
**Age:** 12
**Clan:** None

## Jutsu

| Jutsu | Class | Status | Notes |
|---|---|---|---|
| Fireball | Ninjutsu | Developing | — |

## Chakra Budget

- **Chakra Pool: 60 CP** (Standard).

## Relationships

- **Friend** — close ally.

## Current State (as of campaign start)

- **Location:** Home
- **Condition:** Healthy.
`);
    const data = toEntityData(sheet!);
    expect(data.jutsu).toEqual([
      { id: 'Mapped-jutsu-0', name: 'Fireball', status: 'developing', cause: undefined, class: 'Ninjutsu', notes: '—' },
    ]);
    expect(data.chakra_pool).toEqual({ current: 60, max: 60 });
    expect(data.relationships).toEqual({ Friend: 'close ally.' });
    expect(data.current_state_location).toBe('Home');
    expect(data.current_state_condition).toBe('Healthy.');
  });

  it('leaves chakra_pool unset when no pool number was found', () => {
    const { sheet } = parseCharacterSheet(`# No Pool

**Type:** Canon NPC
**Village / Team:** X
**Rank:** Genin
**Age:** 12
**Clan:** None

## Jutsu

| Jutsu | Class | Status | Notes |
|---|---|---|---|
| Move | Taijutsu | Mastered | — |

## Current State (as of campaign start)

- **Location:** X
`);
    const data = toEntityData(sheet!);
    expect(data.chakra_pool).toBeUndefined();
  });
});

describe('parseCharacterSheet — real NarutoLarp character files', () => {
  // Real finding, confirmed by direct inspection: choji.md, ino.md, and
  // shikamaru.md (all three canon-NPC sheets with no numeric Chakra Budget
  // either — see below) have NO "## Jutsu" section at all. Their fighting
  // style is described entirely in "Quick Reference"/"Tier & honest read"
  // prose instead of a structured table — a genuine gap in these 3 sheets,
  // not a parser bug. ty.md (the 4th NPC) does have both a Jutsu table and a
  // Chakra Budget section, so it is not in this exception list.
  const FILES_WITHOUT_JUTSU_TABLE = new Set(['choji', 'ino', 'shikamaru']);

  it.each(REAL_CHARACTER_FILES)('parses %s.md with header fields and current state present', (fileName) => {
    const markdown = readFileSync(join(CHARACTERS_DIR, `${fileName}.md`), 'utf8');
    const { sheet, issues } = parseCharacterSheet(markdown);

    expect(sheet).not.toBeNull();
    expect(sheet!.name.length).toBeGreaterThan(0);
    expect(sheet!.type.length).toBeGreaterThan(0);
    expect(sheet!.villageOrTeam.length).toBeGreaterThan(0);
    expect(sheet!.rank.length).toBeGreaterThan(0);
    expect(sheet!.age.length).toBeGreaterThan(0);
    expect(sheet!.clan.length).toBeGreaterThan(0);
    expect(issues.filter((i) => i.kind === 'missing-current-state')).toEqual([]);

    if (FILES_WITHOUT_JUTSU_TABLE.has(fileName)) {
      expect(sheet!.jutsu).toEqual([]);
      expect(issues).toContainEqual({ kind: 'missing-jutsu-table', detail: expect.stringContaining('no "## Jutsu" section found.') });
    } else {
      expect(sheet!.jutsu.length).toBeGreaterThan(0);
    }
  });

  it('the 5 real PCs (sammy, gino, tamarii, david, noah) each yield a numeric chakra pool', () => {
    for (const fileName of ['sammy', 'gino', 'tamarii', 'david', 'noah'] as const) {
      const markdown = readFileSync(join(CHARACTERS_DIR, `${fileName}.md`), 'utf8');
      const { sheet } = parseCharacterSheet(markdown);
      expect(sheet!.chakraPoolMax, `${fileName} should have a numeric chakra pool`).not.toBeNull();
      expect(sheet!.chakraPoolMax).toBeGreaterThan(0);
    }
  });

  it('the 4 real NPCs (ino, shikamaru, ty, choji) have no Chakra Budget section, so chakraPoolMax is null except where a numeric pool happens to be stated', () => {
    // ty.md is the one NPC with a "## Chakra Budget" section and a numeric pool (55 CP) —
    // confirmed by direct inspection. The other three (ino, shikamaru, choji) use only
    // informal prose under Current State/"Tier & honest read" with no numeric pool at all.
    for (const fileName of ['ino', 'shikamaru', 'choji'] as const) {
      const markdown = readFileSync(join(CHARACTERS_DIR, `${fileName}.md`), 'utf8');
      const { sheet } = parseCharacterSheet(markdown);
      expect(sheet!.chakraPoolMax, `${fileName} should have no numeric chakra pool`).toBeNull();
    }
    const tyMarkdown = readFileSync(join(CHARACTERS_DIR, 'ty.md'), 'utf8');
    const { sheet: tySheet } = parseCharacterSheet(tyMarkdown);
    expect(tySheet!.chakraPoolMax).toBe(55);
  });

  it('sammy.md (heaviest supersession: 3 Current State sections) resolves to the LAST section, ch. 43 (blind)', () => {
    const markdown = readFileSync(join(CHARACTERS_DIR, 'sammy.md'), 'utf8');
    const { sheet } = parseCharacterSheet(markdown);
    // Confirmed by direct inspection: sammy.md's last "Current State"-headed
    // section is "## ⚠⚠ CURRENT STATE — END OF CHAPTER 43", whose Condition
    // bullet reads "BLIND." — not the earlier ch. 27/31 "Healthy." block.
    expect(sheet!.currentStateCondition).toContain('BLIND');
  });

  it('tamarii.md (mixed blockquote + heading supersession) resolves to the LAST heading section, ch. 46', () => {
    const markdown = readFileSync(join(CHARACTERS_DIR, 'tamarii.md'), 'utf8');
    const { sheet } = parseCharacterSheet(markdown);
    // Confirmed by direct inspection: tamarii.md's file-order-last "## Current
    // State"-headed section is "(ch. 46 — eyes opened; supersedes the ch. 45
    // snapshot below)", whose Location bullet reads "His father's house, Kumo."
    expect(sheet!.currentStateLocation).toBe("His father's house, Kumo.");
  });

  it('every real character file yields no duplicate jutsu names (last-wins collapse applied)', () => {
    for (const fileName of REAL_CHARACTER_FILES) {
      const markdown = readFileSync(join(CHARACTERS_DIR, `${fileName}.md`), 'utf8');
      const { sheet } = parseCharacterSheet(markdown);
      const names = sheet!.jutsu.map((j) => j.name);
      expect(new Set(names).size).toBe(names.length);
    }
  });

  it('every real character file maps to entity data with no validator-breaking shape', () => {
    for (const fileName of REAL_CHARACTER_FILES) {
      const markdown = readFileSync(join(CHARACTERS_DIR, `${fileName}.md`), 'utf8');
      const { sheet } = parseCharacterSheet(markdown);
      const data = toEntityData(sheet!);
      expect(Array.isArray(data.jutsu)).toBe(true);
      for (const item of data.jutsu as unknown[]) {
        expect(item).toHaveProperty('id');
        expect(item).toHaveProperty('name');
        expect(item).toHaveProperty('status');
        expect(['theoretical', 'developing', 'mastered', 'lost']).toContain((item as { status: string }).status);
      }
      expect(typeof data.relationships).toBe('object');
    }
  });
});
