import { describe, expect, it } from 'vitest';

import { extractGmNotes, gmNoteBody, stripGmNotes } from '@/lib/markdown/gm-notes';

const TOP_NOTE_CHAPTER = `**GM note on this chapter's shape:** Five threads. Sammy's hospital-room visitor resolves. Player choices below.

---

## I. The Name in the Doorway — Sammy

The voice said his name.

## II. What's Actually Out There — Noah

Noah went looking.`;

const MID_SECTION_NOTE_CHAPTER = `## I. Three Days Out — Sammy

They should have been closer to done.

**GM note on this chapter's shape:** Tamarii's fight remains exactly where ch. 39 left it — untouched this chapter.

## II. The Ambush — Sammy

It came from the treeline.`;

describe('extractGmNotes', () => {
  it('recognizes a note at the chapter top', () => {
    const { cleanedProse, notes } = extractGmNotes(TOP_NOTE_CHAPTER);
    expect(notes).toHaveLength(1);
    expect(notes[0]?.anchor).toEqual({ kind: 'top' });
    expect(notes[0]?.text).toContain('Five threads');
    expect(cleanedProse).not.toContain('GM note on this chapter');
    expect(cleanedProse).toContain('## I. The Name in the Doorway');
  });

  it('anchors a mid-section note before the heading that follows it', () => {
    const { cleanedProse, notes } = extractGmNotes(MID_SECTION_NOTE_CHAPTER);
    expect(notes).toHaveLength(1);
    expect(notes[0]?.anchor).toEqual({
      kind: 'before-heading',
      heading: 'II. The Ambush — Sammy',
    });
    expect(cleanedProse).not.toContain('GM note on this chapter');
    expect(cleanedProse).toContain('They should have been closer to done.');
    expect(cleanedProse).toContain('## II. The Ambush — Sammy');
  });

  it('handles a chapter with two notes', () => {
    const two = `**GM note on this chapter's shape:** Opening note.

## I. First

Prose.

**GM note:** A second, terser note.

## II. Second

More prose.`;
    const { notes } = extractGmNotes(two);
    expect(notes).toHaveLength(2);
    expect(notes[0]?.anchor).toEqual({ kind: 'top' });
    expect(notes[1]?.anchor).toEqual({ kind: 'before-heading', heading: 'II. Second' });
  });

  it('leaves a note-free chapter untouched', () => {
    const plain = `## I. A Section\n\nJust prose.\n\n## II. Another\n\nMore prose.`;
    const { cleanedProse, notes } = extractGmNotes(plain);
    expect(notes).toEqual([]);
    expect(cleanedProse).toBe(plain);
  });

  it('tolerates casing and spacing variation in the lead-in', () => {
    const varied = `**  gm NOTE, structural:  ** whatever follows.

## Section

Prose.`;
    const { notes } = extractGmNotes(varied);
    expect(notes).toHaveLength(1);
    expect(notes[0]?.anchor).toEqual({ kind: 'top' });
  });

  it('anchors a trailing note (no following heading) to the end', () => {
    const trailing = `## I. Only Section\n\nProse here.\n\n**GM note:** wrap-up thought.`;
    const { notes } = extractGmNotes(trailing);
    expect(notes[0]?.anchor).toEqual({ kind: 'end' });
  });

  it('stripGmNotes equals extractGmNotes(...).cleanedProse', () => {
    expect(stripGmNotes(TOP_NOTE_CHAPTER)).toBe(extractGmNotes(TOP_NOTE_CHAPTER).cleanedProse);
    expect(stripGmNotes(MID_SECTION_NOTE_CHAPTER)).toBe(
      extractGmNotes(MID_SECTION_NOTE_CHAPTER).cleanedProse,
    );
  });

  it('gmNoteBody drops the lead-in', () => {
    expect(gmNoteBody("**GM note on this chapter's shape:** Five threads.")).toBe('Five threads.');
  });
});
