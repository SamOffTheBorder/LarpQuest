import { z } from 'zod';

/**
 * Creator plugin registry. The only file that names a plugin slug. Everything
 * slug-specific (settings shape, defaults, dependencies) is data here; engine
 * code resolves it through the lookups below and never branches on a slug.
 * Twitch is deliberately not registered in this part.
 */

export interface CreatorPluginDefinition {
  slug: string;
  /** Per-plugin settings fields. `enabled` is added by the settings module. */
  shape: Record<string, z.ZodType>;
  /** Values filled in for any setting the member has not stored. */
  defaults: Record<string, unknown>;
  /** Slugs that must also be enabled and approved for this plugin to work. */
  dependencies: readonly string[];
}

/** Named slugs, so no other file writes a slug literal. */
export const VIEWER_LINKS_PLUGIN = 'viewer_links';
export const VIEWER_POLLS_PLUGIN = 'viewer_polls';
export const STREAM_OVERLAY_PLUGIN = 'stream_overlay';

export const CREATOR_PLUGINS: readonly CreatorPluginDefinition[] = [
  {
    slug: VIEWER_LINKS_PLUGIN,
    shape: {},
    defaults: {},
    dependencies: [],
  },
  {
    slug: VIEWER_POLLS_PLUGIN,
    shape: {
      requireSignIn: z.boolean(),
      defaultDurationSeconds: z.number().int().min(15).max(1800),
    },
    defaults: { requireSignIn: false, defaultDurationSeconds: 60 },
    dependencies: [VIEWER_LINKS_PLUGIN],
  },
  {
    slug: STREAM_OVERLAY_PLUGIN,
    shape: {},
    defaults: {},
    dependencies: [VIEWER_POLLS_PLUGIN],
  },
];

export function getCreatorPlugin(slug: string): CreatorPluginDefinition | undefined {
  return CREATOR_PLUGINS.find((plugin) => plugin.slug === slug);
}

export function creatorPluginSlugs(): string[] {
  return CREATOR_PLUGINS.map((plugin) => plugin.slug);
}
