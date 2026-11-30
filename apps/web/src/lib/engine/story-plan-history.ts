import 'server-only';

import { requireRole } from '@/lib/engine/membership';
import { fallbackName, getUsernames } from '@/lib/engine/profiles';
import { createServiceRoleClient } from '@/lib/supabase/server';

/**
 * Read side of `story_plan_edits`: the before/after record of premise and
 * story-plan (arc plan) edits. Owner/GM only: both subtrees hold GM-private
 * material, and the table's select policy says the same.
 *
 * `target` is a storage label ('premise' | 'arc_plan'), not a genre or media
 * type, so branching on it is not a genre conditional.
 */

export type PlanEditTarget = 'premise' | 'arc_plan';

export interface BeatStatusChange {
  arcName: string;
  beatIndex: number;
  from: string;
  to: string;
}

export interface PlanEditSummary {
  /** Premise: the section keys whose value changed. */
  sectionsChanged: string[];
  /** Arc plan: arc names added, removed, or changed (beat status changes are listed separately). */
  arcsAdded: string[];
  arcsRemoved: string[];
  arcsChanged: string[];
  beatStatusChanges: BeatStatusChange[];
}

export interface StoryPlanEdit {
  id: string;
  createdAt: string;
  target: PlanEditTarget;
  source: string;
  editorId: string | null;
  editorName: string | null;
  before: unknown;
  after: unknown;
  summary: PlanEditSummary;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

function emptySummary(): PlanEditSummary {
  return { sectionsChanged: [], arcsAdded: [], arcsRemoved: [], arcsChanged: [], beatStatusChanges: [] };
}

/** Which premise section keys differ between two premise subtrees. */
export function summarizePremiseEdit(before: unknown, after: unknown): PlanEditSummary {
  const b = isRecord(before) ? before : {};
  const a = isRecord(after) ? after : {};
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])];
  return { ...emptySummary(), sectionsChanged: keys.filter((key) => !same(b[key], a[key])) };
}

function arcsByName(plan: unknown): Map<string, Record<string, unknown>> {
  const map = new Map<string, Record<string, unknown>>();
  if (Array.isArray(plan)) {
    for (const arc of plan) {
      if (isRecord(arc) && typeof arc.name === 'string') map.set(arc.name, arc);
    }
  }
  return map;
}

function beatsOf(arc: Record<string, unknown>): Record<string, unknown>[] {
  return Array.isArray(arc.beats) ? arc.beats.filter(isRecord) : [];
}

/** Which arcs were added, removed or changed (by arc name), and which beats changed status. */
export function summarizeArcPlanEdit(before: unknown, after: unknown): PlanEditSummary {
  const b = arcsByName(before);
  const a = arcsByName(after);
  const summary = emptySummary();

  for (const name of a.keys()) if (!b.has(name)) summary.arcsAdded.push(name);
  for (const name of b.keys()) if (!a.has(name)) summary.arcsRemoved.push(name);
  for (const [name, arcAfter] of a) {
    const arcBefore = b.get(name);
    if (!arcBefore || same(arcBefore, arcAfter)) continue;
    summary.arcsChanged.push(name);
    const beatsBefore = beatsOf(arcBefore);
    beatsOf(arcAfter).forEach((beat, beatIndex) => {
      const prior = beatsBefore[beatIndex];
      if (prior && prior.status !== beat.status) {
        summary.beatStatusChanges.push({
          arcName: name,
          beatIndex,
          from: String(prior.status ?? ''),
          to: String(beat.status ?? ''),
        });
      }
    });
  }
  return summary;
}

/**
 * Newest-first premise and story-plan edits for one story. Owner/GM only; the
 * role is checked before any read.
 */
export async function listStoryPlanEdits(
  storyId: string,
  userId: string,
  limit = 50,
): Promise<StoryPlanEdit[]> {
  await requireRole(storyId, userId, ['owner', 'gm']);

  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('story_plan_edits')
    .select('id, target, source, editor_id, before_value, after_value, created_at')
    .eq('story_id', storyId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error !== null) {
    throw new Error(`Failed to list plan edits: ${error.message}`);
  }

  const editorIds = [...new Set(data.map((row) => row.editor_id).filter((id): id is string => id !== null))];
  const names = editorIds.length > 0 ? await getUsernames(editorIds) : new Map<string, string>();

  return data.map((row) => {
    const target: PlanEditTarget = row.target === 'premise' ? 'premise' : 'arc_plan';
    return {
      id: row.id,
      createdAt: row.created_at,
      target,
      source: row.source,
      editorId: row.editor_id,
      editorName: row.editor_id === null ? null : (names.get(row.editor_id) ?? fallbackName(row.editor_id)),
      before: row.before_value,
      after: row.after_value,
      summary:
        target === 'premise'
          ? summarizePremiseEdit(row.before_value, row.after_value)
          : summarizeArcPlanEdit(row.before_value, row.after_value),
    };
  });
}
