import { createHash } from 'node:crypto';

import { z } from 'zod';

import { untrustedSections, withUntrustedPreamble } from '@/lib/ai/untrusted';
import { maskGmNotes } from '@/lib/engine/private-content-check/prepare';

/**
 * Per-line speaker tags.
 *
 * After a chapter is published, one structured call labels who speaks each
 * dialogue line. The tags are stored on `chapters.speaker_tags` and read by
 * the Voice Lab before any heuristic attribution (a later task).
 *
 * `line_index` is a 0-based index into `prose.split(/\r?\n/)` of the STORED
 * prose, so a reader needs no knowledge of GM notes or markdown stripping to
 * line the tags up. GM-note paragraphs are blanked in the prompt (they must not
 * enter a model's context) but keep their line numbers.
 *
 * Pure module: no database, no model call. `speaker-extraction.ts` runs it.
 */

export const speakerTagSchema = z.object({
  line_index: z.number().int().min(0),
  speaker: z.string().trim().min(1).max(120),
});

export type SpeakerTag = z.infer<typeof speakerTagSchema>;

export const speakerTagsSchema = z.array(speakerTagSchema).max(5000);

/** The shape the model is asked for: a JSON object, because the root must be one. */
export const speakerTagsResultSchema = z.object({ tags: speakerTagsSchema });

/** The model's tag output could not be validated after the gateway's one retry. */
export class SpeakerTagError extends Error {
  constructor(override readonly cause: unknown) {
    super('The speaker tagger could not produce usable tags.');
    this.name = 'SpeakerTagError';
  }
}

const SPEAKER_TAG_INSTRUCTIONS = [
  'You label who speaks each line of dialogue in a story chapter.',
  '',
  'The chapter is given as numbered lines ("<index>: <text>"). For every line',
  'that contains spoken dialogue (text in quotation marks), produce one tag:',
  'the line index and the name of the character who speaks it.',
  '',
  'Rules:',
  '- When the speaker is a character listed under Known characters, use that',
  '  character main name (the text before any parenthesis) exactly as listed;',
  '  names in parentheses are aliases of the same character. Otherwise use the',
  '  name the chapter gives them.',
  '- If a line has several speakers, tag the first one.',
  '- If you cannot tell who speaks a line, or the speaker has no name, omit',
  '  that line. Never guess and never invent a name.',
  '- Do not tag narration, headings or lines without dialogue.',
  '- Use only line indexes that appear in the chapter.',
  '',
  'Respond with JSON only: {"tags": [{"line_index", "speaker"}]}',
].join('\n');

export const SPEAKER_TAG_SYSTEM_PROMPT = withUntrustedPreamble(SPEAKER_TAG_INSTRUCTIONS);

/** Split stored prose into the lines `line_index` counts. */
export function splitProseLines(prose: string): string[] {
  return prose.split(/\r?\n/);
}

export interface PromptLine {
  index: number;
  text: string;
}

/**
 * The lines actually sent to the model: GM-note paragraphs are masked with the
 * canonical detector (`maskGmNotes`, which keeps line positions) and blank or
 * masked lines are skipped. Every kept line keeps its original index.
 */
export function promptLines(prose: string): PromptLine[] {
  const masked = splitProseLines(maskGmNotes(prose));
  const original = splitProseLines(prose);
  const out: PromptLine[] = [];

  masked.forEach((line, index) => {
    if (line.trim().length > 0) {
      out.push({ index, text: original[index] ?? line });
    }
  });

  return out;
}

/** The numbered chapter text for the prompt. */
export function numberProseLines(prose: string): string {
  return promptLines(prose)
    .map((line) => `${line.index}: ${line.text}`)
    .join('\n');
}

/** One Known characters entry: the name, then any aliases in parentheses. */
export function formatKnownCharacter(character: {
  name: string;
  aliases: readonly string[] | null;
}): string {
  const aliases = (character.aliases ?? []).map((a) => a.trim()).filter((a) => a.length > 0);
  return aliases.length > 0 ? `${character.name} (also called: ${aliases.join(', ')})` : character.name;
}

export interface BuildSpeakerTagPromptArgs {
  prose: string;
  knownCharacters: readonly { name: string; aliases: readonly string[] | null }[];
}

export function buildSpeakerTagPrompt(args: BuildSpeakerTagPromptArgs): string {
  const names =
    args.knownCharacters.length > 0
      ? args.knownCharacters.map(formatKnownCharacter).join('\n')
      : '(none yet)';

  return [
    untrustedSections([
      { heading: 'Chapter', untrusted: numberProseLines(args.prose) },
      { heading: 'Known characters', untrusted: names },
    ]),
    'Tag the speaker of each dialogue line.',
  ].join('\n\n');
}

/**
 * Drop tags the model got wrong in ways the schema cannot see: an index that was
 * not one of the lines sent in the prompt (out of range, blank, or a GM-note
 * line), or a second tag for a line already tagged (first wins). A bad index is
 * noise, not a reason to discard the rest.
 */
export function sanitizeSpeakerTags(
  tags: readonly SpeakerTag[],
  sentIndexes: ReadonlySet<number>,
): SpeakerTag[] {
  const seen = new Set<number>();
  const out: SpeakerTag[] = [];

  for (const tag of tags) {
    if (!sentIndexes.has(tag.line_index) || seen.has(tag.line_index)) {
      continue;
    }

    seen.add(tag.line_index);
    out.push({ line_index: tag.line_index, speaker: tag.speaker.trim() });
  }

  return out.sort((a, b) => a.line_index - b.line_index);
}

/** SHA-256 (hex) of the stored prose, kept with the tags to detect drift. */
export function hashProse(prose: string): string {
  return createHash('sha256').update(prose, 'utf8').digest('hex');
}

/** The jsonb value stored in `chapters.speaker_tags`. */
export function buildStoredSpeakerTags(
  prose: string,
  tags: readonly SpeakerTag[],
): { prose_sha256: string; tags: SpeakerTag[] } {
  return { prose_sha256: hashProse(prose), tags: [...tags] };
}

const storedSpeakerTagsSchema = z.object({
  prose_sha256: z.string().min(1),
  tags: speakerTagsSchema,
});

/**
 * Null-safe read of a stored `speaker_tags` value. Old chapters have null; a
 * malformed value is treated as absent rather than thrown on. Two stored shapes
 * are accepted: `{ prose_sha256, tags }` (current) and a bare tag array (stored
 * before the hash existed, no drift check possible). When `prose` is given and
 * the stored hash does not match it, the tags are stale and read as absent.
 */
export function parseStoredSpeakerTags(value: unknown, prose?: string): SpeakerTag[] | null {
  if (value === null || value === undefined) {
    return null;
  }

  const legacy = speakerTagsSchema.safeParse(value);

  if (legacy.success) {
    return legacy.data;
  }

  const parsed = storedSpeakerTagsSchema.safeParse(value);

  if (!parsed.success) {
    return null;
  }

  if (prose !== undefined && parsed.data.prose_sha256 !== hashProse(prose)) {
    return null;
  }

  return parsed.data.tags;
}
