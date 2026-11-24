import { stripPrivateSections } from './private-content';
import type { PreparedCampaignImport } from './campaign-plan-types';

/** Build a serializable public report; never serialize the plan or private text. */
export function configuredManifest(plan: PreparedCampaignImport) {
  const sinks = plan.configuredSinks;
  if (!sinks || !plan.config) throw new Error('Configured sink plan is unavailable.');
  const grouped = new Map<string, { sourcePath: string; pieces: number; lines: number }>();
  for (const doc of sinks.partition.privateDocuments) {
    const entry = grouped.get(doc.sourcePath) ?? { sourcePath: doc.sourcePath, pieces: 0, lines: 0 };
    entry.pieces++; entry.lines += doc.markdown.length ? doc.markdown.split(/\r\n|\n|\r/u).length - (/\r$|\n$/u.test(doc.markdown) ? 1 : 0) : 0;
    grouped.set(doc.sourcePath, entry);
  }
  const sheetCount = sinks.sheetEntities ? sinks.sheetEntities.length : sinks.characterSheets.length;
  const referenceEntitiesCount = sinks.entities.length;
  const totalEntitiesCount = referenceEntitiesCount + (sinks.sheetEntities ? sinks.sheetEntities.length : 0);
  const sheetLocations = sinks.sheetEntities ? sinks.sheetEntities.filter((e) => e.type === 'location').length : 0;
  const sheetFactions = sinks.sheetEntities ? sinks.sheetEntities.filter((e) => e.type === 'faction').length : 0;
  const sheetCharacters = sinks.sheetEntities ? sinks.sheetEntities.filter((e) => e.type === 'character').length : 0;
  return {
    configuration: plan.config.universe.name,
    counts: {
      chapters: plan.chapters.chapters.length,
      characterSheets: sheetCount,
      entities: totalEntitiesCount,
      referenceEntities: referenceEntitiesCount,
      sheetEntities: sheetCount,
      locations: sinks.entities.filter((e) => e.type === 'location').length + sheetLocations,
      factions: sinks.entities.filter((e) => e.type === 'faction').length + sheetFactions,
      characters: sinks.entities.filter((e) => e.type === 'character').length + sheetCharacters,
      campaignRules: sinks.campaignRuleCount,
      extraRules: sinks.extraRuleCount,
      publicCanonSources: Object.keys(sinks.publicCanonSources).length,
      publicArchiveSources: Object.keys(sinks.archiveSources).length,
      publicAssets: sinks.assets.length,
      privateDocuments: sinks.partition.privateDocuments.length,
      omittedPrivateAssets: sinks.omittedPrivateAssets.length,
    },
    chapters: plan.chapters.chapters.map(({ number, title }) => ({ number, title })),
    sheetEntities: (sinks.sheetEntities ?? []).map((e) => ({
      name: e.name,
      type: e.type,
      sourcePath: e.sourcePath,
      fields: Object.keys(e.data),
    })),
    characterSheets: sinks.characterSheets,
    entitySourceCounts: [...new Set(sinks.entities.map((e) => e.sourcePath))].flatMap((sourcePath) => [...new Set(sinks.entities.filter((e) => e.sourcePath === sourcePath).map((e) => e.type))].map((type) => ({ sourcePath, type, count: sinks.entities.filter((e) => e.sourcePath === sourcePath && e.type === type).length }))),
    entities: sinks.entities.map(({ name, type, sourcePath }) => ({ name, type, sourcePath })),
    rules: sinks.rules.map(({ id, severity }) => ({ id, severity })),
    publicArchivePaths: Object.keys(sinks.archiveSources).sort(),
    assets: sinks.assets, privateDocuments: [...grouped.values()], omittedPrivateAssets: sinks.omittedPrivateAssets,
    approvals: sinks.approvals, skipped: sinks.skipped, diagnostics: plan.diagnostics,
    sourceDigests: plan.sourceDigests, configDigest: plan.configDigest,
  };
}
export function formatConfiguredPreflight(plan: PreparedCampaignImport): string {
  const m = configuredManifest(plan);
  return [`Configuration: ${m.configuration}`, 'Counts:', ...Object.entries(m.counts).map(([key, value]) =>
    key === 'entities'
      ? `  ${key}: ${value} (${m.counts.referenceEntities} reference, ${m.counts.sheetEntities} from sheets)`
      : `  ${key}: ${value}`
  ),
    'Chapters:', ...m.chapters.map((c) => `  ${c.number} | ${c.title}`),
    'Character sheet entities:', ...m.sheetEntities.map((e) => `  ${e.name} | ${e.type} | ${e.sourcePath} | ${e.fields.join(', ')}`),
    'Entity counts by source:', ...m.entitySourceCounts.map((e) => `  ${e.sourcePath} | ${e.type} | ${e.count}`),
    'Entities:', ...m.entities.map((e) => `  ${e.name} | ${e.type} | ${e.sourcePath}`),
    'Rules:', ...m.rules.map((r) => `  ${r.id} | ${r.severity}`),
    'Public archive:', ...m.publicArchivePaths.map((p) => `  ${p}`),
    'Public assets:', ...m.assets.map((a) => `  ${a.sourcePath} | ${a.size} bytes`),
    'Private documents:', ...m.privateDocuments.map((d) => `  ${d.sourcePath} | ${d.pieces} pieces | ${d.lines} lines`),
    'Private images omitted:', ...m.omittedPrivateAssets.map((p) => `  ${p}`),
    'Needs approval:', ...m.approvals.map((a) => `  ${a.name} | ${a.sourcePath} | ${a.reason}`),
    'Skipped:', ...m.skipped.map((s) => `  ${s.name} | ${s.sourcePath} | ${s.reason}`),
    'Diagnostics:', ...m.diagnostics.map((d) => `  ${d}`)].join('\n');
}
/**
 * Dry-run report (campaign-import capability, design D6, spec requirement
 * "Dry run touches no tables").
 *
 * Wires the chapter parser (`chapter-parser.ts`), the entity-sheet parser
 * (`entity-sheet-parser.ts`), and the universe builder (`universe-builder.ts`)
 * together into a read-only summary. Takes already-read file contents rather
 * than touching the filesystem itself (matches `chapter-parser.ts`'s own
 * "read-only, no filesystem access here" convention — callers read files and
 * pass strings) so this module stays synchronous and trivially unit-testable
 * against in-memory fixtures, with the real filesystem read confined to the
 * CLI entry point (`scripts/dry-run-import.ts`) and to task 4.3's real run.
 *
 * No `entities`/`entity_history`/`chapters`/`universes`/`universe_versions`
 * table is touched anywhere in this module — it only calls the three
 * existing parsers/builders and assembles their outputs into a report.
 */

import { parseChapterTranscript, type ChapterParseIssue } from './chapter-parser';
import { parseCharacterSheet, toEntityData, type CharacterSheetParseIssue } from './entity-sheet-parser';
import { buildEntityDataValidator } from '../engine/schema';
import { buildCampaignValidationRules, buildNarutoLarpEntitySchema } from './universe-builder';
import { entityTypeForSource, extractEntityBlocks, normalizeEntityName, mergeEntityBlocks, type ParsedEntityBlock, type EntityMerge, type SkippedBlock } from './entity-block-parser';

function dryRunEntityData(block: { description: string; identity?: Record<string, string> }, type: string): Record<string, unknown> {
  const data: Record<string, unknown> = { description: block.description };
  if (type === 'character' && block.identity !== undefined) {
    data.identity = Object.entries(block.identity).map(([key, value]) => `${key}: ${value}`).join('\n');
    if (block.identity.rank !== undefined) data.rank = block.identity.rank;
    if (block.identity.age !== undefined) data.age = block.identity.age;
  }
  return data;
}

export interface CharacterSheetReportEntry {
  fileName: string;
  parsed: boolean;
  name: string | null;
  issues: CharacterSheetParseIssue[];
  /** Set when the sheet parsed but its mapped data failed schema validation (spec: "reported as unparseable... not a partial or invalid entity"). */
  schemaValidationError: string | null;
}

export interface DryRunReport {
  chapterCount: number;
  chapterNumbers: number[];
  chapterIssues: ChapterParseIssue[];
  characterSheets: CharacterSheetReportEntry[];
  nonCharacterEntities: { name: string; type: string; sourcePath: string }[];
  skippedBlocks: SkippedBlock[];
  privateRemovals: { sourcePath: string; heading: string }[];
  entityMerges: EntityMerge[];
  possibleAggregates: { name: string; sourcePath: string }[];
  rules: { id: string; heading: string; visibility?: 'gm' | 'members'; severity: 'block' | 'warn' | 'log' }[];
  /** True only when every chapter and every character sheet parsed clean, with no issues of any kind. */
  cleanImport: boolean;
}

/**
 * @param transcript Full contents of the campaign's chapter-transcript file (e.g. `OGFile.md`).
 * @param characterSheets Each real character-sheet file's contents, keyed by file name (e.g. `"sammy.md"`).
 */
export function buildDryRunReport(
  transcript: string,
  characterSheets: Record<string, string>,
  entitySources: Record<string, string> = {},
  rulesFiles: Record<string, string> = {},
  canonExceptions?: string,
): DryRunReport {
  const chapterResult = parseChapterTranscript(transcript);

  const entitySchema = buildNarutoLarpEntitySchema();
  const validator = buildEntityDataValidator(entitySchema, 'character');

  const characterReport: CharacterSheetReportEntry[] = Object.entries(characterSheets)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([fileName, markdown]) => {
      const { sheet, issues } = parseCharacterSheet(markdown);

      if (sheet === null) {
        return { fileName, parsed: false, name: null, issues, schemaValidationError: null };
      }

      const data = toEntityData(sheet);
      const validation = validator.safeParse(data);

      return {
        fileName,
        parsed: true,
        name: sheet.name,
        issues,
        schemaValidationError: validation.success ? null : JSON.stringify(validation.error.issues),
      };
    });

  const sheetNames = new Set(characterReport.flatMap((entry) => entry.name === null ? [] : [normalizeEntityName(entry.name)]));
  const nonCharacterEntities: { name: string; type: string; sourcePath: string }[] = [];
  const skippedBlocks: SkippedBlock[] = [];
  const blocks: ParsedEntityBlock[] = [];
  const possibleAggregates: { name: string; sourcePath: string }[] = [];
  const entityMerges: EntityMerge[] = [];
  for (const [sourcePath, markdown] of Object.entries(entitySources).sort(([a], [b]) => a.localeCompare(b))) {
    const parsed = extractEntityBlocks(markdown, sourcePath);
    skippedBlocks.push(...parsed.skipped);
    possibleAggregates.push(...parsed.possibleAggregates);
    blocks.push(...parsed.entities);
    entityMerges.push(...parsed.merges);
  }
  const merged = mergeEntityBlocks(blocks);
  entityMerges.push(...merged.merges);
  for (const block of merged.entities) {
    const sourcePath = block.sourcePath;
    if (sheetNames.has(normalizeEntityName(block.name))) {
      skippedBlocks.push({ name: block.name, sourcePath, reason: 'character-sheet-cross-reference' });
    } else {
      const type = block.type ?? entityTypeForSource(sourcePath);
      const validation = buildEntityDataValidator(entitySchema, type).safeParse(dryRunEntityData(block, type));
      if (!validation.success) skippedBlocks.push({ name: block.name, sourcePath, reason: 'unparseable' });
      else if (!nonCharacterEntities.some((entry) => normalizeEntityName(entry.name) === normalizeEntityName(block.name))) {
        nonCharacterEntities.push({ name: block.name, type, sourcePath });
      }
    }
  }

  const cleanImport =
    chapterResult.issues.length === 0 &&
    characterReport.every((entry) => entry.parsed && entry.issues.length === 0 && entry.schemaValidationError === null);

  return {
    privateRemovals: Object.entries({ ...rulesFiles, ...(canonExceptions === undefined ? {} : { 'canon-exceptions.md': canonExceptions }) }).flatMap(([sourcePath, markdown]) => stripPrivateSections(markdown).removedSections.map((heading) => ({ sourcePath, heading }))),
    entityMerges,
    possibleAggregates,
    chapterCount: chapterResult.chapters.length,
    chapterNumbers: chapterResult.chapters.map((c) => c.number),
    chapterIssues: chapterResult.issues,
    characterSheets: characterReport,
    nonCharacterEntities,
    skippedBlocks,
    rules: buildCampaignValidationRules(rulesFiles, canonExceptions).map((rule) => ({
      id: rule.id,
      severity: rule.severity,
      ...(rule.visibility === undefined ? {} : { visibility: rule.visibility }),
      heading: /^#{1,6}\s+(.+)$/mu.exec(rule.check)?.[1] ?? rule.id,
    })),
    cleanImport,
  };
}

/** Renders a `DryRunReport` as human-readable text for CLI output. */
export function formatDryRunReport(report: DryRunReport): string {
  const lines: string[] = [];

  lines.push(`Chapters parsed: ${report.chapterCount}`);
  if (report.chapterIssues.length === 0) {
    lines.push('Chapter issues: none');
  } else {
    lines.push(`Chapter issues: ${report.chapterIssues.length}`);
    for (const issue of report.chapterIssues) {
      lines.push(`  [ch. ${issue.chapterNumber ?? '?'}] ${issue.kind}: ${issue.detail}`);
    }
  }

  lines.push('');
  lines.push(`Character sheets: ${report.characterSheets.length}`);
  for (const entry of report.characterSheets) {
    if (!entry.parsed) {
      lines.push(`  ${entry.fileName}: FAILED TO PARSE`);
      for (const issue of entry.issues) {
        lines.push(`    ${issue.kind}: ${issue.detail}`);
      }
      continue;
    }

    const status = entry.schemaValidationError === null ? 'ok' : 'SCHEMA VALIDATION FAILED';
    lines.push(`  ${entry.fileName} (${entry.name}): ${status}`);
    for (const issue of entry.issues) {
      lines.push(`    ${issue.kind}: ${issue.detail}`);
    }
    if (entry.schemaValidationError !== null) {
      lines.push(`    ${entry.schemaValidationError}`);
    }
  }

  lines.push('');
  lines.push(`Non-character entities: ${report.nonCharacterEntities.length}`);
  for (const entity of report.nonCharacterEntities) lines.push(`  ${entity.name} (${entity.type}) — ${entity.sourcePath}`);
  lines.push(`Skipped blocks: ${report.skippedBlocks.length}`);
  for (const block of report.skippedBlocks) lines.push(`  ${block.name ?? 'section'} — ${block.sourcePath} — ${block.reason}`);

  lines.push(`Possible aggregate, kept: ${report.possibleAggregates.length}`);
  for (const block of report.possibleAggregates) lines.push(`  ${block.name} | ${block.sourcePath}`);

  lines.push('');
  lines.push(`Private-content sections removed: ${report.privateRemovals.length}`);
  for (const entry of report.privateRemovals) lines.push(`  ${entry.sourcePath}: ${entry.heading}`);
  lines.push(`Entity merges: ${report.entityMerges.length}`);
  for (const entry of report.entityMerges) lines.push(`  ${entry.keptName} <- ${entry.mergedName} | ${entry.sourcePaths.join(', ')}`);
  lines.push(`Campaign rules: ${report.rules.length}`);
  for (const severity of ['block', 'warn', 'log'] as const) lines.push(`  ${severity}: ${report.rules.filter((rule) => rule.severity === severity).length}`);
  for (const visibility of ['members', 'gm'] as const) lines.push(`  ${visibility}: ${report.rules.filter((rule) => (rule.visibility ?? 'members') === visibility).length}`);
  for (const rule of report.rules) lines.push(`  ${rule.id}: ${rule.heading}`);

  lines.push('');
  lines.push(report.cleanImport ? 'Result: clean — no issues found.' : 'Result: issues found — review before writing.');

  return lines.join('\n');
}
