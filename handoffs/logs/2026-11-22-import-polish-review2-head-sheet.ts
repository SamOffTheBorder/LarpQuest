/**
 * Character-sheet parser (campaign-import capability, design D1).
 *
 * Deterministic, no AI calls — same rationale as `chapter-parser.ts` (design
 * D4). Parses a `NarutoLarp/entities/characters/*.md`-shaped file into a
 * schema-valid entity `data` record for StoryForge's `character` entity type.
 *
 * Confirmed against all 9 real character files (choji, david, gino, ino,
 * noah, sammy, shikamaru, tamarii, ty), not just `_TEMPLATE.md`: real sheets
 * are heavily narrative documents, not clean data records — layered
 * historical/superseded "Current State" blocks (sometimes 2-3 deep, mixing
 * `>` blockquote nesting and `---` horizontal-rule separators), inline
 * `~~strikethrough~~` retcons, and GM-private sections (Awakening Condition)
 * interleaved with player-visible content. A parser that chased every
 * supersession marker to reconstruct "true current state" would need
 * per-character special-casing to follow each sheet's own narrative
 * convention — against the engine's no-conditionals-on-content rule, and
 * exactly the kind of judgment call that belongs to the owner, not to
 * silently-guessing code. This parser is deliberately scoped to structural
 * fields only:
 *
 * - Header fields (Type/Village/Team/Rank/Age/Clan) — present verbatim in
 *   every one of the 9 real files, PC and NPC alike.
 * - The Jutsu table — last row per jutsu name wins (a jutsu can appear
 *   struck through and re-listed, e.g. david.md's retired Four-Wire Rig;
 *   last occurrence reflects the sheet's own final word on that jutsu).
 *   3 of the 4 real NPC sheets (choji, ino, shikamaru) have no "## Jutsu"
 *   section at all — their fighting style is prose-only ("Quick
 *   Reference"/"Tier & honest read"), a genuine gap reported as a
 *   `missing-jutsu-table` issue rather than guessed at.
 * - Chakra Budget's pool number — present on all 5 PCs (sammy, gino,
 *   tamarii, david, noah); the 4 NPCs (ino, shikamaru, ty, choji) use an
 *   informal "Chakra:" bullet under Current State instead, with no numeric
 *   pool — left unset rather than guessed.
 * - Relationships — kept as free-text values, not further parsed; a
 *   `relationship_map`'s value type covers both string and number (see
 *   entity-schema's `relationship_map` primitive), and these are prose,
 *   not standing scores.
 * - Current State — the LAST `## Current State`-headed section in the file
 *   is taken as authoritative (later sections explicitly supersede earlier
 *   ones by the sheets' own convention — see e.g. sammy.md's "supersedes the
 *   timeskip block above"), with `location`/`condition`/`chakra` pulled out
 *   only when that section uses the clean `- **Field:** value` bullet shape;
 *   otherwise the section's full prose is kept verbatim in
 *   `current_state_notes` rather than guessed at.
 *
 * The GM-private "Awakening Condition" section is never parsed (design D1,
 * proposal Non-goals) — it is skipped entirely, matching the same
 * player/GM-visibility boundary the campaign itself enforces.
 */

export interface JutsuEntry {
  name: string;
  class: string;
  status: string;
  notes: string;
}

export interface ParsedCharacterSheet {
  name: string;
  /** Complete player-visible sheet, retaining its Markdown formatting. */
  description: string;
  quickReference: string | null;
  identity: string | null;
  chakraProfile: string | null;
  chakraBudget: string | null;
  gear: string | null;
  type: string;
  villageOrTeam: string;
  rank: string;
  age: string;
  clan: string;
  jutsu: JutsuEntry[];
  chakraPoolMax: number | null;
  relationships: Record<string, string>;
  currentStateLocation: string | null;
  currentStateCondition: string | null;
  currentStateChakra: string | null;
  currentStateNotes: string;
}

export interface CharacterSheetParseIssue {
  kind: 'missing-header-field' | 'missing-jutsu-table' | 'missing-current-state';
  detail: string;
}

export interface CharacterSheetParseResult {
  sheet: ParsedCharacterSheet | null;
  issues: CharacterSheetParseIssue[];
}

/** Matches `**Label:** rest of line`, tolerant of extra bold spans inside the value. */
function extractBoldField(body: string, label: string): string | null {
  const re = new RegExp(`\\*\\*${label}:\\*\\*\\s*(.+)`, 'i');
  const match = re.exec(body);
  return match ? match[1]!.trim() : null;
}

function stripMarkdownEmphasis(text: string): string {
  return text.replace(/\*\*/g, '').replace(/\*/g, '').replace(/~~/g, '');
}

/** Finds an H2 section's raw body: everything after `## Heading...` up to the next H2 or end of file. */
function findAllH2Sections(body: string, headingPattern: RegExp): { heading: string; content: string }[] {
  const lines = body.split('\n');
  const headingIndices: { lineIndex: number; heading: string }[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (headingPattern.test(line)) {
      headingIndices.push({ lineIndex: i, heading: line });
    }
    headingPattern.lastIndex = 0;
  }

  return headingIndices.map((entry, idx) => {
    const nextH2 = lines.findIndex((l, i) => i > entry.lineIndex && /^## /.test(l));
    const end = idx + 1 < headingIndices.length ? headingIndices[idx + 1]!.lineIndex : nextH2 === -1 ? lines.length : nextH2;
    return { heading: entry.heading, content: lines.slice(entry.lineIndex + 1, end).join('\n').trim() };
  });
}

/** Remove explicitly private sections without flattening the public sheet. */
function stripPrivateSections(body: string): string {
  const visible: string[] = [];
  let privateSection = false;

  for (const line of body.split('\n')) {
    if (/^##\s+/.test(line)) {
      privateSection = /gm-private|awakening condition/i.test(line);
    }
    if (!privateSection) {
      visible.push(line);
    }
  }

  return visible
    .map((line) => {
      // A few public relationship/current-state lines carry a trailing
      // `GM-private: ...` annotation. Keep the public portion of that line
      // while dropping the annotation as well as dedicated private sections.
      const marker = /gm-private\b/i.exec(line);
      return marker === null ? line : line.slice(0, marker.index).trimEnd();
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function firstSection(body: string, headingPattern: RegExp): string | null {
  return findAllH2Sections(body, headingPattern)[0]?.content ?? null;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function parseJutsuTable(section: string): JutsuEntry[] {
  const lines = section.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('|'));
  if (lines.length < 2) {
    return [];
  }

  // First line is the header row, second is the separator; data starts at index 2.
  const byName = new Map<string, JutsuEntry>();

  for (const line of lines.slice(2)) {
    const cells = splitTableRow(line).map(stripMarkdownEmphasis).map((c) => c.trim());
    if (cells.length < 3) {
      continue;
    }
    const [name, jutsuClass, status, notes] = cells;
    if (!name || name.length === 0) {
      continue;
    }
    // Last occurrence wins — a retired/superseded jutsu re-listed later in
    // the same table (e.g. a `~~struck-through~~` name) reflects the
    // sheet's own final word, confirmed against david.md's Four-Wire Rig.
    byName.set(name, { name, class: jutsuClass ?? '', status: status ?? '', notes: notes ?? '' });
  }

  return Array.from(byName.values());
}

const CHAKRA_POOL_RE = /Chakra Pool:\s*\*?\*?(\d+)\s*CP/i;

function parseChakraPoolMax(chakraBudgetSection: string | undefined): number | null {
  if (chakraBudgetSection === undefined) {
    return null;
  }
  const match = CHAKRA_POOL_RE.exec(chakraBudgetSection);
  return match ? Number.parseInt(match[1]!, 10) : null;
}

const RELATIONSHIP_LINE_RE = /^-\s*\*\*([^*]+)\*\*\s*[—-]\s*(.+)$/;

function parseRelationships(section: string | undefined): Record<string, string> {
  if (section === undefined) {
    return {};
  }
  const relationships: Record<string, string> = {};
  for (const line of section.split('\n')) {
    const match = RELATIONSHIP_LINE_RE.exec(line.trim());
    if (match) {
      relationships[match[1]!.trim()] = stripMarkdownEmphasis(match[2]!.trim());
    }
  }
  return relationships;
}

/**
 * `**Label:**` (bold wraps only the label) is the common shape, but at
 * least one real file (sammy.md ch. 43: `**Condition: BLIND.**`) bolds the
 * label *and* the value together in one span — both are matched here.
 */
const CURRENT_STATE_BULLET_RE = {
  location: /^-\s*\*{0,2}Location:\*{0,2}\s*(.+)$/im,
  // Supports both `- **Condition:** Healthy` and
  // `- **Condition: BLIND.**` from the source sheets.
  condition: /^-\s*\*{0,2}Condition:?\s*(.*?)\*{0,2}\s*$/im,
  chakra: /^-\s*\*{0,2}Chakra:\*{0,2}\s*(.+)$/im,
};

/**
 * Locates every `## Current State...` section (any variant — "Current State
 * (as of campaign start)", "Current State (end of the timeskip, ch. 27 / ch.
 * 31)", the all-caps "⚠⚠ CURRENT STATE — END OF CHAPTER 43 (supersedes...)"
 * block) and returns the one with the highest chapter number named in its
 * own heading.
 *
 * **Real finding, confirmed against sammy.md and tamarii.md — file order is
 * NOT a reliable supersession signal.** sammy.md's later-in-file "ch. 43"
 * section is indeed its newest state (its heading says so: "supersedes the
 * timeskip block above", referring to the ch. 27/31 section earlier in the
 * file — last-in-file-order happens to be correct here). tamarii.md is the
 * opposite: its ch. 46 section (the actual newest state — "eyes opened")
 * appears FIRST in the file, and a ch. 43 section appears LAST as a trailing
 * historical appendix ("kept for the record") that itself narrates events
 * chronologically earlier than ch. 46, despite its own heading also saying
 * "supersedes the timeskip block above" — that phrase is scoped to the
 * `### Historical` sub-block immediately preceding it (ch. 30/31), not to
 * the whole file. A blanket "last in file order" rule is right for one file
 * and wrong for the other; the only signal common to both is the chapter
 * number each heading itself names, which is used here directly instead of
 * inferring supersession from position. Falls back to the last section in
 * file order when no heading names a parseable chapter number (covers
 * sheets — ino/shikamaru/ty/choji — whose only "Current State" heading has
 * no chapter number at all, e.g. "as of Chapter 10" is handled, but a bare
 * "as of campaign start" is not and correctly falls back to file order,
 * which is unambiguous when there's only one section anyway).
 */
const HEADING_CHAPTER_NUMBER_RE = /ch(?:apter)?\.?\s*(\d+)/i;

function findLastCurrentStateSection(body: string): string | null {
  const sections = findAllH2Sections(body, /^## .*current state.*$/i);
  if (sections.length === 0) {
    return null;
  }
  if (sections.length === 1) {
    return sections[0]!.content;
  }

  let best: { content: string; chapterNumber: number } | null = null;
  for (const section of sections) {
    const match = HEADING_CHAPTER_NUMBER_RE.exec(section.heading);
    if (match === null) {
      continue;
    }
    const chapterNumber = Number.parseInt(match[1]!, 10);
    if (best === null || chapterNumber > best.chapterNumber) {
      best = { content: section.content, chapterNumber };
    }
  }

  return best !== null ? best.content : sections[sections.length - 1]!.content;
}

export function parseCharacterSheet(rawMarkdown: string): CharacterSheetParseResult {
  // Real files (confirmed: every file under NarutoLarp/entities/characters/)
  // use CRLF line endings. Every helper below splits on '\n' and anchors
  // regexes with '$' (no 'm' flag in some cases) against individual lines —
  // a trailing '\r' left on each line silently breaks those anchors, so
  // normalize once up front rather than re-deriving this per helper.
  const markdown = rawMarkdown.replace(/\r\n/g, '\n');
  const visibleMarkdown = stripPrivateSections(markdown);
  const issues: CharacterSheetParseIssue[] = [];

  const titleMatch = /^#\s+(.+)$/m.exec(markdown);
  const name = titleMatch ? titleMatch[1]!.trim() : null;
  if (name === null) {
    issues.push({ kind: 'missing-header-field', detail: 'No H1 title line ("# Name") found.' });
    return { sheet: null, issues };
  }

  const type = extractBoldField(markdown, 'Type');
  const villageOrTeam = extractBoldField(markdown, 'Village / Team');
  const rank = extractBoldField(markdown, 'Rank');
  const age = extractBoldField(markdown, 'Age');
  const clan = extractBoldField(markdown, 'Clan');

  for (const [label, value] of [
    ['Type', type],
    ['Village / Team', villageOrTeam],
    ['Rank', rank],
    ['Age', age],
    ['Clan', clan],
  ] as const) {
    if (value === null) {
      issues.push({ kind: 'missing-header-field', detail: `${name}: no "**${label}:**" header field found.` });
    }
  }

  const jutsuSections = findAllH2Sections(visibleMarkdown, /^## Jutsu\s*$/i);
  let jutsu: JutsuEntry[] = [];
  if (jutsuSections.length === 0) {
    issues.push({ kind: 'missing-jutsu-table', detail: `${name}: no "## Jutsu" section found.` });
  } else {
    jutsu = parseJutsuTable(jutsuSections[0]!.content);
  }

  const chakraBudgetSections = findAllH2Sections(visibleMarkdown, /^## Chakra Budget\s*$/i);
  const chakraPoolMax = parseChakraPoolMax(chakraBudgetSections[0]?.content);

  const relationshipSections = findAllH2Sections(visibleMarkdown, /^## Relationships\s*$/i);
  const relationships = parseRelationships(relationshipSections[0]?.content);

  const currentStateSection = findLastCurrentStateSection(visibleMarkdown);
  if (currentStateSection === null) {
    issues.push({ kind: 'missing-current-state', detail: `${name}: no "## Current State" section found.` });
  }

  const locationMatch = currentStateSection ? CURRENT_STATE_BULLET_RE.location.exec(currentStateSection) : null;
  const conditionMatch = currentStateSection ? CURRENT_STATE_BULLET_RE.condition.exec(currentStateSection) : null;
  const chakraMatch = currentStateSection ? CURRENT_STATE_BULLET_RE.chakra.exec(currentStateSection) : null;

  const sheet: ParsedCharacterSheet = {
    name,
    description: visibleMarkdown,
    quickReference: firstSection(visibleMarkdown, /^##\s+Quick Reference(?:\s|$).*$/i),
    identity: firstSection(visibleMarkdown, /^##\s+Identity\s*$/i),
    chakraProfile: firstSection(visibleMarkdown, /^##\s+Chakra Profile\s*$/i),
    chakraBudget: firstSection(visibleMarkdown, /^##\s+Chakra Budget\s*$/i),
    gear: firstSection(visibleMarkdown, /^##\s+Gear\s*$/i),
    type: type ?? '',
    villageOrTeam: villageOrTeam ?? '',
    rank: rank ?? '',
    age: age ?? '',
    clan: clan ?? '',
    jutsu,
    chakraPoolMax,
    relationships,
    currentStateLocation: locationMatch ? stripMarkdownEmphasis(locationMatch[1]!.trim()).trim() : null,
    currentStateCondition: conditionMatch ? stripMarkdownEmphasis(conditionMatch[1]!.trim()).trim() : null,
    currentStateChakra: chakraMatch ? stripMarkdownEmphasis(chakraMatch[1]!.trim()).trim() : null,
    currentStateNotes: currentStateSection ?? '',
  };

  return { sheet, issues };
}

/**
 * Maps a parsed character sheet into `entities.data` for StoryForge's
 * `character` entity type (design D1's mapping table): jutsu → a
 * `capability_list` of items with `status` normalized to
 * `theoretical`/`developing`/`mastered`/`lost` (the `gated_capability_ladder`
 * vocabulary); the chakra pool → a `resource` (`current` starts equal to
 * `max` — every real sheet's own "Current State" chakra line, where parsed,
 * reads Full/`X/X` at the point this mapping is used for baseline seeding,
 * per design D3's chapter-0 replay start); relationships → a
 * `relationship_map`, values kept as free-text prose per this module's
 * doc comment.
 */
const STATUS_NORMALIZATION: Record<string, 'theoretical' | 'developing' | 'mastered' | 'lost'> = {
  mastered: 'mastered',
  developing: 'developing',
  theoretical: 'theoretical',
  'not learned': 'lost',
  retired: 'lost',
};

export function normalizeJutsuStatus(rawStatus: string): 'theoretical' | 'developing' | 'mastered' | 'lost' {
  const stripped = stripMarkdownEmphasis(rawStatus).toLowerCase();
  for (const [needle, normalized] of Object.entries(STATUS_NORMALIZATION)) {
    if (stripped.includes(needle)) {
      return normalized;
    }
  }
  return 'theoretical';
}

export function toEntityData(sheet: ParsedCharacterSheet): Record<string, unknown> {
  return {
    description: sheet.description,
    quick_reference: sheet.quickReference ?? undefined,
    identity: sheet.identity ?? undefined,
    chakra_profile: sheet.chakraProfile ?? undefined,
    chakra_budget: sheet.chakraBudget ?? undefined,
    gear: sheet.gear ?? undefined,
    village_or_team: sheet.villageOrTeam,
    rank: sheet.rank,
    age: sheet.age,
    clan: sheet.clan,
    jutsu: sheet.jutsu.map((entry, index) => ({
      id: `${sheet.name}-jutsu-${index}`,
      name: entry.name,
      status: normalizeJutsuStatus(entry.status),
      cause: undefined,
      class: entry.class,
      notes: entry.notes,
    })),
    chakra_pool:
      sheet.chakraPoolMax !== null ? { current: sheet.chakraPoolMax, max: sheet.chakraPoolMax } : undefined,
    relationships: sheet.relationships,
    current_state_location: sheet.currentStateLocation ?? undefined,
    current_state_condition: sheet.currentStateCondition ?? undefined,
    current_state_chakra: sheet.currentStateChakra ?? undefined,
    current_state_notes: sheet.currentStateNotes,
  };
}
