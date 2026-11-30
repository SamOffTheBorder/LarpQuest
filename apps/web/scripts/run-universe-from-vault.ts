/** Usage: run-universe-from-vault.ts <owner-user-id> <vault-folder> --name "<name>"
 * --schema-from-universe <uuid> (required unless --dry-run) [--dry-run] [--allow-remote] [--model-preset local|hosted]
 * [--exclude <folder>]... [--include <default-excluded-folder>]... [--exclude-term <text, 3+ chars>]...
 * [--exclude-term-exact <text, 3+ chars>]...
 *
 * --exclude-term drops every block (heading section, list item, table row, paragraph, front matter key)
 * that mentions the literal term, case-insensitive at word boundaries (plurals are passed as extra terms);
 * --exclude-term-exact is the same but case-sensitive and `-` does not join words. The dry run prints counts only.
 *
 * Creates a universe + version only (no story, entities or chapters). --dry-run
 * prints paths and character counts, never note text, and needs no env or database.
 */
import { describeCompressionFailures, formatVaultDryRun, isSafeImportError, parseVaultUniverseArgs, scanVault } from '../src/lib/import/vault-universe';

let phase = 'arguments';

async function main(): Promise<void> {
  const args = parseVaultUniverseArgs(process.argv.slice(2));
  for (const value of args.unmatchedIncludes) console.error(`WARNING: --include value matches no default exclude: ${value}`);
  phase = 'scan';
  const scan = scanVault(args.folder, { excludes: args.excludes, excludeTerms: args.excludeTerms, excludeTermsExact: args.excludeTermsExact });
  if (args.dryRun) {
    console.log(formatVaultDryRun(scan, args.name));
    return;
  }
  phase = 'locality';
  const { clientEnv } = await import('../src/lib/env');
  const { assertSupabaseLocality } = await import('../src/lib/import/campaign-cli');
  assertSupabaseLocality(clientEnv.NEXT_PUBLIC_SUPABASE_URL, args.allowRemote);
  phase = 'universe creation';
  const { importVaultUniverse } = await import('../src/lib/import/vault-universe-import');
  const result = await importVaultUniverse(scan, {
    ownerId: args.ownerId,
    name: args.name,
    ...(args.schemaFromUniverse !== undefined ? { schemaFromUniverse: args.schemaFromUniverse } : {}),
    ...(args.modelPreset !== undefined ? { modelPreset: args.modelPreset } : {}),
  });
  console.log(`Universe ${result.universeId} v${result.version} created (no story, entities or chapters).`);
  const warnings = describeCompressionFailures(result.compression);
  if (warnings.length > 0) {
    for (const line of warnings) console.error(`WARNING: ${line}`);
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  // Error details may include credentials or note text; only known-safe errors print their message.
  const message = error instanceof Error ? error.message : '';
  const safe = phase === 'arguments' || phase === 'locality' || isSafeImportError(error) ? message || 'failed' : 'failed';
  console.error(`Universe import failed during ${phase}: ${safe}`);
  process.exitCode = 1;
});
