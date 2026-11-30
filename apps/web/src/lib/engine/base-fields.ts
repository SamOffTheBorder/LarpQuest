import { entitySchemaSchema, type EntitySchema, type Field } from './schema';

/**
 * Universal base character fields (profile-character-library design D1).
 *
 * Every field here is an existing primitive (`text`) and optional. The
 * constant is shared by every universe, so nothing universe-specific can
 * ever enter it. The entity name is `entities.name` and reference images
 * are image rows; neither is a field.
 */
export const BASE_DESCRIPTION_KEY = 'description';
export const BASE_NOTES_KEY = 'notes';

export const BASE_CHARACTER_FIELDS: Readonly<Record<string, Field>> = {
  [BASE_DESCRIPTION_KEY]: { key: BASE_DESCRIPTION_KEY, label: 'Description', type: 'text' },
  appearance: { key: 'appearance', label: 'Appearance', type: 'text' },
  personality: { key: 'personality', label: 'Personality', type: 'text' },
  attitudes: { key: 'attitudes', label: 'Attitudes', type: 'text' },
  ambitions: { key: 'ambitions', label: 'Ambitions', type: 'text' },
  backstory: { key: 'backstory', label: 'Backstory', type: 'text' },
  [BASE_NOTES_KEY]: { key: BASE_NOTES_KEY, label: 'Notes', type: 'text' },
};

export const BASE_FIELD_KEYS: readonly string[] = Object.keys(BASE_CHARACTER_FIELDS);

export function isBaseFieldKey(key: string): boolean {
  return Object.prototype.hasOwnProperty.call(BASE_CHARACTER_FIELDS, key);
}

/**
 * Fixed lookup for stored schemas that predate the `character_like` flag
 * (design D2). A data table consulted by key, not a branch on any universe.
 */
export const LEGACY_CHARACTER_TYPE_KEYS: readonly string[] = ['character', 'npc'];

/** True once any type in the schema carries an explicit `character_like` value. */
export function schemaHasCharacterLikeFlag(schema: EntitySchema): boolean {
  return Object.values(schema.entity_types).some((type) => type.character_like !== undefined);
}

/**
 * The flag decides when any type carries one; the legacy key lookup is used
 * only while no type does, and never overrides an explicit flag.
 */
export function isCharacterLike(schema: EntitySchema, typeKey: string): boolean {
  const type = schema.entity_types[typeKey];

  if (type === undefined) {
    return false;
  }

  if (schemaHasCharacterLikeFlag(schema)) {
    return type.character_like === true;
  }

  return LEGACY_CHARACTER_TYPE_KEYS.includes(typeKey);
}

export interface BaseFieldMergeNote {
  typeKey: string;
  fieldKey: string;
  /** Which definition survived the clash. */
  winner: 'base' | 'stored';
  baseType: string;
  otherType: string;
}

export interface BaseFieldMergeResult {
  schema: EntitySchema;
  notes: BaseFieldMergeNote[];
}

export type BaseFieldMergeMode = 'derived' | 'stored';

/**
 * Add the base fields to every character-like type. Pure and idempotent.
 *
 * `derived` (default, newly produced schemas): a same-type field the schema
 * defines itself keeps its own label, description and required flag (the base
 * only fills keys the schema lacks); a different-type clash is replaced by the
 * base definition and a note is recorded.
 *
 * `stored` (a schema read back from storage or edited from one): the stored
 * field wins and is never rewritten, and a different-type clash is recorded
 * as a warning.
 */
export function withBaseFields(
  schema: EntitySchema,
  mode: BaseFieldMergeMode = 'derived',
): BaseFieldMergeResult {
  const notes: BaseFieldMergeNote[] = [];
  const entityTypes: EntitySchema['entity_types'] = {};

  for (const [typeKey, type] of Object.entries(schema.entity_types)) {
    if (!isCharacterLike(schema, typeKey)) {
      entityTypes[typeKey] = type;
      continue;
    }

    const kept: Field[] = [];
    const existing = new Map<string, Field>();

    for (const field of type.fields) {
      if (isBaseFieldKey(field.key)) {
        existing.set(field.key, field);
      } else {
        kept.push(field);
      }
    }

    const baseFields: Field[] = [];

    for (const [key, baseField] of Object.entries(BASE_CHARACTER_FIELDS)) {
      const found = existing.get(key);

      if (found === undefined) {
        baseFields.push(baseField);
        continue;
      }

      if (found.type !== baseField.type) {
        notes.push({
          typeKey,
          fieldKey: key,
          winner: mode === 'stored' ? 'stored' : 'base',
          baseType: baseField.type,
          otherType: found.type,
        });
      }

      // The schema's own label, description and required flag win when the
      // type matches the base; a type clash always falls back per mode.
      const sameType = found.type === baseField.type;
      baseFields.push(mode === 'stored' || sameType ? found : baseField);
    }

    entityTypes[typeKey] = { ...type, fields: [...kept, ...baseFields] };
  }

  return { schema: { ...schema, entity_types: entityTypes }, notes };
}

/**
 * Parse a raw `entity_schema` column value and merge the base fields (stored
 * rules). Callers that need the merge notes use `withBaseFields` directly.
 */
export function parseEntitySchemaWithBase(raw: unknown): EntitySchema {
  return withBaseFields(entitySchemaSchema.parse(raw), 'stored').schema;
}
