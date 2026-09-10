'use server';

import { revalidatePath } from 'next/cache';

import { requireUser } from '@/lib/auth';
import {
  archiveChapter,
  deleteChapter,
  deleteOrphanTurn,
  editChapterProse,
  restoreChapter,
  rollbackChapter,
} from '@/lib/engine/chapters';
import { reviseChapterWithNarrator } from '@/lib/engine/chapter-revision';

export type RollbackActionState = {
  status: 'idle' | 'error' | 'done';
  message?: string;
  reversedCount?: number;
  conflictCount?: number;
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.';
}

function revalidateStory(storyId: string): void {
  revalidatePath(`/stories/${storyId}`);
  revalidatePath(`/stories/${storyId}/archive`);
}

export async function rollbackChapterAction(
  storyId: string,
  chapterId: string,
): Promise<RollbackActionState> {
  const user = await requireUser();

  try {
    const result = await rollbackChapter(chapterId, user.id, storyId);
    revalidateStory(storyId);

    return {
      status: 'done',
      reversedCount: result.reversedCount,
      conflictCount: result.conflicts.length,
    };
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
}

export type DeleteChapterActionState = {
  status: 'idle' | 'error' | 'done';
  message?: string;
  reversedCount?: number;
  conflictCount?: number;
};

export async function deleteChapterAction(
  storyId: string,
  chapterId: string,
): Promise<DeleteChapterActionState> {
  const user = await requireUser();

  try {
    const result = await deleteChapter(chapterId, user.id, storyId);
    revalidateStory(storyId);

    return {
      status: 'done',
      reversedCount: result.reversedCount,
      conflictCount: result.conflictCount,
    };
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
}

export type ChapterLifecycleActionState = {
  status: 'idle' | 'error' | 'done';
  message?: string;
};

export async function archiveChapterAction(
  storyId: string,
  chapterId: string,
): Promise<ChapterLifecycleActionState> {
  const user = await requireUser();

  try {
    await archiveChapter(chapterId, user.id, storyId);
    revalidateStory(storyId);
    return { status: 'done' };
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
}

export async function restoreChapterAction(
  storyId: string,
  chapterId: string,
): Promise<ChapterLifecycleActionState> {
  const user = await requireUser();

  try {
    await restoreChapter(chapterId, user.id, storyId);
    revalidateStory(storyId);
    return { status: 'done' };
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
}

export async function deleteOrphanTurnAction(
  storyId: string,
  turnId: string,
): Promise<ChapterLifecycleActionState> {
  const user = await requireUser();

  try {
    await deleteOrphanTurn(turnId, user.id, storyId);
    revalidateStory(storyId);
    return { status: 'done' };
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
}

export type EditChapterProseActionState = {
  status: 'idle' | 'error' | 'done';
  message?: string;
  reversedCount?: number;
  conflictCount?: number;
  changed?: boolean;
};

const MAX_PROSE_CHARS = 200_000;
const MAX_INSTRUCTION_CHARS = 4_000;

export async function editChapterProseAction(
  storyId: string,
  chapterId: string,
  prose: string,
): Promise<EditChapterProseActionState> {
  const user = await requireUser();

  const trimmed = prose.trim();
  if (trimmed.length === 0) {
    return { status: 'error', message: 'Chapter prose cannot be empty.' };
  }
  if (prose.length > MAX_PROSE_CHARS) {
    return {
      status: 'error',
      message: `Chapter prose is too long (${prose.length} chars, max ${MAX_PROSE_CHARS}).`,
    };
  }

  try {
    const result = await editChapterProse(chapterId, user.id, storyId, prose);
    revalidateStory(storyId);
    return {
      status: 'done',
      reversedCount: result.reversedCount,
      conflictCount: result.conflictCount,
      changed: result.changed,
    };
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
}

export async function reviseChapterAction(
  storyId: string,
  chapterId: string,
  instruction: string,
): Promise<EditChapterProseActionState> {
  const user = await requireUser();

  const trimmed = instruction.trim();
  if (trimmed.length === 0) {
    return { status: 'error', message: 'A revision instruction is required.' };
  }
  if (instruction.length > MAX_INSTRUCTION_CHARS) {
    return {
      status: 'error',
      message: `Revision instruction is too long (${instruction.length} chars, max ${MAX_INSTRUCTION_CHARS}).`,
    };
  }

  try {
    const result = await reviseChapterWithNarrator(chapterId, user.id, storyId, trimmed);
    revalidateStory(storyId);
    return {
      status: 'done',
      reversedCount: result.reversedCount,
      conflictCount: result.conflictCount,
      changed: result.changed,
    };
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
}
