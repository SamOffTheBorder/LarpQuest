import { describe, expect, it } from 'vitest';

import { stripGmNotes } from '@/lib/markdown/gm-notes';

import {
  buildSpeakerTagPrompt,
  buildStoredSpeakerTags,
  promptLines,
  numberProseLines,
  parseStoredSpeakerTags,
  sanitizeSpeakerTags,
  speakerTagsResultSchema,
  speakerTagsSchema,
} from '@/lib/engine/speaker-tags';

describe('speaker tag schema', () => {
  it('accepts valid { line_index, speaker } tags', () => {
    const parsed = speakerTagsSchema.safeParse([
      { line_index: 0, speaker: 'Kestrel' },
      { line_index: 4, speaker: '  Mara  ' },
    ]);

    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data[1]?.speaker).toBe('Mara');
  });

  it('rejects a negative, fractional or missing index and an empty speaker', () => {
    expect(speakerTagsSchema.safeParse([{ line_index: -1, speaker: 'A' }]).success).toBe(false);
    expect(speakerTagsSchema.safeParse([{ line_index: 1.5, speaker: 'A' }]).success).toBe(false);
    expect(speakerTagsSchema.safeParse([{ speaker: 'A' }]).success).toBe(false);
    expect(speakerTagsSchema.safeParse([{ line_index: 1, speaker: '   ' }]).success).toBe(false);
  });

  it('wraps the array in an object for the model root', () => {
    expect(speakerTagsResultSchema.safeParse({ tags: [] }).success).toBe(true);
    expect(speakerTagsResultSchema.safeParse([]).success).toBe(false);
  });
});

describe('numbered prose', () => {
  const prose = ['"Hello," said Kestrel.', '', '**GM note:** secret twist', 'still the note', '', '"Bye."'].join(
    '\n',
  );

  it('keeps original indexes and skips blank lines', () => {
    expect(numberProseLines('a\n\nb')).toBe('0: a\n2: b');
  });

  it('drops GM-note paragraphs from the prompt but keeps later indexes', () => {
    const numbered = numberProseLines(prose);

    expect(numbered).not.toContain('secret twist');
    expect(numbered).not.toContain('still the note');
    expect(numbered).toContain('0: "Hello," said Kestrel.');
    expect(numbered).toContain('5: "Bye."');
  });

  it('masks a GM note continued after a whitespace-only line, as the canonical detector does', () => {
    const tricky = '"Hi," said A.\n\n**GM note:** x\n   \nsecret line\n\n"Bye," said B.';

    expect(stripGmNotes(tricky)).not.toContain('secret line');
    expect(numberProseLines(tricky)).not.toContain('secret line');
    expect(numberProseLines(tricky)).not.toContain('GM note');
    expect(promptLines(tricky).map((l) => l.index)).toEqual([0, 6]);
  });

  it('puts the chapter and known names in the prompt', () => {
    const prompt = buildSpeakerTagPrompt({ prose, knownCharacters: [{ name: 'Kestrel', aliases: ['The Hawk'] }] });

    expect(prompt).toContain('Kestrel (also called: The Hawk)');
    expect(prompt).toContain('0: "Hello,"');
  });
});

describe('sanitizing and reading tags', () => {
  it('drops tags on lines that were not sent (GM or blank lines)', () => {
    const prose = '"A," said X.\n\n**GM note:** hidden\n\n"B," said Y.';
    const sent = new Set(promptLines(prose).map((l) => l.index));

    const out = sanitizeSpeakerTags(
      [
        { line_index: 0, speaker: 'X' },
        { line_index: 2, speaker: 'Leak' },
        { line_index: 3, speaker: 'Blank' },
        { line_index: 4, speaker: 'Y' },
      ],
      sent,
    );

    expect(out.map((t) => t.speaker)).toEqual(['X', 'Y']);
  });

  it('treats tags stored with a different prose hash as absent', () => {
    const stored = buildStoredSpeakerTags('old prose', [{ line_index: 0, speaker: 'A' }]);

    expect(parseStoredSpeakerTags(stored, 'old prose')).toEqual([{ line_index: 0, speaker: 'A' }]);
    expect(parseStoredSpeakerTags(stored, 'edited prose')).toBeNull();
    expect(parseStoredSpeakerTags(stored)).toEqual([{ line_index: 0, speaker: 'A' }]);
    // Legacy tags stored without a hash stay readable.
    expect(parseStoredSpeakerTags([{ line_index: 0, speaker: 'A' }], 'anything')).toEqual([
      { line_index: 0, speaker: 'A' },
    ]);
  });

  it('drops out-of-range and duplicate indexes and sorts', () => {
    const out = sanitizeSpeakerTags(
      [
        { line_index: 3, speaker: 'B' },
        { line_index: 1, speaker: 'A' },
        { line_index: 3, speaker: 'C' },
        { line_index: 99, speaker: 'D' },
      ],
      new Set([0, 1, 2, 3, 4]),
    );

    expect(out).toEqual([
      { line_index: 1, speaker: 'A' },
      { line_index: 3, speaker: 'B' },
    ]);
  });

  it('is null-safe: old chapters and malformed values read as no tags', () => {
    expect(parseStoredSpeakerTags(null)).toBeNull();
    expect(parseStoredSpeakerTags(undefined)).toBeNull();
    expect(parseStoredSpeakerTags({ nope: true })).toBeNull();
    expect(parseStoredSpeakerTags([{ line_index: 2, speaker: 'A' }])).toEqual([
      { line_index: 2, speaker: 'A' },
    ]);
  });
});
