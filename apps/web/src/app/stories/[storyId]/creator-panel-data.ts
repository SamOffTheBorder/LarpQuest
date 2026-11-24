import 'server-only';

import { readPollForCreator } from '@/lib/creator/polls';
import { CREATOR_PLUGINS, STREAM_OVERLAY_PLUGIN, VIEWER_LINKS_PLUGIN, VIEWER_POLLS_PLUGIN } from '@/lib/creator/registry';
import { getCreatorAccess, getCreatorSettings, type CreatorSettings } from '@/lib/creator/settings';
import { fallbackName, getUsernames } from '@/lib/engine/profiles';
import { createClient } from '@/lib/supabase/server';

import { dependencyNames, fieldLabel, pluginInfo } from './creator-plugin-info';
import { reasonMessages } from './creator-messages';
import { canApprove } from './creator-visibility';
import { pollView, type PollView, type PollViewPoll } from './creator-poll-view';

/** Everything the panel shows, as plain serialisable data. No token is ever in here. */

export interface FieldRow {
  key: string;
  label: string;
  kind: 'boolean' | 'number';
  value: boolean | number;
}

export interface PluginRow {
  slug: string;
  name: string;
  description: string;
  dependencies: string[];
  fields: FieldRow[];
  enabled: boolean;
  approved: boolean;
  usable: boolean;
  /** Why it is not usable, from getCreatorAccess. Empty when usable. */
  reasons: string[];
}

export interface MemberApprovalRow {
  userId: string;
  isSelf: boolean;
  name: string;
  role: string;
  plugins: { slug: string; name: string; requested: boolean; approved: boolean }[];
}

export interface PollPanel {
  turnId: string;
  turnStatus: string;
  characterId: string;
  characterName: string;
  poll: PollViewPoll | null;
  loadFailed: boolean;
  view: PollView;
  defaultDurationSeconds: number;
}

export interface CreatorPanelData {
  storyId: string;
  role: string;
  plugins: PluginRow[];
  /** The slugs that gate each link control and the poll controls, for the client to key on. */
  linksUsable: { viewer: boolean; overlay: boolean };
  linkReasons: { viewer: string[]; overlay: string[] };
  members: MemberApprovalRow[] | null;
  polls: PollPanel | null;
  pollsReasons: string[];
  characters: { id: string; name: string }[];
}

function fieldRows(slug: string, defaults: Record<string, unknown>, settings: CreatorSettings): FieldRow[] {
  const stored = settings.plugins[slug] ?? { enabled: false };
  return Object.entries(defaults).map(([key, fallback]) => {
    const value = stored[key] ?? fallback;
    return typeof fallback === 'boolean'
      ? { key, label: fieldLabel(key), kind: 'boolean' as const, value: value === true }
      : { key, label: fieldLabel(key), kind: 'number' as const, value: Number(value) };
  });
}

async function findCurrentPoll(storyId: string, userId: string, turnId: string, entityId: string): Promise<string | null> {
  // No service lists a creator's polls, so this reads the creator's own row under RLS.
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('creator_polls')
    .select('id')
    .eq('story_id', storyId)
    .eq('creator_id', userId)
    .eq('turn_id', turnId)
    .eq('entity_id', entityId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("Poll read failed");
  return data?.id ?? null;
}

export async function loadCreatorPanelData(args: {
  storyId: string;
  userId: string;
  role: string;
  members: { userId: string; role: string }[];
  liveTurn: { id: string; status: string } | null;
  myCharacters: { id: string; name: string }[];
  selectedCharacterId?: string | undefined;
}): Promise<CreatorPanelData> {
  const { storyId, userId, role } = args;
  const own = await getCreatorSettings(storyId, userId);
  const settings: CreatorSettings = own?.settings ?? { plugins: {}, approved: {} };

  const accessList = await Promise.all(CREATOR_PLUGINS.map((plugin) => getCreatorAccess(storyId, userId, plugin.slug)));
  const accessBySlug = new Map(CREATOR_PLUGINS.map((plugin, index) => [plugin.slug, accessList[index]]));

  const plugins: PluginRow[] = CREATOR_PLUGINS.map((plugin) => {
    const access = accessBySlug.get(plugin.slug);
    const usable = access?.allowed === true;
    const info = pluginInfo(plugin.slug);
    return {
      slug: plugin.slug,
      name: info.name,
      description: info.description,
      dependencies: dependencyNames(plugin.slug),
      fields: fieldRows(plugin.slug, plugin.defaults, settings),
      enabled: settings.plugins[plugin.slug]?.enabled === true,
      approved: settings.approved[plugin.slug] === true,
      usable,
      reasons: access !== undefined && !access.allowed ? reasonMessages(access.reasons) : [],
    };
  });

  const reasonsFor = (slug: string): string[] => plugins.find((row) => row.slug === slug)?.reasons ?? [];
  const usableFor = (slug: string): boolean => plugins.find((row) => row.slug === slug)?.usable === true;

  let members: MemberApprovalRow[] | null = null;
  if (canApprove(role)) {
    const others = args.members.filter((member) => member.role !== 'spectator');
    const names = await getUsernames(others.map((member) => member.userId));
    const loaded = await Promise.all(others.map((member) => getCreatorSettings(storyId, member.userId)));
    members = others.map((member, index) => {
      const theirs = loaded[index]?.settings ?? { plugins: {}, approved: {} };
      return {
        userId: member.userId,
        isSelf: member.userId === userId,
        name: names.get(member.userId) ?? fallbackName(member.userId),
        role: member.role,
        plugins: CREATOR_PLUGINS.map((plugin) => ({
          slug: plugin.slug,
          name: pluginInfo(plugin.slug).name,
          requested: theirs.plugins[plugin.slug]?.enabled === true,
          approved: theirs.approved[plugin.slug] === true,
        })),
      };
    });
  }

  let polls: PollPanel | null = null;
  const character = args.myCharacters.find((item) => item.id === args.selectedCharacterId) ?? args.myCharacters[0];
  if (usableFor(VIEWER_POLLS_PLUGIN) && args.liveTurn !== null && character !== undefined) {
    let poll: PollViewPoll | null = null;
    let loadFailed = false;
    try {
      const pollId = await findCurrentPoll(storyId, userId, args.liveTurn.id, character.id);
      if (pollId !== null) {
        const read = await readPollForCreator(storyId, userId, pollId);
        if (read.outcome !== 'ok' || read.poll === null) {
          loadFailed = true;
        } else {
          const source = read.poll;
          poll = {
            id: source.id, status: source.status, title: source.title,
            options: source.options.map(({ id, text }) => ({ id, text })),
            tallies: source.tallies.map(({ optionId, count }) => ({ optionId, count })),
            winning_option: source.winning_option, submission_id: source.submission_id,
          };
        }
      }
    } catch {
      loadFailed = true;
    }
    const pollRow = plugins.find((row) => row.slug === VIEWER_POLLS_PLUGIN);
    const duration = pollRow?.fields.find((field) => field.kind === 'number')?.value;
    polls = {
      turnId: args.liveTurn.id,
      turnStatus: args.liveTurn.status,
      characterId: character.id,
      characterName: character.name,
      poll,
      loadFailed,
      view: pollView(poll, args.liveTurn.status),
      defaultDurationSeconds: typeof duration === 'number' ? duration : 60,
    };
  }

  return {
    storyId,
    role,
    plugins,
    linksUsable: { viewer: usableFor(VIEWER_LINKS_PLUGIN), overlay: usableFor(STREAM_OVERLAY_PLUGIN) },
    linkReasons: { viewer: reasonsFor(VIEWER_LINKS_PLUGIN), overlay: reasonsFor(STREAM_OVERLAY_PLUGIN) },
    members,
    polls,
    pollsReasons: reasonsFor(VIEWER_POLLS_PLUGIN),
    characters: args.myCharacters,
  };
}
