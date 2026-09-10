'use client';

export interface QuickStatusEntity {
  id: string;
  name: string;
  type: string;
  status: string;
  controlledBy: string | null;
  data: Record<string, unknown>;
}

export interface QuickStatusField {
  label: string;
  value: string;
}

/** A closed-on-render view of durable entity state, never generated prose. */
export function ChapterQuickStatus({
  entities,
  chapterEntityIds,
}: {
  entities: QuickStatusEntity[];
  chapterEntityIds: string[];
}) {
  const rows = selectQuickStatusEntities(entities, chapterEntityIds);
  if (rows.length === 0) return null;

  return (
    <details className="mb-4 rounded-md border border-border bg-muted/30 px-3 py-2">
      <summary className="cursor-pointer text-sm font-medium">Quick Status ({rows.length})</summary>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        {rows.map((entity) => {
          const fields = formatData(entity.data);
          return (
            <section key={entity.id} className="rounded-md border border-border/60 bg-background p-3 text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-medium">{entity.name}</span>
                <span className="text-xs text-muted-foreground">{entity.status}</span>
              </div>
              <p className="text-xs text-muted-foreground">{entity.type}</p>
              {fields.length > 0 && (
                <dl className="mt-3 space-y-1.5 border-t border-border/60 pt-2 text-sm">
                  {fields.map((field) => (
                    <div key={field.label} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-2">
                      <dt className="text-xs font-medium text-muted-foreground">{field.label}</dt>
                      <dd className="min-w-0 leading-5 text-foreground/90">{field.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
          );
        })}
      </div>
    </details>
  );
}

/** Player entities come first, followed by chapter state-diff entities once. */
export function selectQuickStatusEntities(
  entities: QuickStatusEntity[],
  chapterEntityIds: string[],
): QuickStatusEntity[] {
  const active = entities.filter((entity) => entity.status === 'active');
  const selected = new Map(
    active.filter((entity) => entity.controlledBy !== null).map((entity) => [entity.id, entity]),
  );

  for (const entity of active) {
    if (chapterEntityIds.includes(entity.id)) selected.set(entity.id, entity);
  }

  return [...selected.values()];
}

/**
 * Formats only the small, actionable slice of durable state needed beside a
 * chapter. Full sheets, abilities, relationships, and narrative notes stay
 * on the entity tab where there is room to read them.
 */
export function formatData(data: Record<string, unknown>): QuickStatusField[] {
  const entries = Object.entries(data)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .filter(([key]) => QUICK_STATUS_KEYS.has(key));

  return entries
    .slice(0, 4)
    .map(([key, value]) => ({ label: humanizeKey(key), value: formatValue(value) }));
}

const QUICK_STATUS_KEYS = new Set([
  'current_state_location',
  'current_state_condition',
  'current_state_chakra',
  // Keep the compact view useful for entities created outside the importer.
  'location',
  'condition',
  'chakra',
  'health',
  'current_health',
  'current_chakra',
  'chakra_pool',
  'stamina',
]);

function formatValue(value: unknown): string {
  if (typeof value === 'string') return cleanMarkdownText(value);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value === 'object' && value !== null && 'current' in value && 'max' in value) {
    const resource = value as { current: unknown; max: unknown };
    return `${String(resource.current)}/${String(resource.max)}`;
  }
  if (Array.isArray(value)) return `${value.length} item${value.length === 1 ? '' : 's'}`;
  if (typeof value === 'object' && value !== null) {
    return `${Object.keys(value).length} detail${Object.keys(value).length === 1 ? '' : 's'}`;
  }
  return String(value);
}

function humanizeKey(key: string): string {
  if (key.startsWith('current_state_')) {
    key = key.slice('current_state_'.length);
  }
  return key
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

/** Imported fields can contain harmless Markdown emphasis; status cards use plain text. */
function cleanMarkdownText(value: string): string {
  return value
    .replace(/!?(?:\[([^\]]*)\])\([^)]*\)/g, '$1')
    .replace(/(\*\*|__|`|\*|_)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
