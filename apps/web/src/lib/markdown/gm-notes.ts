/**
 * GM notes in chapter prose.
 *
 * An imported campaign chapter can carry `**GM note on this chapter's shape:**
 * …` paragraphs — a GM's out-of-fiction structural reasoning — at the top of
 * the chapter or between sections. They are not story: they must not render
 * inline for readers, and they must not enter any model's context.
 *
 * This module recognizes those paragraphs, returns the prose with them
 * removed, and reports where each one sat so the reader UI can re-anchor it as
 * an aside. Pure — a function of the prose string only. `chapters.prose` in
 * storage is never touched; callers apply this at render / prompt time.
 */

export type GmNoteAnchor =
  | { kind: 'top' }
  | { kind: 'before-heading'; heading: string }
  | { kind: 'end' };

export interface GmNote {
  anchor: GmNoteAnchor;
  /** The note paragraph, verbatim, including its `**GM note …:**` lead-in. */
  text: string;
}

export interface ExtractedGmNotes {
  /** The prose with every recognized GM-note paragraph removed. */
  cleanedProse: string;
  notes: GmNote[];
}

/** A paragraph is a GM note when it opens with a bold `GM note … :` lead-in. */
export const GM_NOTE_LEAD_IN = /^\*\*\s*GM note[^\n*]*:\s*\*\*/i;
const HEADING = /^#{1,6}\s+(.+?)\s*$/;

function splitParagraphs(prose: string): string[] {
  return prose.replace(/\r\n/g, '\n').split(/\n{2,}/);
}

export function extractGmNotes(prose: string): ExtractedGmNotes {
  const paragraphs = splitParagraphs(prose);
  const notes: GmNote[] = [];
  const kept: string[] = [];

  // A note is anchored to `top` while every paragraph seen so far has itself
  // been a note (or blank); once real prose appears, a later note anchors to
  // the heading it precedes, or to `end` if none follows.
  let onlyNotesSoFar = true;

  paragraphs.forEach((paragraph, index) => {
    const trimmed = paragraph.trim();

    if (trimmed.length === 0) {
      return;
    }

    if (GM_NOTE_LEAD_IN.test(trimmed)) {
      let anchor: GmNoteAnchor;
      if (onlyNotesSoFar) {
        anchor = { kind: 'top' };
      } else {
        const nextHeading = paragraphs
          .slice(index + 1)
          .map((p) => p.trim().match(HEADING))
          .find((m): m is RegExpMatchArray => m !== null && m !== undefined);
        anchor = nextHeading
          ? { kind: 'before-heading', heading: nextHeading[1]! }
          : { kind: 'end' };
      }
      notes.push({ anchor, text: trimmed });
      return;
    }

    onlyNotesSoFar = false;
    kept.push(paragraph.trim());
  });

  return { cleanedProse: kept.join('\n\n'), notes };
}

export function stripGmNotes(prose: string): string {
  return extractGmNotes(prose).cleanedProse;
}

/** The note text with its `**GM note …:**` lead-in removed, for display. */
export function gmNoteBody(text: string): string {
  return text.replace(GM_NOTE_LEAD_IN, '').trim();
}
