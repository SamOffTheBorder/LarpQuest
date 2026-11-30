import 'server-only';

import { callStructured, embedText, StructuredOutputError, EmbeddingError, type BudgetGuard, type UsageRecorder } from '@/lib/ai/gateway';
import type { ModelConfig } from '@/lib/ai/roles';
import { ARC_SUMMARY_SYSTEM_PROMPT, buildArcSummaryPrompt, type ArcChapterSummaryInput } from '@/lib/memory/prompts';
import { arcSummaryResultSchema, type RetrievalBias } from '@/lib/memory/schemas';
import { isLiveChapter } from '@/lib/memory/live-chapters';
import { toVectorLiteral } from '@/lib/memory/generate';
import { resolveStoryApiKey } from '@/lib/ai/api-key';
import { createServiceRoleClient } from '@/lib/supabase/server';

/**
 * Arc compaction (build plan Part 6.4).
 *
 * Beyond ~50 chapters, one summary per 10-15 chapter arc keeps distant-history
 * retrieval from growing linearly with story length. Threshold and arc size
 * are hardcoded, not per-universe policy — the build plan gives them as
 * approximate constants, not a tunable (design.md open question).
 */

export const ARC_COMPACTION_THRESHOLD_CHAPTERS = 50;
export const ARC_SIZE_CHAPTERS = 12;

/** Character budget for a code-built arc summary (model-call-reduction 2.5a). */
export const ARC_SUMMARY_CHAR_BUDGET = 2400;
const ARC_FALLBACK_CHARS = 300;

/**
 * One chapter's stored summary text. Callers pass live chapters only (select
 * through `onlyLiveChapters`); rows that carry non-live markers are dropped
 * here as well, so a hidden, archived or rolled-back chapter cannot leak in.
 * The text is the chapter summary (what happened, `Involved:`, `Changed:`),
 * never prose and never GM notes.
 */
export interface ArcSummaryBuildChapter extends ArcChapterSummaryInput {
  hidden_at?: string | null;
  archived_at?: string | null;
  rolled_back_at?: string | null;
}

function parseChapterSummary(summary: string): { happened: string; changes: string[] } | null {
  const lines = summary
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  const first = lines[0];
  if (first === undefined || /^(Involved|Changed):/i.test(first)) return null;
  const changedLine = lines.find((line) => /^Changed:/i.test(line));
  const changes =
    changedLine === undefined
      ? []
      : changedLine
          .replace(/^Changed:\s*/i, '')
          .split(';')
          .map((clause) => clause.trim())
          .filter((clause) => clause.length > 0);
  return { happened: first, changes };
}

/**
 * Pure, deterministic arc summary built without a model call. Chapters are
 * ordered by turn number; each emits `Ch N: <what happened>` plus its
 * changes, a change clause already emitted by an earlier chapter is dropped,
 * and the result is trimmed to `ARC_SUMMARY_CHAR_BUDGET` keeping the latest
 * chapters. An unparseable summary contributes its first 300 characters with
 * whitespace collapsed. Not wired into the compaction path yet (2.5b).
 */
export type ArcSummaryTextResult =
  | { status: 'ok'; text: string }
  | { status: 'empty'; reason: 'no_live_chapters' | 'no_content' };

export const ARC_TRUNCATION_MARKER = ' [truncated]';

/** Cut to `max` characters on a word boundary, ending with the marker. */
function truncateEntry(entry: string, max: number): string {
  const room = max - ARC_TRUNCATION_MARKER.length;
  const cut = entry.slice(0, room);
  const boundary = cut.lastIndexOf(' ');
  const head = boundary > 0 ? cut.slice(0, boundary) : cut;
  return `${head.trimEnd()}${ARC_TRUNCATION_MARKER}`;
}

export function buildArcSummaryText(chapters: readonly ArcSummaryBuildChapter[]): ArcSummaryTextResult {
  const ordered = chapters
    .filter((chapter) => isLiveChapter(chapter))
    .slice()
    .sort((a, b) => a.turnNumber - b.turnNumber);
  if (ordered.length === 0) return { status: 'empty', reason: 'no_live_chapters' };
  const seen = new Set<string>();
  const entries: string[] = [];
  for (const chapter of ordered) {
    const parsed = parseChapterSummary(chapter.summary);
    if (parsed === null) {
      const collapsed = chapter.summary.replace(/\s+/g, ' ').trim().slice(0, ARC_FALLBACK_CHARS);
      if (collapsed.length > 0) entries.push(`Ch ${chapter.turnNumber}: ${collapsed}`);
      continue;
    }
    const fresh = parsed.changes.filter((clause) => {
      const key = clause.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    entries.push(
      `Ch ${chapter.turnNumber}: ${parsed.happened}${fresh.length > 0 ? ` Changed: ${fresh.join('; ')}` : ''}`,
    );
  }
  const kept: string[] = [];
  let used = 0;
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    const entry = entries[i] as string;
    const cost = entry.length + (kept.length > 0 ? 1 : 0);
    if (used + cost > ARC_SUMMARY_CHAR_BUDGET) {
      // The latest entry alone is over budget: keep a truncated copy, never nothing.
      if (kept.length === 0) kept.unshift(truncateEntry(entry, ARC_SUMMARY_CHAR_BUDGET));
      break;
    }
    kept.unshift(entry);
    used += cost;
  }
  if (kept.length === 0) return { status: 'empty', reason: 'no_content' };
  return { status: 'ok', text: kept.join('\n') };
}

export interface ArcRange {
  fromChapter: number;
  toChapter: number;
}

/**
 * True exactly when `currentTurnNumber` is the chapter that closes an arc
 * past the compaction threshold — pure function of the chapter count, no
 * database read, so it is trivially testable at every boundary.
 */
export function shouldCompactArc(currentTurnNumber: number): ArcRange | null {
  if (currentTurnNumber < ARC_COMPACTION_THRESHOLD_CHAPTERS) {
    return null;
  }

  const chaptersPastThreshold = currentTurnNumber - ARC_COMPACTION_THRESHOLD_CHAPTERS + 1;

  if (chaptersPastThreshold % ARC_SIZE_CHAPTERS !== 0) {
    return null;
  }

  const toChapter = currentTurnNumber;
  const fromChapter = toChapter - ARC_SIZE_CHAPTERS + 1;

  return { fromChapter, toChapter };
}

export type ArcSummaryOutcome =
  | { status: 'complete'; summary: string; embedding: number[] }
  | { status: 'failed'; error: string };

export interface GenerateArcSummaryArgs {
  storyId: string;
  fromChapter: number;
  toChapter: number;
  chapterSummaries: readonly ArcChapterSummaryInput[];
  modelConfig: ModelConfig | null | undefined;
  retrievalBias: RetrievalBias;
  usage: UsageRecorder;
  budget: BudgetGuard;
}

/**
 * Generates and persists one arc summary. Reads chapter summaries as input,
 * never full prose — an arc summary compresses summaries, matching Part 6.4's
 * "retrieve at arc granularity for distant history."
 */
export async function generateArcSummary(args: GenerateArcSummaryArgs): Promise<ArcSummaryOutcome> {
  let deps: { apiKey: string; usage: UsageRecorder; budget: BudgetGuard };
  let summaryText: string;
  try {
    deps = {
      apiKey: (await resolveStoryApiKey(args.storyId)).key,
      usage: args.usage,
      budget: args.budget,
    };
    const result = await callStructured(deps, {
      role: 'summarizer',
      modelConfig: args.modelConfig,
      systemPrompt: ARC_SUMMARY_SYSTEM_PROMPT,
      userPrompt: buildArcSummaryPrompt(args.chapterSummaries, args.retrievalBias),
      schema: arcSummaryResultSchema,
      storyId: args.storyId,
    });

    summaryText = result.data.summary;
  } catch (error) {
    if (error instanceof StructuredOutputError) {
      return { status: 'failed', error: error.message };
    }
    const message = error instanceof Error ? error.message : String(error);
    return { status: 'failed', error: message };
  }

  let embedding: number[];
  try {
    const embedded = await embedText(deps, {
      modelConfig: args.modelConfig,
      text: summaryText,
      storyId: args.storyId,
    });
    embedding = embedded.embedding;
  } catch (error) {
    if (error instanceof EmbeddingError) {
      return { status: 'failed', error: error.message };
    }
    const message = error instanceof Error ? error.message : String(error);
    return { status: 'failed', error: message };
  }

  const supabase = createServiceRoleClient();
  await supabase.from('arc_summaries').insert({
    story_id: args.storyId,
    from_chapter: args.fromChapter,
    to_chapter: args.toChapter,
    summary: summaryText,
    embedding: toVectorLiteral(embedding),
  });

  return { status: 'complete', summary: summaryText, embedding };
}
