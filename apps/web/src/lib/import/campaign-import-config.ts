import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { z } from 'zod';
import { entitySchemaSchema } from '../engine/schema';
import { registeredProgressionModels } from '../engine/progression-models';
import { registeredResolutionModels, RESOLUTION_CONFIG_SCHEMAS, type ResolutionModelName } from '../engine/resolution-models';
import { CHAPTER_FORMATS } from '../engine/chapter-formats';
import { registeredCombatPauseValues, registeredResourceRegenValues } from '../engine/turn-modes';

const nonempty = z.string().trim().min(1);
const portablePath = (value: string, wildcard: boolean): boolean => {
  if (!value || value.includes('\\') || value.startsWith('/') || /^[a-z]:/i.test(value)) return false;
  const parts = value.split('/');
  return parts.every((p, i) => p !== '' && p !== '.' && p !== '..' && (!p.includes('*') || (wildcard && p === '**' && i === parts.length - 1 && i > 0)) && !/[?\[\]]/.test(p));
};
const selector = nonempty.refine((s) => portablePath(s, true), 'Invalid selector path');
const exactPath = nonempty.refine((s) => portablePath(s, false), 'Invalid source path');
const externalPath = nonempty.refine((s) => !s.includes('\\') && !s.startsWith('/') && !/^[a-z]:/i.test(s) && s.split('/').every((part) => part !== '' && part !== '.' && !/[*?\[\]]/.test(part)) && s.toLowerCase().endsWith('.md'), 'Invalid external rule path');
const safeId = nonempty.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Invalid source id');
const jsonObject = z.record(z.string(), z.json()).refine((value) => {
  const valid = (v: unknown): boolean => typeof v === 'number' ? Number.isFinite(v) && (!Number.isInteger(v) || Number.isSafeInteger(v)) : Array.isArray(v) ? v.every(valid) : v !== null && typeof v === 'object' ? Object.entries(v).every(([k, x]) => !['__proto__', 'constructor', 'prototype'].includes(k) && valid(x)) : true;
  return valid(value);
}, 'Unsafe JSON value');

export const campaignImportConfigSchema = z.object({
  version: z.literal(1),
  universe: z.object({
    name: nonempty, entitySchema: entitySchemaSchema.and(z.object({
      entity_types: z.record(z.string(), z.object({ label: z.string(), fields: z.array(z.unknown()), character_like: z.boolean().optional() }).strict()),
    }).strict()),
    progressionModel: nonempty.refine((s) => registeredProgressionModels().includes(s), 'Unknown progressionModel'),
    progressionConfig: jsonObject,
    resolutionModel: nonempty.refine((s) => (registeredResolutionModels() as readonly string[]).includes(s), 'Unknown resolutionModel'),
    resolutionConfig: jsonObject,
  }).strict(),
  allowEmptyTranscript: z.boolean().default(false),
  sources: z.object({
    exclude: z.array(selector).default([]), private: z.array(selector).default([]), publicArchive: z.array(selector).default([]),
    privateLabels: z.array(nonempty).default([]),
    extraPublicRules: z.array(z.object({ path: externalPath, id: safeId }).strict()).default([]),
    characterSheets: z.object({ directory: exactPath, exclude: z.array(exactPath.refine((s) => !s.includes('/'), 'Expected file name')).default([]), type: nonempty, preambleField: nonempty.optional(), sections: z.array(z.object({ heading: nonempty, field: nonempty }).strict()).min(1) }).strict().optional(),
    entitySources: z.array(z.object({ path: exactPath, type: z.enum(['character', 'faction', 'location']), collectiveHeadings: z.array(nonempty).default([]) }).strict()).default([]),
  }).strict(),
  ruleSeverity: z.record(nonempty, z.enum(['warn', 'log', 'block'])).default({}),
  storyDefaults: z.object({ title: nonempty, chapterFormat: z.enum(CHAPTER_FORMATS), combatPause: nonempty.refine((s) => registeredCombatPauseValues().includes(s), 'Unknown combatPause'), resourceRegen: nonempty.refine((s) => registeredResourceRegenValues().includes(s), 'Unknown resourceRegen') }).strict(),
}).strict().superRefine((config, ctx) => {
  const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message });
  const unique = (values: string[], path: string) => { if (new Set(values.map((v) => v.toLowerCase())).size !== values.length) issue(['sources', path], 'Duplicate source identity'); };
  unique(config.sources.extraPublicRules.map((s) => s.id), 'extraPublicRules');
  unique(config.sources.entitySources.map((s) => s.path), 'entitySources');
  const sheets = config.sources.characterSheets;
  if (sheets !== undefined) {
    const base = ['sources', 'characterSheets'];
    const type = config.universe.entitySchema.entity_types[sheets.type];
    if (type === undefined) issue([...base, 'type'], 'Unknown entity type');
    const checkField = (key: string, path: (string | number)[]) => {
      if (type !== undefined && !type.fields.some((f) => f.key === key && (f.type === 'text' || f.type === 'string'))) issue(path, 'Expected a text or string field on the configured type');
    };
    if (sheets.preambleField !== undefined) checkField(sheets.preambleField, [...base, 'preambleField']);
    const headings = new Set<string>();
    const fields = new Set<string>();
    sheets.sections.forEach((section, index) => {
      const path = [...base, 'sections', index];
      checkField(section.field, [...path, 'field']);
      const heading = section.heading.toLowerCase();
      if (headings.has(heading)) issue([...path, 'heading'], 'Duplicate heading');
      headings.add(heading);
      if (fields.has(section.field)) issue([...path, 'field'], 'Duplicate target field');
      fields.add(section.field);
    });
  }
  if (config.universe.progressionModel === 'gated_capability_ladder') {
    const tags = config.universe.progressionConfig.causeTags;
    if (!Array.isArray(tags) || tags.length === 0 || tags.some((t) => typeof t !== 'string' || !t.trim()) || new Set(tags).size !== tags.length) issue(['universe', 'progressionConfig', 'causeTags'], 'Expected nonempty unique causeTags');
  }
  if ((registeredResolutionModels() as readonly string[]).includes(config.universe.resolutionModel)) {
    const result = RESOLUTION_CONFIG_SCHEMAS[config.universe.resolutionModel as ResolutionModelName].safeParse(config.universe.resolutionConfig);
    if (!result.success) issue(['universe', 'resolutionConfig'], 'Invalid resolutionConfig');
  }
});
export type CampaignImportConfig = z.infer<typeof campaignImportConfigSchema>;
export interface LoadedCampaignConfig { config: CampaignImportConfig; path: string; bytes: Buffer }

export function loadCampaignImportConfig(folder: string, explicitPath?: string): LoadedCampaignConfig | null {
  const path = explicitPath === undefined ? resolve(folder, 'storyforge-import.json') : resolve(explicitPath);
  if (explicitPath === undefined && !existsSync(path)) return null;
  let bytes: Buffer;
  try { bytes = readFileSync(path); } catch { throw new Error('config: cannot read selected configuration'); }
  let raw: unknown;
  try { raw = JSON.parse(bytes.toString('utf8')); } catch { throw new Error('config: invalid JSON'); }
  const result = campaignImportConfigSchema.safeParse(raw);
  if (!result.success) throw new Error(`config: ${result.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`).join('; ')}`);
  return { config: result.data, path, bytes };
}

export interface ExtraRuleSource { id: string; sourcePath: string; originalPath: string; markdown: string }
export function loadExtraPublicRules(folder: string, config: CampaignImportConfig): ExtraRuleSource[] {
  const parent = realpathSync(dirname(realpathSync(folder)));
  return config.sources.extraPublicRules.map(({ path, id }) => {
    let actual: string;
    try { actual = realpathSync(resolve(folder, path)); } catch { throw new Error(`sources.extraPublicRules: missing source ${id}`); }
    const rel = relative(parent, actual);
    if (rel === '' || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel) || !statSync(actual).isFile()) throw new Error(`sources.extraPublicRules: source ${id} escapes allowed parent or is not a file`);
    return { id, sourcePath: `extra-rules/${id}.md`, originalPath: path, markdown: readFileSync(actual, 'utf8') };
  });
}
export function matchesCampaignSelector(path: string, pattern: string): boolean {
  return pattern.endsWith('/**') ? path.startsWith(pattern.slice(0, -2)) : path === pattern;
}
