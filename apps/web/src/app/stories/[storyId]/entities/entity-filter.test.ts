import { describe, expect, it } from 'vitest';

import { filterEntities, mergeTypeOptions } from './entity-filter';

const entities = [
  { type: 'character', name: 'Gon', controlledBy: 'u1' },
  { type: 'character', name: 'Killua', controlledBy: 'u2' },
  { type: 'location', name: 'Whale Island', controlledBy: null },
];

describe('filterEntities', () => {
  it('returns everything for an empty filter', () => {
    expect(filterEntities(entities, { query: '', type: '', mine: false, userId: 'u1' })).toHaveLength(3);
  });

  it('searches names case-insensitively', () => {
    expect(filterEntities(entities, { query: ' ISLAND ', type: '', mine: false, userId: 'u1' }).map((e) => e.name)).toEqual(['Whale Island']);
  });

  it('filters by type and by Mine together', () => {
    expect(filterEntities(entities, { query: '', type: 'character', mine: true, userId: 'u1' }).map((e) => e.name)).toEqual(['Gon']);
  });
});

describe('mergeTypeOptions', () => {
  it('keeps schema options and adds data types missing from the schema', () => {
    const merged = mergeTypeOptions([{ value: 'character', label: 'Character' }], [
      { type: 'character' },
      { type: 'vehicle' },
      { type: 'vehicle' },
      { type: 'artifact' },
    ]);
    expect(merged).toEqual([
      { value: 'character', label: 'Character' },
      { value: 'artifact', label: 'artifact' },
      { value: 'vehicle', label: 'vehicle' },
    ]);
  });

  it('is the distinct data types when there is no schema', () => {
    expect(mergeTypeOptions([], [{ type: 'b' }, { type: 'a' }]).map((o) => o.value)).toEqual(['a', 'b']);
  });
});
