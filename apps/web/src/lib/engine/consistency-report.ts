import 'server-only';

import { assertMember, holdsRole } from '@/lib/engine/membership';
import { buildConsistencyFlags, type DisplayFlag } from './rule-visibility';
import { createServiceRoleClient } from '@/lib/supabase/server';

/**
 * Read-only consistency report (consistency-report capability): a chapter's
 * validation flags and a story's proposal history. RLS already restricts
 * both `chapters` and `proposals` to story members, so these are plain reads
 * with an application-level membership check for a consistent error shape —
 * role filtering for private flag details; every member sees the generic report
 * here (the override action, not the report itself, is where owner/gm gets
 * more than a player).
 */

export type Severity = 'block' | 'warn' | 'log';

export type ValidationFlag = DisplayFlag;

export interface ChapterValidationReport {
  chapterId: string;
  turnNumber: number;
  /** Empty means "evaluated, no issues" — distinct from a chapter published
   * before this phase, which has no report at all (see below). */
  flags: ValidationFlag[];
  /** False for a chapter published before Phase 6 — its validation_report
   * column was never populated, so there is nothing to distinguish "clean"
   * from "not yet evaluated" without this flag. */
  evaluated: boolean;
}

export class ChapterNotFoundError extends Error {
  constructor(readonly chapterId: string) {
    super(`Chapter ${chapterId} not found.`);
    this.name = 'ChapterNotFoundError';
  }
}

export async function getChapterValidationReport(
  chapterId: string,
  userId: string,
): Promise<ChapterValidationReport> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('chapters')
    .select('id, story_id, turn_number, validation_report')
    .eq('id', chapterId)
    .maybeSingle();

  if (error !== null) {
    throw new Error(`Failed to read chapter: ${error.message}`);
  }

  if (data === null) {
    throw new ChapterNotFoundError(chapterId);
  }

  await assertMember(data.story_id, userId);

  const canSeePrivate = await holdsRole(data.story_id, userId, ['owner', 'gm']);
  let privateFlags: unknown = [];
  if (canSeePrivate && Array.isArray(data.validation_report) && data.validation_report.some((entry) => typeof entry === 'object' && entry !== null && 'gm_only' in entry && entry.gm_only === true)) {
    const detail = await supabase.from('chapter_private_flags').select('flags').eq('chapter_id', chapterId).maybeSingle();
    if (detail.error) throw new Error(`Failed to read private flags: ${detail.error.message}`);
    privateFlags = detail.data?.flags ?? [];
  }
  return {
    chapterId: data.id,
    turnNumber: data.turn_number,
    flags: buildConsistencyFlags(data.validation_report, privateFlags, canSeePrivate),
    evaluated: data.validation_report !== null,
  };
}

export interface ProposalHistoryEntry {
  id: string;
  entityId: string | null;
  proposal: string;
  verdict: 'allow' | 'allow_with_limits' | 'reject' | null;
  reasoning: string | null;
  gmOverride: boolean;
  createdAt: string;
}

export async function getStoryProposalHistory(
  storyId: string,
  userId: string,
): Promise<ProposalHistoryEntry[]> {
  await assertMember(storyId, userId);

  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('proposals')
    .select('id, entity_id, proposal, verdict, reasoning, gm_override, created_at')
    .eq('story_id', storyId)
    .order('created_at', { ascending: false });

  if (error !== null) {
    throw new Error(`Failed to list proposals: ${error.message}`);
  }

  return data.map((row) => ({
    id: row.id,
    entityId: row.entity_id,
    proposal: row.proposal,
    verdict: row.verdict as ProposalHistoryEntry['verdict'],
    reasoning: row.reasoning,
    gmOverride: row.gm_override,
    createdAt: row.created_at,
  }));
}
