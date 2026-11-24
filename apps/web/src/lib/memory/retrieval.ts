import 'server-only';

import { embedText, type BudgetGuard, type UsageRecorder } from '@/lib/ai/gateway';
import type { ModelConfig } from '@/lib/ai/roles';
import { toVectorLiteral } from '@/lib/memory/generate';
import { resolveStoryApiKey } from '@/lib/ai/api-key';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { arcTouchesNonLive, NON_LIVE_CHAPTER_FILTER } from '@/lib/memory/live-chapters';

/**
 * Top-K summary retrieval by vector similarity.
 *
 * One function, no branch on universe, genre, or media type — retrieval_bias
 * only ever shapes the *content* of summaries upstream, when they are
 * generated (memory/prompts.ts), never this function's ranking logic. See
 * the context-assembly spec's "Retrieval respects universe-supplied bias
 * without branching on it."
 *
 * Chapters within the recent window are excluded by the caller
 * (context.ts's dedupe-by-turnNumber), not here — this function always
 * returns its full top-K by similarity, scoped to one story.
 *
 * Hidden, archived and rolled-back chapters are excluded here, after the RPC:
 * match_chapter_summaries / match_arc_summaries do not filter them (see
 * openspec/changes/model-call-reduction/drafts/). The RPCs are over-fetched so
 * filtering still leaves up to k results. Exclusion is by turn number, so a
 * turn number shared by a live and a non-live chapter is dropped (conservative).
 * An arc summary spanning any non-live chapter is dropped whole.
 */

const OVERFETCH = 3;

export interface RetrievedSummary {
  turnNumber: number;
  arcRange?: { fromChapter: number; toChapter: number };
  summary: string;
  similarity: number;
}

export interface RetrieveRelevantSummariesArgs {
  storyId: string;
  queryText: string;
  k: number;
  modelConfig: ModelConfig | null | undefined;
  usage: UsageRecorder;
  budget: BudgetGuard;
}

export async function retrieveRelevantSummaries(
  args: RetrieveRelevantSummariesArgs,
): Promise<RetrievedSummary[]> {
  if (args.k <= 0) {
    return [];
  }

  const { embedding } = await embedText(
    { apiKey: (await resolveStoryApiKey(args.storyId)).key, usage: args.usage, budget: args.budget },
    { modelConfig: args.modelConfig, text: args.queryText, storyId: args.storyId },
  );

  const queryEmbedding = toVectorLiteral(embedding);
  const supabase = createServiceRoleClient();

  const [chapterMatches, arcMatches, nonLive] = await Promise.all([
    supabase.rpc('match_chapter_summaries', {
      p_story_id: args.storyId,
      p_query_embedding: queryEmbedding,
      p_match_count: args.k * OVERFETCH,
    }),
    supabase.rpc('match_arc_summaries', {
      p_story_id: args.storyId,
      p_query_embedding: queryEmbedding,
      p_match_count: args.k * OVERFETCH,
    }),
    supabase.from('chapters').select('turn_number').eq('story_id', args.storyId).or(NON_LIVE_CHAPTER_FILTER),
  ]);

  if (nonLive.error !== null) {
    throw new Error(`Failed to read non-live chapters: ${nonLive.error.message}`);
  }
  const nonLiveTurnNumbers = new Set<number>((nonLive.data ?? []).map((row) => row.turn_number));

  if (chapterMatches.error !== null) {
    throw new Error(`Failed to match chapter summaries: ${chapterMatches.error.message}`);
  }

  if (arcMatches.error !== null) {
    throw new Error(`Failed to match arc summaries: ${arcMatches.error.message}`);
  }

  const chapterResults: RetrievedSummary[] = chapterMatches.data
    .filter((row) => !nonLiveTurnNumbers.has(row.turn_number))
    .map((row) => ({
    turnNumber: row.turn_number,
    summary: row.summary,
    similarity: row.similarity,
  }));

  const arcResults: RetrievedSummary[] = arcMatches.data
    .filter((row) => !arcTouchesNonLive({ fromChapter: row.from_chapter, toChapter: row.to_chapter }, nonLiveTurnNumbers))
    .map((row) => ({
    turnNumber: row.to_chapter,
    arcRange: { fromChapter: row.from_chapter, toChapter: row.to_chapter },
    summary: row.summary,
    similarity: row.similarity,
  }));

  return [...chapterResults, ...arcResults]
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, args.k);
}
