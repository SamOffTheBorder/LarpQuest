/**
 * Chapter-transcript parser (campaign-import capability, design D4).
 *
 * Deterministic, no AI calls — see design D4 for why. Parses a
 * UNIVERSAL_STORY_GM_PROMPT.md-shaped transcript (confirmed against the real
 * NarutoLarp/OGFile.md, 46 chapters) into ordered chapter records.
 *
 * Confirmed section-naming variance across all 46 real chapters (not
 * assumed): "Player Choices" appears as "Player Choices Feeding This
 * Chapter", "Player Choices" alone, or bare bold text with no H2 at all
 * (chapter 46's "**Player choices, this round:**"); "Options" appears as
 * "Options — End of Chapter N" or bare "Options"; STATUS table column sets
 * vary across at least 8 distinct header shapes (Character/PC naming,
 * column order, and column count all differ). This parser is deliberately
 * column-name-driven rather than fixed-position or exact-header-text
 * matching, and reports what it could not confidently parse rather than
 * guessing or failing the whole chapter — see `ChapterParseIssue`.
 */

export interface StatusRow {
  /** The character/PC name exactly as written in the table's first cell. */
  character: string;
  /** Raw cell text per recognized column, keyed by a normalized column name. */
  fields: Record<string, string>;
}

export interface ParsedChapter {
  number: number;
  title: string;
  /** Full raw chapter body, header line excluded — becomes `chapters.prose`. */
  body: string;
  /** True if a `⏸` combat-pause marker appears anywhere in the body — informational only, never an error (design, Risks). */
  hasCombatPause: boolean;
  /** True if this chapter contains a `~~struck-through~~` span or the "provisional draft" phrase (design D5). */
  hasRetconOrProvisionalMarker: boolean;
  statusRows: StatusRow[];
  /** Set when the STATUS section exists but no table row could be parsed from it. */
  statusParseFailed: boolean;
}

export interface ChapterParseIssue {
  chapterNumber: number | null;
  kind:
    | 'unparseable-boundary'
    | 'missing-status'
    | 'unparseable-status'
    | 'retcon-or-provisional-marker'
    | 'ragged-status-row';
  detail: string;
}

export interface ChapterParseResult {
  chapters: ParsedChapter[];
  issues: ChapterParseIssue[];
}

const CHAPTER_HEADER_RE = /^# Chapter (\d+) — (.+)$/gm;

/**
 * Recognized H2 headers that mark a STATUS section, across every naming
 * variant confirmed in OGFile.md — including a per-character heading like
 * "## STATUS — Sammy, End of the Skip" (chapters 27-30's Skip arc), whose
 * captured name is used when that section's table has no `character`
 * column of its own (a vertical key-value shape, see
 * `parseVerticalStatusTable`).
 */
const STATUS_HEADER_RE = /^## STATUS\b(?:\s*—\s*([^,\n]+))?.*$/gm;

/**
 * Column-name synonyms, normalized to a canonical key. First match wins per
 * column.
 *
 * **`'cell'` is deliberately NOT a `location` synonym**, despite reading
 * like one — real finding, confirmed against every vertical Skip-arc table
 * (chapters 27-31): a `Cell` row always names the character's team/squad
 * roster ("Team 11 — Hoshiko Amagai, Rin Kaji, Gino Uzumaki (intact)"),
 * never a physical place. Chapter 31's Gino table has both a `Location` row
 * and a `Cell` row; mapping both to the same `location` key let whichever
 * came later in the table silently overwrite the real location — this was
 * caught only by running the real write path end-to-end against the
 * actual database (task 6.1), where it surfaced as a spurious stale-diff
 * conflict rather than the parser bug it actually was. `Cell`'s content
 * (team roster) isn't one of this change's tracked structural fields (task
 * 3.1's scope decision), so it's simply left unmapped rather than given a
 * new field it has no consumer for.
 */
const COLUMN_SYNONYMS: Record<string, string[]> = {
  character: ['character', 'pc'],
  chakra: ['chakra'],
  condition: ['condition', 'result', 'match result'],
  location: ['location', 'position', 'where they stand', 'assignment'],
  change: ['notable change', 'notable', 'this chapter', 'gained this chapter', 'capability changes from the month'],
};

function normalizeColumnKey(header: string): string | null {
  const trimmed = header.trim().toLowerCase();

  for (const [canonical, synonyms] of Object.entries(COLUMN_SYNONYMS)) {
    if (synonyms.includes(trimmed)) {
      return canonical;
    }
  }

  return null;
}

/**
 * Splits a transcript into per-chapter raw text blocks, each starting right
 * after its `# Chapter N — Title` header line and running up to (not
 * including) the next chapter header or end of file.
 */
function splitIntoChapterBlocks(transcript: string, boundaries = transcript): { number: number; title: string; body: string }[] {
  const headers: { number: number; title: string; index: number; headerLength: number }[] = [];
  let match: RegExpExecArray | null;

  CHAPTER_HEADER_RE.lastIndex = 0;
  while ((match = CHAPTER_HEADER_RE.exec(boundaries)) !== null) {
    headers.push({
      number: Number.parseInt(match[1]!, 10),
      title: match[2]!.trim(),
      index: match.index,
      headerLength: match[0].length,
    });
  }

  return headers.map((header, i) => {
    const bodyStart = header.index + header.headerLength;
    const bodyEnd = i + 1 < headers.length ? headers[i + 1]!.index : transcript.length;

    return { number: header.number, title: header.title, body: transcript.slice(bodyStart, bodyEnd).trim() };
  });
}

/** Finds the markdown table (header + separator + data rows) starting at or after `fromIndex` in `lines`. */
function findTableLines(lines: string[], fromIndex: number): { headerLine: string; dataLines: string[] } | null {
  let tableStart = -1;
  for (let i = fromIndex; i < lines.length; i++) {
    const line = lines[i]!.trim();
    if (line.length === 0) {
      continue;
    }
    if (line.startsWith('|')) {
      tableStart = i;
    }
    break;
  }

  if (tableStart === -1) {
    return null;
  }

  const headerLine = lines[tableStart]!.trim();
  const separatorLine = lines[tableStart + 1]?.trim() ?? '';

  if (!separatorLine.startsWith('|') || !/^\|[\s-:|]+\|$/.test(separatorLine)) {
    return null;
  }

  const dataLines: string[] = [];
  for (let i = tableStart + 2; i < lines.length; i++) {
    const line = lines[i]!.trim();
    if (!line.startsWith('|')) {
      break; // Table ends at the first non-table line.
    }
    dataLines.push(line);
  }

  return { headerLine, dataLines };
}

interface HorizontalParseResult {
  rows: StatusRow[];
  /**
   * Character names whose data row had fewer cells than the header row —
   * confirmed live in chapter 46, where Tamarii's row omits one column
   * entirely, silently shifting every cell after the gap one column to the
   * left (his "Position" text lands under "This chapter" instead). Rather
   * than guess which column was dropped, a ragged row's fields are still
   * recorded positionally (better than nothing) but the character is
   * listed here so the dry-run report can flag it for manual review.
   */
  raggedCharacters: string[];
}

/**
 * The standard shape: one row per character, a `character`/`PC` column
 * naming who the row is about. Used by every chapter's ordinary
 * multi-character STATUS table.
 */
function parseHorizontalStatusTable(headerLine: string, dataLines: string[]): HorizontalParseResult | null {
  const headerCells = splitTableRow(headerLine);
  const columnKeys = headerCells.map(normalizeColumnKey);
  const characterColumnIndex = columnKeys.findIndex((key) => key === 'character');

  if (characterColumnIndex === -1) {
    return null;
  }

  const rows: StatusRow[] = [];
  const raggedCharacters: string[] = [];

  for (const line of dataLines) {
    const cells = splitTableRow(line);
    const characterName = stripMarkdownEmphasis(cells[characterColumnIndex] ?? '').trim();

    if (characterName.length === 0) {
      continue;
    }

    if (cells.length < headerCells.length) {
      raggedCharacters.push(characterName);
    }

    const fields: Record<string, string> = {};
    for (let col = 0; col < columnKeys.length; col++) {
      const key = columnKeys[col];
      const cell = cells[col];
      if (key !== null && key !== undefined && key !== 'character' && cell !== undefined) {
        fields[key] = cell.trim();
      }
    }

    rows.push({ character: characterName, fields });
  }

  return { rows, raggedCharacters };
}

/**
 * The Skip-arc shape (chapters 27-30): a two-column key-value table with no
 * character column at all — every row is `| **Field label** | value |` for
 * one character named in the section's own H2 header
 * ("## STATUS — Sammy, End of the Skip"). `headerName` is that captured
 * name; without one, this shape cannot be parsed.
 */
function parseVerticalStatusTable(headerLine: string, dataLines: string[], headerName: string | undefined): StatusRow[] | null {
  if (headerName === undefined || headerName.trim().length === 0) {
    return null;
  }

  const headerCells = splitTableRow(headerLine);
  // The Skip arc's table header row is `| | |` — two empty cells, no
  // column names — distinguishing it from a horizontal table that simply
  // lacks a recognized character column (which parseHorizontalStatusTable
  // already handles, and which this function should not also claim).
  if (headerCells.some((cell) => cell.length > 0)) {
    return null;
  }

  const fields: Record<string, string> = {};

  for (const line of dataLines) {
    const cells = splitTableRow(line);
    if (cells.length < 2) {
      continue;
    }

    const label = stripMarkdownEmphasis(cells[0] ?? '').trim();
    const key = normalizeColumnKey(label);
    if (key !== null) {
      fields[key] = stripMarkdownEmphasis(cells[1] ?? '').trim();
    }
  }

  if (Object.keys(fields).length === 0) {
    return null;
  }

  return [{ character: headerName.trim(), fields }];
}

/**
 * Parses a chapter body's STATUS markdown table(s) into rows. A chapter can
 * carry more than one STATUS-headed section (confirmed: chapter 31 has a
 * per-character "STATUS — Gino, End of the Skip" table immediately followed
 * by a "STATUS — All Five, End of the Timeskip" summary table) — every
 * section is parsed and every successfully-parsed row from every section is
 * combined, since each names different characters (or, for the Skip arc,
 * the same character described two different ways) rather than one section
 * superseding another. Returns an empty array (not an error) when no STATUS
 * header exists at all — some chapters (e.g. one still mid-combat-pause,
 * with the scene's outcome not yet resolved) may legitimately have none;
 * `parseFailed` instead marks the case where at least one STATUS header
 * exists but none of its sections' tables could be read in either shape.
 */
function parseStatusTable(
  body: string,
): { rows: StatusRow[]; headerFound: boolean; parseFailed: boolean; raggedCharacters: string[] } {
  const lines = body.split('\n');
  const headerMatches: { name: string | undefined; lineIndex: number }[] = [];

  STATUS_HEADER_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = STATUS_HEADER_RE.exec(body)) !== null) {
    const linesBefore = body.slice(0, match.index).split('\n').length - 1;
    headerMatches.push({ name: match[1], lineIndex: linesBefore + 1 });
  }

  if (headerMatches.length === 0) {
    return { rows: [], headerFound: false, parseFailed: false, raggedCharacters: [] };
  }

  const allRows: StatusRow[] = [];
  const raggedCharacters: string[] = [];
  let anySectionParsed = false;

  for (const header of headerMatches) {
    const table = findTableLines(lines, header.lineIndex);
    if (table === null) {
      continue;
    }

    const horizontal = parseHorizontalStatusTable(table.headerLine, table.dataLines);
    const rows = horizontal !== null ? horizontal.rows : parseVerticalStatusTable(table.headerLine, table.dataLines, header.name);

    if (horizontal !== null) {
      raggedCharacters.push(...horizontal.raggedCharacters);
    }

    if (rows !== null && rows.length > 0) {
      allRows.push(...rows);
      anySectionParsed = true;
    }
  }

  return { rows: allRows, headerFound: true, parseFailed: !anySectionParsed, raggedCharacters };
}

/** Splits a markdown table row on unescaped `|`, dropping the leading/trailing empty cells. */
function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function stripMarkdownEmphasis(text: string): string {
  return text.replace(/\*\*/g, '').replace(/\*/g, '');
}

const PROVISIONAL_MARKER_RE = /provisional draft/i;

function hasRetconOrProvisionalMarker(body: string): boolean {
  return body.includes('~~') || PROVISIONAL_MARKER_RE.test(body);
}

/**
 * Parses a full campaign transcript. Read-only, no filesystem access here —
 * callers read the file and pass its contents; see design D6.
 */
export interface ChapterParserOptions {
  /** Enable configured boundary validation, including optional pre-session transcripts. */
  allowEmptyTranscript: boolean;
}

export function parseChapterTranscript(transcript: string, options?: ChapterParserOptions): ChapterParseResult {
  // Mask fenced examples without changing offsets into the original source.
  let fence: { character: string; length: number } | undefined;
  const boundaries = options === undefined ? transcript : transcript.split('\n').map((line) => {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (fence) {
      if (marker && marker[1]![0] === fence.character && marker[1]!.length >= fence.length && /^\s*$/.test(line.slice(marker[0].length))) fence = undefined;
      return ' '.repeat(line.length);
    }
    if (marker) {
      fence = { character: marker[1]![0]!, length: marker[1]!.length };
      return ' '.repeat(line.length);
    }
    return line;
  }).join('\n');
  const blocks = splitIntoChapterBlocks(transcript, boundaries);
  const issues: ChapterParseIssue[] = [];
  const chapters: ParsedChapter[] = [];

  if (options !== undefined) {
    for (const line of boundaries.split('\n')) {
      if (/^\s*#{1,6}\s+chapter\b/i.test(line) && !/^# Chapter [1-9]\d* — \S.*\s*$/.test(line)) {
        issues.push({ chapterNumber: null, kind: 'unparseable-boundary', detail: 'Malformed chapter heading.' });
      }
    }
  }
  if (blocks.length === 0) {
    if (!options?.allowEmptyTranscript && issues.length === 0) issues.push({
      chapterNumber: null,
      kind: 'unparseable-boundary',
      detail: 'No "# Chapter N — Title" headers found in the transcript.',
    });
    return { chapters, issues };
  }

  for (const block of blocks) {
    const status = parseStatusTable(block.body);
    const retconOrProvisional = hasRetconOrProvisionalMarker(block.body);

    if (!status.headerFound) {
      issues.push({
        chapterNumber: block.number,
        kind: 'missing-status',
        detail: `Chapter ${block.number} has no "## STATUS" section.`,
      });
    } else if (status.parseFailed) {
      issues.push({
        chapterNumber: block.number,
        kind: 'unparseable-status',
        detail: `Chapter ${block.number}'s STATUS table could not be parsed (no recognizable header row or no data rows).`,
      });
    }

    if (retconOrProvisional) {
      issues.push({
        chapterNumber: block.number,
        kind: 'retcon-or-provisional-marker',
        detail: `Chapter ${block.number} contains a struck-through span or a "provisional draft" reference — review before trusting this chapter's parsed content.`,
      });
    }

    for (const character of status.raggedCharacters) {
      issues.push({
        chapterNumber: block.number,
        kind: 'ragged-status-row',
        detail: `Chapter ${block.number}'s STATUS row for "${character}" has fewer cells than the table header — later columns may be misaligned. Review before trusting this row's parsed fields.`,
      });
    }

    chapters.push({
      number: block.number,
      title: block.title,
      body: block.body,
      hasCombatPause: block.body.includes('⏸'),
      hasRetconOrProvisionalMarker: retconOrProvisional,
      statusRows: status.rows,
      statusParseFailed: status.parseFailed,
    });
  }

  return { chapters, issues };
}
