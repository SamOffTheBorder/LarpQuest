'use client';

import { useState } from 'react';

import { NewEntityForm } from '@/app/stories/[storyId]/entities/new-entity-form';
import { NewSchemaEntityForm } from '@/app/stories/[storyId]/entities/entity-fields/new-schema-entity-form';
import type { EntitySchema } from '@/lib/engine/schema';

export function entityCreationOptions(entitySchema: EntitySchema | null): { value: string; label: string }[] {
  if (entitySchema === null) return [{ value: 'freeform', label: 'Freeform entity' }];
  return Object.entries(entitySchema.entity_types).map(([value, definition]) => ({
    value,
    label: definition.label,
  }));
}

/** Keeps creation compact until an entity type is deliberately selected. */
export function EntityCreationPicker({
  storyId,
  entitySchema,
  canRoll = false,
}: {
  storyId: string;
  entitySchema: EntitySchema | null;
  canRoll?: boolean;
}) {
  const [selectedType, setSelectedType] = useState<string>('');
  const types = entityCreationOptions(entitySchema);

  return (
    <section className="flex flex-col gap-3">
      <label htmlFor="newEntityType" className="text-sm font-medium">
        New entity
      </label>
      <select
        id="newEntityType"
        value={selectedType}
        onChange={(event) => setSelectedType(event.target.value)}
        className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm sm:w-64"
      >
        <option value="">Choose a type…</option>
        {types.map((type) => (
          <option key={type.value} value={type.value}>
            {type.label}
          </option>
        ))}
      </select>

      {selectedType === 'freeform' && entitySchema === null && <NewEntityForm key="freeform" storyId={storyId} />}
      {entitySchema !== null && selectedType.length > 0 && (
        <NewSchemaEntityForm
          key={selectedType}
          storyId={storyId}
          entitySchema={entitySchema}
          entityType={selectedType}
          canRoll={canRoll}
        />
      )}
    </section>
  );
}
