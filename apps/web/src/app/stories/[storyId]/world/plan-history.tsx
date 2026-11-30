import type { StoryPlanEdit } from '@/lib/engine/story-plan-history';

/**
 * GM-only "Plan history": one collapsed entry per premise or story-plan edit,
 * with the before and after text. Server-rendered and read-only (no restore).
 */

const SECTION_LABELS: Record<string, string> = {
  tldr: 'Summary',
  setting: 'Setting',
  openingSituation: 'Opening situation',
  toneGuidance: 'Tone guidance',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function premiseText(value: unknown, key: string): string {
  const text = isRecord(value) ? value[key] : undefined;
  return typeof text === 'string' && text.length > 0 ? text : '(empty)';
}

/** Arc and beat lines for one plan snapshot. */
export function planLines(value: unknown): string[] {
  if (!Array.isArray(value) || value.length === 0) return ['(no arcs)'];
  const lines: string[] = [];
  for (const arc of value) {
    if (!isRecord(arc)) continue;
    const flags = [arc.visibility, arc.active === false ? 'inactive' : null].filter(
      (flag): flag is string => typeof flag === 'string',
    );
    lines.push(`${String(arc.name)}${flags.length > 0 ? ` (${flags.join(', ')})` : ''}: ${String(arc.summary ?? '')}`);
    if (Array.isArray(arc.beats)) {
      for (const beat of arc.beats) {
        if (isRecord(beat)) lines.push(`  - [${String(beat.status)}] ${String(beat.summary ?? '')}`);
      }
    }
  }
  return lines;
}

function whoText(edit: StoryPlanEdit): string {
  if (edit.source === 'beat_check') return 'Beat check (automatic)';
  if (edit.source === 'story_creation') return 'Story creation (automatic)';
  return edit.editorName ?? 'Unknown editor';
}

function changedText(edit: StoryPlanEdit): string {
  const s = edit.summary;
  if (edit.target === 'premise') {
    return s.sectionsChanged.map((key) => SECTION_LABELS[key] ?? key).join(', ') || 'No section text changed';
  }
  const parts: string[] = [];
  if (s.arcsAdded.length > 0) parts.push(`added ${s.arcsAdded.join(', ')}`);
  if (s.arcsRemoved.length > 0) parts.push(`removed ${s.arcsRemoved.join(', ')}`);
  if (s.arcsChanged.length > 0) parts.push(`changed ${s.arcsChanged.join(', ')}`);
  for (const change of s.beatStatusChanges) {
    parts.push(`${change.arcName} beat ${change.beatIndex + 1}: ${change.from} to ${change.to}`);
  }
  return parts.join('; ') || 'No arc changes';
}

function Snapshot({ label, lines }: { label: string; lines: string[] }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <pre className="whitespace-pre-wrap rounded-md bg-muted/40 p-2 text-xs">{lines.join('\n')}</pre>
    </div>
  );
}

export function PlanHistory({ edits }: { edits: StoryPlanEdit[] }) {
  return (
    <section aria-labelledby="plan-history-heading" className="flex flex-col gap-3">
      <h3 id="plan-history-heading" className="text-base font-semibold">Plan history</h3>
      {edits.length === 0 ? (
        <p className="text-sm text-muted-foreground">No premise or story-plan edits recorded yet.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {edits.map((edit) => {
            const when = new Date(edit.createdAt).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
            return (
              <li key={edit.id}>
                <details className="rounded-md border p-3 text-sm">
                  <summary className="cursor-pointer">
                    {when} &middot; {whoText(edit)} &middot; {edit.target === 'premise' ? 'Premise' : 'Story plan'}
                    {' '}&middot; {changedText(edit)}
                  </summary>
                  <div className="mt-3 flex flex-col gap-3">
                    {edit.target === 'premise' ? (
                      edit.summary.sectionsChanged.map((key) => (
                        <div key={key} className="flex flex-col gap-2">
                          <p className="text-xs font-semibold">{SECTION_LABELS[key] ?? key}</p>
                          <Snapshot label="Before" lines={[premiseText(edit.before, key)]} />
                          <Snapshot label="After" lines={[premiseText(edit.after, key)]} />
                        </div>
                      ))
                    ) : (
                      <>
                        <Snapshot label="Before" lines={planLines(edit.before)} />
                        <Snapshot label="After" lines={planLines(edit.after)} />
                      </>
                    )}
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
