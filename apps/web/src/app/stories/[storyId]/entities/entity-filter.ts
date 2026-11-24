interface FilterableEntity {
  type: string;
  name: string;
  controlledBy: string | null;
}

export interface EntityFilter {
  query: string;
  /** Empty string means every type. */
  type: string;
  mine: boolean;
  userId: string;
}

/** Search by name, narrow by type, and optionally keep only entities this user controls. */
export function filterEntities<T extends FilterableEntity>(entities: readonly T[], filter: EntityFilter): T[] {
  const needle = filter.query.trim().toLowerCase();
  return entities.filter(
    (entity) =>
      (needle.length === 0 || entity.name.toLowerCase().includes(needle)) &&
      (filter.type.length === 0 || entity.type === filter.type) &&
      (!filter.mine || entity.controlledBy === filter.userId),
  );
}

export interface TypeOption {
  value: string;
  label: string;
}

/**
 * The Cast type filter's options: the schema's types first (with their labels),
 * then any type present in the data but missing from the schema, so an entity
 * of an unlisted type can still be filtered to.
 */
export function mergeTypeOptions(schemaOptions: readonly TypeOption[], entities: readonly { type: string }[]): TypeOption[] {
  const known = new Set(schemaOptions.map((option) => option.value));
  const extra = [...new Set(entities.map((entity) => entity.type))]
    .filter((type) => !known.has(type))
    .sort()
    .map((value) => ({ value, label: value }));
  return [...schemaOptions, ...extra];
}
