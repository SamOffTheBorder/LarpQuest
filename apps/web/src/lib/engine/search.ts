import 'server-only';

import { createClient, createServiceRoleClient } from '@/lib/supabase/server';
import { narrativeSearchText, playerSafeChapterSnippets } from '@/lib/search/narrative';
import { contextSnippets, groupResults, headlineParts, matchRanges, searchQuery, type SnippetPart } from '@/lib/search/text';

/**
 * Full-text search (Phase 8 — full-text-search capability).
 *
 * A separate, user-facing keyword surface built on Postgres tsvector/GIN —
 * it does not read or reuse Phase 4's embedding columns, which serve context
 * assembly instead. Membership is checked inside `search_story` itself
 * (security definer, reading `auth.uid()`) — this must run under the
 * caller's own session, never the service-role client, exactly like
 * `invites.ts`'s `joinViaInvite`: a service-role call carries no user
 * session, so `auth.uid()` would resolve to null and `is_story_member`
 * would always reject. Only the RPC uses the session. Once it succeeds
 * (which proves membership), chapter text is read with the service role,
 * because the `chapters` policies call helpers `authenticated` cannot execute.
 */

export interface SearchResult {
  kind: 'chapter' | 'entity';
  id: string;
  title: string;
  snippet: string;
  rank: number;
  turnNumber: number | null;
  hitCount: number;
  snippets: SnippetPart[][];
}

interface SearchStoryRow {
  kind: string;
  id: string;
  title: string;
  snippet: string;
  rank: number;
}

/**
 * Search a story's chapters and entities. Membership is enforced by
 * `search_story`'s own internal `is_story_member` check against the caller's
 * session — a non-member call raises, which surfaces here as a thrown error
 * rather than an empty result, so a caller can distinguish "no matches" from
 * "not allowed to search this story."
 */
export async function searchStory(
  storyId: string,
  query: string,
  /** Owner/GM only. Defaults to the safe non-GM behaviour. */
  options: { isGM?: boolean } = {},
): Promise<SearchResult[]> {
  const isGM = options.isGM === true;
  query = searchQuery(query);
  if (!query) return [];
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('search_story', { p_story_id: storyId, p_query: query });

  if (error !== null) {
    if (error.message.includes('not a member')) throw new SearchForbiddenError();
    throw new Error(`Search failed: ${error.message}`);
  }

  const rows = (data ?? []) as SearchStoryRow[];
  const ids = rows.filter((row) => row.kind === 'chapter').map((row) => row.id);
  const chapters = new Map<string, { turn_number: number; prose: string; summary: string | null }>();
  if (ids.length) {
    // Defend in depth: search_story also excludes these chapters. Membership
    // was proven by the RPC above; this read is scoped to the story and the
    // returned ids, and excludes hidden/archived/rolled-back chapters.
    const { data: matches, error: chapterError } = await createServiceRoleClient().from('chapters')
      .select('id, turn_number, prose, summary').eq('story_id', storyId).in('id', ids)
      .is('hidden_at', null).is('archived_at', null).is('rolled_back_at', null);
    if (chapterError) throw new Error(`Search failed: ${chapterError.message}`);
    for (const chapter of matches ?? []) chapters.set(chapter.id, chapter);
  }
  return groupResults(rows.flatMap((row): SearchResult[] => {
    const base = { ...row, kind: row.kind as SearchResult['kind'], turnNumber: null, hitCount: 0, snippets: [headlineParts(row.snippet)] };
    if (row.kind === 'entity') return [base];
    const chapter = chapters.get(row.id);
    if (!chapter) return [];
    if (!isGM) {
      // The database headline can quote raw prose (GM notes included) when a
      // chapter has no summary, so a player never sees it for a chapter.
      const safe = playerSafeChapterSnippets(chapter.prose, chapter.summary ?? null, query);
      if (safe.snippets === null) return [];
      const { heading } = narrativeSearchText(chapter.prose);
      return [{ ...base, snippet: '', turnNumber: chapter.turn_number,
        title: `Chapter ${chapter.turn_number}${heading ? ` — ${heading}` : ''}`,
        hitCount: safe.hitCount, snippets: safe.snippets }];
    }
    const { text, heading } = narrativeSearchText(chapter.prose);
    const snippets = contextSnippets(text, query);
    return [{ ...base, turnNumber: chapter.turn_number,
      title: `Chapter ${chapter.turn_number}${heading ? ` — ${heading}` : ''}`,
      hitCount: matchRanges(text, query).length,
      snippets: snippets.length ? snippets : base.snippets }];
  }));
}

export class SearchForbiddenError extends Error {
  constructor() { super('not a member of this story'); }
}
