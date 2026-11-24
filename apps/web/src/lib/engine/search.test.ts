import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * search.ts uses the search_story RPC, which enforces
 * membership itself via auth.uid(). The invariant under test here is the
 * client choice (session-bound, not service-role — matching invites.ts's
 * joinViaInvite) and the response mapping, since the membership/ranking
 * logic itself lives in SQL and is not re-tested at this layer.
 */

const state = vi.hoisted(() => ({
  rpcCalls: [] as { name: string; args: Record<string, unknown> }[],
  behavior: 'succeed' as 'succeed' | 'denied' | 'empty',
  chapterCalls: [] as unknown[][],
  chapters: [{ id: 'chapter-1', turn_number: 3, prose: '## Arrival\n\nThe harbor waits. A harbor boat.', summary: null as string | null }],
  chapterError: false,
  sessionTableReads: 0,
}));

vi.mock('server-only', () => ({}));

vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => ({
    from(table: string) {
      state.chapterCalls.push(['from', table]);
      const chain = {
        select(...args: unknown[]) { state.chapterCalls.push(['select', ...args]); return chain; },
        eq(...args: unknown[]) { state.chapterCalls.push(['eq', ...args]); return chain; },
        in(...args: unknown[]) { state.chapterCalls.push(['in', ...args]); return chain; },
        is(...args: unknown[]) { state.chapterCalls.push(['is', ...args]); return chain; },
        then(resolve: (value: unknown) => unknown) { return Promise.resolve({ data: state.chapters, error: state.chapterError ? { message: 'chapter read failed' } : null }).then(resolve); },
      };
      return chain;
    },
  }),
  createClient: async () => ({
    from() { state.sessionTableReads += 1; throw new Error('session client must not read tables'); },
    async rpc(name: string, args: Record<string, unknown>) {
      state.rpcCalls.push({ name, args });

      if (state.behavior === 'denied') {
        return { data: null, error: { message: 'not a member of story story-1' } };
      }

      if (state.behavior === 'empty') {
        return { data: [], error: null };
      }

      return {
        data: [
          { kind: 'chapter', id: 'chapter-1', title: 'Chapter 3', snippet: 'the harbor...', rank: 0.9 },
          { kind: 'entity', id: 'entity-1', title: 'Kestrel', snippet: 'a wary courier', rank: 0.4 },
        ],
        error: null,
      };
    },
  }),
}));

const { searchStory } = await import('@/lib/engine/search');

beforeEach(() => {
  state.rpcCalls.length = 0;
  state.behavior = 'succeed';
  state.chapterCalls.length = 0;
  state.chapters = [{ id: 'chapter-1', turn_number: 3, prose: '## Arrival\n\nThe harbor waits. A harbor boat.', summary: null }];
  state.chapterError = false;
  state.sessionTableReads = 0;
});

describe('searchStory', () => {
  it('calls the search_story RPC under the caller session, not service-role', async () => {
    await searchStory('story-1', 'harbor');

    expect(state.rpcCalls).toEqual([{ name: 'search_story', args: { p_story_id: 'story-1', p_query: 'harbor' } }]);
  });

  it('maps chapter and entity results with their kind discriminator intact', async () => {
    const results = await searchStory('story-1', 'harbor');

    expect(results[0]).toMatchObject({ kind: 'chapter', id: 'chapter-1', title: 'Chapter 3 — Arrival', rank: 0.9, turnNumber: 3, hitCount: 2 });
    expect(results[0]?.snippets[0]?.filter((part) => part.highlighted)).toHaveLength(2);
    expect(results[1]).toMatchObject({ kind: 'entity', id: 'entity-1', title: 'Kestrel', snippet: 'a wary courier', rank: 0.4, turnNumber: null });
  });

  it('returns an empty array rather than throwing when nothing matches', async () => {
    state.behavior = 'empty';

    const results = await searchStory('story-1', 'no matches for this');

    expect(results).toEqual([]);
  });

  it('throws when the RPC denies the caller (non-member)', async () => {
    state.behavior = 'denied';

    await expect(searchStory('story-1', 'harbor')).rejects.toThrow(/not a member/);
    expect(state.chapterCalls).toEqual([]);
  });

  it('reads chapters with the service role, never the session client', async () => {
    await searchStory('story-1', 'harbor');
    expect(state.chapterCalls.length).toBeGreaterThan(0);
    expect(state.sessionTableReads).toBe(0);
  });

  it('a player never gets a hidden chapter or GM notes; the hidden filter is applied to the read', async () => {
    state.chapters = [];
    const results = await searchStory('story-1', 'harbor');
    expect(results.map((r) => r.kind)).toEqual(['entity']);
    expect(state.chapterCalls).toContainEqual(['is', 'hidden_at', null]);
  });

  it('scopes chapter enrichment and excludes hidden, archived and rolled-back rows', async () => {
    await searchStory('story-1', 'harbor');
    expect(state.chapterCalls).toEqual([
      ['from', 'chapters'], ['select', 'id, turn_number, prose, summary'], ['eq', 'story_id', 'story-1'],
      ['in', 'id', ['chapter-1']], ['is', 'hidden_at', null], ['is', 'archived_at', null], ['is', 'rolled_back_at', null],
    ]);
    state.chapters = [];
    expect((await searchStory('story-1', 'harbor')).map((result) => result.kind)).toEqual(['entity']);
  });

  it('GM keeps the escaped RPC fallback for summary-only or stem-only hits', async () => {
    state.chapters[0]!.prose = 'A boat waits.';
    const [chapter] = await searchStory('story-1', 'harbor', { isGM: true });
    expect(chapter?.hitCount).toBe(0);
    expect(chapter?.snippets).toEqual([[{ text: 'the harbor...', highlighted: false }]]);
  });

  it('never shows a player the database headline for a chapter', async () => {
    state.chapters[0]!.prose = 'A boat waits at the quay.';
    const [chapter] = await searchStory('story-1', 'harbor');
    expect(JSON.stringify(chapter?.snippets)).not.toContain('the harbor...');
    expect(chapter?.snippets[0]?.map((part) => part.text).join('')).toContain('A boat waits');
  });

  it('drops a chapter hit for a player when the match is only inside a GM note', async () => {
    state.chapters[0]!.prose = '**GM note on this chapter shape:** the harbor hides the traitor.\n\nA boat waits at the quay.';
    const results = await searchStory('story-1', 'harbor');
    expect(results.map((result) => result.kind)).toEqual(['entity']);
    expect(JSON.stringify(results)).not.toContain('traitor');
  });

  it('keeps stripped-prose matches for a player and uses the summary when only it matches', async () => {
    state.chapters[0]!.prose = '**GM note on this chapter shape:** the harbor hides the traitor.\n\nThe harbor waits.';
    const [withProse] = await searchStory('story-1', 'harbor');
    expect(withProse?.hitCount).toBe(1);
    expect(JSON.stringify(withProse?.snippets)).not.toContain('traitor');
    state.chapters[0]!.prose = '**GM note on this chapter shape:** the harbor hides the traitor.\n\nA boat waits.';
    state.chapters[0]!.summary = 'Arrival at the harbor.';
    const [withSummary] = await searchStory('story-1', 'harbor');
    expect(JSON.stringify(withSummary?.snippets)).toContain('Arrival at the');
    expect(JSON.stringify(withSummary?.snippets)).not.toContain('traitor');
  });

  it('does not hide database errors as empty results', async () => {
    state.chapterError = true;
    await expect(searchStory('story-1', 'harbor')).rejects.toThrow('chapter read failed');
  });

  it('does not call the database for empty queries', async () => {
    expect(await searchStory('story-1', '  ')).toEqual([]);
    expect(state.rpcCalls).toEqual([]);
    expect(state.chapterCalls).toEqual([]);
  });
});
