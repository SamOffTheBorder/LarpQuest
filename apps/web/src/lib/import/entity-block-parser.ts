export type EntityBlockSkipReason =
  | 'reference'
  | 'placeholder'
  | 'character-sheet-cross-reference'
  | 'unnamed-or-multiple'
  | 'unparseable';

export interface ParsedEntityBlock {
  name: string;
  sourcePath: string;
  description: string;
  identity?: Record<string, string>;
  firstChapter?: number;
}

export interface SkippedBlock {
  name?: string;
  sourcePath: string;
  reason: EntityBlockSkipReason;
  reference?: string;
}

export function normalizeEntityName(name: string): string {
  return name.trim().replace(/\s+/gu, ' ').toLocaleLowerCase();
}

function cleanCell(value: string): string {
  return value.replace(/\*\*/gu, '').replace(/`/gu, '').trim();
}

function splitTableRow(line: string): string[] {
  return line.trim().replace(/^\|/u, '').replace(/\|$/u, '').split('|').map((cell) => cell.trim());
}

function isSeparatorRow(line: string): boolean {
  return splitTableRow(line).every((cell) => /^:?-{3,}:?$/u.test(cell));
}

function chapterNumber(text: string): number | undefined {
  const match = text.match(/\b(?:introduced|created)\s+in\s+chapter\s+(\d+)\b/iu);
  return match === null ? undefined : Number(match[1]);
}

function identityFromTable(lines: string[]): Record<string, string> | undefined {
  const index = lines.findIndex((line, i) => line.trim().startsWith('|') && lines[i + 1] !== undefined && isSeparatorRow(lines[i + 1]!));
  if (index < 0) return undefined;
  const headers = splitTableRow(lines[index]!);
  const values = splitTableRow(lines[index + 2]!);
  if (headers.length < 2 || values.length < 2 || cleanCell(headers[0]!) !== 'Field' || cleanCell(headers[1]!) !== 'Value') return undefined;
  const identity: Record<string, string> = {};
  for (let i = index + 2; i < lines.length && lines[i]!.trim().startsWith('|'); i += 1) {
    if (isSeparatorRow(lines[i]!)) continue;
    const cells = splitTableRow(lines[i]!);
    if (cells.length >= 2 && cleanCell(cells[0]!).length > 0) identity[cleanCell(cells[0]!).toLocaleLowerCase()] = cleanCell(cells[1]!);
  }
  return Object.keys(identity).length > 0 ? identity : undefined;
}

function parseHeadingSections(markdown: string, sourcePath: string): { entities: ParsedEntityBlock[]; skipped: SkippedBlock[] } {
  const lines = markdown.split(/\r?\n/u);
  const sections: { heading: string; level: number; body: string[]; context: string }[] = [];
  let current: { heading: string; level: number; body: string[]; context: string } | null = null;
  let context = '';
  for (const line of lines) {
    const match = line.match(/^(#{2,3})\s+(.+?)\s*$/u);
    if (match !== null) {
      if (current !== null) sections.push(current);
      const level = match[1]!.length;
      if (level === 2) context = match[2]!;
      current = { heading: match[2]!, level, body: [], context };
    } else if (current !== null) current.body.push(line);
  }
  if (current !== null) sections.push(current);

  const entities: ParsedEntityBlock[] = [];
  const skipped: SkippedBlock[] = [];
  for (const section of sections) {
    const heading = section.heading.replace(/^\*+|\*+$/gu, '').trim();
    const roleMatch = heading.match(/^(.+?)\s+[—-]\s+(.+)$/u);
    const identity = heading.startsWith('⚠') ? undefined : identityFromTable(section.body);
    const name = roleMatch?.[1]?.trim();
    const isEntity = identity !== undefined || (section.level === 3 && name !== undefined && (roleMatch?.[2]?.trim().length ?? 0) > 0);
    if (!isEntity) {
      skipped.push({ name: heading, sourcePath, reason: 'reference' });
      continue;
    }
    const entityName = name ?? heading;
    const description = section.body
      .filter((line, index) => !(line.trim().startsWith('|') && section.body[index + 1] !== undefined && isSeparatorRow(section.body[index + 1]!)))
      .join('\n').replace(/\n{3,}/gu, '\n\n').trim();
    const block: ParsedEntityBlock = { name: entityName, sourcePath, description };
    if (identity !== undefined) block.identity = identity;
    const firstChapter = chapterNumber(`${section.context}\n${section.heading}\n${section.body.join('\n')}`);
    if (firstChapter !== undefined) block.firstChapter = firstChapter;
    entities.push(block);
  }
  return { entities, skipped };
}

function parseRosterTables(markdown: string, sourcePath: string): { entities: ParsedEntityBlock[]; skipped: SkippedBlock[] } {
  const lines = markdown.split(/\r?\n/u);
  const entities: ParsedEntityBlock[] = [];
  const skipped: SkippedBlock[] = [];
  for (let i = 0; i < lines.length - 1; i += 1) {
    if (!lines[i]!.trim().startsWith('|') || !isSeparatorRow(lines[i + 1]!)) continue;
    const headers = splitTableRow(lines[i]!).map((header) => cleanCell(header).toLocaleLowerCase());
    const nameHeader = headers.find((header) => ['name', 'clan', 'member', 'place'].includes(header));
    const roleHeader = headers.find((header) => ['role', 'signature', 'what it is', 'territory'].includes(header));
    if (nameHeader === undefined || roleHeader === undefined) continue;
    const nameIndex = headers.indexOf(nameHeader);
    const roleIndex = headers.indexOf(roleHeader);
    const notesIndex = headers.findIndex((header) => header === 'notes');
    for (let row = i + 2; row < lines.length && lines[row]!.trim().startsWith('|'); row += 1) {
      if (isSeparatorRow(lines[row]!)) continue;
      const cells = splitTableRow(lines[row]!);
      const rawName = cleanCell(cells[nameIndex] ?? '');
      const allText = cells.map(cleanCell).join(' ');
      if (rawName === '' || rawName === '—' || rawName === '-') {
        skipped.push({ sourcePath, reason: 'placeholder' });
      } else if (/\.\.\/characters\/([^\s)`]+\.md)/u.test(allText)) {
        const reference = allText.match(/\.\.\/characters\/([^\s)`]+\.md)/u)?.[1];
        skipped.push({ name: rawName, sourcePath, reason: 'character-sheet-cross-reference', ...(reference === undefined ? {} : { reference }) });
      } else if (/\(\s*unnamed\b|\(\s*\d+\s+groups?\s*\)/iu.test(rawName)) {
        skipped.push({ name: rawName, sourcePath, reason: 'unnamed-or-multiple' });
      } else {
        const description = [cells[roleIndex], notesIndex >= 0 ? cells[notesIndex] : undefined].filter(Boolean).map((value) => cleanCell(value!)).join('\n').trim();
        const firstChapter = chapterNumber(lines.slice(Math.max(0, i - 4), i).join('\n'));
        entities.push({ name: rawName, sourcePath, description, ...(firstChapter === undefined ? {} : { firstChapter }) });
      }
    }
    i += 2;
  }
  return { entities, skipped };
}

export function extractEntityBlocks(markdown: string, sourcePath: string): { entities: ParsedEntityBlock[]; skipped: SkippedBlock[] } {
  const headings = parseHeadingSections(markdown, sourcePath);
  const rosters = parseRosterTables(markdown, sourcePath);
  const merged = new Map<string, ParsedEntityBlock>();
  for (const block of [...rosters.entities, ...headings.entities]) {
    const key = normalizeEntityName(block.name);
    const previous = merged.get(key);
    if (previous === undefined) merged.set(key, block);
    else merged.set(key, { ...previous, ...block, description: block.description || previous.description, identity: { ...previous.identity, ...block.identity } });
  }
  return { entities: [...merged.values()], skipped: [...headings.skipped, ...rosters.skipped] };
}
