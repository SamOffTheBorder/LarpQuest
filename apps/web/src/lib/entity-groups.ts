interface GroupableEntity {
  type: string;
  name: string;
  controlledBy: string | null;
}

const TYPE_ORDER: Record<string, number> = { character: 0, faction: 1, location: 2 };

export function groupEntitiesByType<T extends GroupableEntity>(entities: readonly T[]): { type: string; entities: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const entity of entities) {
    const group = groups.get(entity.type) ?? [];
    group.push(entity);
    groups.set(entity.type, group);
  }
  return [...groups].sort(([left], [right]) => (TYPE_ORDER[left] ?? 3) - (TYPE_ORDER[right] ?? 3) || left.localeCompare(right))
    .map(([type, members]) => ({
      type,
      entities: members.sort((left, right) =>
        (type === 'character' ? Number(right.controlledBy !== null) - Number(left.controlledBy !== null) : 0)
        || left.name.localeCompare(right.name)),
    }));
}

export function entitySectionLabel(type: string, schemaLabel?: string): string {
  const label = schemaLabel ?? type.replaceAll('_', ' ').replace(/\b\w/gu, (letter) => letter.toUpperCase());
  return label.endsWith('s') ? label : `${label}s`;
}
