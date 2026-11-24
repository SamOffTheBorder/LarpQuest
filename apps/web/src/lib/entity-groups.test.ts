import { describe, expect, it } from 'vitest';
import { entitySectionLabel, groupEntitiesByType } from './entity-groups';

describe('entity groups', () => {
  it('orders type sections and puts controlled characters first without mutating the source', () => {
    const entities = [
      { type: 'location', name: 'Town', controlledBy: null },
      { type: 'character', name: 'Ada NPC', controlledBy: null },
      { type: 'character', name: 'Zed PC', controlledBy: 'player' },
      { type: 'item', name: 'Book', controlledBy: null },
      { type: 'faction', name: 'Council', controlledBy: null },
    ];
    const groups = groupEntitiesByType(entities);
    expect(groups.map((group) => group.type)).toEqual(['character', 'faction', 'location', 'item']);
    expect(groups[0]?.entities.map((entity) => entity.name)).toEqual(['Zed PC', 'Ada NPC']);
    expect(entities[0]?.name).toBe('Town');
    expect(entitySectionLabel('character')).toBe('Characters');
    expect(entitySectionLabel('relic', 'Artifact')).toBe('Artifacts');
  });
});
