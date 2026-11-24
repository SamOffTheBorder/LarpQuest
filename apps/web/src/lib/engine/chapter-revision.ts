import 'server-only';

import { streamNarration } from '@/lib/ai/gateway';
import { createBudgetGuard } from '@/lib/ai/spend';
import { createUsageRecorder } from '@/lib/ai/usage';
import { resolveStoryApiKey } from '@/lib/ai/api-key';
import { newFenceNonce, untrustedSections } from '@/lib/ai/untrusted';
import { stripGmNotes } from '@/lib/markdown/gm-notes';
import { assembleContext, type ContextEntity } from '@/lib/engine/context';
import { requireRole } from '@/lib/engine/membership';
import { resolveTurnMode } from '@/lib/engine/turn-modes';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { onlyLiveChapters } from '@/lib/memory/live-chapters';
import {
  ChapterArchivedError,
  ChapterNotFoundError,
  editChapterProse,
  type EditChapterProseResult,
} from '@/lib/engine/chapters';
import type { ModelConfig } from '@/lib/ai/roles';

/**
 * In-place narrator revision of a published chapter.
 *
 * The owner/GM gives a free-text instruction; the `narrator` role rewrites
 * the chapter's prose against the same context the story would assemble for a
 * turn (minus player submissions), plus that instruction; the result replaces
 * the existing chapter's prose through `editChapterProse` — the same
 * reverse-diffs / re-queue-extraction transaction a manual edit uses. Same
 * row, same turn number. Submissions are never read-modified or deleted.
 *
 * The model is resolved from `stories.model_config` for the `narrator` role
 * (never hardcoded), and `streamNarration` writes the `usage_log` row even on
 * a billed failure. A failed or empty generation leaves the chapter's prose
 * untouched and throws `NarratorRevisionError`.
 */

export class NarratorRevisionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NarratorRevisionError';
  }
}

interface RevisionChapterRow {
  id: string;
  story_id: string;
  turn_number: number;
  turn_mode: string;
  prose: string;
  turn_id: string | null;
  archived_at: string | null;
}

interface RevisionStoryRow {
  title: string;
  model_config: ModelConfig | null;
  world_ledger: Record<string, unknown> | null;
  turn_config: unknown;
  content_rating: string;
  conflict_policy: string;
}

function readToneDirectives(turnConfig: unknown): string | null {
  if (turnConfig === null || typeof turnConfig !== 'object') return null;
  const value = (turnConfig as Record<string, unknown>).tone_directives;
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export async function reviseChapterWithNarrator(
  chapterId: string,
  userId: string,
  storyId: string,
  instruction: string,
): Promise<EditChapterProseResult> {
  await requireRole(storyId, userId, ['owner', 'gm']);

  const supabase = createServiceRoleClient();

  const { data: chapterData, error: chapterError } = await supabase
    .from('chapters')
    .select('id, story_id, turn_number, turn_mode, prose, turn_id, archived_at')
    .eq('id', chapterId)
    .maybeSingle();

  if (chapterError !== null) {
    throw new Error(`Failed to read chapter: ${chapterError.message}`);
  }
  if (chapterData === null) {
    throw new ChapterNotFoundError(chapterId);
  }

  const chapter = chapterData as RevisionChapterRow;

  if (chapter.story_id !== storyId) {
    throw new ChapterNotFoundError(chapterId);
  }
  if (chapter.archived_at !== null) {
    throw new ChapterArchivedError(chapterId);
  }

  const [storyResult, entityResult, priorChaptersResult] = await Promise.all([
    supabase
      .from('stories')
      .select('title, model_config, world_ledger, turn_config, content_rating, conflict_policy')
      .eq('id', storyId)
      .single(),
    supabase.from('entities').select('id, type, name, status, data').eq('story_id', storyId),
    onlyLiveChapters(
      supabase.from('chapters').select('turn_number, prose').eq('story_id', storyId),
    )
      .lt('turn_number', chapter.turn_number)
      .order('turn_number', { ascending: false })
      .limit(5),
  ]);

  if (storyResult.error !== null) {
    throw new Error(`Failed to read story: ${storyResult.error.message}`);
  }
  if (entityResult.error !== null) {
    throw new Error(`Failed to read entities: ${entityResult.error.message}`);
  }
  if (priorChaptersResult.error !== null) {
    throw new Error(`Failed to read prior chapters: ${priorChaptersResult.error.message}`);
  }

  const story = storyResult.data as RevisionStoryRow;
  const modelConfig = (story.model_config ?? null) as ModelConfig | null;

  const entities: ContextEntity[] = entityResult.data.map((row) => ({
    id: row.id,
    type: row.type,
    name: row.name,
    status: row.status,
    data: (row.data ?? {}) as Record<string, unknown>,
  }));

  // Newest-first from the query; assembly wants oldest-first.
  const recentChapters = priorChaptersResult.data
    .map((row) => ({ turnNumber: row.turn_number, prose: row.prose }))
    .reverse();

  const mode = resolveTurnMode(chapter.turn_mode);

  // The base prompt: the same assembled context a turn would get, with no
  // player actions (a revision is not a turn), followed by the chapter being
  // revised and the owner's instruction.
  const assembled = assembleContext({
    story: {
      title: story.title,
      toneDirectives: readToneDirectives(story.turn_config),
      worldLedger: (story.world_ledger ?? {}) as Record<string, unknown>,
    },
    turn: {
      turnNumber: chapter.turn_number,
      mode: chapter.turn_mode,
      sceneSetup: null,
    },
    entities,
    recentChapters,
    submissions: [],
    fenceNonce: newFenceNonce(),
  });

  const userPrompt = [
    assembled.prompt,
    untrustedSections([
      // A GM note is not prose to revise — strip it from what the narrator
      // sees (gm-notes capability). `recentChapters` above are already
      // stripped via assembleContext's renderChapter.
      { heading: `Chapter ${chapter.turn_number} — current text`, untrusted: stripGmNotes(chapter.prose) },
      { heading: 'Revision instruction', untrusted: instruction },
    ]),
    'Rewrite the chapter to satisfy the revision instruction while staying consistent with the state and prior chapters above. Output only the revised chapter prose — no preamble, no notes.',
  ].join('\n\n');

  let result;
  try {
    result = await streamNarration(
      {
        apiKey: (await resolveStoryApiKey(storyId)).key,
        usage: createUsageRecorder(storyId, userId),
        budget: createBudgetGuard(storyId, userId),
      },
      {
        modelConfig,
        systemPrompt: mode.systemPrompt({
          contentRating: story.content_rating,
          conflictPolicy: story.conflict_policy,
        }),
        userPrompt,
        onChunk: () => {
          // No live progress surface for a one-shot revision.
        },
      },
    );
  } catch (error) {
    throw new NarratorRevisionError(
      error instanceof Error ? error.message : 'The narrator revision call failed.',
    );
  }

  if (!result.completed || result.prose.trim().length === 0) {
    throw new NarratorRevisionError(
      result.prose.trim().length === 0
        ? result.failureReason ?? 'The narrator returned no prose for the revision.'
        : result.failureReason ??
            (result.finishReason === 'length'
              ? 'The narrator reached its output limit before completing the revision.'
              : 'The narration stream ended before completing the revision.'),
    );
  }

  // Funnel through the same in-place edit path a manual edit uses: reverse the
  // chapter's still-clean diffs, swap the prose, re-queue extraction.
  return editChapterProse(chapterId, userId, storyId, result.prose.trim());
}
