import { z } from 'zod';

import type { EntitySchema, Field, FieldType } from '@/lib/engine/schema';

/**
 * Character-sheet export: pure formatting. No I/O, no session, no database.
 *
 * It receives a sheet that has already been filtered to what the viewer may
 * see (see `visible-sheet.ts`) and only renders it. Dispatch is on the field
 * primitive (`FIELD_FORMATTERS`), never on genre, universe or media type.
 */

export type SheetFormat = 'markdown' | 'json';

export interface SheetField {
  key: string;
  label: string;
  /** Schema primitive, or null for a value the schema does not declare. */
  type: FieldType | null;
  value: unknown;
}

/** A sheet the viewer is allowed to read, fields already in display order. */
export interface VisibleSheet {
  entityId: string;
  storyId: string;
  name: string;
  entityType: string;
  /** Entity lifecycle status (for example `active`). */
  status: string;
  storyTitle: string;
  fields: SheetField[];
  /** Later slices fill this with viewer-readable private values. Empty now. */
  privateFields: SheetField[];
}

/** `power_level` / `powerLevel` -> `Power level`. */
export function humaniseKey(key: string): string {
  const spaced = key
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/**
 * Orders `data` for display: schema-declared fields first in schema order,
 * then anything extra in its own order. Mirrors the entity page.
 */
export function orderSheetFields(
  data: Record<string, unknown>,
  entityType: string,
  entitySchema: EntitySchema | null,
): SheetField[] {
  const definition = entitySchema?.entity_types[entityType];
  const declared = new Map<string, Field>();
  for (const field of definition?.fields ?? []) {
    declared.set(field.key, field);
  }
  const keys = [
    ...[...declared.keys()].filter((key) => key in data),
    ...Object.keys(data).filter((key) => !declared.has(key)),
  ];
  return keys.map((key) => {
    const field = declared.get(key);
    return {
      key,
      label: field?.label ?? humaniseKey(key),
      type: field?.type ?? null,
      value: data[key],
    };
  });
}

const EMPTY = '—';

/**
 * Escapes user-controlled text for the Markdown file so a value cannot forge
 * headings, rules, lists, raw HTML, links or images. The JSON export stays raw.
 */
export function mdText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/[[\]`*]/g, (c) => `\\${c}`)
    .split(/\r\n|\r|\n/)
    .map((line) => line.replace(/^(\s*)([#\-+=~|]|\d+[.)])/, '$1\\$2'))
    .join('\n');
}

function scalar(value: unknown): string {
  if (value === null || value === undefined || value === '') return EMPTY;
  if (typeof value === 'string') return mdText(value);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return mdText(JSON.stringify(value) ?? EMPTY);
}

function listLines(value: unknown): string {
  if (!Array.isArray(value) || value.length === 0) return 'None';
  return value.map((item) => scalar(item)).join(', ');
}

function mapLines(value: unknown): string {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return scalar(value);
  const rows = Object.entries(value as Record<string, unknown>);
  if (rows.length === 0) return 'None';
  return rows.map(([key, entry]) => `- ${mdText(oneLine(humaniseKey(key)))}: ${scalar(entry)}`).join('\n');
}

function resource(value: unknown): string {
  if (typeof value === 'object' && value !== null) {
    const { current, max } = value as { current?: unknown; max?: unknown };
    if (typeof current === 'number' && typeof max === 'number') return `${current} / ${max}`;
  }
  return scalar(value);
}

function capabilities(value: unknown): string {
  if (!Array.isArray(value) || value.length === 0) return 'None';
  return value
    .map((item, index) => {
      if (typeof item !== 'object' || item === null) return `- ${scalar(item)}`;
      const record = item as Record<string, unknown>;
      const name = typeof record.name === 'string' ? oneLine(record.name) : `Ability ${index + 1}`;
      const tags = [record.status, record.class]
        .filter((t): t is string => typeof t === 'string')
        .map((t) => mdText(oneLine(t)));
      const head = `- **${mdText(name)}**${tags.length > 0 ? ` (${tags.join(', ')})` : ''}`;
      const detail = [record.description, record.notes]
        .filter((t): t is string => typeof t === 'string' && t !== '')
        .map((t) => `  ${mdText(t).replace(/\n/g, '\n  ')}`);
      return [head, ...detail].join('\n');
    })
    .join('\n');
}

/** One formatter per schema primitive. Total over `FieldType`. */
export const FIELD_FORMATTERS: Record<FieldType, (value: unknown) => string> = {
  string: scalar,
  text: scalar,
  enum: scalar,
  number: scalar,
  reference: scalar,
  resource,
  capability_list: capabilities,
  relationship_map: mapLines,
  standing_map: mapLines,
  knowledge_set: listLines,
  tag_list: listLines,
};

function formatValue(field: SheetField): string {
  if (field.type !== null) return FIELD_FORMATTERS[field.type](field.value);
  // Undeclared by the schema: format by runtime shape.
  if (Array.isArray(field.value)) {
    const flat = field.value.every((item) => typeof item !== 'object' || item === null);
    return flat ? listLines(field.value) : capabilities(field.value);
  }
  if (typeof field.value === 'object' && field.value !== null) return mapLines(field.value);
  return scalar(field.value);
}

/** Keeps a label on one line so it cannot break the heading it sits in. */
function oneLine(text: string): string {
  return text.replace(/[\r\n]+/g, ' ').trim();
}

export function formatSheetMarkdown(sheet: VisibleSheet): string {
  const out: string[] = [
    `# ${mdText(oneLine(sheet.name))}`,
    '',
    `Type: ${mdText(oneLine(sheet.entityType))}`,
    `Status: ${mdText(oneLine(sheet.status))}`,
    '',
  ];
  for (const field of sheet.fields) {
    out.push(`## ${mdText(oneLine(field.label))}`, '', formatValue(field), '');
  }
  if (sheet.privateFields.length > 0) {
    out.push('---', '', '# Private (visible to you)', '');
    for (const field of sheet.privateFields) {
      out.push(`## ${mdText(oneLine(field.label))}`, '', formatValue(field), '');
    }
  }
  return `${out.join('\n').trimEnd()}\n`;
}

const FIELD_TYPES = [
  'string', 'text', 'enum', 'number', 'resource', 'capability_list',
  'relationship_map', 'knowledge_set', 'standing_map', 'tag_list', 'reference',
] as const;

const exportFieldSchema = z.object({
  key: z.string(),
  label: z.string(),
  type: z.enum(FIELD_TYPES).nullable(),
  value: z.unknown(),
});

/** design.md section 7: the stable import contract. */
export const characterSheetExportV1 = z.object({
  format: z.literal('storyforge.character-sheet'),
  version: z.literal(1),
  exportedAt: z.string(),
  story: z.object({ id: z.string(), title: z.string() }),
  entity: z.object({ id: z.string(), type: z.string(), name: z.string(), status: z.string() }),
  fields: z.array(exportFieldSchema),
  privateFields: z.array(exportFieldSchema).optional(),
});

export type CharacterSheetExportV1 = z.infer<typeof characterSheetExportV1>;

function toExportField(field: SheetField) {
  return { key: field.key, label: field.label, type: field.type, value: field.value ?? null };
}

export function buildSheetJson(sheet: VisibleSheet, now: Date = new Date()): CharacterSheetExportV1 {
  return characterSheetExportV1.parse({
    format: 'storyforge.character-sheet',
    version: 1,
    exportedAt: now.toISOString(),
    story: { id: sheet.storyId, title: sheet.storyTitle },
    entity: { id: sheet.entityId, type: sheet.entityType, name: sheet.name, status: sheet.status },
    fields: sheet.fields.map(toExportField),
    ...(sheet.privateFields.length > 0 ? { privateFields: sheet.privateFields.map(toExportField) } : {}),
  });
}

const MAX_BASE_NAME = 60;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
// eslint-disable-next-line no-control-regex
const STRIP_INVISIBLE = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028\u2029\u202A-\u202E\uFEFF]/g;

function truncateGraphemes(text: string, max: number): string {
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const parts: string[] = [];
  for (const { segment } of segmenter.segment(text)) {
    if (parts.length >= max) break;
    parts.push(segment);
  }
  return parts.join('');
}

/**
 * File-name stem safe on every OS: no path separators, reserved characters,
 * control characters or lone surrogates, bounded length (cut on a grapheme
 * boundary), never empty, never a Windows device name (`CON`, `CON.foo`).
 */
export function sanitizeFileName(name: string, fallback = 'character-sheet'): string {
  const cleaned = truncateGraphemes(
    name
      .replace(LONE_SURROGATE, '')
      .normalize('NFKC')
      .replace(STRIP_INVISIBLE, '')
      .replace(/[\\/:*?"<>|%#&;`$!'^~{}[\]()=+,@]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-{2,}/g, '-')
      .replace(/\.{2,}/g, '.')
      .replace(/^[-.]+|[-.]+$/g, ''),
    MAX_BASE_NAME,
  ).replace(/[-.]+$/g, '');
  if (cleaned === '' || /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i.test(cleaned)) return fallback;
  return cleaned;
}

export function sheetFileName(name: string, format: SheetFormat, withPrivate = false): string {
  const ext = format === 'json' ? 'json' : 'md';
  return `${sanitizeFileName(name)}${withPrivate ? '-with-private' : ''}.${ext}`;
}
