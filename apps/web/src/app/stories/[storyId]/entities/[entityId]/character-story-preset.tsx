import { fieldTypeNoun } from '@/lib/engine/field-vocabulary';
import type { EntitySchema, Field } from '@/lib/engine/schema';

function presetFields(schema: EntitySchema | null, entityType: string): Field[] {
  // Every field this world defines for the type, in schema order. The world
  // schema supplies the names and the shape, never this component; the
  // plain-language noun for each type comes from FIELD_VOCABULARY so the
  // wording matches the schema editor and the AI-proposed diff exactly.
  return schema?.entity_types[entityType]?.fields ?? [];
}

export function CharacterStoryPreset({ entitySchema, entityType }: { entitySchema: EntitySchema | null; entityType: string }) {
  const fields = presetFields(entitySchema, entityType);
  if (fields.length === 0) return null;
  return (
    <section className="rounded-md border bg-muted/20 p-3">
      <p className="text-sm font-medium">Story character preset</p>
      <p className="mt-1 text-xs text-muted-foreground">
        This world defines these character foundations. Set or revise them in the character fields below.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {fields.map((field) => (
          <span key={field.key} className="rounded-full border bg-background px-2 py-1 text-xs">
            {field.label ?? field.key}{' '}
            <span className="text-muted-foreground">· {fieldTypeNoun(field.type)}</span>
          </span>
        ))}
      </div>
    </section>
  );
}
