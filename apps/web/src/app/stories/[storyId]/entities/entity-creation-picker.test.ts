import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/stories/[storyId]/entities/new-entity-form', () => ({ NewEntityForm: () => null }));
vi.mock('@/app/stories/[storyId]/entities/entity-fields/new-schema-entity-form', () => ({
  NewSchemaEntityForm: () => null,
}));

import { entityCreationOptions } from './entity-creation-picker';

describe('entityCreationOptions', () => {
  it('keeps the unpinned freeform path and exposes every schema type', () => {
    expect(entityCreationOptions(null)).toEqual([{ value: 'freeform', label: 'Freeform entity' }]);
    expect(entityCreationOptions({
      entity_types: {
        character: { label: 'Character', fields: [] },
        location: { label: 'Location', fields: [] },
        faction: { label: 'Faction', fields: [] },
      },
    })).toEqual([
      { value: 'character', label: 'Character' },
      { value: 'location', label: 'Location' },
      { value: 'faction', label: 'Faction' },
    ]);
  });
});
