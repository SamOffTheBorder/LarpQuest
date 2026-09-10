import type { EntitySchema, Field } from '@/lib/engine/schema';
import { Badge } from '@/components/ui/badge';
import { renderNarrativeMarkdown } from '@/lib/markdown/render-narrative';

/**
 * Readable, type-aware rendering of an entity's current state.
 *
 * The edit forms already dispatch on `field.type` (see `field-renderer.tsx`);
 * this is the read-only mirror of that. When the story has a pinned universe
 * we format each field by its declared primitive — prose as prose, a
 * capability list as named abilities with a status, maps as key/value rows,
 * sets as chips. When there is no schema (Phase 1, unpinned story) we fall
 * back to humanising the key and formatting the value by its runtime shape.
 *
 * Nothing here branches on genre, universe, or media type — only on which of
 * the eleven field primitives (or, unschema'd, which JSON shape) a value is.
 */

export function EntityStateView({
  data,
  entityType,
  entitySchema,
}: {
  data: Record<string, unknown>;
  entityType: string;
  entitySchema: EntitySchema | null;
}) {
  const entries = Object.entries(data);

  if (entries.length === 0) {
    return <p className="text-muted-foreground">No fields yet. Add one below.</p>;
  }

  const fieldsByKey = new Map<string, Field>();
  const schemaOrder: string[] = [];
  const definition =
    entitySchema !== null ? entitySchema.entity_types[entityType] : undefined;
  if (definition !== undefined) {
    for (const field of definition.fields) {
      fieldsByKey.set(field.key, field);
      schemaOrder.push(field.key);
    }
  }

  // Schema-declared fields first, in schema order; then anything extra the
  // entity carries that the schema does not mention, in its own order.
  const orderedKeys = [
    ...schemaOrder.filter((key) => key in data),
    ...entries.map(([key]) => key).filter((key) => !fieldsByKey.has(key)),
  ];

  return (
    <dl className="flex flex-col divide-y">
      {orderedKeys.map((key) => {
        const field = fieldsByKey.get(key);
        return (
          <div
            key={key}
            className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:gap-6"
          >
            <dt className="text-sm font-medium text-muted-foreground sm:w-40 sm:shrink-0">
              {field?.label ?? humanise(key)}
            </dt>
            <dd className="min-w-0 flex-1 text-sm">
              <FieldValue field={field} value={data[key]} />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function FieldValue({ field, value }: { field: Field | undefined; value: unknown }) {
  if (field !== undefined) {
    switch (field.type) {
      case 'string':
      case 'enum':
      case 'reference':
        return <Plain value={value} />;
      case 'text':
        return <Prose value={value} />;
      case 'number':
        return <Plain value={value} />;
      case 'resource':
        return <ResourceValue value={value} />;
      case 'capability_list':
        return <CapabilityList value={value} />;
      case 'relationship_map':
      case 'standing_map':
        return <KeyValueMap value={value} />;
      case 'knowledge_set':
      case 'tag_list':
        return <Chips value={value} />;
      default: {
        const exhaustive: never = field;
        return <Prose value={JSON.stringify(exhaustive)} />;
      }
    }
  }

  // No schema: format by runtime shape.
  return <UnschemaValue value={value} />;
}

function Plain({ value }: { value: unknown }) {
  if (value === null || value === undefined || value === '') {
    return <span className="text-muted-foreground">—</span>;
  }
  if (typeof value === 'string') {
    return <MarkdownValue value={value} />;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return <span className="break-words">{String(value)}</span>;
  }
  return <UnschemaValue value={value} />;
}

function Prose({ value }: { value: unknown }) {
  if (value === null || value === undefined || value === '') {
    return <span className="text-muted-foreground">—</span>;
  }
  if (typeof value !== 'string') {
    return <UnschemaValue value={value} />;
  }
  return <MarkdownValue value={value} />;
}

function MarkdownValue({ value }: { value: string }) {
  return (
    <div
      className="max-w-none break-words leading-relaxed [&_a]:underline [&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-primary/40 [&_blockquote]:pl-3 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:font-mono [&_em]:italic [&_h1]:mb-2 [&_h1]:mt-4 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:mb-2 [&_h2]:mt-5 [&_h2]:text-base [&_h2]:font-semibold [&_h3]:mb-1 [&_h3]:mt-4 [&_h3]:font-semibold [&_li]:my-1 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-2 [&_strong]:font-semibold [&_table]:my-3 [&_table]:w-full [&_td]:border [&_td]:border-border [&_td]:p-2 [&_th]:border [&_th]:border-border [&_th]:bg-muted [&_th]:p-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5"
      dangerouslySetInnerHTML={{ __html: renderNarrativeMarkdown(value) }}
    />
  );
}

function ResourceValue({ value }: { value: unknown }) {
  if (
    typeof value === 'object' &&
    value !== null &&
    'current' in value &&
    'max' in value &&
    typeof (value as { current: unknown }).current === 'number' &&
    typeof (value as { max: unknown }).max === 'number'
  ) {
    const { current, max } = value as { current: number; max: number };
    const pct = max > 0 ? Math.max(0, Math.min(100, (current / max) * 100)) : 0;
    return (
      <div className="flex items-center gap-3">
        <span className="tabular-nums">
          {current} <span className="text-muted-foreground">/ {max}</span>
        </span>
        <span className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
          <span className="block h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
        </span>
      </div>
    );
  }
  return <UnschemaValue value={value} />;
}

function CapabilityList({ value }: { value: unknown }) {
  if (!Array.isArray(value) || value.length === 0) {
    return <span className="text-muted-foreground">None</span>;
  }
  return (
    <ul className="flex flex-col gap-2">
      {value.map((item, index) => {
        if (typeof item !== 'object' || item === null) {
          return (
            <li key={index}>
              <Plain value={item} />
            </li>
          );
        }
        const record = item as Record<string, unknown>;
        const name = typeof record.name === 'string' ? record.name : `Ability ${index + 1}`;
        const status = typeof record.status === 'string' ? record.status : null;
        const jutsuClass = typeof record.class === 'string' ? record.class : null;
        const description =
          typeof record.description === 'string' ? record.description : null;
        const notes = typeof record.notes === 'string' ? record.notes : null;
        return (
          <li key={typeof record.id === 'string' ? record.id : index} className="flex flex-col gap-0.5">
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{name}</span>
              {status !== null && (
                <Badge variant="secondary" className="font-normal">
                  {status}
                </Badge>
              )}
              {jutsuClass !== null && (
                <Badge variant="outline" className="font-normal">
                  {jutsuClass}
                </Badge>
              )}
            </span>
            {description !== null && (
              <MarkdownValue value={description} />
            )}
            {notes !== null && (
              <div className="text-muted-foreground">
                <MarkdownValue value={notes} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function KeyValueMap({ value }: { value: unknown }) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return <UnschemaValue value={value} />;
  }
  const rows = Object.entries(value as Record<string, unknown>);
  if (rows.length === 0) {
    return <span className="text-muted-foreground">None</span>;
  }
  return (
    <ul className="flex flex-col gap-1">
      {rows.map(([key, entry]) => (
        <li key={key} className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-medium">{humanise(key)}</span>
          <span className="text-muted-foreground">
            {typeof entry === 'string' || typeof entry === 'number'
              ? String(entry)
              : JSON.stringify(entry)}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Chips({ value }: { value: unknown }) {
  if (!Array.isArray(value) || value.length === 0) {
    return <span className="text-muted-foreground">None</span>;
  }
  return (
    <span className="flex flex-wrap gap-1.5">
      {value.map((item, index) => (
        <Badge key={index} variant="outline" className="font-normal">
          {typeof item === 'string' || typeof item === 'number' ? String(item) : JSON.stringify(item)}
        </Badge>
      ))}
    </span>
  );
}

/**
 * Best-effort formatting when there is no schema to tell us a field's type.
 * Strings render as prose; primitive scalars render plainly; arrays of
 * scalars become chips; objects that look like a capability list render as
 * one; everything else falls back to pretty-printed JSON in a scroll box.
 */
function UnschemaValue({ value }: { value: unknown }) {
  if (value === null || value === undefined || value === '') {
    return <span className="text-muted-foreground">—</span>;
  }
  if (typeof value === 'string') {
    return <Prose value={value} />;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return <span>{String(value)}</span>;
  }
  if (Array.isArray(value)) {
    const allScalars = value.every(
      (item) => typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean',
    );
    if (allScalars) {
      return <Chips value={value} />;
    }
    const looksLikeCapabilities = value.every(
      (item) => typeof item === 'object' && item !== null && 'name' in item,
    );
    if (looksLikeCapabilities) {
      return <CapabilityList value={value} />;
    }
  }
  if (typeof value === 'object' && !Array.isArray(value)) {
    return <KeyValueMap value={value} />;
  }
  return (
    <pre className="max-w-full overflow-x-auto rounded bg-muted p-2 font-mono text-xs">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

/** `power_level` / `powerLevel` -> `Power level`. */
function humanise(key: string): string {
  const spaced = key
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
