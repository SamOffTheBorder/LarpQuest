/** Usage: run-import.ts <owner-user-id> [campaign-folder] [existing-story-id]
 * [--config <path>] [--allow-remote] [--model-preset local|hosted|claude]
 * [--claude-model <name>] [--claude-effort <level>].
 */
import { join, resolve } from 'node:path';
import { clientEnv } from '../src/lib/env';
import { createStory } from '../src/lib/engine/stories';
import { setCombatPause, setResourceRegen } from '../src/lib/engine/mode-switching';
import { importCampaign } from '../src/lib/import/campaign-importer';
import { importConfiguredCampaign } from '../src/lib/import/campaign-importer-configured';
import { assertCampaignWriteReady, assertSupabaseLocality, campaignStoryInput, formatCampaignWriteCounts, formatConfiguredCampaignWriteCounts, parseCampaignCli, selectCampaignImporter } from '../src/lib/import/campaign-cli';
import { preflightCampaign } from '../src/lib/import/campaign-preflight';

let phase = 'arguments';
let knownStoryId: string | undefined;
let knownUniverseId: string | undefined;
let knownUniverseVersion: number | undefined;

async function main(): Promise<void> {
  const args = parseCampaignCli(process.argv.slice(2), 'write');
  phase = 'locality';
  assertSupabaseLocality(clientEnv.NEXT_PUBLIC_SUPABASE_URL, args.allowRemote);
  phase = 'preflight';
  const folder = resolve(args.campaignFolder ?? join(__dirname, '..', '..', '..', 'NarutoLarp'));
  const plan = preflightCampaign(folder, args.configPath ? { configPath: args.configPath } : {});
  assertCampaignWriteReady(plan);
  let storyId = args.storyId;
  knownStoryId = storyId;
  if (storyId === undefined) {
    phase = 'story creation';
    const story = await createStory(args.ownerId!, campaignStoryInput(args, plan));
    storyId = story.id;
    knownStoryId = storyId;
    if (plan.config) {
      phase = 'story defaults';
      await setCombatPause(storyId, args.ownerId!, plan.config.storyDefaults.combatPause);
      await setResourceRegen(storyId, args.ownerId!, plan.config.storyDefaults.resourceRegen);
    }
    console.log(`Created story ${story.id} ("${story.title}") owned by ${args.ownerId}.`);
  } else console.log(`Importing into existing story ${storyId}.`);
  const onProgress = (progress: { phase: string; universeId?: string; universeVersion?: number }): void => {
    phase = progress.phase;
    knownUniverseId = progress.universeId;
    knownUniverseVersion = progress.universeVersion;
  };
  if (selectCampaignImporter(plan) === 'configured') {
    const result = await importConfiguredCampaign(args.ownerId!, storyId, plan, onProgress);
    console.log(`Universe ${result.universeId} v${result.universeVersion}`);
    console.log(`Entities: ${Object.keys(result.entityIds).length}`);
    for (const [name, id] of Object.entries(result.entityIds)) console.log(`  ${name} -> ${id}`);
    console.log(formatConfiguredCampaignWriteCounts(result, !args.storyId));
  } else {
    const result = await importCampaign(args.ownerId!, storyId, plan.contents, onProgress);
    console.log(`Universe ${result.universeId} v${result.universeVersion}`);
    console.log(`Entities: ${Object.keys(result.entityIds).length}`);
    for (const [name, id] of Object.entries(result.entityIds)) console.log(`  ${name} -> ${id}`);
    console.log(`Chapters created: ${result.chaptersCreated}`);
    console.log(`Diffs applied: ${result.diffsApplied}`);
    console.log(`Source documents preserved: ${result.sourceDocumentsSynced}`);
    console.log(`Image assets uploaded: ${result.imageAssetsSynced}`);
    console.log(formatCampaignWriteCounts(result, !args.storyId));
    console.log(`Conflicts: ${result.conflicts.length}`);
    for (const conflict of result.conflicts) console.log(`  [ch. ${conflict.chapterNumber}] ${conflict.characterName}.${conflict.field}: expected ${JSON.stringify(conflict.expected)}, actual ${JSON.stringify(conflict.actual)}`);
  }
  console.log(`\nStory id: ${storyId}`);
}
main().catch((error: unknown) => {
  // Error details may include credentials, source text, or model prompts.
  const message = error instanceof Error ? error.message : '';
  const safeMessage = phase === 'target eligibility' || phase === 'entity validation' || phase === 'target eligibility before pin' || phase === 'locality'
    || (phase === 'preflight' && /^(config:|sources[.:]|ruleSeverity:|transcript:|configured_audience_not_ready)/.test(message))
    ? (message || 'failed') : 'failed';
  console.error(`Import failed during ${phase}: ${safeMessage}`);
  console.error(`Story id: ${knownStoryId ?? 'unknown'}; universe id: ${knownUniverseId ?? 'unknown'}; universe version: ${knownUniverseVersion ?? 'unknown'}; partial write counts: unknown`);
  process.exitCode = 1;
});
