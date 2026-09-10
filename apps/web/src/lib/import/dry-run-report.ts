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
import { buildNarutoLarpEntitySchema } from './universe-builder';
import { extractEntityBlocks, normalizeEntityName, type SkippedBlock } from './entity-block-parser';

const ENTITY_TYPE_BY_SOURCE_DIR: Record<string, string> = {
  'entities/npcs/': 'character',
  'entities/factions.md': 'faction',
  'entities/locations.md': 'location',
};

function entityTypeForSource(sourcePath: string): string {
  const match = Object.entries(ENTITY_TYPE_BY_SOURCE_DIR)
    .filter(([prefix]) => sourcePath.replaceAll('\\', '/').startsWith(prefix))
    .sort(([left], [right]) => right.length - left.length)[0];
  if (match === undefined) throw new Error(`Unsupported entity source path: ${sourcePath}`);
  return match[1];
}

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
  for (const [sourcePath, markdown] of Object.entries(entitySources).sort(([a], [b]) => a.localeCompare(b))) {
    const parsed = extractEntityBlocks(markdown, sourcePath);
    skippedBlocks.push(...parsed.skipped);
    for (const block of parsed.entities) {
      if (sheetNames.has(normalizeEntityName(block.name))) {
        skippedBlocks.push({ name: block.name, sourcePath, reason: 'character-sheet-cross-reference' });
      } else {
        const type = entityTypeForSource(sourcePath);
        const validation = buildEntityDataValidator(entitySchema, type).safeParse(dryRunEntityData(block, type));
        if (!validation.success) skippedBlocks.push({ name: block.name, sourcePath, reason: 'unparseable' });
        else nonCharacterEntities.push({ name: block.name, type, sourcePath });
      }
    }
  }

  const cleanImport =
    chapterResult.issues.length === 0 &&
    characterReport.every((entry) => entry.parsed && entry.issues.length === 0 && entry.schemaValidationError === null);

  return {
    chapterCount: chapterResult.chapters.length,
    chapterNumbers: chapterResult.chapters.map((c) => c.number),
    chapterIssues: chapterResult.issues,
    characterSheets: characterReport,
    nonCharacterEntities,
    skippedBlocks,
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
  for (const block of report.skippedBlocks) lines.push(`  ${block.name ?? 'section'} — ${block.reason}`);

  lines.push('');
  lines.push(report.cleanImport ? 'Result: clean — no issues found.' : 'Result: issues found — review before writing.');

  return lines.join('\n');
}
