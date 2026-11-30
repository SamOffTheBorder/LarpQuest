import { beforeEach, describe, expect, it, vi } from 'vitest';

const S = '11111111-1111-4111-8111-111111111111';
const T = '22222222-2222-4222-8222-222222222222';
const E = '33333333-3333-4333-8333-333333333333';
const R = '44444444-4444-4444-8444-444444444444';
const A = '55555555-5555-4555-8555-555555555555';
const SUB = '66666666-6666-4666-8666-666666666666';
const state = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown>[]>, draws: 0, calls: [] as { name: string; args: Record<string, unknown> }[],
  refusal: null as string | null, lost: false, limit: 0, readFailure: false,
  loaded: [] as { version: number; result: { entitySchema: { entity_types: Record<string, { fields: { key: string }[] }> } } | null }[],
  faces: [] as number[], reads: [] as string[], readFilters: [] as { table: string; filters: [string, unknown][] }[], cap: Infinity,
}));
vi.mock('./dice-random.server', () => ({ secureRandomSource: { nextInt: () => { state.draws++; return state.faces.shift() ?? 6; } } }));
vi.mock('./universe-version-loader', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./universe-version-loader')>();
  return {
    ...actual,
    loadMergedUniverseVersion: async (...args: Parameters<typeof actual.loadMergedUniverseVersion>) => {
      const result = await actual.loadMergedUniverseVersion(...args);
      state.loaded.push({ version: args[2], result });
      return result;
    },
  };
});
vi.mock('@/lib/engine/universes', () => ({ UniverseNotFoundError: class extends Error {}, getLatestUniverseVersion: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => ({
  from(table: string) {
    state.reads.push(table);
    const filters: [string, unknown][] = [];
    let countOnly = false;
    let start = 0, end = Infinity;
    const orderKeys: string[] = [];
    const builder = {
      select(_columns?: string, options?: { head?: boolean }) { countOnly = options?.head ?? false; return builder; },
      eq(key: string, value: unknown) { filters.push([key, value]); return builder; },
      in(key: string, values: unknown[]) { filters.push([key, values]); return builder; }, order(key: string) { orderKeys.push(key); return builder; }, range(first: number, last: number) { start = first; end = last + 1; return builder; },
      rows() { return (state.tables[table] ?? []).filter(row => filters.every(([key, value]) => Array.isArray(value) ? value.includes(row[key]) : row[key] === value)); },
      async maybeSingle() { return { data: builder.rows()[0] ?? null, error: state.readFailure ? { message: 'SECRET DATABASE SQL', code: 'XX999' } : null }; },
      then(resolve: (value: unknown) => unknown) { state.readFilters.push({ table, filters: [...filters] }); const rows = builder.rows().sort((a, b) => { for (const key of orderKeys) { const cmp = String(a[key] ?? '').localeCompare(String(b[key] ?? '')); if (cmp) return cmp; } return 0; }).slice(start, Math.min(end, start + state.cap)); return Promise.resolve({ data: countOnly ? null : rows, count: state.limit, error: null }).then(resolve); },
    };
    return builder;
  },
  async rpc(name: string, args: Record<string, unknown>) {
    state.calls.push({ name, args });
    if (state.refusal) return { data: null, error: { code: state.refusal, message: 'SECRET DATABASE SQL faces 6 target 12' } };
    if (name === 'record_dice_override') {
      const override = { id: 'override', story_id: args.p_story_id, roll_id: args.p_roll_id, prior_override_id: args.p_expected_head,
        replacement_outcome: args.p_replacement_outcome, public_reason: args.p_reason, created_by: args.p_actor_id, created_at: 'now' };
      state.tables.dice_roll_overrides!.push(override);
      state.tables.dice_roll_events!.push({ ...override, id: 'event-override', override_id: 'override', event_kind: 'overridden', actor_id: args.p_actor_id });
      return { data: override, error: null };
    }
    const existing = state.tables.dice_rolls!.find(row => row.request_key === args.p_request_key);
    if (existing) return { data: existing, error: null };
    const roll: Record<string, unknown> = { id: R, turn_number: 1, created_at: 'now', notation: `${args.p_dice_count}d${args.p_dice_sides}`,
      hidden_audience: 'gm_only', requested_by: args.p_actor_id, requested_via: args.p_check_key ? 'gm' : 'free' };
    for (const [key, value] of Object.entries(args)) roll[key.slice(2)] = value;
    state.tables.dice_rolls!.push(roll);
    state.tables.dice_roll_events!.push({ id: 'event', story_id: S, turn_id: T, roll_id: R, override_id: null, event_kind: 'rolled', actor_id: A, public_reason: null, created_at: 'now' });
    if (state.lost) { state.lost = false; throw new Error('SECRET transport lost'); }
    return { data: roll, error: null };
  },
}) }));
const { freeDiceRoll, configuredDiceCheck, overrideDiceRoll, getDiceRoll, getOwnDiceRollByRequest, listDiceRolls, getDiceResolutionSettings, listDiceRollsForStoryExport, listDiceDataForAccountExport, listDiceRollsByTurn } = await import('./dice');
const { DICE_HIDDEN_AUDIENCES } = await import('./stories');
const config = { checks: { might: { entityType: 'hero', fieldKey: 'power', scale: 1, offset: 0 } } };
const free = () => ({ turnId: T, requestId: R, notation: '1d20' });
const check = () => ({ turnId: T, requestId: R, entityId: E, checkKey: 'might', difficulty: 'standard' as const, objective: ' Move the rock ' });
beforeEach(() => {
  state.draws = 0; state.calls = []; state.refusal = null; state.lost = false; state.limit = 0; state.readFailure = false;
  state.faces = []; state.loaded = []; state.reads = []; state.readFilters = []; state.cap = Infinity;
  state.tables = {
    story_members: [{ story_id: S, user_id: A, role: 'gm' }],
    stories: [{ id: S, universe_id: null, universe_version: null, resolution_model: 'single_die', resolution_config: config }],
    universe_versions: [], turns: [{ id: T, story_id: S, status: 'open' }],
    entities: [{ id: E, story_id: S, type: 'hero', data: { power: 3 }, controlled_by: A }],
    submissions: [{ id: SUB, story_id: S, turn_id: T, entity_id: E }],
    dice_rolls: [], dice_roll_overrides: [], dice_roll_events: [],
  };
});
const role = (value: string) => { state.tables.story_members![0]!.role = value; };

describe('chapter roll batches', () => {
  it('groups three turns in stable order and respects each member projection', async () => {
    await configuredDiceCheck(S, A, { ...check(), hidden: true, objective: 'PLANTED_SECRET' });
    const base = state.tables.dice_rolls![0]!;
    const turns = [T, E, SUB];
    state.tables.dice_rolls = [
      { ...base, id: 'b', turn_id: T },
      { ...base, id: 'a', turn_id: T, hidden_audience: DICE_HIDDEN_AUDIENCES[1], objective: 'visible' },
      { ...base, id: 'c', turn_id: E, hidden: false, objective: 'visible' },
      { ...base, id: 'd', turn_id: SUB, hidden: false, objective: 'visible' },
    ];
    role('player'); state.readFilters = [];
    const player = await listDiceRollsByTurn(S, A, turns);
    expect([...player.values()].map(rows => rows.map(row => row.id))).toEqual([['a', 'b'], ['c'], ['d']]);
    expect(player.get(T)?.map(row => row.kind)).toEqual(['receipt', 'hidden']);
    expect(JSON.stringify([...player])).not.toContain('PLANTED_SECRET');
    expect(state.readFilters.filter(read => read.table === 'dice_roll_overrides').flatMap(read => read.filters.find(([key]) => key === 'roll_id')?.[1] as string[])).not.toContain('b');
    role('owner');
    const owner = await listDiceRollsByTurn(S, A, turns);
    expect(owner.get(T)?.map(row => row.kind)).toEqual(['receipt', 'receipt']);
    expect(JSON.stringify([...owner])).toContain('PLANTED_SECRET');
    state.tables.story_members = [];
    await expect(listDiceRollsByTurn(S, A, turns)).rejects.toMatchObject({ code: 'not_found' });
  });
  it('pages every roll exactly once and avoids reads for an empty turn list', async () => {
    await configuredDiceCheck(S, A, check());
    const base = state.tables.dice_rolls![0]!;
    state.tables.dice_rolls = Array.from({ length: 201 }, (_, i) => ({ ...base, id: String(i).padStart(3, '0') }));
    state.cap = 100;
    const result = await listDiceRollsByTurn(S, A, [T]);
    expect(result.get(T)?.map(row => row.id)).toEqual(Array.from({ length: 201 }, (_, i) => String(i).padStart(3, '0')));
    state.reads = [];
    expect((await listDiceRollsByTurn(S, A, [])).size).toBe(0);
    expect(state.reads).toEqual(['story_members']);
  });
});
describe('validation and authorization before crypto', () => {
  it.each(['d20', '101d6', '1d1001', '1d6+1001', '1D6', '01d6'])('rejects %s without draws', async notation => {
    await expect(freeDiceRoll(S, A, { ...free(), notation })).rejects.toMatchObject({ code: 'invalid' });
    expect(state.draws).toBe(0); expect(state.calls).toHaveLength(0);
  });
  it.each(['', '   ', 'a'.repeat(201)])('requires objective within 1..200', async objective => {
    await expect(configuredDiceCheck(S, A, { ...check(), objective })).rejects.toMatchObject({ code: 'invalid' });
    expect(state.draws).toBe(0);
  });
  it('rejects missing objective, unknown check and missing field before draws', async () => {
    const noObjective = { ...check(), objective: undefined };
    await expect(configuredDiceCheck(S, A, noObjective as never)).rejects.toMatchObject({ code: 'invalid' });
    await expect(configuredDiceCheck(S, A, { ...check(), checkKey: 'absent' })).rejects.toMatchObject({ code: 'invalid' });
    state.tables.entities![0]!.data = {};
    await expect(configuredDiceCheck(S, A, check())).rejects.toMatchObject({ code: 'invalid' });
    expect(state.draws).toBe(0);
  });
  it('rejects none and invalid pool sizes before draws', async () => {
    state.tables.stories![0]!.resolution_model = 'none'; state.tables.stories![0]!.resolution_config = {};
    await expect(configuredDiceCheck(S, A, check())).rejects.toMatchObject({ code: 'invalid' });
    state.tables.stories![0]!.resolution_model = 'dice_pool'; state.tables.stories![0]!.resolution_config = { ...config, baseDice: 100 };
    await expect(configuredDiceCheck(S, A, check())).rejects.toMatchObject({ code: 'invalid' });
    expect(state.draws).toBe(0);
  });
  it('rejects actor, seed, modifier and outcome request injection', async () => {
    for (const extra of [{ actorId: A }, { seed: 5 }, { modifiers: [] }, { outcome: 'success' }, { objective: 'free objective' }]) {
      await expect(freeDiceRoll(S, A, { ...free(), ...extra } as never)).rejects.toMatchObject({ code: 'invalid' });
    }
    expect(state.draws).toBe(0); expect(state.calls).toHaveLength(0);
  });
  it.each(['spectator', 'player'])('refuses %s configured check', async value => {
    role(value);
    await expect(configuredDiceCheck(S, A, check())).rejects.toMatchObject({ code: 'forbidden' });
    expect(state.draws).toBe(0);
  });
  it('refuses a nonmember, spectator free roll and player targeting another entity', async () => {
    await expect(freeDiceRoll(S, 'stranger', free())).rejects.toMatchObject({ code: 'not_found' });
    role('spectator'); await expect(freeDiceRoll(S, A, free())).rejects.toMatchObject({ code: 'forbidden' });
    role('player'); state.tables.entities![0]!.controlled_by = 'other';
    await expect(freeDiceRoll(S, A, { ...free(), entityId: E })).rejects.toMatchObject({ code: 'forbidden' });
    expect(state.draws).toBe(0);
  });
  it('refuses closed turns and over-limit requests before drawing', async () => {
    state.tables.turns![0]!.status = 'locked';
    await expect(freeDiceRoll(S, A, free())).rejects.toMatchObject({ code: 'conflict' });
    state.tables.turns![0]!.status = 'open'; state.limit = 20;
    await expect(freeDiceRoll(S, A, free())).rejects.toMatchObject({ code: 'limit' });
    expect(state.draws).toBe(0);
  });
  it('refuses wrong submission entity before drawing', async () => {
    state.tables.submissions![0]!.entity_id = 'other';
    await expect(configuredDiceCheck(S, A, { ...check(), submissionId: SUB })).rejects.toMatchObject({ code: 'invalid' });
    expect(state.draws).toBe(0);
  });
});
describe('committed receipts and recovery', () => {
  it('reconciles only own request and projects hidden according to current role', async () => {
    await configuredDiceCheck(S, A, { ...check(), hidden: true });
    expect(await getOwnDiceRollByRequest(S, A, R)).toMatchObject({ kind: 'receipt', faces: [6] });
    const other = '77777777-7777-4777-8777-777777777777';
    state.tables.story_members!.push({ story_id: S, user_id: other, role: 'player' });
    expect(await getOwnDiceRollByRequest(S, other, R)).toBeNull();
    role('player'); expect(await getOwnDiceRollByRequest(S, A, R)).toMatchObject({ kind: 'hidden' });
    await expect(getOwnDiceRollByRequest(S, 'nonmember', R)).rejects.toMatchObject({ code: 'not_found' });
  });
  it('returns only the stored receipt when concurrent requests both prepare candidates', async () => {
    state.faces = [3, 17];
    const receipts = await Promise.all([freeDiceRoll(S, A, free()), freeDiceRoll(S, A, free())]);
    expect(receipts[0]).toEqual(receipts[1]);
    expect(receipts[0]).toMatchObject({ faces: [3] });
    expect(state.tables.dice_rolls).toHaveLength(1);
    expect(state.draws).toBe(2); // A database reservation API would be needed to avoid both candidate draws.
  });
  it('records server-computed binding check with no submission', async () => {
    const receipt = await configuredDiceCheck(S, A, { ...check(), objective: ' x '.repeat(1).trim() + 'a'.repeat(199) });
    expect(receipt.kind).toBe('receipt');
    expect(state.draws).toBe(1);
    expect(state.calls[0]!.args).toMatchObject({ p_actor_id: A, p_binding: true, p_hidden: false, p_submission_id: null, p_modifier_total: 3,
      p_die_sum: 6, p_total: 9, p_target: 12, p_outcome: 'failure', p_objective: 'x' + 'a'.repeat(199) });
    expect(state.calls[0]!.args.p_modifiers).toEqual([{ ...config.checks.might, rawValue: 3, contribution: 3 }]);
  });
  it('keeps free rolls unbound, ungraded and objective-free', async () => {
    role('player'); const receipt = await freeDiceRoll(S, A, { ...free(), entityId: E });
    expect(receipt).toMatchObject({ kind: 'receipt', outcome: null, binding: false, objective: null, modifiers: [] });
  });
  it('recovers a committed lost response with no new draws despite changed fields and turn state', async () => {
    state.lost = true;
    await expect(configuredDiceCheck(S, A, check())).rejects.toMatchObject({ code: 'unavailable' });
    state.tables.entities![0]!.data = { power: 99 }; state.tables.turns![0]!.status = 'published';
    const recovered = await configuredDiceCheck(S, A, check());
    expect(recovered).toMatchObject({ kind: 'receipt', faces: [6], total: 9 });
    expect(state.draws).toBe(1); expect(state.calls).toHaveLength(1);
  });
  it('canonical notation replays and changed input conflicts without new draws', async () => {
    await freeDiceRoll(S, A, { ...free(), notation: ' 1d20+0 ' });
    await freeDiceRoll(S, A, free());
    await expect(freeDiceRoll(S, A, { ...free(), notation: '1d6' })).rejects.toMatchObject({ code: 'conflict' });
    expect(state.draws).toBe(1);
  });
  it('discards candidates when RPC reports a binding conflict', async () => {
    state.refusal = 'DR409';
    await expect(configuredDiceCheck(S, A, { ...check(), submissionId: SUB })).rejects.toMatchObject({ code: 'conflict' });
    expect(state.draws).toBe(1); expect(state.tables.dice_rolls).toHaveLength(0);
  });
  it.each([['DR403', 'forbidden'], ['DR404', 'not_found'], ['DR409', 'conflict'], ['DR422', 'invalid'], ['DR429', 'limit'], ['XX999', 'unavailable']])('maps %s safely', async (code, mapped) => {
    state.refusal = code;
    const error = await freeDiceRoll(S, A, free()).catch(error => error);
    expect(error.code).toBe(mapped); expect(error.message).not.toContain('SECRET');
    expect(JSON.stringify(error)).not.toContain('SECRET');
  });
  it('maps read failures without raw database text', async () => {
    state.readFailure = true;
    await expect(listDiceRolls(S, A)).rejects.toMatchObject({ code: 'unavailable' });
  });
  it('does not let a demoted GM replay a configured roll', async () => {
    await configuredDiceCheck(S, A, check()); role('player');
    await expect(configuredDiceCheck(S, A, check())).rejects.toMatchObject({ code: 'forbidden' });
    expect(state.draws).toBe(1);
  });
});
describe('read bounds', () => {
  it('rejects malformed read ids before querying', async () => {
    await expect(getDiceRoll(S, A, 'bad')).rejects.toMatchObject({ code: 'invalid' });
    await expect(listDiceRolls(S, A, 'bad')).rejects.toMatchObject({ code: 'invalid' });
    expect(state.reads).toEqual([]);
  });
  it('uses a constant four queries for five rolls', async () => {
    await freeDiceRoll(S, A, free());
    const base = state.tables.dice_rolls![0]!;
    state.tables.dice_rolls = Array.from({ length: 5 }, (_, i) => ({ ...base, id: `roll-${i}` }));
    state.reads = [];
    expect(await listDiceRolls(S, A, T)).toHaveLength(5);
    expect(state.reads).toEqual(['story_members', 'dice_rolls', 'dice_roll_events', 'dice_roll_overrides']);
  });
});
describe('pinning and projection', () => {
  it('uses the exact pinned version and defaults older missing config to none', async () => {
    state.tables.stories![0]!.universe_id = S; state.tables.stories![0]!.universe_version = 1;
    state.tables.universe_versions = [{ universe_id: S, version: 2, resolution_model: 'none', resolution_config: {}, entity_schema: { entity_types: {} } },
      { universe_id: S, version: 1, resolution_model: 'single_die', resolution_config: config, entity_schema: { entity_types: { hero: { label: 'Hero', fields: [{ key: 'power', type: 'number' }] } } } }];
    expect(await getDiceResolutionSettings(S, A)).toMatchObject({ model: 'single_die', readOnly: true });
    await configuredDiceCheck(S, A, check()); expect(state.calls[0]!.args.p_total).toBe(9);
    delete state.tables.universe_versions[1]!.resolution_model; delete state.tables.universe_versions[1]!.resolution_config;
    expect(await getDiceResolutionSettings(S, A)).toMatchObject({ model: 'none', config: {} });
  });
  it.each(['owner', 'gm', 'player', 'spectator'])('projects hidden roll and public reason for %s', async viewer => {
    await configuredDiceCheck(S, A, { ...check(), hidden: true });
    await overrideDiceRoll(S, A, { rollId: R, expectedHead: null, outcome: 'success', reason: 'Public ruling' });
    role(viewer);
    const projected = await getDiceRoll(S, A, R);
    if (viewer === 'owner' || viewer === 'gm') {
      expect(projected).toMatchObject({ kind: 'receipt', faces: [6], outcome: 'failure', effectiveOutcome: 'success', overrideHead: 'override' });
    } else {
      expect(projected).toMatchObject({ kind: 'hidden', events: expect.arrayContaining([expect.objectContaining({ publicReason: 'Public ruling' })]) });
      expect(Object.keys(projected).sort()).toEqual(['createdAt', 'events', 'id', 'kind']);
      expect(JSON.stringify(projected)).not.toMatch(/faces|objective|power|difficulty|target|outcome|resolutionConfig/);
    }
    expect(await listDiceRolls(S, A, T)).toEqual([projected]);
    expect(state.draws).toBe(1);
  });
  it.each(['owner', 'gm', 'player', 'spectator'])('lists the same hidden, overridden and plain projections for %s', async viewer => {
    await configuredDiceCheck(S, A, { ...check(), hidden: true });
    const hidden = state.tables.dice_rolls![0]!;
    const overridden = { ...hidden, id: '77777777-7777-4777-8777-777777777777', hidden: false };
    const plain = { ...hidden, id: '88888888-8888-4888-8888-888888888888', hidden: false };
    state.tables.dice_rolls!.push(overridden, plain);
    state.tables.dice_roll_overrides!.push({ id: 'override', story_id: S, roll_id: overridden.id, prior_override_id: null, replacement_outcome: 'success', created_by: A, public_reason: 'reason', created_at: 'now' });
    role(viewer);
    const expected = await Promise.all([hidden, overridden, plain].map(row => getDiceRoll(S, A, row.id as string)));
    expect(await listDiceRolls(S, A, T)).toEqual(expected);
  });
  it('uses snapshotted all_members audience and refuses removed members', async () => {
    await configuredDiceCheck(S, A, { ...check(), hidden: true });
    state.tables.dice_rolls![0]!.hidden_audience = 'all_members'; role('spectator');
    expect(await getDiceRoll(S, A, R)).toMatchObject({ kind: 'receipt' });
    state.tables.story_members = [];
    await expect(getDiceRoll(S, A, R)).rejects.toMatchObject({ code: 'not_found' });
  });
  it('validates public override reasons before the RPC and protects raw errors', async () => {
    for (const reason of ['', '  ', 'a'.repeat(501)]) await expect(overrideDiceRoll(S, A, { rollId: R, expectedHead: null, outcome: 'success', reason })).rejects.toMatchObject({ code: 'invalid' });
    expect(state.calls).toHaveLength(0);
    state.refusal = 'DR409';
    await expect(overrideDiceRoll(S, A, { rollId: R, expectedHead: null, outcome: 'success', reason: 'a'.repeat(500) })).rejects.toMatchObject({ code: 'conflict' });
    expect(state.calls[0]!.args.p_reason).toHaveLength(500);
  });
});

describe('additional database boundary cases', () => {
  it('records pool hits and a resource snapshot through the registry', async () => {
    state.tables.stories![0]!.resolution_model = 'dice_pool';
    state.tables.stories![0]!.resolution_config = { checks: { might: { entityType: 'hero', fieldKey: 'energy', component: 'current', scale: 1, offset: 0 } } };
    state.tables.entities![0]!.data = { energy: { current: 2, max: 5 } };
    const receipt = await configuredDiceCheck(S, A, check());
    expect(receipt).toMatchObject({ kind: 'receipt', faces: [6, 6, 6], successCount: 3, total: 18 });
    expect(state.calls[0]!.args).toMatchObject({ p_modifier_total: 0, p_dice_count: 3 });
    expect(state.draws).toBe(3);
  });
  it('a story pinned to an older version resolves that version with the base fields merged (task 1.3)', async () => {
    state.tables.stories![0]!.universe_id = S; state.tables.stories![0]!.universe_version = 1;
    state.tables.universe_versions = [
      { universe_id: S, version: 2, resolution_model: 'single_die', resolution_config: config, entity_schema: { entity_types: { hero: { label: 'Hero', character_like: true, fields: [{ key: 'power', type: 'number' }, { key: 'newer', type: 'number' }] } } } },
      { universe_id: S, version: 1, resolution_model: 'single_die', resolution_config: config, entity_schema: { entity_types: { hero: { label: 'Hero', character_like: true, fields: [{ key: 'power', type: 'number' }] } } } },
    ];
    await configuredDiceCheck(S, A, check());
    expect(state.loaded.map(entry => entry.version)).toEqual([1]);
    const keys = state.loaded[0]!.result!.entitySchema.entity_types.hero!.fields.map(field => field.key);
    expect(keys).toEqual(['power', 'description', 'appearance', 'personality', 'attitudes', 'ambitions', 'backstory', 'notes']);
  });
  it('rejects missing pinned schema field without draws', async () => {
    state.tables.stories![0]!.universe_id = S; state.tables.stories![0]!.universe_version = 1;
    state.tables.universe_versions = [{ universe_id: S, version: 1, resolution_model: 'single_die', resolution_config: config,
      entity_schema: { entity_types: { hero: { label: 'Hero', fields: [] } } } }];
    await expect(configuredDiceCheck(S, A, check())).rejects.toMatchObject({ code: 'invalid' });
    expect(state.draws).toBe(0);
  });
  it('rejects oversized modifier JSON before crypto', async () => {
    const key = 'k'.repeat(8200);
    state.tables.stories![0]!.resolution_config = { checks: { might: { ...config.checks.might, fieldKey: key } } };
    state.tables.entities![0]!.data = { [key]: 2 };
    await expect(configuredDiceCheck(S, A, check())).rejects.toMatchObject({ code: 'invalid' });
    expect(state.draws).toBe(0);
  });
  it('accepts exactly 200 Unicode characters and refuses 201 or NUL before drawing', async () => {
    await configuredDiceCheck(S, A, { ...check(), objective: '😀'.repeat(200) });
    expect(state.draws).toBe(1);
    for (const objective of ['😀'.repeat(201), 'bad\0text']) await expect(configuredDiceCheck(S, A, { ...check(), objective })).rejects.toMatchObject({ code: 'invalid' });
    expect(state.draws).toBe(1);
  });
  it('refuses a second attached binding check before drawing if already visible', async () => {
    await configuredDiceCheck(S, A, { ...check(), submissionId: SUB });
    await expect(configuredDiceCheck(S, A, { ...check(), requestId: S, submissionId: SUB })).rejects.toMatchObject({ code: 'conflict' });
    expect(state.draws).toBe(1);
  });
  it('passes the expected override head and refuses player overrides', async () => {
    await configuredDiceCheck(S, A, check());
    await overrideDiceRoll(S, A, { rollId: R, expectedHead: null, outcome: 'partial', reason: '  Public ruling  ' });
    expect(state.calls[1]!.args).toMatchObject({ p_expected_head: null, p_reason: 'Public ruling', p_replacement_outcome: 'partial' });
    role('player');
    await expect(overrideDiceRoll(S, A, { rollId: R, expectedHead: null, outcome: 'success', reason: 'Again' })).rejects.toMatchObject({ code: 'forbidden' });
    expect(state.calls).toHaveLength(2);
  });
});


describe('export projections', () => {
  it('matches spectator projections for plain, overridden, hidden and hidden overridden rolls', async () => {
    await configuredDiceCheck(S, A, { ...check(), hidden: true });
    const base = state.tables.dice_rolls![0]!;
    const ids = [R, '77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888', '99999999-9999-4999-8999-999999999999'];
    state.tables.dice_rolls = ids.map((id, i) => ({ ...base, id, hidden: i >= 2 }));
    state.tables.dice_roll_overrides = [1, 3].map(i => ({ id: `o${i}`, story_id: S, roll_id: ids[i], prior_override_id: null, replacement_outcome: 'success', created_by: A, public_reason: 'Public ruling', created_at: 'now' }));
    role('spectator');
    expect(await listDiceRollsForStoryExport(S, T)).toEqual(await listDiceRolls(S, A, T));
  });
  it('exports only own rolls, current role projections, left-story inputs and own overrides', async () => {
    await configuredDiceCheck(S, A, { ...check(), hidden: true });
    const base = state.tables.dice_rolls![0]!;
    state.tables.dice_rolls!.push({ ...base, id: 'other', requested_by: 'other' }, { ...base, id: 'left', story_id: 'left-story' });
    state.tables.dice_roll_overrides!.push({ id: 'o', story_id: S, roll_id: R, created_by: A, replacement_outcome: 'success', public_reason: 'reason', created_at: 'now' });
    role('player');
    const result = await listDiceDataForAccountExport(A);
    expect(result.rolls).toEqual([{ kind: 'hidden', id: R, createdAt: 'now', events: expect.any(Array) }, { storyId: 'left-story', createdAt: 'now', checkKey: 'might', objective: 'Move the rock' }]);
    expect(result.overrides).toEqual([{ rollId: R, createdAt: 'now', outcome: 'success', reason: 'reason' }]);
    expect(JSON.stringify(result)).not.toContain('faces');
  });
});

it('pages account rolls, memberships and overrides without loss or duplication', async () => {
  state.cap = 100;
  const ids = Array.from({ length: 201 }, (_, i) => String(i).padStart(3, '0'));
  state.tables.story_members = ids.map(id => ({ story_id: `story-${id}`, user_id: A, role: 'player', joined_at: '2026-01-01' }));
  state.tables.dice_rolls = ids.map(id => ({ id, story_id: `story-${id}`, requested_by: A, created_at: '2026-01-01', hidden: true, hidden_audience: 'gm_only' }));
  state.tables.dice_roll_events = [];
  state.tables.dice_roll_overrides = ids.map(id => ({ id, roll_id: `roll-${id}`, created_by: A, created_at: '2026-01-01', replacement_outcome: 'success', public_reason: id }));
  const result = await listDiceDataForAccountExport(A);
  expect(result.rolls.map(r => 'id' in r ? r.id : 'missing membership')).toEqual(ids);
  expect(result.overrides.map(o => o.reason)).toEqual(ids);
});

it('pages story rolls and their events and overrides', async () => {
  state.cap = 100;
  const ids = Array.from({ length: 201 }, (_, i) => String(i).padStart(3, '0'));
  state.tables.dice_rolls = ids.map(id => ({ id, story_id: S, turn_id: T, created_at: '2026-01-01', hidden: false, hidden_audience: 'gm_only' }));
  state.tables.dice_roll_events = ids.map(id => ({ id, story_id: S, roll_id: '000', created_at: '2026-01-01', public_reason: id }));
  state.tables.dice_roll_overrides = ids.map(id => ({ id, story_id: S, roll_id: '000', created_at: '2026-01-01', public_reason: id, prior_override_id: null }));
  const rolls = await listDiceRollsForStoryExport(S, T);
  expect(rolls.map(r => r.id)).toEqual(ids);
  expect(rolls[0]!.events.map(e => e.publicReason)).toEqual(ids);
  expect(rolls[0]!.kind === 'receipt' && rolls[0]!.overrides.map(o => o.publicReason)).toEqual(ids);
});
