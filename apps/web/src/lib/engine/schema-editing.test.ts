import { describe, expect, it } from 'vitest';

// schema-editing.ts reaches env.ts transitively (universes -> gateway), and
// env parses process.env eagerly at import time — set it before the dynamic
// import below, same as deployment-preflight.test.ts.
process.env.ENCRYPTION_MASTER_KEY ??= Buffer.alloc(32).toString('base64');
process.env.SUPABASE_SERVICE_ROLE_KEY ??= 'test-service-role-key';
process.env.NEXT_PUBLIC_SITE_URL ??= 'http://localhost:3000';
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://test.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'test-anon-key';
process.env.WORKER_SECRET ??= 'test-worker-secret-value';

const { applySchemaEdits, SchemaEditError, schemaEditWarnings } = await import(
  '@/lib/engine/schema-editing'
);
type SchemaEditOperation = import('@/lib/engine/schema-editing').SchemaEditOperation;
type EntitySchema = import('@/lib/engine/schema').EntitySchema;

const schema: EntitySchema = {
  entity_types: {
    character: {
      label: 'Character',
      fields: [
        { key: 'village', type: 'enum', label: 'Village', values: ['Leaf', 'Sand'] },
        { key: 'chakra', type: 'resource', label: 'Chakra', max: 400 },
      ],
    },
    location: { label: 'Location', fields: [] },
  },
};

const addBackstory: SchemaEditOperation = {
  op: 'add_field',
  entityType: 'character',
  field: { key: 'backstory', type: 'text', label: 'Backstory' },
};

describe('applySchemaEdits', () => {
  it('appends a new field without disturbing existing ones', () => {
    const result = applySchemaEdits(schema, [addBackstory]);
    const fields = result.entity_types.character?.fields ?? [];

    expect(fields.map((field) => field.key)).toEqual(['village', 'chakra', 'backstory']);
    expect(fields[2]).toMatchObject({ type: 'text', label: 'Backstory' });
  });

  it('leaves the input schema untouched', () => {
    applySchemaEdits(schema, [addBackstory]);

    expect(schema.entity_types.character?.fields).toHaveLength(2);
  });

  it('leaves other entity types untouched', () => {
    const result = applySchemaEdits(schema, [addBackstory]);

    expect(result.entity_types.location).toEqual(schema.entity_types.location);
  });

  it('applies several operations in order', () => {
    const result = applySchemaEdits(schema, [
      addBackstory,
      { op: 'remove_field', entityType: 'character', key: 'village' },
    ]);

    expect((result.entity_types.character?.fields ?? []).map((field) => field.key)).toEqual([
      'chakra',
      'backstory',
    ]);
  });

  it('replaces a field in place when updating, preserving position', () => {
    const result = applySchemaEdits(schema, [
      {
        op: 'update_field',
        entityType: 'character',
        key: 'village',
        field: { key: 'village', type: 'enum', label: 'Home village', values: ['Leaf', 'Sand', 'Mist'] },
      },
    ]);
    const fields = result.entity_types.character?.fields ?? [];

    expect(fields[0]).toMatchObject({ key: 'village', label: 'Home village' });
    expect(fields.map((field) => field.key)).toEqual(['village', 'chakra']);
  });

  it('allows an update that renames a field to an unused key', () => {
    const result = applySchemaEdits(schema, [
      {
        op: 'update_field',
        entityType: 'character',
        key: 'village',
        field: { key: 'home', type: 'enum', label: 'Home', values: ['Leaf'] },
      },
    ]);

    expect((result.entity_types.character?.fields ?? []).map((field) => field.key)).toEqual(['home', 'chakra']);
  });

  it('rejects adding a field whose key is already taken', () => {
    expect(() =>
      applySchemaEdits(schema, [
        { op: 'add_field', entityType: 'character', field: { key: 'chakra', type: 'text' } },
      ]),
    ).toThrow(SchemaEditError);
  });

  it('rejects a rename onto a key that already exists', () => {
    expect(() =>
      applySchemaEdits(schema, [
        {
          op: 'update_field',
          entityType: 'character',
          key: 'village',
          field: { key: 'chakra', type: 'resource', max: 10 },
        },
      ]),
    ).toThrow(SchemaEditError);
  });

  it('rejects editing a field that does not exist', () => {
    expect(() =>
      applySchemaEdits(schema, [{ op: 'remove_field', entityType: 'character', key: 'missing' }]),
    ).toThrow(SchemaEditError);
  });

  it('rejects editing an entity type this world does not define', () => {
    expect(() => applySchemaEdits(schema, [{ ...addBackstory, entityType: 'starship' }])).toThrow(
      SchemaEditError,
    );
  });

  it('returns the schema unchanged for an empty operation list', () => {
    expect(applySchemaEdits(schema, [])).toEqual(schema);
  });
});

describe('schemaEditWarnings', () => {
  it('warns that removing a field strands stored values', () => {
    const warnings = schemaEditWarnings([
      { op: 'remove_field', entityType: 'character', key: 'chakra' },
    ]);

    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.message).toContain('chakra');
  });

  it('warns that a rename starts the new field empty', () => {
    const warnings = schemaEditWarnings([
      {
        op: 'update_field',
        entityType: 'character',
        key: 'village',
        field: { key: 'home', type: 'enum', values: ['Leaf'] },
      },
    ]);

    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.message).toContain('home');
  });

  it('does not warn about adding a field, or about an edit that keeps the key', () => {
    expect(
      schemaEditWarnings([
        addBackstory,
        {
          op: 'update_field',
          entityType: 'character',
          key: 'chakra',
          field: { key: 'chakra', type: 'resource', max: 500 },
        },
      ]),
    ).toEqual([]);
  });
});

describe('base character fields in the schema editor (profile-character-library 1.7)', () => {
  const withBase: EntitySchema = {
    entity_types: {
      character: {
        label: 'Character',
        fields: [
          { key: 'rank', type: 'string', label: 'Rank' },
          { key: 'backstory', type: 'text', label: 'Backstory' },
        ],
      },
      location: { label: 'Location', fields: [{ key: 'backstory', type: 'text' }] },
    },
  };

  it('rejects removing a base key on a character-like type', () => {
    expect(() =>
      applySchemaEdits(withBase, [{ op: 'remove_field', entityType: 'character', key: 'backstory' }]),
    ).toThrow(SchemaEditError);
  });

  it('rejects renaming a base key on a character-like type', () => {
    expect(() =>
      applySchemaEdits(withBase, [
        { op: 'update_field', entityType: 'character', key: 'backstory', field: { key: 'history', type: 'text' } },
      ]),
    ).toThrow(/renamed/);
  });

  it('rejects retyping a base key on a character-like type', () => {
    expect(() =>
      applySchemaEdits(withBase, [
        { op: 'update_field', entityType: 'character', key: 'backstory', field: { key: 'backstory', type: 'number' } },
      ]),
    ).toThrow(/change type/);
  });

  it('allows a label edit on a base key', () => {
    const result = applySchemaEdits(withBase, [
      { op: 'update_field', entityType: 'character', key: 'backstory', field: { key: 'backstory', type: 'text', label: 'Origins' } },
    ]);
    expect(result.entity_types.character?.fields.find((f) => f.key === 'backstory')?.label).toBe('Origins');
  });

  it('allows a label-only edit on a stored base field whose type clashes, but still blocks a type change', () => {
    const clashing: EntitySchema = {
      entity_types: { character: { label: 'Character', fields: [{ key: 'notes', type: 'number', label: 'Notes' }] } },
    };
    const relabelled = applySchemaEdits(clashing, [
      { op: 'update_field', entityType: 'character', key: 'notes', field: { key: 'notes', type: 'number', label: 'Tally' } },
    ]);
    expect(relabelled.entity_types.character?.fields[0]).toMatchObject({ type: 'number', label: 'Tally' });
    expect(() =>
      applySchemaEdits(clashing, [
        { op: 'update_field', entityType: 'character', key: 'notes', field: { key: 'notes', type: 'string' } },
      ]),
    ).toThrow(/change type/);
  });

  it('does not protect base keys on a type that is not character-like', () => {
    const result = applySchemaEdits(withBase, [{ op: 'remove_field', entityType: 'location', key: 'backstory' }]);
    expect(result.entity_types.location?.fields).toEqual([]);
  });

  it('warns about adding a base key with a different type only when the schema is given', () => {
    const op: SchemaEditOperation = { op: 'add_field', entityType: 'character', field: { key: 'notes', type: 'number' } };
    expect(schemaEditWarnings([op])).toEqual([]);
    expect(schemaEditWarnings([op], withBase)).toHaveLength(1);
  });

  it('warns when character_like is turned off', () => {
    const warnings = schemaEditWarnings([{ op: 'set_character_like', entityType: 'character', value: false }]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.message).toContain('stop receiving');
  });

  it('set_character_like pins legacy matches on the first flag', () => {
    const result = applySchemaEdits(withBase, [{ op: 'set_character_like', entityType: 'location', value: true }]);
    expect(result.entity_types.location?.character_like).toBe(true);
    expect(result.entity_types.character?.character_like).toBe(true);
  });

  it('set_character_like can turn a pinned legacy type off without affecting others', () => {
    const result = applySchemaEdits(withBase, [{ op: 'set_character_like', entityType: 'character', value: false }]);
    expect(result.entity_types.character?.character_like).toBe(false);
    expect(result.entity_types.location?.character_like).toBeUndefined();
  });

  it('set_character_like rejects an unknown type', () => {
    expect(() =>
      applySchemaEdits(withBase, [{ op: 'set_character_like', entityType: 'ghost', value: true }]),
    ).toThrow(SchemaEditError);
  });
});
