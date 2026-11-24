import type { ReactNode } from 'react';

import { renderNarrativeMarkdown } from '@/lib/markdown/render-narrative';
import { extractGmNotes, gmNoteBody, type GmNote } from '@/lib/markdown/gm-notes';

/**
 * Renders a published chapter's narration for reading.
 *
 * Chapter text is real Markdown (headings, bold, blockquotes, lists, `* * *`
 * scene breaks). `renderNarrativeMarkdown` turns it into HTML, escaping any
 * raw HTML the model emitted; the classes below style that HTML into
 * comfortable long-form reading — serif face, ~15.6px at `leading-7`, capped
 * at a `68ch` measure, with headings, blockquotes, lists and rules given
 * their own rhythm. An `<hr>` (from `* * *` / `---`) renders as a centered
 * spaced glyph rather than a hard line.
 *
 * `**GM note …:**` paragraphs are always removed from the reading prose. When
 * `showGmNotes` is set (owner/GM on the story page), each note is rendered as
 * a collapsed "GM note" aside at the position it occupied; otherwise it is
 * simply gone, with nothing marking where it was.
 */

const NARRATIVE_CLASSES = [
  'max-w-[68ch] font-serif text-[0.975rem] leading-7 text-foreground/90',
  '[&_p]:my-4 first:[&_p]:mt-0 [&_p]:hyphens-auto',
  '[&_strong]:font-semibold [&_strong]:text-foreground',
  '[&_em]:italic',
  '[&_h1]:font-heading [&_h1]:mt-8 [&_h1]:mb-3 [&_h1]:text-xl [&_h1]:font-semibold [&_h1]:text-foreground',
  '[&_h2]:font-heading [&_h2]:mt-8 [&_h2]:mb-3 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-foreground',
  '[&_h3]:font-heading [&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-foreground',
  'first:[&_h1]:mt-0 first:[&_h2]:mt-0 first:[&_h3]:mt-0',
  '[&_ul]:my-4 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1',
  '[&_blockquote]:my-4 [&_blockquote]:border-l-2 [&_blockquote]:border-primary/40 [&_blockquote]:pl-4 [&_blockquote]:text-foreground/80 [&_blockquote_p]:my-2',
  '[&_a]:underline [&_a]:decoration-muted-foreground/50 [&_a]:underline-offset-2',
  '[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.85em]',
  '[&_hr]:my-8 [&_hr]:border-0 [&_hr]:text-center [&_hr]:text-muted-foreground',
  "[&_hr]:before:content-['✳'] [&_hr]:before:tracking-[0.5em] [&_hr]:before:text-lg",
].join(' ');

function ProseBlock({ markdown, className }: { markdown: string; className?: string | undefined }) {
  if (markdown.trim().length === 0) {
    return null;
  }
  return (
    <div
      data-search-prose=""
      className={[NARRATIVE_CLASSES, className ?? ''].join(' ').trim()}
      dangerouslySetInnerHTML={{ __html: renderNarrativeMarkdown(markdown) }}
    />
  );
}

function GmNoteAside({ note }: { note: GmNote }) {
  return (
    <details className="my-4 max-w-[68ch] rounded-md border border-dashed border-muted-foreground/40 bg-muted/30 px-3 py-2 text-sm">
      <summary className="cursor-pointer select-none font-medium text-muted-foreground">
        GM note
      </summary>
      <div
        className="mt-2 text-muted-foreground [&_p]:my-2 [&_strong]:font-semibold"
        dangerouslySetInnerHTML={{ __html: renderNarrativeMarkdown(gmNoteBody(note.text)) }}
      />
    </details>
  );
}

/**
 * Split cleaned prose immediately before the first `## …`/`# …` heading whose
 * text matches `heading`. Returns `[before, fromHeadingOn]`; if no such
 * heading is found, everything is `before`.
 */
function splitBeforeHeading(prose: string, heading: string): [string, string] {
  const lines = prose.split('\n');
  const target = heading.trim();
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i]!.match(/^#{1,6}\s+(.+?)\s*$/);
    if (m !== null && m[1]!.trim() === target) {
      return [lines.slice(0, i).join('\n'), lines.slice(i).join('\n')];
    }
  }
  return [prose, ''];
}

export function ChapterProse({
  children,
  className,
  showGmNotes = false,
}: {
  children: string;
  className?: string;
  /** Owner/GM only: render each GM note as a collapsed aside at its anchor. */
  showGmNotes?: boolean;
}) {
  const { cleanedProse, notes } = extractGmNotes(children);

  if (!showGmNotes || notes.length === 0) {
    return <ProseBlock markdown={cleanedProse} className={className} />;
  }

  const topNotes = notes.filter((n) => n.anchor.kind === 'top');
  const endNotes = notes.filter((n) => n.anchor.kind === 'end');
  const headingNotes = notes.filter(
    (n): n is GmNote & { anchor: { kind: 'before-heading'; heading: string } } =>
      n.anchor.kind === 'before-heading',
  );

  // Walk the prose, peeling off each `before-heading` note's segment in order.
  const segments: ReactNode[] = [];
  let rest = cleanedProse;
  headingNotes.forEach((note, index) => {
    const [before, fromHeading] = splitBeforeHeading(rest, note.anchor.heading);
    if (before.trim().length > 0) {
      segments.push(<ProseBlock key={`seg-${index}`} markdown={before} className={className} />);
    }
    segments.push(<GmNoteAside key={`note-${index}`} note={note} />);
    rest = fromHeading;
  });
  if (rest.trim().length > 0) {
    segments.push(<ProseBlock key="seg-last" markdown={rest} className={className} />);
  }

  return (
    <div>
      {topNotes.map((note, i) => (
        <GmNoteAside key={`top-${i}`} note={note} />
      ))}
      {segments}
      {endNotes.map((note, i) => (
        <GmNoteAside key={`end-${i}`} note={note} />
      ))}
    </div>
  );
}
