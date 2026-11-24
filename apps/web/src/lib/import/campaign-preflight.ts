import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadCampaignImportConfig, loadExtraPublicRules, matchesCampaignSelector, type CampaignImportConfig } from './campaign-import-config';
import { readCampaignFolder, type CampaignFolderImportContents, type CampaignImageAsset } from './campaign-folder';
import { parseChapterTranscript } from './chapter-parser';
import { applyCampaignRuleSeverityOverrides, buildCampaignValidationRules, configuredUniverseOptions } from './universe-builder';
import { splitCampaignAudience } from './campaign-audience';
import { extractConfiguredEntityBlocks } from './entity-block-parser';
import { extractConfiguredCharacterSheets, type ConfiguredCharacterSheet } from './character-sheet-sections';
import type { PreparedCampaignImport, SourcePartition } from './campaign-plan-types';

const imageTypes = { '.gif': 'image/gif', '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' } as const;
const hash = (input: string | Uint8Array) => createHash('sha256').update(input).digest('hex');
function freezePlan<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !ArrayBuffer.isView(value)) {
    for (const child of Object.values(value)) freezePlan(child);
    Object.freeze(value);
  }
  return value;
}

/** This is the only entrance for selected Markdown into configured public sinks. */
export function composeConfiguredAudience(contents: CampaignFolderImportContents, config: CampaignImportConfig): SourcePartition {
  return splitCampaignAudience(contents.sourceDocuments, config);
}

function loadConfiguredSources(folder: string, config: CampaignImportConfig): { contents: CampaignFolderImportContents; excluded: string[] } {
  const sourceDocuments: Record<string, string> = {};
  const imageAssets: CampaignImageAsset[] = [];
  const excluded: string[] = [];
  const seen = new Set<string>();
  const visit = (directory: string, prefix = '') => {
    for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const sourcePath = prefix ? `${prefix}/${entry.name}` : entry.name;
      const key = sourcePath.toLowerCase();
      if (seen.has(key)) throw new Error('sources: case-colliding paths');
      seen.add(key);
      if (entry.isSymbolicLink()) throw new Error('sources: symbolic links are not supported');
      if (entry.isDirectory()) { visit(join(directory, entry.name), sourcePath); continue; }
      if (!entry.isFile()) continue;
      const extension = entry.name.slice(entry.name.lastIndexOf('.')).toLowerCase();
      if (extension !== '.md' && !(extension in imageTypes)) continue;
      if (config.sources.exclude.some((pattern) => matchesCampaignSelector(sourcePath, pattern))) { excluded.push(sourcePath); continue; }
      if (extension === '.md') sourceDocuments[sourcePath] = readFileSync(join(directory, entry.name), 'utf8');
      else imageAssets.push({ sourcePath, bytes: readFileSync(join(directory, entry.name)), contentType: imageTypes[extension as keyof typeof imageTypes] });
    }
  };
  visit(folder);
  if (sourceDocuments['OGFile.md'] === undefined) throw new Error('sources: missing selected OGFile.md');
  for (const source of config.sources.entitySources) if (sourceDocuments[source.path] === undefined) throw new Error(`sources.entitySources: missing selected source ${source.path}`);
  const characterSheets = Object.fromEntries(Object.entries(sourceDocuments).filter(([path]) => path.startsWith('entities/characters/') && !path.endsWith('/_TEMPLATE.md')).map(([path, value]) => [path.slice('entities/characters/'.length), value]));
  const entitySources = Object.fromEntries(config.sources.entitySources.map(({ path }) => [path, sourceDocuments[path]!]));
  const rulesFiles = Object.fromEntries(Object.entries(sourceDocuments).filter(([path]) => path.startsWith('rules/')).map(([path, value]) => [path.slice('rules/'.length), value]));
  return { contents: { transcript: sourceDocuments['OGFile.md'], characterSheets, entitySources, rulesFiles, ...(sourceDocuments['canon-exceptions.md'] === undefined ? {} : { canonExceptions: sourceDocuments['canon-exceptions.md'] }), sourceDocuments, imageAssets }, excluded };
}

/** Preflight partitions configured sources before building public payloads. */
export function preflightCampaign(folder: string, options: { configPath?: string } = {}): PreparedCampaignImport {
  const loaded = loadCampaignImportConfig(folder, options.configPath);
  const selected = loaded ? loadConfiguredSources(folder, loaded.config) : { contents: readCampaignFolder(folder), excluded: [] };
  const extraRules = loaded ? loadExtraPublicRules(folder, loaded.config) : [];
  const rawSelected = selected.contents;
  const sourceDigests = Object.fromEntries([...Object.entries(rawSelected.sourceDocuments).map(([path, source]) => [path, hash(source)] as const), ...rawSelected.imageAssets.map((asset) => [asset.sourcePath, hash(asset.bytes)] as const), ...extraRules.map((source) => [source.sourcePath, hash(source.markdown)] as const)]);
  const partition = loaded ? composeConfiguredAudience({ ...rawSelected, sourceDocuments: { ...rawSelected.sourceDocuments, ...Object.fromEntries(extraRules.map((source) => [source.sourcePath, source.markdown])) } }, loaded.config) : undefined;
  const publicSources = partition?.publicSources;
  const publicAssets = loaded ? rawSelected.imageAssets.filter((asset) => !loaded.config.sources.private.some((p) => matchesCampaignSelector(asset.sourcePath, p))) : rawSelected.imageAssets;
  const contents: CampaignFolderImportContents = loaded && publicSources ? {
    transcript: publicSources['OGFile.md'] ?? '',
    characterSheets: {},
    entitySources: Object.fromEntries(loaded.config.sources.entitySources.filter(({ path }) => publicSources[path] !== undefined).map(({ path }) => [path, publicSources[path]!])),
    rulesFiles: Object.fromEntries(Object.entries(publicSources).filter(([p]) => p.startsWith('rules/')).map(([p, v]) => [p.slice('rules/'.length), v])),
    ...(publicSources['canon-exceptions.md'] === undefined ? {} : { canonExceptions: publicSources['canon-exceptions.md'] }),
    sourceDocuments: { ...publicSources }, imageAssets: publicAssets,
  } : rawSelected;
  const chapters = parseChapterTranscript(contents.transcript, loaded ? { allowEmptyTranscript: loaded.config.allowEmptyTranscript } : undefined);
  if (loaded && chapters.issues.some((issue) => issue.kind === 'unparseable-boundary')) throw new Error('transcript: malformed or missing chapter boundary');
  const publicExtra = extraRules.filter((source) => publicSources?.[source.sourcePath] !== undefined).map((source) => ({ ...source, markdown: publicSources![source.sourcePath]! }));
  let configuredSinks: PreparedCampaignImport['configuredSinks'];
  if (loaded && partition) {
    let sheetEntities: ConfiguredCharacterSheet[] = [];
    let unmappedSheets: { sourcePath: string; heading: string }[] = [];
    if (loaded.config.sources.characterSheets !== undefined) {
      const sheetResult = extractConfiguredCharacterSheets(partition.publicSources, loaded.config.sources.characterSheets);
      if (sheetResult.issues.length > 0) {
        throw new Error(`character sheets: ${sheetResult.issues.map((i) => `${i.message}: ${i.sourcePaths.join(', ')}`).join('; ')}`);
      }
      sheetEntities = sheetResult.entities;
      unmappedSheets = sheetResult.unmapped;
    }
    const campaignRules = Object.fromEntries(Object.entries(partition.publicSources).filter(([path]) => path.startsWith('rules/')));
    const extra = Object.fromEntries(publicExtra.map((source) => [source.sourcePath, source.markdown]));
    const campaignValidation = buildCampaignValidationRules(campaignRules, contents.canonExceptions);
    const extraValidation = buildCampaignValidationRules(extra);
    const rules = applyCampaignRuleSeverityOverrides([...campaignValidation, ...extraValidation], loaded.config.ruleSeverity);
    const parsed = loaded.config.sources.entitySources.flatMap((source) => partition.publicSources[source.path] === undefined ? [] : [extractConfiguredEntityBlocks(partition.publicSources[source.path]!, source.path, source)]);
    const referenceEntities = parsed.flatMap((result) => result.entities);
    for (const sheet of sheetEntities) {
      const collision = referenceEntities.find((e) => e.name.toLowerCase() === sheet.name.toLowerCase());
      if (collision !== undefined) {
        throw new Error(`character sheets: duplicate entity name between ${sheet.sourcePath} and ${collision.sourcePath}`);
      }
    }
    const publicRuleFiles = { ...campaignRules, ...extra };
    configuredSinks = {
      partition, publicRuleFiles, publicCanonSources: { ...publicRuleFiles, ...(contents.canonExceptions === undefined ? {} : { 'canon-exceptions.md': contents.canonExceptions }) },
      rules, campaignRuleCount: campaignValidation.length, extraRuleCount: extraValidation.length,
      entities: referenceEntities, sheetEntities, unmappedSheets, archiveSources: { ...partition.publicSources },
      assets: publicAssets.map((asset) => ({ sourcePath: asset.sourcePath, size: asset.bytes.byteLength })),
      omittedPrivateAssets: rawSelected.imageAssets.filter((asset) => loaded.config.sources.private.some((pattern) => matchesCampaignSelector(asset.sourcePath, pattern))).map((asset) => asset.sourcePath),
      characterSheets: sheetEntities.map((e) => e.sourcePath),
      approvals: [
        ...parsed.flatMap((result) => result.needsApproval),
        ...unmappedSheets.map((u) => ({ name: u.heading, sourcePath: u.sourcePath, reason: 'unmapped section' })),
      ],
      skipped: parsed.flatMap((result) => result.skipped),
    };
  }
  const paths = [...Object.keys(rawSelected.sourceDocuments), ...rawSelected.imageAssets.map((asset) => asset.sourcePath), ...selected.excluded];
  const unmatched = loaded ? (['exclude', 'private', 'publicArchive'] as const).flatMap((category) => loaded.config.sources[category]
    .filter((pattern) => !paths.some((path) => matchesCampaignSelector(path, pattern)))
    .map((pattern) => `unmatched selector: ${category}: ${pattern}`)) : [];
  return freezePlan({
    mode: loaded ? 'configured' : 'legacy', config: loaded?.config ?? null, universeOptions: loaded ? configuredUniverseOptions(loaded.config) : null, configDigest: loaded ? hash(loaded.bytes) : null,
    sourceDigests, contents, extraRules: loaded ? publicExtra : extraRules, chapters, audienceReady: true,
    ...(configuredSinks ? { configuredSinks } : {}),
    intendedCounts: { chapters: chapters.chapters.length, campaignRuleSources: Object.keys(contents.rulesFiles).length, extraRuleSources: extraRules.length, publicSinks: 'unknown', privateDocuments: 'unknown' },
    diagnostics: [...selected.excluded.map((path) => `excluded: ${path}`), ...unmatched, 'ownership and target eligibility are write-time checks'],
  });
}
