import { STREAM_OVERLAY_PLUGIN, VIEWER_LINKS_PLUGIN, VIEWER_POLLS_PLUGIN, getCreatorPlugin } from '@/lib/creator/registry';

/**
 * Display text for the creator panel. The registry holds behaviour (shape,
 * defaults, dependencies); this holds wording only, keyed by the exported
 * slug constants so no slug literal appears outside registry.ts. A plugin
 * added to the registry without wording here still renders, with a name
 * derived from its slug and a generic description.
 */

export interface PluginInfo {
  name: string;
  description: string;
}

const INFO: Record<string, PluginInfo> = {
  [VIEWER_LINKS_PLUGIN]: {
    name: 'Viewer links',
    description: 'Gives you a private link to share, so an audience can watch your story along with you.',
  },
  [VIEWER_POLLS_PLUGIN]: {
    name: 'Viewer polls',
    description: 'Lets your audience vote on what your character does next. You confirm the result as your action.',
  },
  [STREAM_OVERLAY_PLUGIN]: {
    name: 'Stream overlay',
    description: 'Gives you a second private link that shows the live poll as an overlay in streaming software.',
  },
};

const FIELD_LABELS: Record<string, string> = {
  requireSignIn: 'Voters must be signed in',
  defaultDurationSeconds: 'Default poll length (seconds)',
};

function titleCase(text: string): string {
  const spaced = text.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim().toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function pluginInfo(slug: string): PluginInfo {
  return INFO[slug] ?? { name: titleCase(slug), description: 'A creator plugin.' };
}

export function pluginName(slug: string): string {
  return pluginInfo(slug).name;
}

export function dependencyNames(slug: string): string[] {
  return (getCreatorPlugin(slug)?.dependencies ?? []).map(pluginName);
}

export function fieldLabel(key: string): string {
  return FIELD_LABELS[key] ?? titleCase(key);
}
