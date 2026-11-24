import 'server-only';

import { z } from 'zod';

import { InsufficientRoleError, NotAMemberError, type StoryRole } from '@/lib/engine/membership';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { toJson } from '@/lib/supabase/json';

import { CREATOR_PLUGINS, creatorPluginSlugs, getCreatorPlugin } from './registry';

/**
 * Per-member creator settings and the single access decision.
 *
 * Stored in story_members.creator_settings as
 *   { plugins: { <slug>: { enabled, ...settings } }, approved: { <slug>: boolean } }
 * The member writes only `plugins`; the story's owner or a GM writes only
 * `approved`. Both writes go through service-only SQL functions that lock the
 * member row and replace one key, so the two cannot overwrite each other.
 */

export class CreatorSettingsValidationError extends Error {
  constructor(readonly issues: string[]) {
    super(`Invalid creator settings: ${issues.join('; ')}`);
    this.name = 'CreatorSettingsValidationError';
  }
}

function entrySchema(slug: string) {
  const plugin = getCreatorPlugin(slug);
  if (plugin === undefined) throw new Error(`Unknown creator plugin ${slug}`);
  return z.object({ enabled: z.boolean(), ...plugin.shape }).strict();
}

const pluginsSchema = z
  .object(Object.fromEntries(CREATOR_PLUGINS.map((p) => [p.slug, entrySchema(p.slug).partial().optional()])))
  .strict();

const approvedSchema = z
  .object(Object.fromEntries(CREATOR_PLUGINS.map((p) => [p.slug, z.boolean().optional()])))
  .strict();

const storedSchema = z
  .object({ plugins: pluginsSchema.optional(), approved: approvedSchema.optional() })
  .strict();

export type PluginSettings = Record<string, unknown> & { enabled: boolean };

export interface CreatorSettings {
  plugins: Record<string, PluginSettings>;
  approved: Record<string, boolean>;
}

export type ParsedCreatorSettings =
  | { ok: true; settings: CreatorSettings }
  | { ok: false; reason: 'malformed'; settings: CreatorSettings };

function defaultSettings(): CreatorSettings {
  const plugins: Record<string, PluginSettings> = {};
  const approved: Record<string, boolean> = {};
  for (const plugin of CREATOR_PLUGINS) {
    plugins[plugin.slug] = { enabled: false, ...plugin.defaults };
    approved[plugin.slug] = false;
  }
  return { plugins, approved };
}

/**
 * Parse a stored value with the strict schema and fill in defaults. A value
 * that does not parse yields every feature off and is reported as malformed,
 * never thrown.
 */
export function parseCreatorSettings(raw: unknown): ParsedCreatorSettings {
  const result = storedSchema.safeParse(raw ?? {});
  if (!result.success) return { ok: false, reason: 'malformed', settings: defaultSettings() };

  const settings = defaultSettings();
  const storedPlugins = (result.data.plugins ?? {}) as Record<string, Record<string, unknown> | undefined>;
  const storedApproved = (result.data.approved ?? {}) as Record<string, boolean | undefined>;
  for (const slug of creatorPluginSlugs()) {
    settings.plugins[slug] = { ...settings.plugins[slug], ...(storedPlugins[slug] ?? {}) } as PluginSettings;
    settings.approved[slug] = storedApproved[slug] === true;
  }
  return { ok: true, settings };
}

function issuesOf(error: z.ZodError): string[] {
  return error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`);
}

/** Validate a member's complete `plugins` part. Unknown slugs and keys fail. */
export function validatePluginsInput(input: unknown): Record<string, Record<string, unknown>> {
  const result = pluginsSchema.safeParse(input);
  if (!result.success) throw new CreatorSettingsValidationError(issuesOf(result.error));
  return result.data as Record<string, Record<string, unknown>>;
}

/** Validate an owner/GM `approved` part. Unknown slugs and non-booleans fail. */
export function validateApprovedInput(input: unknown): Record<string, boolean> {
  const result = approvedSchema.safeParse(input);
  if (!result.success) throw new CreatorSettingsValidationError(issuesOf(result.error));
  return result.data as Record<string, boolean>;
}

interface MemberSettingsRow {
  role: StoryRole;
  creator_settings: unknown;
}

async function readMember(storyId: string, userId: string): Promise<MemberSettingsRow | null> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('story_members')
    .select('role, creator_settings')
    .eq('story_id', storyId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error !== null) throw new Error(`Failed to read creator settings: ${error.message}`);
  return data === null ? null : { role: data.role as StoryRole, creator_settings: data.creator_settings };
}

/** A member's parsed settings, or null for a non-member. */
export async function getCreatorSettings(
  storyId: string,
  userId: string,
): Promise<(ParsedCreatorSettings & { role: StoryRole }) | null> {
  const member = await readMember(storyId, userId);
  if (member === null) return null;
  return { ...parseCreatorSettings(member.creator_settings), role: member.role };
}

interface RpcOutcome {
  outcome: string;
}

function throwForOutcome(storyId: string, actorId: string, outcome: string, allowed: readonly StoryRole[]): void {
  if (outcome === 'ok') return;
  if (outcome === 'not_member') throw new NotAMemberError(storyId, actorId);
  throw new InsufficientRoleError(storyId, actorId, allowed);
}

/**
 * Replace the actor's own `plugins` part. Validated against the registry
 * first; an invalid input changes nothing. Any member of the story may save
 * their own preferences; access still needs approval and a playing role.
 */
export async function saveOwnPluginSettings(storyId: string, actorId: string, plugins: unknown): Promise<void> {
  const valid = validatePluginsInput(plugins);
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.rpc('set_creator_member_plugins', {
    p_story_id: storyId,
    p_actor_id: actorId,
    p_plugins: toJson(valid),
  });
  if (error !== null) throw new Error(`Failed to save creator settings: ${error.message}`);
  throwForOutcome(storyId, actorId, (data as unknown as RpcOutcome).outcome, ['owner', 'gm', 'player', 'spectator']);
}

/**
 * Replace a member's `approved` part. Only the story's owner or a GM may call
 * this, for any member of the story including themselves.
 */
export async function saveCreatorApprovals(
  storyId: string,
  actorId: string,
  memberId: string,
  approved: unknown,
): Promise<void> {
  const valid = validateApprovedInput(approved);
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.rpc('set_creator_member_approved', {
    p_story_id: storyId,
    p_actor_id: actorId,
    p_member_id: memberId,
    p_approved: toJson(valid),
  });
  if (error !== null) throw new Error(`Failed to save creator approvals: ${error.message}`);
  throwForOutcome(storyId, actorId, (data as unknown as RpcOutcome).outcome, ['owner', 'gm']);
}

export type CreatorAccessReason =
  | { code: 'account_flag_off' }
  | { code: 'not_a_member' }
  | { code: 'spectator' }
  | { code: 'malformed_settings' }
  | { code: 'unknown_plugin' }
  | { code: 'not_enabled'; slug: string }
  | { code: 'not_approved'; slug: string }
  | { code: 'dependency_missing'; slug: string };

export type CreatorAccess = { allowed: true } | { allowed: false; reasons: CreatorAccessReason[] };

const PLAYING_ROLES: readonly StoryRole[] = ['owner', 'gm', 'player'];

function pluginReasons(settings: CreatorSettings, slug: string, seen: Set<string>): CreatorAccessReason[] {
  const plugin = getCreatorPlugin(slug);
  if (plugin === undefined) return [{ code: 'unknown_plugin' }];
  const reasons: CreatorAccessReason[] = [];
  if (settings.plugins[slug]?.enabled !== true) reasons.push({ code: 'not_enabled', slug });
  if (settings.approved[slug] !== true) reasons.push({ code: 'not_approved', slug });
  if (seen.has(slug)) return reasons;
  seen.add(slug);
  for (const dependency of plugin.dependencies) {
    if (pluginReasons(settings, dependency, seen).length > 0) {
      reasons.push({ code: 'dependency_missing', slug: dependency });
    }
  }
  return reasons;
}

/**
 * The only place that decides whether a user may use a plugin in a story now:
 * account flag on, currently owner/GM/player, the plugin enabled by the member
 * and approved by owner or GM, and every dependency passing the same two
 * conditions. Every failing condition is returned as a reason code.
 */
export async function getCreatorAccess(storyId: string, userId: string, slug: string): Promise<CreatorAccess> {
  const supabase = createServiceRoleClient();
  const { data: profile, error } = await supabase
    .from('profiles')
    .select('creator_enabled')
    .eq('id', userId)
    .maybeSingle();
  if (error !== null) throw new Error(`Failed to read creator capability: ${error.message}`);

  const reasons: CreatorAccessReason[] = [];
  if (profile?.creator_enabled !== true) reasons.push({ code: 'account_flag_off' });

  const member = await getCreatorSettings(storyId, userId);
  if (member === null) {
    reasons.push({ code: 'not_a_member' });
  } else {
    if (!PLAYING_ROLES.includes(member.role)) reasons.push({ code: 'spectator' });
    if (!member.ok) reasons.push({ code: 'malformed_settings' });
    reasons.push(...pluginReasons(member.settings, slug, new Set()));
  }

  return reasons.length === 0 ? { allowed: true } : { allowed: false, reasons };
}
