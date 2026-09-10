/**
 * CLI entry point for the campaign-import dry-run report (design D6, spec
 * requirement "Dry run touches no tables"; tasks.md 4.2 — "a CLI script is
 * the lighter option for a one-time, owner-run operation").
 *
 * Run with: `npx tsx --require ./scripts/server-only-shim.cjs scripts/dry-run-import.ts <campaign-folder>`
 * (from `apps/web`; `<campaign-folder>` defaults to `../../NarutoLarp`).
 *
 * Reads the campaign folder from disk and prints a formatted report —
 * `dry-run-report.ts` itself never touches the filesystem or any table, so
 * all I/O (and all risk of it) is confined to this thin script.
 */

import { join, resolve } from 'node:path';
import { buildDryRunReport, formatDryRunReport } from '../src/lib/import/dry-run-report';
import { readCampaignFolder } from '../src/lib/import/campaign-folder';

function main(): void {
  const campaignFolder = resolve(process.argv[2] ?? join(__dirname, '..', '..', '..', 'NarutoLarp'));

  const contents = readCampaignFolder(campaignFolder);
  const report = buildDryRunReport(contents.transcript, contents.characterSheets, contents.entitySources);
  console.log(formatDryRunReport(report));

  process.exitCode = report.cleanImport ? 0 : 1;
}

main();
