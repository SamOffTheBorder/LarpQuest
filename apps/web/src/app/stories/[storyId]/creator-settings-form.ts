import { z } from 'zod';

import { CREATOR_PLUGINS } from '@/lib/creator/registry';

import { idShape } from './creator-form';

/**
 * Field names and parsing for the two plugin forms, derived from the registry
 * so no slug is written here. A checkbox posts `on` when ticked and nothing
 * when not. A number field's type comes from the plugin's default value.
 */

const CHECKED = z.enum(['on']).optional();
const WHOLE_NUMBER = z.string().regex(/^\d{1,5}$/);

export function enabledField(slug: string): string {
  return `${slug}.enabled`;
}

export function settingField(slug: string, key: string): string {
  return `${slug}.${key}`;
}

export function approvedField(slug: string): string {
  return `approved.${slug}`;
}

function ownSettingsShape(): Record<string, z.ZodType> {
  const shape: Record<string, z.ZodType> = { storyId: idShape };
  for (const plugin of CREATOR_PLUGINS) {
    shape[enabledField(plugin.slug)] = CHECKED;
    for (const [key, value] of Object.entries(plugin.defaults)) {
      shape[settingField(plugin.slug, key)] = typeof value === 'boolean' ? CHECKED : WHOLE_NUMBER;
    }
  }
  return shape;
}

export const ownSettingsSchema = z.strictObject(ownSettingsShape());

export const approvalsSchema = z.strictObject({
  storyId: idShape,
  memberId: idShape,
  ...Object.fromEntries(CREATOR_PLUGINS.map((plugin) => [approvedField(plugin.slug), CHECKED])),
});

/** The member's own `plugins` value for saveOwnPluginSettings, built from every plugin in the registry. */
export function pluginsFromForm(parsed: Record<string, unknown>): Record<string, Record<string, unknown>> {
  const plugins: Record<string, Record<string, unknown>> = {};
  for (const plugin of CREATOR_PLUGINS) {
    const entry: Record<string, unknown> = { enabled: parsed[enabledField(plugin.slug)] === 'on' };
    for (const [key, value] of Object.entries(plugin.defaults)) {
      const raw = parsed[settingField(plugin.slug, key)];
      entry[key] = typeof value === 'boolean' ? raw === 'on' : Number(raw);
    }
    plugins[plugin.slug] = entry;
  }
  return plugins;
}

/** The member's `approved` value for saveCreatorApprovals, one boolean per registry plugin. */
export function approvedFromForm(parsed: Record<string, unknown>): Record<string, boolean> {
  const approved: Record<string, boolean> = {};
  for (const plugin of CREATOR_PLUGINS) approved[plugin.slug] = parsed[approvedField(plugin.slug)] === 'on';
  return approved;
}
