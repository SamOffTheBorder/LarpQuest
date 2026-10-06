'use client';

import { useState } from 'react';

import type { Field } from '@/lib/engine/schema';
import { resolveRollBound } from '@/lib/engine/schema';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

/**
 * Dynamic entity field rendering (entity-schema spec, "Dynamic entity form
 * rendering").
 *
 * One component per primitive, selected by `field.type` — the same bounded
 * dispatch `buildEntityDataValidator` uses server-side. Nothing here
 * references a specific universe, genre, or media type; the two structurally
 * incompatible fixture universes (Ashfall Legion, Wovenmere) render through
 * this exact same switch.
 *
 * `string`/`text`/`enum`/`number`/`resource`/`reference` get a native control
 * matching their shape. `tag_list` gets an add/remove chip editor. The
 * remaining primitives (`capability_list`, `relationship_map`,
 * `knowledge_set`, `standing_map`) are structured values without a natural
 * single-line control, so they render as a JSON textarea — still one
 * component selected by type, not a rich list/matrix editor, which the
 * entity-schema spec does not require and which is better scoped as its own
 * follow-up once real usage shows what editing affordance each actually
 * needs.
 *
 * A field whose bound `resolveRollBound` can resolve gets a "Roll" control
 * when `canRoll` is true — computed once per page from the viewer's story
 * role (owner/gm) and threaded down, per member-roles spec "Rolling a field
 * is an owner/GM-only affordance." The control is simply not rendered
 * otherwise; there is no separate server-side roll path (see design.md D3).
 */

export interface EntityFieldProps {
  field: Field;
  name: string;
  defaultValue: unknown;
  canRoll?: boolean;
}

function jsonDefault(value: unknown, fallback: unknown): string {
  return JSON.stringify(value ?? fallback, null, 2);
}

function rollValue(bound: NonNullable<ReturnType<typeof resolveRollBound>>): string | number {
  if (bound.kind === 'number-range') {
    const min = bound.min ?? 0;
    const max = bound.max ?? min;
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  const values = bound.values ?? [];
  if (values.length === 0) {
    return '';
  }
  return values[Math.floor(Math.random() * values.length)] ?? '';
}

export function addTag(tags: readonly string[], tag: string): string[] {
  const trimmed = tag.trim();
  if (trimmed.length === 0) {
    return [...tags];
  }
  return [...tags, trimmed];
}

export function removeTag(tags: readonly string[], index: number): string[] {
  return tags.filter((_, i) => i !== index);
}

export function EntityFieldRenderer({ field, name, defaultValue, canRoll = false }: EntityFieldProps) {
  const label = field.label ?? field.key;
  const rollBound = canRoll ? resolveRollBound(field) : null;

  switch (field.type) {
    case 'string':
      return (
        <FieldShell label={label}>
          <Input
            id={name}
            name={name}
            defaultValue={typeof defaultValue === 'string' ? defaultValue : ''}
            required={field.required}
          />
        </FieldShell>
      );

    case 'text':
      return (
        <FieldShell label={label}>
          <Textarea
            id={name}
            name={name}
            defaultValue={typeof defaultValue === 'string' ? defaultValue : ''}
            required={field.required}
          />
        </FieldShell>
      );

    case 'enum':
      return (
        <RollableEnumField
          field={field}
          name={name}
          label={label}
          defaultValue={defaultValue}
          rollBound={rollBound}
        />
      );

    case 'number':
      return (
        <RollableNumberField
          name={name}
          label={label}
          {...(field.min !== undefined ? { min: field.min } : {})}
          {...(field.max !== undefined ? { max: field.max } : {})}
          {...(field.required !== undefined ? { required: field.required } : {})}
          defaultValue={defaultValue}
          rollBound={rollBound}
        />
      );

    case 'resource': {
      const current =
        typeof defaultValue === 'object' && defaultValue !== null && 'current' in defaultValue
          ? (defaultValue as { current: unknown }).current
          : 0;

      return (
        <RollableNumberField
          name={name}
          label={`${label} (0–${field.max})`}
          min={0}
          max={field.max}
          {...(field.required !== undefined ? { required: field.required } : {})}
          defaultValue={current}
          rollBound={rollBound}
        />
      );
    }

    case 'reference':
      return (
        <FieldShell label={label}>
          <Input
            id={name}
            name={name}
            placeholder="Entity id or name"
            defaultValue={typeof defaultValue === 'string' ? defaultValue : ''}
            required={field.required}
          />
        </FieldShell>
      );

    case 'tag_list':
      return (
        <TagListField
          name={name}
          label={label}
          defaultValue={Array.isArray(defaultValue) ? (defaultValue as string[]) : []}
          rollBound={rollBound}
        />
      );

    case 'capability_list':
    case 'relationship_map':
    case 'knowledge_set':
    case 'standing_map':
      return (
        <FieldShell label={label} hint="JSON">
          <Textarea
            id={name}
            name={name}
            className="font-mono text-xs"
            rows={4}
            defaultValue={jsonDefault(defaultValue, compositeDefault(field.type))}
            required={field.required}
          />
        </FieldShell>
      );

    default: {
      const exhaustive: never = field;
      throw new Error(`Unhandled field type: ${JSON.stringify(exhaustive)}`);
    }
  }
}

function RollableEnumField({
  field,
  name,
  label,
  defaultValue,
  rollBound,
}: {
  field: Extract<Field, { type: 'enum' }>;
  name: string;
  label: string;
  defaultValue: unknown;
  rollBound: ReturnType<typeof resolveRollBound>;
}) {
  const [value, setValue] = useState<string | undefined>(
    typeof defaultValue === 'string' ? defaultValue : undefined,
  );

  return (
    <FieldShell
      label={label}
      {...(rollBound !== null ? { roll: () => setValue(String(rollValue(rollBound))) } : {})}
    >
      <Select
        name={name}
        value={value}
        onValueChange={(next) => setValue(next ?? undefined)}
      >
        <SelectTrigger id={name} className="w-full">
          <SelectValue placeholder="Select…" />
        </SelectTrigger>
        <SelectContent>
          {field.values.map((v) => (
            <SelectItem key={v} value={v}>
              {v}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FieldShell>
  );
}

function RollableNumberField({
  name,
  label,
  min,
  max,
  required,
  defaultValue,
  rollBound,
}: {
  name: string;
  label: string;
  min?: number;
  max?: number;
  required?: boolean;
  defaultValue: unknown;
  rollBound: ReturnType<typeof resolveRollBound>;
}) {
  const [value, setValue] = useState<number | ''>(
    typeof defaultValue === 'number' ? defaultValue : '',
  );

  return (
    <FieldShell
      label={label}
      {...(rollBound !== null ? { roll: () => setValue(Number(rollValue(rollBound))) } : {})}
    >
      <Input
        id={name}
        name={name}
        type="number"
        {...(min !== undefined ? { min } : {})}
        {...(max !== undefined ? { max } : {})}
        {...(required !== undefined ? { required } : {})}
        value={value}
        onChange={(event) => {
          const raw = event.target.value;
          setValue(raw === '' ? '' : Number(raw));
        }}
      />
    </FieldShell>
  );
}

function TagListField({
  name,
  label,
  defaultValue,
  rollBound,
}: {
  name: string;
  label: string;
  defaultValue: string[];
  rollBound: ReturnType<typeof resolveRollBound>;
}) {
  const [tags, setTags] = useState<string[]>(defaultValue);
  const [draft, setDraft] = useState('');

  return (
    <FieldShell
      label={label}
      {...(rollBound !== null
        ? { roll: () => setTags((current) => addTag(current, String(rollValue(rollBound)))) }
        : {})}
    >
      <input type="hidden" name={name} value={JSON.stringify(tags)} />
      <div className="flex flex-wrap gap-1.5">
        {tags.map((tag, index) => (
          <span
            key={`${tag}-${index}`}
            className="flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-xs"
          >
            {tag}
            <button
              type="button"
              onClick={() => setTags((current) => removeTag(current, index))}
              aria-label={`Remove ${tag}`}
              className="text-muted-foreground hover:text-foreground"
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              setTags((current) => addTag(current, draft));
              setDraft('');
            }
          }}
          placeholder="Add a tag…"
        />
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setTags((current) => addTag(current, draft));
            setDraft('');
          }}
        >
          Add
        </Button>
      </div>
    </FieldShell>
  );
}

function compositeDefault(type: Field['type']): unknown {
  switch (type) {
    case 'capability_list':
    case 'knowledge_set':
    case 'tag_list':
      return [];
    case 'relationship_map':
    case 'standing_map':
      return {};
    default:
      return null;
  }
}

function FieldShell({
  label,
  hint,
  roll,
  children,
}: {
  label: string;
  hint?: string;
  roll?: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={label} className="flex items-baseline justify-between text-sm font-medium">
        <span>{label}</span>
        <span className="flex items-center gap-2">
          {hint !== undefined && <span className="text-xs font-normal text-muted-foreground">{hint}</span>}
          {roll !== undefined && (
            <Button type="button" variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={roll}>
              Roll
            </Button>
          )}
        </span>
      </label>
      {children}
    </div>
  );
}
