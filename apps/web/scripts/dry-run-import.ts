/** Offline campaign preflight. See run-import.ts for write-mode flags. */
import { join, resolve } from 'node:path';
import { writeFileSync } from 'node:fs';
import { buildDryRunReport, configuredManifest, formatConfiguredPreflight, formatDryRunReport } from '../src/lib/import/dry-run-report';
import { parseCampaignCli } from '../src/lib/import/campaign-cli';
import { preflightCampaign } from '../src/lib/import/campaign-preflight';

function main(): void {
  const args = parseCampaignCli(process.argv.slice(2), 'dry');
  const folder = resolve(args.campaignFolder ?? join(__dirname, '..', '..', '..', 'NarutoLarp'));
  const plan = preflightCampaign(folder, args.configPath ? { configPath: args.configPath } : {});
  if (plan.mode === 'configured') {
    if (args.manifestJson) writeFileSync(resolve(args.manifestJson), JSON.stringify(configuredManifest(plan), null, 2) + '\n');
    console.log(formatConfiguredPreflight(plan));
    process.exitCode = 0;
    return;
  }
  if (args.manifestJson) throw new Error('--manifest-json requires a configured campaign.');
  const contents = plan.contents;
  const report = buildDryRunReport(contents.transcript, contents.characterSheets, contents.entitySources, contents.rulesFiles, contents.canonExceptions);
  console.log(formatDryRunReport(report));
  process.exitCode = report.cleanImport ? 0 : 1;
}
try { main(); } catch (error) { console.error(error instanceof Error ? error.message : 'Preflight failed.'); process.exitCode = 1; }
