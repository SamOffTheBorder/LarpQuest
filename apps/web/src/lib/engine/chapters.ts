import 'server-only';

import { assertMember, isOwner, listMembers, requireRole } from '@/lib/engine/membership';
import { createServiceRoleClient } from '@/lib/supabase/server';

export interface Chapter {
  id: string;
  turnId: string | null;
  turnNumber: number;
  turnMode: string;
  prose: string;
  entityIds: string[];
  publishedAt: string;
  /** Measured successful narrator time. Null for imports and legacy rows. */
  generationDurationMs: number | null;
  extractionStatus: string;
  rolledBackAt: string | null;
  hiddenAt: string | null;
  hiddenBy: string | null;
  archivedAt: string | null;
  archivedBy: string | null;
}

interface ChapterRow {
  id: string;
  turn_id: string | null;
  turn_number: number;
  turn_mode: string;
  prose: string;
  entity_ids: string[];
  published_at: string;
  generation_duration_ms: number | null;
  extraction_status: string;
  rolled_back_at: string | null;
  hidden_at: string | null;
  hidden_by: string | null;
  archived_at: string | null;
  archived_by: string | null;
}

function toChapter(row: ChapterRow): Chapter {
  return {
    id: row.id,
    turnId: row.turn_id ?? null,
    turnNumber: row.turn_number,
    turnMode: row.turn_mode,
    prose: row.prose,
    entityIds: row.entity_ids ?? [],
    publishedAt: row.published_at,
    generationDurationMs: row.generation_duration_ms ?? null,
    extractionStatus: row.extraction_status,
    rolledBackAt: row.rolled_back_at,
    hiddenAt: row.hidden_at,
    hiddenBy: row.hidden_by,
    archivedAt: row.archived_at,
    archivedBy: row.archived_by,
  };
}

const CHAPTER_COLUMNS =
  'id, turn_id, turn_number, turn_mode, prose, entity_ids, published_at, generation_duration_ms, extraction_status, rolled_back_at, hidden_at, hidden_by, archived_at, archived_by';

export interface RollbackConflict {
  entityId: string;
  field: string;
}

export interface DeleteChapterResult {
  reversedCount: number;
  conflictCount: number;
}

export interface EditChapterProseResult {
  reversedCount: number;
  conflictCount: number;
  changed: boolean;
}

export interface OrphanTurn {
  id: string;
  turnNumber: number;
  createdAt: string;
}

export interface StoryArchiveView {
  archivedChapters: Chapter[];
  orphanTurns: OrphanTurn[];
}

export interface RollbackResult {
  reversedCount: number;
  conflicts: RollbackConflict[];
}

export class ChapterNotFoundError extends Error {
  constructor(readonly chapterId: string) {
    super(`Chapter ${chapterId} not found.`);
    this.name = 'ChapterNotFoundError';
  }
}

export class AlreadyRolledBackError extends Error {
  constructor(readonly chapterId: string) {
    super(`Chapter ${chapterId} was already rolled back.`);
    this.name = 'AlreadyRolledBackError';
  }
}

/** A chapter must be archived before it can be purged. */
export class ChapterNotArchivedError extends Error {
  constructor(readonly chapterId: string) {
    super(`Chapter ${chapterId} must be archived before it can be permanently deleted.`);
    this.name = 'ChapterNotArchivedError';
  }
}

/** An archived chapter cannot be edited in place until it is restored. */
export class ChapterArchivedError extends Error {
  constructor(readonly chapterId: string) {
    super(`Chapter ${chapterId} is archived — restore it before editing.`);
    this.name = 'ChapterArchivedError';
  }
}

/** Archive / restore preconditions (already archived, or not archived). */
export class ChapterArchiveStateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ChapterArchiveStateError';
  }
}

/**
 * Chapters in chronological order. A chapter an owner/GM has hidden (see
 * hideChapter) is omitted for everyone else. An archived chapter (see
 * archiveChapter) is omitted for *everyone*, owner included — it lives only
 * in the archive view until restored. Neither filter touches the row or
 * anything derived from it.
 */
export async function listChapters(storyId: string, userId: string): Promise<Chapter[]> {
  await assertMember(storyId, userId);

  const members = await listMembers(storyId, userId);
  const isManager = members.some(
    (member) => member.userId === userId && (member.role === 'owner' || member.role === 'gm'),
  );

  const supabase = createServiceRoleClient();
  let query = supabase
    .from('chapters')
    .select(CHAPTER_COLUMNS)
    .eq('story_id', storyId)
    .is('archived_at', null)
    .order('turn_number', { ascending: true });

  if (!isManager) {
    query = query.is('hidden_at', null);
  }

  const { data, error } = await query;

  if (error !== null) {
    throw new Error(`Failed to list chapters: ${error.message}`);
  }

  return data.map(toChapter);
}

/**
 * Entity ids whose durable state was changed by each displayed chapter.
 *
 * `entity_history` is the authoritative relevance signal after extraction;
 * the chapter's prompt-context `entity_ids` can include unrelated active
 * entities. This is one member-gated, batched read for the whole story page.
 */
export async function listChapterRelevantEntityIds(
  storyId: string,
  userId: string,
  chapterIds: string[],
): Promise<Map<string, string[]>> {
  await assertMember(storyId, userId);

  const relevantByChapter = new Map<string, string[]>();
  if (chapterIds.length === 0) return relevantByChapter;

  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('entity_history')
    .select('chapter_id, entity_id')
    .eq('story_id', storyId)
    .in('chapter_id', chapterIds);

  if (error !== null) {
    throw new Error(`Failed to list chapter-relevant entities: ${error.message}`);
  }

  for (const row of data) {
    if (row.chapter_id === null) continue;
    const current = relevantByChapter.get(row.chapter_id) ?? [];
    if (!current.includes(row.entity_id)) current.push(row.entity_id);
    relevantByChapter.set(row.chapter_id, current);
  }

  return relevantByChapter;
}

/**
 * Reverse a chapter's entity effects. The chapter itself stays visible —
 * only its entity_history rows are reversed, via compensating rows written by
 * the `rollback_chapter` database function. A field a later change has since
 * touched is reported as a conflict rather than overwritten.
 */
export async function rollbackChapter(
  chapterId: string,
  userId: string,
  storyId: string,
): Promise<RollbackResult> {
  if (!(await isOwner(storyId, userId))) {
    throw new ChapterNotFoundError(chapterId);
  }

  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.rpc('rollback_chapter', {
    p_chapter_id: chapterId,
    p_user_id: userId,
  });

  if (error !== null) {
    if (error.message.includes('already been rolled back') || error.message.includes('already rolled back')) {
      throw new AlreadyRolledBackError(chapterId);
    }
    if (error.code === 'PGRST116' || error.message.includes('not found')) {
      throw new ChapterNotFoundError(chapterId);
    }
    throw new Error(`Failed to roll back chapter: ${error.message}`);
  }

  const rows = data ?? [];

  return {
    reversedCount: rows.filter((row) => row.outcome === 'reversed').length,
    conflicts: rows
      .filter((row) => row.outcome === 'conflict')
      .map((row) => ({ entityId: row.entity_id, field: row.field })),
  };
}

/**
 * Delete a chapter and everything derived from it. Owner only.
 *
 * Unlike `rollbackChapter`, which keeps the prose visible, this removes the
 * row outright — for a chapter that is not a narrative record worth keeping
 * (an import stub, a turn played by mistake). Entity effects are reversed
 * first via compensating history rows (unless already rolled back), then the
 * chapter is deleted and `stories.current_turn` is recomputed. See the
 * `delete_chapter` database function.
 */
export async function deleteChapter(
  chapterId: string,
  userId: string,
  storyId: string,
): Promise<DeleteChapterResult> {
  if (!(await isOwner(storyId, userId))) {
    throw new ChapterNotFoundError(chapterId);
  }

  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.rpc('delete_chapter', {
    p_chapter_id: chapterId,
    p_user_id: userId,
  });

  if (error !== null) {
    if (error.message.includes('must be archived')) {
      throw new ChapterNotArchivedError(chapterId);
    }
    if (error.code === 'PGRST116' || error.message.includes('not found')) {
      throw new ChapterNotFoundError(chapterId);
    }
    throw new Error(`Failed to delete chapter: ${error.message}`);
  }

  const row = (data ?? [])[0];

  return {
    reversedCount: row?.reversed_count ?? 0,
    conflictCount: row?.conflict_count ?? 0,
  };
}

/**
 * Archive a published chapter — remove it from the reading flow, export,
 * share view, and search for everyone, reversibly. Owner only. Prose, turn
 * number, entity history, and applied state are untouched. See the
 * `archive_chapter` database function.
 */
export async function archiveChapter(
  chapterId: string,
  userId: string,
  storyId: string,
): Promise<void> {
  if (!(await isOwner(storyId, userId))) {
    throw new ChapterNotFoundError(chapterId);
  }

  const supabase = createServiceRoleClient();
  const { error } = await supabase.rpc('archive_chapter', {
    p_chapter_id: chapterId,
    p_user_id: userId,
  });

  if (error !== null) {
    if (error.message.includes('already archived')) {
      throw new ChapterArchiveStateError(`Chapter ${chapterId} is already archived.`);
    }
    if (error.code === 'PGRST116' || error.message.includes('not found')) {
      throw new ChapterNotFoundError(chapterId);
    }
    throw new Error(`Failed to archive chapter: ${error.message}`);
  }
}

/** Restore an archived chapter to the reading flow. Owner only. */
export async function restoreChapter(
  chapterId: string,
  userId: string,
  storyId: string,
): Promise<void> {
  if (!(await isOwner(storyId, userId))) {
    throw new ChapterNotFoundError(chapterId);
  }

  const supabase = createServiceRoleClient();
  const { error } = await supabase.rpc('restore_chapter', {
    p_chapter_id: chapterId,
    p_user_id: userId,
  });

  if (error !== null) {
    if (error.message.includes('not archived')) {
      throw new ChapterArchiveStateError(`Chapter ${chapterId} is not archived.`);
    }
    if (error.code === 'PGRST116' || error.message.includes('not found')) {
      throw new ChapterNotFoundError(chapterId);
    }
    throw new Error(`Failed to restore chapter: ${error.message}`);
  }
}

/**
 * The archive view's data: a story's archived chapters, plus its orphaned
 * turn rows (a `published` turn whose chapter has been purged). Owner only.
 */
export async function getStoryArchiveView(
  storyId: string,
  userId: string,
): Promise<StoryArchiveView> {
  if (!(await isOwner(storyId, userId))) {
    throw new ChapterNotFoundError(storyId);
  }

  const supabase = createServiceRoleClient();

  const [chaptersResult, turnsResult, allChaptersResult] = await Promise.all([
    supabase
      .from('chapters')
      .select(CHAPTER_COLUMNS)
      .eq('story_id', storyId)
      .not('archived_at', 'is', null)
      .order('turn_number', { ascending: true }),
    supabase
      .from('turns')
      .select('id, turn_number, created_at')
      .eq('story_id', storyId)
      .eq('status', 'published')
      .order('turn_number', { ascending: true }),
    supabase.from('chapters').select('turn_number').eq('story_id', storyId),
  ]);

  if (chaptersResult.error !== null) {
    throw new Error(`Failed to list archived chapters: ${chaptersResult.error.message}`);
  }
  if (turnsResult.error !== null) {
    throw new Error(`Failed to list turns: ${turnsResult.error.message}`);
  }
  if (allChaptersResult.error !== null) {
    throw new Error(`Failed to list chapter turn numbers: ${allChaptersResult.error.message}`);
  }

  const chapterTurnNumbers = new Set(allChaptersResult.data.map((row) => row.turn_number));
  const orphanTurns: OrphanTurn[] = turnsResult.data
    .filter((row) => !chapterTurnNumbers.has(row.turn_number))
    .map((row) => ({ id: row.id, turnNumber: row.turn_number, createdAt: row.created_at }));

  return {
    archivedChapters: chaptersResult.data.map(toChapter),
    orphanTurns,
  };
}

/**
 * Permanently delete an orphaned turn row so its turn number becomes free
 * for a new turn. Owner only. See the `delete_orphan_turn` database function.
 */
export async function deleteOrphanTurn(
  turnId: string,
  userId: string,
  storyId: string,
): Promise<void> {
  if (!(await isOwner(storyId, userId))) {
    throw new ChapterNotFoundError(turnId);
  }

  const supabase = createServiceRoleClient();
  const { error } = await supabase.rpc('delete_orphan_turn', {
    p_turn_id: turnId,
    p_user_id: userId,
  });

  if (error !== null) {
    throw new Error(`Failed to delete orphan turn: ${error.message}`);
  }
}

/**
 * Replace a published chapter's prose in place — same row, same turn number.
 * Owner or GM. Reverses the chapter's still-clean entity diffs, marks
 * extraction pending, and re-queues re-extraction, all before returning; the
 * saved prose is readable immediately and re-extraction never blocks it. See
 * the `edit_chapter_prose` database function.
 */
export async function editChapterProse(
  chapterId: string,
  userId: string,
  storyId: string,
  newProse: string,
): Promise<EditChapterProseResult> {
  await requireRole(storyId, userId, ['owner', 'gm']);

  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.rpc('edit_chapter_prose', {
    p_chapter_id: chapterId,
    p_user_id: userId,
    p_new_prose: newProse,
  });

  if (error !== null) {
    if (error.message.includes('is archived')) {
      throw new ChapterArchivedError(chapterId);
    }
    if (error.code === 'PGRST116' || error.message.includes('not found')) {
      throw new ChapterNotFoundError(chapterId);
    }
    throw new Error(`Failed to edit chapter prose: ${error.message}`);
  }

  const row = (data ?? [])[0];

  return {
    reversedCount: row?.reversed_count ?? 0,
    conflictCount: row?.conflict_count ?? 0,
    changed: row?.changed ?? false,
  };
}

async function getChapterStoryId(chapterId: string): Promise<string> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('chapters')
    .select('story_id')
    .eq('id', chapterId)
    .maybeSingle();

  if (error !== null) {
    throw new Error(`Failed to read chapter: ${error.message}`);
  }

  if (data === null) {
    throw new ChapterNotFoundError(chapterId);
  }

  return data.story_id;
}

/**
 * Hide a chapter from non-manager members. Owner/GM only. Nothing about the
 * chapter row or anything derived from it (entity_history, extracted_diffs,
 * validation_report) changes — only what listChapters/export/share-links/
 * search return to a non-manager.
 */
export async function hideChapter(chapterId: string, userId: string): Promise<Chapter> {
  const storyId = await getChapterStoryId(chapterId);
  await requireRole(storyId, userId, ['owner', 'gm']);

  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('chapters')
    .update({ hidden_at: new Date().toISOString(), hidden_by: userId })
    .eq('id', chapterId)
    .select(CHAPTER_COLUMNS)
    .single();

  if (error !== null) {
    throw new Error(`Failed to hide chapter: ${error.message}`);
  }

  return toChapter(data);
}

/** Owner/GM only. Reverses hideChapter. */
export async function unhideChapter(chapterId: string, userId: string): Promise<Chapter> {
  const storyId = await getChapterStoryId(chapterId);
  await requireRole(storyId, userId, ['owner', 'gm']);

  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('chapters')
    .update({ hidden_at: null, hidden_by: null })
    .eq('id', chapterId)
    .select(CHAPTER_COLUMNS)
    .single();

  if (error !== null) {
    throw new Error(`Failed to unhide chapter: ${error.message}`);
  }

  return toChapter(data);
}
