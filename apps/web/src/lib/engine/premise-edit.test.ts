import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  gm: true,
  ledger: {} as Record<string, unknown>,
  written: null as Record<string, unknown> | null,
  readUpdatedAt: 'v1',
  rpcCalls: [] as { fn: string; args: Record<string, unknown> }[],
  rpcOutcome: 'applied' as string,
  rpcError: null as { message: string } | null,
  reads: 0,
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/engine/membership', () => ({
  requireRole: async () => {
    if (!h.gm) throw new Error('Only the story owner or GM may do this.');
  },
}));
vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => {
            h.reads += 1;
            return { data: { world_ledger: h.ledger, updated_at: h.readUpdatedAt }, error: null };
          },
        }),
      }),
    }),
    // Changed from the old `.update(...).eq('updated_at', ...)` path: the write is now the
    // apply_premise_edit RPC. A recorded call with outcome 'applied' stands in for the write.
    rpc: async (fn: string, args: Record<string, unknown>) => {
      h.rpcCalls.push({ fn, args });
      if (h.rpcError) return { data: null, error: h.rpcError };
      if (h.rpcOutcome === 'applied') h.written = { ...h.ledger, premise: args.p_premise };
      return { data: h.rpcOutcome, error: null };
    },
  }),
}));

const { setPremiseSections, PremiseEditConflictError, PREMISE_CONFLICT_MESSAGE } = await import('./premise-edit');

const input = { tldr: 'New', setting: '', openingSituation: 'Open', toneGuidance: 'Dark' };

beforeEach(() => {
  h.gm = true;
  h.written = null;
  h.readUpdatedAt = 'v1';
  h.rpcCalls = [];
  h.rpcOutcome = 'applied';
  h.rpcError = null;
  h.reads = 0;
  h.ledger = {
    other: { keep: true },
    premise: {
      title: 'T',
      tldr: 'Old',
      setting: 'Old setting',
      cast: [{ name: 'Ann', privateTrigger: { summary: 's', trigger: 't' } }],
      hooks: [{ description: 'h', gate: 'g' }],
    },
  };
});

describe('setPremiseSections', () => {
  it('rejects a non-GM and writes nothing', async () => {
    h.gm = false;
    await expect(setPremiseSections('s', 'u', input)).rejects.toThrow();
    expect(h.written).toBeNull();
    expect(h.reads).toBe(0);
    expect(h.rpcCalls).toEqual([]);
  });

  it('calls apply_premise_edit with the read updated_at and the merged premise only', async () => {
    await setPremiseSections('s', 'u', input);
    expect(h.rpcCalls).toHaveLength(1);
    const call = h.rpcCalls[0]!;
    expect(call.fn).toBe('apply_premise_edit');
    expect(Object.keys(call.args).sort()).toEqual(['p_expected_updated_at', 'p_premise', 'p_story_id', 'p_user_id']);
    expect(call.args.p_story_id).toBe('s');
    expect(call.args.p_user_id).toBe('u');
    expect(call.args.p_expected_updated_at).toBe('v1');
    // The premise subtree only: no other ledger key rides along.
    expect(call.args.p_premise).toMatchObject({ title: 'T', tldr: 'New', openingSituation: 'Open', toneGuidance: 'Dark' });
    expect(JSON.stringify(call.args.p_premise)).not.toContain('keep');
  });

  it('throws PremiseEditError (not a conflict) when the RPC errors', async () => {
    h.rpcError = { message: 'boom' };
    const attempt = setPremiseSections('s', 'u', input);
    await expect(attempt).rejects.toThrow('Could not save the premise.');
    await expect(attempt).rejects.not.toBeInstanceOf(PremiseEditConflictError);
  });

  it('keeps other ledger keys, title, cast and hooks; empty string removes a section', async () => {
    await setPremiseSections('s', 'u', input);
    const premise = (h.written as Record<string, unknown>).premise as Record<string, unknown>;
    const before = h.ledger.premise as Record<string, unknown>;
    expect(h.written!.other).toEqual({ keep: true });
    expect(premise.title).toBe('T');
    expect(premise.cast).toEqual(before.cast);
    expect(premise.hooks).toEqual(before.hooks);
    expect(premise).toMatchObject({ tldr: 'New', openingSituation: 'Open', toneGuidance: 'Dark' });
    expect('setting' in premise).toBe(false);
  });

  it('creates a premise on a story that has none', async () => {
    h.ledger = {};
    await setPremiseSections('s', 'u', input);
    expect((h.written!.premise as Record<string, unknown>).tldr).toBe('New');
  });

  it('rejects an over-long section the GM changed', async () => {
    await expect(setPremiseSections('s', 'u', { ...input, tldr: 'a'.repeat(9000) })).rejects.toThrow();
    expect(h.written).toBeNull();
  });

  it('passes the updated_at guard to the RPC and throws a typed conflict on a conflict result', async () => {
    await setPremiseSections('s', 'u', input);
    expect(h.rpcCalls.map((c) => c.args.p_expected_updated_at)).toEqual(['v1']);

    h.written = null;
    h.rpcOutcome = 'conflict';
    const attempt = setPremiseSections('s', 'u', input);
    await expect(attempt).rejects.toBeInstanceOf(PremiseEditConflictError);
    await expect(attempt).rejects.toThrow(PREMISE_CONFLICT_MESSAGE);
    expect(PREMISE_CONFLICT_MESSAGE).toBe(
      'The story changed while you were editing; reload and try again.',
    );
    expect(h.written).toBeNull();
  });

  it('leaves a stored over-cap section alone when untouched, and a section the reader would drop', async () => {
    const huge = 'x'.repeat(25_000);
    h.ledger = { premise: { tldr: 'Old', setting: huge, openingSituation: 'Keep me' } };
    // Submit the stored text back unchanged (with CRLF noise) plus a change to tldr.
    await setPremiseSections('s', 'u', {
      tldr: 'Changed',
      setting: huge,
      openingSituation: 'Keep me',
      toneGuidance: '',
    });
    const premise = h.written!.premise as Record<string, unknown>;
    expect(premise.setting).toBe(huge);
    expect(premise.openingSituation).toBe('Keep me');
    expect(premise.tldr).toBe('Changed');
    expect('toneGuidance' in premise).toBe(false);
  });

  it('does not delete a stored non-string section when its box is submitted empty', async () => {
    h.ledger = { premise: { tldr: 'Old', setting: { odd: true } } };
    await setPremiseSections('s', 'u', { ...input, setting: '' });
    expect((h.written!.premise as Record<string, unknown>).setting).toEqual({ odd: true });
  });

  it('keeps another writer change to a section the GM did not touch', async () => {
    // Form showed 'Older setting' and the GM left it; stored is now 'Old setting'.
    const originals = { tldr: 'Old', setting: 'Older setting', openingSituation: '', toneGuidance: '' };
    await setPremiseSections('s', 'u', { ...input, setting: 'Older setting', tldr: 'Edited' }, originals);
    const premise = h.written!.premise as Record<string, unknown>;
    expect(premise.setting).toBe('Old setting');
    expect(premise.tldr).toBe('Edited');
  });

  it('raises a conflict for a changed section with a stale original', async () => {
    const originals = { tldr: 'Old', setting: 'Older setting', openingSituation: '', toneGuidance: '' };
    await expect(
      setPremiseSections('s', 'u', { ...input, setting: 'My edit' }, originals),
    ).rejects.toBeInstanceOf(PremiseEditConflictError);
    expect(h.written).toBeNull();
    expect(h.rpcCalls).toEqual([]); // the originals check throws before any RPC call
  });

  it('makes no RPC call when nothing changed, even with no premise key stored', async () => {
    h.ledger = { other: { keep: true } };
    await setPremiseSections('s', 'u', { tldr: '', setting: '', openingSituation: '', toneGuidance: '' });
    expect(h.rpcCalls).toEqual([]);
    expect(h.written).toBeNull();
  });

  it('saves when originals match the stored values', async () => {
    const originals = { tldr: 'Old', setting: 'Old setting', openingSituation: '', toneGuidance: '' };
    await setPremiseSections('s', 'u', { ...input, setting: 'Edited setting' }, originals);
    expect((h.written!.premise as Record<string, unknown>).setting).toBe('Edited setting');
  });
});
