import 'server-only';
import { loadPrivateUniverseForEngine } from './private-universe';

import { z } from 'zod';

import { getUniverseVersion, type UniverseVersion } from '@/lib/engine/universes';
import {
  BASE_CHARACTER_FIELDS,
  isBaseFieldKey,
  isCharacterLike,
  LEGACY_CHARACTER_TYPE_KEYS,
  schemaHasCharacterLikeFlag,
  withBaseFields,
} from '@/lib/engine/base-fields';
import { entitySchemaSchema, fieldSchema, type EntitySchema, type Field } from '@/lib/engine/schema';
import { toJson } from '@/lib/supabase/json';
import { createServiceRoleClient } from '@/lib/supabase/server';

/**
 * Editing a published universe's entity schema.
 *
 * Versions are immutable (`universe_versions` has no update policy), so an
 * edit is a *new version* carrying the prior version's canon, progression,
 * context policy, and validation rules forward unchanged — only
 * `entity_schema` differs. The story that requested the edit is then moved
 * to it by the caller via the existing `upgrade_story_universe_version`
 * path, which is what makes this feel like editing in place while keeping
 * every earlier version intact and rollback-able.
 *
 * Why this module rather than `publishUniverseVersion` directly: that
 * function takes a *raw* `canonBible` and compresses it at publish time.
 * A published version no longer has the raw bible — only the two compressed
 * forms — so re-publishing through it with `canonBible: undefined` would
 * silently null both and destroy the universe's canon. This module writes
 * the compressed forms straight through instead, and makes no model call at
 * all: a schema edit is a structural change, not a research pass.
 *
 * No conditional on genre, universe, or media type appears here. Field
 * operations dispatch on operation kind through a fixed table.
 */

/** A field edit could not be applied to the schema. */
export class SchemaEditError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SchemaEditError';
  }
}

export const schemaEditOperationSchema = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('add_field'),
    entityType: z.string().min(1),
    field: fieldSchema,
  }),
  z.object({
    op: z.literal('update_field'),
    entityType: z.string().min(1),
    key: z.string().min(1),
    field: fieldSchema,
  }),
  z.object({
    op: z.literal('remove_field'),
    entityType: z.string().min(1),
    key: z.string().min(1),
  }),
  z.object({
    op: z.literal('set_character_like'),
    entityType: z.string().min(1),
    value: z.boolean(),
  }),
]);

export type SchemaEditOperation = z.infer<typeof schemaEditOperationSchema>;

function entityTypeOrThrow(schema: EntitySchema, entityType: string) {
  const definition = schema.entity_types[entityType];
  if (definition === undefined) {
    throw new SchemaEditError(`This world has no "${entityType}" type to edit.`);
  }
  return definition;
}

function withFields(schema: EntitySchema, entityType: string, fields: Field[]): EntitySchema {
  const definition = entityTypeOrThrow(schema, entityType);
  return {
    entity_types: { ...schema.entity_types, [entityType]: { ...definition, fields } },
  };
}

/** Base fields on a character-like type are maintained by the engine: they can
 * be relabelled but never removed, renamed or retyped. */
function assertBaseFieldIntact(
  schema: EntitySchema,
  entityType: string,
  key: string,
  replacement: Field | null,
  stored: Field | undefined,
): void {
  if (!isCharacterLike(schema, entityType) || !isBaseFieldKey(key)) {
    return;
  }

  if (replacement === null) {
    throw new SchemaEditError(`"${key}" is a base character field on "${entityType}" and cannot be removed.`);
  }

  if (replacement.key !== key) {
    throw new SchemaEditError(`"${key}" is a base character field on "${entityType}" and cannot be renamed.`);
  }

  // Only a type change is blocked: a label-only edit on a stored field whose
  // type already differs from the base is allowed.
  if (replacement.type !== (stored?.type ?? BASE_CHARACTER_FIELDS[key]?.type)) {
    throw new SchemaEditError(`"${key}" is a base character field on "${entityType}" and cannot change type.`);
  }
}

/** Operation dispatch. A new operation is an entry here and no change to
 * `applySchemaEdits`. */
const OPERATIONS: {
  [K in SchemaEditOperation['op']]: (
    schema: EntitySchema,
    operation: Extract<SchemaEditOperation, { op: K }>,
  ) => EntitySchema;
} = {
  add_field: (schema, operation) => {
    const fields = entityTypeOrThrow(schema, operation.entityType).fields;
    if (fields.some((field) => field.key === operation.field.key)) {
      throw new SchemaEditError(`"${operation.entityType}" already has a field called "${operation.field.key}".`);
    }
    return withFields(schema, operation.entityType, [...fields, operation.field]);
  },
  update_field: (schema, operation) => {
    const fields = entityTypeOrThrow(schema, operation.entityType).fields;
    if (!fields.some((field) => field.key === operation.key)) {
      throw new SchemaEditError(`"${operation.entityType}" has no field called "${operation.key}".`);
    }
    if (operation.field.key !== operation.key && fields.some((field) => field.key === operation.field.key)) {
      throw new SchemaEditError(`"${operation.entityType}" already has a field called "${operation.field.key}".`);
    }
    assertBaseFieldIntact(schema, operation.entityType, operation.key, operation.field, fields.find((field) => field.key === operation.key));
    return withFields(
      schema,
      operation.entityType,
      fields.map((field) => (field.key === operation.key ? operation.field : field)),
    );
  },
  remove_field: (schema, operation) => {
    const fields = entityTypeOrThrow(schema, operation.entityType).fields;
    if (!fields.some((field) => field.key === operation.key)) {
      throw new SchemaEditError(`"${operation.entityType}" has no field called "${operation.key}".`);
    }
    assertBaseFieldIntact(schema, operation.entityType, operation.key, null, undefined);
    return withFields(
      schema,
      operation.entityType,
      fields.filter((field) => field.key !== operation.key),
    );
  },
  set_character_like: (schema, operation) => {
    entityTypeOrThrow(schema, operation.entityType);
    const entityTypes: EntitySchema['entity_types'] = {};

    for (const [typeKey, type] of Object.entries(schema.entity_types)) {
      // The first flag in a schema also pins the legacy matches, so the type
      // that stopped being "unflagged" keeps the behaviour it had by key.
      const pinned =
        !schemaHasCharacterLikeFlag(schema) && LEGACY_CHARACTER_TYPE_KEYS.includes(typeKey)
          ? { ...type, character_like: true }
          : type;
      entityTypes[typeKey] = typeKey === operation.entityType ? { ...pinned, character_like: operation.value } : pinned;
    }

    return { ...schema, entity_types: entityTypes };
  },
};

/**
 * Apply field operations to a schema in order, returning a new schema. Pure —
 * it touches no database and mutates neither argument, so the same call backs
 * both the preview diff and the publish.
 */
export function applySchemaEdits(
  schema: EntitySchema,
  operations: readonly SchemaEditOperation[],
): EntitySchema {
  const edited = operations.reduce<EntitySchema>((current, operation) => {
    // A table lookup on operation kind, not a conditional on anything about
    // the world being edited.
    const apply = OPERATIONS[operation.op] as (
      schema: EntitySchema,
      operation: SchemaEditOperation,
    ) => EntitySchema;
    return apply(current, operation);
  }, schema);

  // Re-parse so a malformed result can never reach the database, even if a
  // future operation builds one.
  return entitySchemaSchema.parse(edited);
}

/** Existing data on entities is never rewritten by a schema edit, so removing
 * or renaming a field can strand values already stored under the old key.
 * Surfaced to the GM before publishing rather than blocking the edit. */
export interface SchemaEditWarning {
  readonly entityType: string;
  readonly message: string;
}

export function schemaEditWarnings(
  operations: readonly SchemaEditOperation[],
  schema?: EntitySchema,
): SchemaEditWarning[] {
  const warnings: SchemaEditWarning[] = [];

  for (const operation of operations) {
    if (
      operation.op === 'add_field' &&
      schema !== undefined &&
      isCharacterLike(schema, operation.entityType) &&
      isBaseFieldKey(operation.field.key) &&
      operation.field.type !== BASE_CHARACTER_FIELDS[operation.field.key]?.type
    ) {
      warnings.push({
        entityType: operation.entityType,
        message: `"${operation.field.key}" is a base character field of type ${BASE_CHARACTER_FIELDS[operation.field.key]?.type}; your ${operation.field.type} version is kept only because the stored schema wins.`,
      });
    }

    if (operation.op === 'set_character_like' && !operation.value) {
      warnings.push({
        entityType: operation.entityType,
        message: `"${operation.entityType}" will stop receiving the base character fields. Fields it already has stay.`,
      });
    }

    if (operation.op === 'remove_field') {
      warnings.push({
        entityType: operation.entityType,
        message: `Removing "${operation.key}" hides anything characters already have stored in it. The value stays in their history and comes back if you re-add the field.`,
      });
    }

    if (operation.op === 'update_field' && operation.field.key !== operation.key) {
      warnings.push({
        entityType: operation.entityType,
        message: `Renaming "${operation.key}" to "${operation.field.key}" starts the new field empty; existing values stay under the old name.`,
      });
    }
  }

  return warnings;
}

/**
 * Publish a new version of `universeId` whose only change is `entitySchema`.
 * Canon, progression, context policy, and validation rules are carried
 * forward from `fromVersion` unchanged, and no model call is made.
 */
export async function publishSchemaEdit(
  universeId: string,
  ownerId: string,
  fromVersion: number,
  operations: readonly SchemaEditOperation[],
): Promise<UniverseVersion> {
  if (operations.length === 0) {
    throw new SchemaEditError('Nothing to publish — no fields were changed.');
  }

  const previous = await getUniverseVersion(universeId, fromVersion);
  const entitySchema = withBaseFields(applySchemaEdits(previous.entitySchema, operations), 'stored').schema;

  const supabase = createServiceRoleClient();
  const privateContent = await loadPrivateUniverseForEngine(universeId, fromVersion, { ownerId });
  const publicArgs = {
    p_universe_id: universeId,
    p_owner_id: ownerId,
    p_entity_schema: toJson(entitySchema),
    p_progression_model: previous.progressionModel,
    p_progression_config: toJson(previous.progressionConfig),
    p_context_policy: toJson(previous.contextPolicy),
    // Carried straight through: a schema edit must never recompress or drop
    // the canon bible (see module header).
    p_canon_bible_summary: toJson(previous.canonBibleSummary),
    p_canon_bible_rules_only: toJson(previous.canonBibleRulesOnly),
    p_validation_rules: toJson(previous.validationRules),
    // Dice settings are carried forward unchanged: a schema edit never alters them.
    p_resolution_model: previous.resolutionModel,
    p_resolution_config: toJson(previous.resolutionConfig),
  };
  const { data, error } = privateContent
    ? await supabase.rpc('save_universe_version', {
        p_owner_id: ownerId, p_universe_id: universeId,
        p_version_data: toJson(Object.fromEntries(Object.entries(publicArgs).filter(([key]) => !['p_owner_id', 'p_universe_id'].includes(key)).map(([key, value]) => [key.slice(2), value]))),
        p_private_data: toJson(privateContent),
      })
    : await supabase.rpc('publish_universe_version', publicArgs);

  if (error !== null || data === null) {
    throw new SchemaEditError(`Could not save this change: ${error?.message ?? 'no row returned'}`);
  }

  return getUniverseVersion(universeId, (data as { version: number }).version);
}
