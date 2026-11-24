import { isIP } from 'node:net';
import { subscriptionChoiceSchema, type SubscriptionChoice } from '@/lib/ai/roles';
import type { PreparedCampaignImport } from './campaign-plan-types';
import type { CreateStoryInput } from '@/lib/engine/stories';
import type { ImportResult } from './campaign-importer';
import type { ConfiguredImportResult } from './campaign-importer-configured';

export interface CampaignCliOptions {
  ownerId?: string;
  campaignFolder?: string;
  storyId?: string;
  configPath?: string;
  manifestJson?: string;
  allowRemote: boolean;
  modelPreset?: 'local' | 'hosted' | 'claude';
  subscriptionChoice?: SubscriptionChoice;
}

/** Parse without side effects; callers must run preflight and target checks before writes. */
export function parseCampaignCli(args: readonly string[], mode: 'dry' | 'write'): CampaignCliOptions {
  const flags = new Map<string, string | boolean>();
  const positional: string[] = [];
  const values = new Set(mode === 'write' ? ['--config', '--model-preset', '--claude-model', '--claude-effort'] : ['--config', '--manifest-json']);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (!arg.startsWith('-')) { positional.push(arg); continue; }
    if (flags.has(arg)) throw new Error(`Duplicate flag: ${arg}`);
    if (arg === '--allow-remote' && mode === 'write') { flags.set(arg, true); continue; }
    if (!values.has(arg)) throw new Error(`Unknown flag: ${arg}`);
    const value = args[++i];
    if (!value || value.startsWith('-')) throw new Error(`Missing value for ${arg}`);
    flags.set(arg, value);
  }
  if (positional.length > (mode === 'write' ? 3 : 1) || (mode === 'write' && !positional[0])) throw new Error('Invalid positional arguments.');
  const preset = flags.get('--model-preset');
  if (preset !== undefined && preset !== 'local' && preset !== 'hosted' && preset !== 'claude') throw new Error('Invalid model preset.');
  const model = flags.get('--claude-model');
  const effort = flags.get('--claude-effort');
  if ((model !== undefined || effort !== undefined) && preset !== 'claude') throw new Error('Claude options require --model-preset claude.');
  if (mode === 'write' && positional[2] && (preset !== undefined || model !== undefined || effort !== undefined)) throw new Error('A supplied story already has models; model flags are not allowed.');
  const choice = preset === 'claude' ? subscriptionChoiceSchema.parse({ ...(model === undefined ? {} : { model }), ...(effort === undefined ? {} : { effort }) }) : undefined;
  return {
    ...(mode === 'write' ? { ownerId: positional[0]!, ...(positional[1] ? { campaignFolder: positional[1] } : {}), ...(positional[2] ? { storyId: positional[2] } : {}) } : positional[0] ? { campaignFolder: positional[0] } : {}),
    ...(flags.has('--config') ? { configPath: flags.get('--config') as string } : {}),
    ...(flags.has('--manifest-json') ? { manifestJson: flags.get('--manifest-json') as string } : {}),
    allowRemote: flags.has('--allow-remote'),
    ...(preset ? { modelPreset: preset as 'local' | 'hosted' | 'claude' } : {}),
    ...(choice ? { subscriptionChoice: choice } : {}),
  };
}

/** Reject invalid or credential-bearing URLs even when remote access is allowed. */
export function assertSupabaseLocality(rawUrl: string, allowRemote: boolean): void {
  let url: URL;
  try { url = new URL(rawUrl); } catch { throw new Error('Invalid Supabase URL.'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('Invalid Supabase URL.');
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const loopback = host === 'localhost' || host === '::1' || (isIP(host) === 4 && host.split('.')[0] === '127');
  if (!loopback && !allowRemote) throw new Error('Supabase host is not loopback; use --allow-remote to permit remote writes.');
}

/** A configured plan can be written only when preflight produced its sink plan. */
export function assertCampaignWriteReady(plan: PreparedCampaignImport): void {
  if (plan.mode === 'configured' && plan.configuredSinks === undefined) throw new Error('configured_audience_not_ready');
}

/** Which importer a plan may reach: a configured plan never reaches the legacy importer, and vice versa. */
export function selectCampaignImporter(plan: PreparedCampaignImport): 'configured' | 'legacy' {
  return plan.mode === 'configured' ? 'configured' : 'legacy';
}

export function campaignStoryInput(args: CampaignCliOptions, plan: PreparedCampaignImport): CreateStoryInput {
  const defaults = plan.config?.storyDefaults;
  return {
    title: defaults?.title ?? 'NarutoLarp', contentRating: 'mature', universeId: null,
    chapterFormat: defaults?.chapterFormat ?? 'campaign',
    useLocalModelPreset: args.modelPreset === undefined || args.modelPreset === 'local',
    ...(args.subscriptionChoice ? { subscriptionChoice: args.subscriptionChoice } : {}),
  };
}

export function formatCampaignWriteCounts(result: ImportResult, createdStory: boolean): string {
  return `Rows written: stories=${createdStory ? 1 : 0}; story_members=${createdStory ? 1 : 0}; universes=1; universe_versions=1; universe_version_private=unknown; entities=${result.entitiesCreated}; entity_history=${result.entitiesCreated + result.diffsApplied}; chapters=${result.chaptersCreated}; story_import_sources=${result.sourceDocumentsSynced}; story_import_assets=${result.imageAssetsSynced}; storage_objects=${result.imageAssetsSynced}; usage_log=unknown`;
}


/** Counts for a configured import. Anything that cannot be confirmed from the return value prints as unknown. */
export function formatConfiguredCampaignWriteCounts(result: ConfiguredImportResult, createdStory: boolean): string {
  const c = result.counts;
  const entities = c.referenceEntities + c.sheetEntities;
  return `Rows written: stories=${createdStory ? 1 : 0}; story_members=${createdStory ? 1 : 0}; universes=1; universe_versions=1; private_documents=${c.privateDocuments}; private_pieces=${c.privatePieces}; reference_entities=${c.referenceEntities}; sheet_entities=${c.sheetEntities}; entities=${entities}; entity_history=${c.historyRows}; chapters=${c.chapters}; replay_diffs=${c.replayDiffs}; story_import_sources=${c.archiveDocuments}; story_import_assets=${c.images}; storage_objects=${c.images}; usage_log=unknown. Imported chapters carry no extracted state.`;
}
