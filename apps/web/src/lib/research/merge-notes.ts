import { withBaseFields, type BaseFieldMergeNote } from '@/lib/engine/base-fields';
import { schemaDerivationResultSchema } from '@/lib/research/schemas';

/**
 * Notes the reviewer should see for a schema-derivation section: where a
 * derived field of the same key but a different type collides with a base
 * character field. Computed with the same pure merge that publish applies;
 * nothing is stored.
 */
export function schemaDerivationMergeNotes(content: unknown): BaseFieldMergeNote[] {
  const parsed = schemaDerivationResultSchema.safeParse(content);

  if (!parsed.success) {
    return [];
  }

  return withBaseFields(parsed.data.entity_schema).notes;
}

/**
 * A short note when the draft's schema no longer parses (for example a
 * progression slug that is no longer registered), so the reviewer is told why
 * no merge notes appear. Null when the content parses.
 */
export function schemaDerivationParseNote(content: unknown): string | null {
  return schemaDerivationResultSchema.safeParse(content).success
    ? null
    : 'This draft schema does not parse against the current rules, so base-field merge notes cannot be shown.';
}

export function describeMergeNote(note: BaseFieldMergeNote): string {
  return `"${note.typeKey}.${note.fieldKey}" was derived as ${note.otherType}; the engine's base field is ${note.baseType} and is used instead.`;
}
