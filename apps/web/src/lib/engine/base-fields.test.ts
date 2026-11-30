import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  BASE_CHARACTER_FIELDS,
  BASE_FIELD_KEYS,
  isBaseFieldKey,
  isCharacterLike,
  withBaseFields,
} from '@/lib/engine/base-fields';
import { entitySchemaSchema, type EntitySchema } from '@/lib/engine/schema';
import { campaignImportConfigSchema } from '@/lib/import/campaign-import-config';

const keys = (schema: EntitySchema, type: string) => schema.entity_types[type]?.fields.map((f) => f.key);

const LEGACY: EntitySchema = {
  entity_types: {
    character: { label: 'Character', fields: [{ key: 'rank', type: 'string' }] },
    npc: { label: 'Npc', fields: [] },
    place: { label: 'Place', fields: [{ key: 'region', type: 'string' }] },
  },
};

const FLAGGED: EntitySchema = {
  entity_types: {
    character: { label: 'Character', character_like: false, fields: [] },
    hero: { label: 'Hero', character_like: true, fields: [] },
    place: { label: 'Place', fields: [] },
  },
};

describe('base field constants', () => {
  it('lists seven optional text fields and no universe-specific keys', () => {
    expect(BASE_FIELD_KEYS).toEqual(['description', 'appearance', 'personality', 'attitudes', 'ambitions', 'backstory', 'notes']);
    for (const field of Object.values(BASE_CHARACTER_FIELDS)) expect(field.type).toBe('text');
    expect(isBaseFieldKey('appearance')).toBe(true);
    expect(isBaseFieldKey('rank')).toBe(false);
  });
});

describe('isCharacterLike', () => {
  it('falls back to the legacy key list when no type carries a flag', () => {
    expect(isCharacterLike(LEGACY, 'character')).toBe(true);
    expect(isCharacterLike(LEGACY, 'npc')).toBe(true);
    expect(isCharacterLike(LEGACY, 'place')).toBe(false);
    expect(isCharacterLike(LEGACY, 'missing')).toBe(false);
  });

  it('lets the flag win over the legacy keys once any type carries one', () => {
    expect(isCharacterLike(FLAGGED, 'character')).toBe(false);
    expect(isCharacterLike(FLAGGED, 'hero')).toBe(true);
    expect(isCharacterLike(FLAGGED, 'place')).toBe(false);
  });
});

describe('withBaseFields', () => {
  it.each(['derived', 'stored'] as const)('is idempotent in %s mode', (mode) => {
    const once = withBaseFields(LEGACY, mode).schema;
    expect(withBaseFields(once, mode).schema).toEqual(once);
    expect(keys(once, 'character')).toEqual(['rank', ...BASE_FIELD_KEYS]);
    expect(keys(once, 'place')).toEqual(['region']);
  });

  it('does not mutate its input', () => {
    const copy = structuredClone(LEGACY);
    withBaseFields(LEGACY);
    expect(LEGACY).toEqual(copy);
  });

  it('adds base fields only to flagged types when a flag exists', () => {
    const merged = withBaseFields(FLAGGED).schema;
    expect(keys(merged, 'hero')).toEqual([...BASE_FIELD_KEYS]);
    expect(keys(merged, 'character')).toEqual([]);
  });

  it('drops a same-type duplicate silently in both modes', () => {
    const schema: EntitySchema = { entity_types: { character: { label: 'C', fields: [{ key: 'backstory', label: 'Old', type: 'text' }] } } };
    for (const mode of ['derived', 'stored'] as const) {
      const result = withBaseFields(schema, mode);
      expect(result.notes).toEqual([]);
      expect(keys(result.schema, 'character')?.filter((k) => k === 'backstory')).toHaveLength(1);
    }
  });

  it('derived mode: a same-type schema field keeps its own label and required flag; the base fills the rest', () => {
    const schema: EntitySchema = { entity_types: { character: { label: 'C', fields: [{ key: 'backstory', label: 'Origin', required: true, type: 'text' }] } } };
    const result = withBaseFields(schema, 'derived');
    expect(result.notes).toEqual([]);
    expect(result.schema.entity_types.character!.fields.find((f) => f.key === 'backstory')).toEqual({ key: 'backstory', label: 'Origin', required: true, type: 'text' });
    expect(keys(result.schema, 'character')).toHaveLength(BASE_FIELD_KEYS.length);
    expect(result.schema.entity_types.character!.fields.find((f) => f.key === 'notes')?.label).toBe(BASE_CHARACTER_FIELDS.notes?.label);
  });

  it('derived mode: base wins a different-type clash and records a note', () => {
    const schema: EntitySchema = { entity_types: { character: { label: 'C', fields: [{ key: 'notes', type: 'number' }] } } };
    const result = withBaseFields(schema, 'derived');
    expect(result.notes).toEqual([{ typeKey: 'character', fieldKey: 'notes', winner: 'base', baseType: 'text', otherType: 'number' }]);
    expect(result.schema.entity_types.character!.fields.find((f) => f.key === 'notes')?.type).toBe('text');
  });

  it('stored mode: stored wins a different-type clash and records a warning', () => {
    const schema: EntitySchema = { entity_types: { character: { label: 'C', fields: [{ key: 'notes', type: 'number' }] } } };
    const result = withBaseFields(schema, 'stored');
    expect(result.notes).toEqual([{ typeKey: 'character', fieldKey: 'notes', winner: 'stored', baseType: 'text', otherType: 'number' }]);
    expect(result.schema.entity_types.character!.fields.find((f) => f.key === 'notes')?.type).toBe('number');
  });
});

describe('character_like in schema parsing (task 1.2)', () => {
  it('parses an old schema without the flag', () => {
    expect(() => entitySchemaSchema.parse(LEGACY)).not.toThrow();
    expect(entitySchemaSchema.parse(LEGACY).entity_types.character!.character_like).toBeUndefined();
  });

  it('parses a schema with flagged types', () => {
    const parsed = entitySchemaSchema.parse(FLAGGED);
    expect(parsed.entity_types.hero!.character_like).toBe(true);
  });

  it('accepts a flagged type in a campaign import config', () => {
    const config = {
      version: 1,
      universe: {
        name: 'Invented',
        entitySchema: { entity_types: { hero: { label: 'Hero', character_like: true, fields: [{ key: 'rank', type: 'string' }] } } },
        progressionModel: 'gated_capability_ladder',
        progressionConfig: { causeTags: ['training'] },
        resolutionModel: 'none',
        resolutionConfig: {},
      },
      sources: {},
      storyDefaults: { title: 'Invented', chapterFormat: 'campaign', combatPause: 'before_first_blow', resourceRegen: 'none' },
    };
    const result = campaignImportConfigSchema.safeParse(config);
    expect(result.error?.issues).toBeUndefined();
    expect(result.success).toBe(true);
  });
});

describe('single schema loader (task 1.3a)', () => {
  const root = join(__dirname, '..', '..');
  // Deviation from tasks.md 1.3a (which names universes.ts and memory-worker.ts):
  // the loader module is the single reader; recorded in design.md (2026-11-26).
  const allowed = new Set([
    join('lib', 'engine', 'universes.ts'),
    join('lib', 'engine', 'universe-version-loader.ts'),
  ]);

  function sources(dir: string): string[] {
    const out: string[] = [];
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) out.push(...sources(path));
      else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name) && !name.endsWith('.d.ts')) out.push(path);
    }
    return out;
  }

  /** Files outside the allow-list with a string or template literal listing entity_schema as a column. */
  function offendersIn(files: Map<string, string>): string[] {
    const found: string[] = [];
    for (const [rel, text] of files) {
      if (allowed.has(rel) || rel.split(sep).join('/') === 'lib/supabase/database.types.ts') continue;
      const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      // A column-list literal (single or multi-line, aliased as `x:entity_schema`, trailing space ok), any quote style.
      if (/(['"`])(?:[^'"`]*[,:]\s*|\s*)entity_schema\s*(?:,[^'"`]*)?\1/.test(code)) found.push(rel);
    }
    return found;
  }

  it('only the loader modules select entity_schema from the database', () => {
    const files = new Map<string, string>();
    for (const path of sources(root)) files.set(relative(root, path), readFileSync(path, 'utf8'));
    expect(offendersIn(files)).toEqual([]);
  });

  it('the scan catches literal, constant, template, multi-line, aliased and trailing-space selects', () => {
    const forms = [
      "client.from('t').select('id, entity_schema')",
      "const COLS = 'id, entity_schema'; client.from('t').select(COLS)",
      "client.from('t').select(`id, ${x}, entity_schema`)",
      "client.from('t').select(`id,\n  entity_schema,\n  name`)",
      "client.from('t').select('id, schema:entity_schema')",
      "client.from('t').select('id, entity_schema ')",
    ];
    for (const form of forms) expect(offendersIn(new Map([['lib/x.ts', form]]))).toEqual(['lib/x.ts']);
    expect(offendersIn(new Map([['lib/x.ts', 'const entity_schema_note = 1;']]))).toEqual([]);
  });
});
