import { Lexer, type Token, type Tokens } from 'marked';

export type EntityBlockSkipReason =
  | 'aggregate-list-name'
  | 'aggregate-same-type-roster'
  | 'aggregate-counted-enumeration'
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
  /** Explicit collective entry in an otherwise character-oriented source. */
  type?: 'character' | 'faction' | 'location';
  aliases?: string[];
  sourcePaths?: string[];
}

export interface EntityMerge {
  keptName: string;
  mergedName: string;
  sourcePaths: string[];
}

/** Resolve explicit aliases and unambiguous short character names across files. */
export function mergeEntityBlocks(blocks: ParsedEntityBlock[], mergePrefixes = true): { entities: ParsedEntityBlock[]; merges: EntityMerge[] } {
  const merges: EntityMerge[] = [];
  const entities: ParsedEntityBlock[] = [];
  const character = (block: ParsedEntityBlock) => (block.type ?? entityTypeForSource(block.sourcePath)) === 'character';
  for (const original of blocks) {
    const aliasMatch = character(original) ? /^(.+?)\s+\((?:as\s+)?["“]([^”"]+)["”]\)$/u.exec(original.name) : null;
    const names = character(original) ? (aliasMatch ? [aliasMatch[1]!, aliasMatch[2]!] : original.name.split(/\s+\/\s+/u)) : [original.name];
    const block = { ...original, name: names[0]!, aliases: [...new Set([...(original.aliases ?? []), ...names.slice(1)])], sourcePaths: original.sourcePaths ?? [original.sourcePath] };
    if (block.name !== original.name) merges.push({ keptName: block.name, mergedName: original.name, sourcePaths: block.sourcePaths });
    entities.push(block);
  }
  const combine = (kept: ParsedEntityBlock, other: ParsedEntityBlock) => {
    const aliases = [...new Set([...(kept.aliases ?? []), ...(other.aliases ?? []), ...(kept.name === other.name ? [] : [other.name])])].filter((name) => name !== kept.name);
    const sourcePaths = [...new Set([...(kept.sourcePaths ?? [kept.sourcePath]), ...(other.sourcePaths ?? [other.sourcePath])])];
    merges.push({ keptName: kept.name, mergedName: other.name, sourcePaths });
    return { ...kept, aliases, sourcePaths, identity: { ...other.identity, ...kept.identity }, description: other.description.length > kept.description.length ? other.description : kept.description };
  };
  // Alias overlap is explicit evidence, including reversed A / B forms.
  for (let i = 0; i < entities.length; i++) {
    for (let j = i + 1; j < entities.length;) {
      const left = entities[i]!;
      const right = entities[j]!;
      const leftNames = [left.name, ...(left.aliases ?? [])].map(normalizeEntityName);
      if ((left.type ?? entityTypeForSource(left.sourcePath)) === (right.type ?? entityTypeForSource(right.sourcePath))
        && [right.name, ...(right.aliases ?? [])].some((name) => leftNames.includes(normalizeEntityName(name)))) {
        entities[i] = right.aliases?.length && !left.aliases?.length ? combine(right, left) : combine(left, right);
        entities.splice(j, 1);
        j = i + 1;
      } else j++;
    }
  }
  for (const short of [...entities]) {
    if (!mergePrefixes || !character(short) || /\s/u.test(short.name)) continue;
    const matches = entities.filter((full) => full !== short && character(full) && normalizeEntityName(full.name).startsWith(`${normalizeEntityName(short.name)} `));
    if (matches.length !== 1) continue;
    const full = matches[0]!;
    entities[entities.indexOf(full)] = combine(full, short);
    entities.splice(entities.indexOf(short), 1);
  }
  for (const entity of entities) {
    const aliases = (entity.aliases ?? []).filter((alias) => !entity.description.includes(`Aliases: ${alias}`));
    if (mergePrefixes && aliases.length) entity.description += `\n\nAliases: ${aliases.join('; ')}`;
  }
  return { entities, merges };
}

export const ENTITY_TYPE_BY_SOURCE_DIR = {
  'entities/npcs/': 'character',
  'entities/factions.md': 'faction',
  'entities/locations.md': 'location',
} as const;

export function entityTypeForSource(sourcePath: string): 'character' | 'faction' | 'location' {
  const match = Object.entries(ENTITY_TYPE_BY_SOURCE_DIR)
    .filter(([prefix]) => sourcePath.replaceAll('\\', '/').startsWith(prefix))
    .sort(([left], [right]) => right.length - left.length)[0];
  if (match === undefined) throw new Error(`Unsupported entity source path: ${sourcePath}`);
  return match[1];
}

function possibleAggregate(block: ParsedEntityBlock): boolean {
  return /\b(?:numbered|and others|etc)\b|s(?:\s*\([^)]*\))?$/iu.test(block.name)
    || /^(?:the\s+)?(?:\d+|three|four|five|six|seven|eight|nine|ten|twelve)\s/iu.test(block.name)
    || block.name.split(/\s+\/\s+/u).length >= 3
    || /\b(?:a set of|each .+ (?:own|their)|various|collection of)\b/iu.test(block.description);
}

function aggregateReason(block: ParsedEntityBlock, blocks: ParsedEntityBlock[]): EntityBlockSkipReason | undefined {
  if (!possibleAggregate(block)) return undefined;
  const type = block.type ?? entityTypeForSource(block.sourcePath);
  const peers = new Set(blocks.filter(other => other !== block && (other.type ?? entityTypeForSource(other.sourcePath)) === type).map(other => normalizeEntityName(other.name)));
  const listedNames = block.name.split(/\s+\/\s+/u);
  if (listedNames.length >= 3 && listedNames.every(name => peers.has(normalizeEntityName(name)))) return 'aggregate-list-name';
  // Only a literal roster of separately defined same-type entries proves a label.
  const firstSentence = block.description.replace(/^\*\*[^*]+\*\*\s*[-\u2013\u2014:]\s*/u, '').split(/[.!?]/u)[0]!;
  const entries = firstSentence.split(',').map(entry => entry.replace(/^\s*and\s+/iu, '').replace(/\s*\([^)]*\)\s*$/u, '').trim());
  if (entries.length >= 2 && entries.every(name => peers.has(normalizeEntityName(name)))) return 'aggregate-counted-enumeration';
  return undefined;
}

function isSectionNote(name: string): boolean {
  return /^[⚠🚧🔒⏸]/u.test(name) || /^(?:this campaign|history|consequences|what\b|how\b|becoming\b|structural\b|tier guide|cross-.+notes|original\b|established\b|minor\b|hidden villages\b)/iu.test(name);
}

function isCollectiveName(name: string): boolean {
  return /\b(?:team|squad|council|corps|division|organization|organisation|guild|alliance|swordsmen|clan|order|syndicate|brothers|sisters)\b/iu.test(name)
    || /^The\s+.+\s+(?:Three|Four|Five|Six|Seven|Eight|Nine|Ten|Twelve)(?:\s*\/\s*\w+)?\b/u.test(name);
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
    const namedGroup = /^The\s+/u.test(heading) && !/\b(?:beasts|blades|countries|villages|figures|sources|peers|notes)\b/iu.test(heading);
    const headingType = namedGroup || isCollectiveName(heading) ? 'faction' : entityTypeForSource(sourcePath);
    const roster = parseRosterTables(section.body.join('\n'), sourcePath).entities;
    if (roleMatch === null && roster.length >= 2 && roster.every((entry) => (entry.type ?? entityTypeForSource(sourcePath)) === headingType)) {
      skipped.push({ name: heading, sourcePath, reason: 'aggregate-same-type-roster' });
      continue;
    }
    if (isSectionNote(heading)) {
      skipped.push({ name: heading, sourcePath, reason: 'reference' });
      continue;
    }
    const identity = identityFromTable(section.body);
    const name = roleMatch?.[1]?.trim();
    const isEntity = identity !== undefined || namedGroup || (section.level === 3 && name !== undefined && (roleMatch?.[2]?.trim().length ?? 0) > 0);
    if (!isEntity) {
      skipped.push({ name: heading, sourcePath, reason: 'reference' });
      continue;
    }
    const entityName = name ?? heading;
    const description = section.body
      .filter((line, index) => !(line.trim().startsWith('|') && section.body[index + 1] !== undefined && isSeparatorRow(section.body[index + 1]!)))
      .join('\n').replace(/\n{3,}/gu, '\n\n').trim();
    const block: ParsedEntityBlock = { name: entityName, sourcePath, description };
    if (namedGroup || isCollectiveName(entityName)) block.type = 'faction';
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
    const nameHeader = headers[0];
    if (nameHeader === undefined || !['name', 'clan', 'member', 'place'].includes(nameHeader)) continue;
    const nameIndex = headers.indexOf(nameHeader);
    for (let row = i + 2; row < lines.length && lines[row]!.trim().startsWith('|'); row += 1) {
      if (isSeparatorRow(lines[row]!)) continue;
      const cells = splitTableRow(lines[row]!);
      const rawName = cleanCell(cells[nameIndex] ?? '');
      const allText = cells.map(cleanCell).join(' ');
      if (rawName === '' || rawName === '—' || rawName === '-') {
        skipped.push({ sourcePath, reason: 'placeholder' });
      } else if (/\bfull\s+(?:character\s+)?sheet\s*:/iu.test(allText) && /\.\.\/characters\/([^\s)`]+\.md)/u.test(allText)) {
        const reference = allText.match(/\.\.\/characters\/([^\s)`]+\.md)/u)?.[1];
        skipped.push({ name: rawName, sourcePath, reason: 'character-sheet-cross-reference', ...(reference === undefined ? {} : { reference }) });
      } else if (/\(\s*unnamed\b|\(\s*\d+\s+groups?\s*\)/iu.test(rawName)) {
        skipped.push({ name: rawName, sourcePath, reason: 'unnamed-or-multiple' });
      } else if (/\b(?:generally|various|unspecified)\b/iu.test(rawName)) {
        skipped.push({ name: rawName, sourcePath, reason: 'reference' });
      } else {
        // Keep every column, with its label, including Markdown emphasis.
        const description = cells.map((value, index) => `${headers[index] ?? 'notes'}: ${value}`).join('\n').trim();
        const firstChapter = chapterNumber(lines.slice(Math.max(0, i - 4), i).join('\n'));
        const type = nameHeader === 'member' ? 'character' as const
          : entityTypeForSource(sourcePath) === 'character' && isCollectiveName(rawName) ? 'faction' as const : undefined;
        const names = (type ?? entityTypeForSource(sourcePath)) === 'character' ? rawName.split(/\s+&\s+/u) : [rawName];
        for (const name of names) entities.push({ name, sourcePath, description, ...(type === undefined ? {} : { type }), ...(firstChapter === undefined ? {} : { firstChapter }) });
      }
    }
    i += 2;
  }
  return { entities, skipped };
}

export function extractEntityBlocks(markdown: string, sourcePath: string): { entities: ParsedEntityBlock[]; skipped: SkippedBlock[]; merges: EntityMerge[]; possibleAggregates: { name: string; sourcePath: string }[] } {
  const tokens = Lexer.lex(markdown, { gfm: true });
  // Fenced examples are not source entities.
  const source = tokens.filter((token) => token.type !== 'code').map((token) => token.raw).join('');
  const headings = parseHeadingSections(source, sourcePath);
  const rosters = parseRosterTables(source, sourcePath);
  const definitions = parseNamedDefinitions(tokens, sourcePath);
  const allBlocks = [...definitions, ...rosters.entities, ...headings.entities];
  const normalized = allBlocks.map((original) => {
    const shortName = original.name.replace(/\s+\([^()]+\)$/u, '');
    const explicitAlias = /\((?:as\s+)?["?]/u.test(original.name);
    return !explicitAlias && original.name !== shortName && allBlocks.some((other) => normalizeEntityName(other.name) === normalizeEntityName(shortName))
      ? { ...original, name: shortName } : original;
  });
  const skipped = [...headings.skipped, ...rosters.skipped];
  const entities = normalized.filter((block) => {
    const reason = aggregateReason(block, normalized);
    if (reason === undefined) return true;
    if (!skipped.some((entry) => entry.name === block.name && entry.reason === reason)) skipped.push({ name: block.name, sourcePath, reason });
    return false;
  });
  const merged = mergeEntityBlocks(entities, false);
  return { ...merged, skipped, possibleAggregates: merged.entities.filter(possibleAggregate).map(({ name, sourcePath }) => ({ name, sourcePath })) };
}

function parseNamedDefinitions(tokens: Token[], sourcePath: string): ParsedEntityBlock[] {
  const entities: ParsedEntityBlock[] = [];
  const sourceType = entityTypeForSource(sourcePath);
  let personHomes = false;
  let noteSection = false;
  const add = (rawName: string, description: string) => {
    const name = cleanCell(rawName);
    if (!name || name.includes(':') || (/[.!?]$/u.test(name) && !/etc\.$/iu.test(name)) || isSectionNote(name)
      || /\b(?:is|are|has|have|inhabit|avoid|remember|require)\b/iu.test(name)) return;
    entities.push({ name, sourcePath, description });
  };
  for (const token of tokens) {
    if (token.type === 'heading') {
      personHomes = false;
      noteSection = /^(?:history|consequences|what\b|how\b|becoming\b|structural\b|tier guide)/iu.test((token as Tokens.Heading).text);
    }
    if (token.type === 'paragraph') {
      const paragraph = token as Tokens.Paragraph;
      personHomes = /\b(?:PC|character) hometowns?\b/iu.test(paragraph.text);
      if (sourceType !== 'location') continue;
      // A bold definition such as "Town — the city by the sea".
      const named = paragraph.text.match(/^\*\*(.+?)\s+[—–-]\s+.+?\*\*/u);
      if (named !== null && !named[1]!.includes(':')) add(named[1]!, paragraph.raw);
      // Place lists embedded in prose beneath a labeled subsection.
      const places = paragraph.text.match(/^\*\*[^*]*\b(?:interior|places|landmarks)\b[^*]*:\*\*\s*(.+)/iu);
      if (places !== null) {
        for (const match of places[1]!.matchAll(/\*\*([^*]+)\*\*/gu)) add(match[1]!, paragraph.raw);
      }
    }
    if (token.type !== 'list' || personHomes || noteSection) continue;
    for (const item of (token as Tokens.List).items) {
      const match = item.text.match(/^\*\*([^*]+)\*\*\s*(?:[—–-]|:)\s+\S/u);
      if (match !== null) add(match[1]!, item.text);
    }
  }
  return entities;
}

export interface ConfiguredEntityBlock extends ParsedEntityBlock {
  type: 'character' | 'faction' | 'location';
  provenance: 'C' | 'C?' | 'O' | 'F';
  number?: string;
  groupHeading?: string;
  originalHeading: string;
}

export interface ConfiguredEntityOptions {
  type: 'character' | 'faction' | 'location';
  collectiveHeadings: readonly string[];
}

/** Parse already audience-partitioned source text without legacy name/type inference. */
export function extractConfiguredEntityBlocks(markdown: string, sourcePath: string, options: ConfiguredEntityOptions): {
  entities: ConfiguredEntityBlock[];
  skipped: { name: string; sourcePath: string; reason: string }[];
  needsApproval: { name: string; sourcePath: string; reason: 'sub-entry' | 'paired' }[];
} {
  const entities: ConfiguredEntityBlock[] = [];
  const skipped: { name: string; sourcePath: string; reason: string }[] = [];
  const needsApproval: { name: string; sourcePath: string; reason: 'sub-entry' | 'paired' }[] = [];
  const names = new Set<string>();
  let groupHeading: string | undefined;
  let current: ConfiguredEntityBlock | undefined;
  let bodyStart = 0;
  let fence: string | undefined;
  const lines = markdown.matchAll(/[^\r\n]*(?:\r\n|\n|\r|$)/gu);
  for (const line of lines) {
    if (!line[0]) continue;
    const text = line[0].replace(/\r?\n$|\r$/u, '');
    const marker = /^ {0,3}(`{3,}|~{3,})/u.exec(text)?.[1];
    if (marker !== undefined) {
      if (fence === undefined) fence = marker;
      else if (marker[0] === fence[0] && marker.length >= fence.length) fence = undefined;
      continue;
    }
    if (fence !== undefined) continue;
    const heading = /^(#{2,3})[ \t]+(.+?)[ \t]*#*[ \t]*$/u.exec(text);
    if (heading === null) continue;
    if (current !== undefined) current.description = markdown.slice(bodyStart, line.index);
    current = undefined;
    const originalHeading = heading[2]!;
    const decorated = originalHeading.replace(/\*\*/gu, '').replace(/`/gu, '').trim();
    const tag = /\s*\[(C\?|C|O|F)\]\s*$/u.exec(decorated);
    const number = /^(\d+[a-z]?)\.\s+/iu.exec(decorated)?.[1];
    const name = decorated.replace(/\s*\[(?:C\?|C|O|F)\]\s*$/u, '').replace(/^\d+[a-z]?\.\s+/iu, '').trim();
    const level = heading[1]!.length;
    if (tag === null || (level === 2 && number === undefined) || name === '') {
      skipped.push({ name: originalHeading, sourcePath, reason: tag === null ? 'missing provenance tag' : level === 2 && number === undefined ? 'unnumbered group heading' : 'empty name' });
      if (level === 2) groupHeading = originalHeading;
      continue;
    }
    if (level === 2) groupHeading = undefined;
    const key = normalizeEntityName(name);
    if (names.has(key)) throw new Error(`Duplicate entity name in ${sourcePath}: ${name}`);
    names.add(key);
    current = { name, sourcePath, description: '', type: options.collectiveHeadings.includes(name) ? 'faction' : options.type,
      provenance: tag[1] as ConfiguredEntityBlock['provenance'], originalHeading,
      ...(number === undefined ? {} : { number }), ...(groupHeading === undefined ? {} : { groupHeading }) };
    entities.push(current);
    if (level === 3 && number !== undefined) needsApproval.push({ name, sourcePath, reason: 'sub-entry' });
    if (/\s+and\s+/iu.test(name)) needsApproval.push({ name, sourcePath, reason: 'paired' });
    bodyStart = line.index + line[0].length;
  }
  if (current !== undefined) current.description = markdown.slice(bodyStart);
  return { entities, skipped, needsApproval };
}
