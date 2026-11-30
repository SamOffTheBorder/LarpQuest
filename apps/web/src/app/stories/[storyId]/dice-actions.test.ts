import { beforeEach, describe, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({ role: 'owner' as string | null, fail: null as unknown, free: vi.fn(), check: vi.fn(), override: vi.fn(), reconcile: vi.fn(), limit: vi.fn(), membership: vi.fn(), enabled: true }));
vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'session-user' }) }));
vi.mock('@/lib/engine/membership', () => ({ holdsRole: state.membership }));
vi.mock('@/lib/engine/dice-switch', () => ({ getStoryDiceEnabled: async () => state.enabled }));
vi.mock('@/lib/rate-limit', () => ({ assertWithinRateLimit: state.limit, RateLimitExceededError: class extends Error {} }));
vi.mock('@/lib/engine/dice', () => ({ freeDiceRoll: state.free, configuredDiceCheck: state.check, overrideDiceRoll: state.override, getOwnDiceRollByRequest: state.reconcile, DiceServiceError: class extends Error { constructor(public code: string) { super(); } } }));
import { configuredCheckAction, freeRollAction, overrideRollAction, reconcileRollAction } from './dice-actions';
import { DiceServiceError } from '@/lib/engine/dice';
import { RateLimitExceededError } from '@/lib/rate-limit';
import { intentForm, intentResolved, readIntent, saveIntent, type DiceIntent } from './dice-intent';
const story = '00000000-0000-4000-8000-000000000001';
const turn = '00000000-0000-4000-8000-000000000002';
const request = '00000000-0000-4000-8000-000000000003';
const entity = '00000000-0000-4000-8000-000000000004';
const roll = '00000000-0000-4000-8000-000000000005';
function form() { const f = new FormData(); Object.entries({ storyId: story, turnId: turn, requestId: request, entityId: entity, notation: '1d6', checkKey: 'test', difficulty: 'easy', objective: 'Climb', submissionId: '', hidden: 'no', rollId: roll, expectedHead: '', replacement: 'success', reason: 'Fair', actorId: 'spoof', faces: '999', outcome: 'spoof', seed: '1', target: '1', modifiers: 'spoof' }).forEach(([k,v]) => f.set(k,v)); return f; }
beforeEach(() => { state.role = 'owner'; state.enabled = true; vi.clearAllMocks(); state.limit.mockResolvedValue(undefined); state.membership.mockImplementation(async (_s: string, _u: string, roles: string[]) => state.role !== null && roles.includes(state.role)); state.free.mockResolvedValue({ id: roll }); state.check.mockResolvedValue({ id: roll }); state.override.mockResolvedValue({ id: roll }); });
describe('dice actions when dice is off', () => {
  it('refuses every action server-side with the off message and calls no service', async () => {
    state.enabled = false;
    for (const run of [freeRollAction, configuredCheckAction, overrideRollAction]) {
      expect(await run(form())).toEqual({ status: 'pre_refused', message: 'Dice is turned off for this story.' });
    }
    expect(await reconcileRollAction(story, request)).toEqual({ status: 'unknown' });
    for (const diceService of [state.free, state.check, state.override, state.reconcile]) expect(diceService).not.toHaveBeenCalled();
  });
});
describe('dice actions for a non-member', () => {
  it('gets the identical refusal whether dice is on or off', async () => {
    state.role = null;
    for (const run of [freeRollAction, configuredCheckAction, overrideRollAction]) {
      state.enabled = true; const on = await run(form());
      state.enabled = false; const off = await run(form());
      expect(on).toEqual({ status: 'pre_refused', message: 'You may not perform this dice action.' });
      expect(off).toEqual(on);
    }
  });
});
describe('dice actions', () => {
  it.each(['owner', 'gm', 'player', 'spectator', null])('authorizes each action for %s', async role => {
    state.role = role;
    const a = await freeRollAction(form()); const b = await configuredCheckAction(form()); const c = await overrideRollAction(form());
    expect(a.status).toBe(role === 'owner' || role === 'gm' || role === 'player' ? 'ok' : 'pre_refused');
    expect(b.status).toBe(role === 'owner' || role === 'gm' ? 'ok' : 'pre_refused');
    expect(c.status).toBe(role === 'owner' || role === 'gm' ? 'ok' : 'pre_refused');
    expect(state.limit).toHaveBeenCalledWith('dice_request', `session-user:${story}`);
    if (a.status === 'ok') expect(state.free).toHaveBeenCalledWith(story, 'session-user', { turnId: turn, requestId: request, entityId: entity, notation: '1d6' });
    else expect(state.free).not.toHaveBeenCalled();
    if (b.status === 'ok') expect(state.check).toHaveBeenCalledWith(story, 'session-user', { turnId: turn, requestId: request, entityId: entity, checkKey: 'test', difficulty: 'easy', objective: 'Climb', submissionId: null, hidden: false });
    else expect(state.check).not.toHaveBeenCalled();
    if (c.status === 'ok') expect(state.override).toHaveBeenCalledWith(story, 'session-user', { rollId: roll, expectedHead: null, outcome: 'success', reason: 'Fair' });
    else expect(state.override).not.toHaveBeenCalled();
  });
  it.each([
    ['free', () => freeRollAction(form()), state.free],
    ['check', () => configuredCheckAction(form()), state.check],
    ['override', () => overrideRollAction(form()), state.override],
    ['reconcile', () => reconcileRollAction(story, request), state.reconcile],
  ])('limits %s before membership and service and stops on refusal', async (kind, action, service) => {
    state.reconcile.mockResolvedValue(null);
    await action();
    expect(state.limit).toHaveBeenCalledOnce();
    expect(service).toHaveBeenCalledOnce();
    expect(state.limit.mock.invocationCallOrder[0]!).toBeLessThan(service.mock.invocationCallOrder[0]!);
    if (kind !== 'reconcile') {
      expect(state.membership).toHaveBeenCalledOnce();
      expect(state.limit.mock.invocationCallOrder[0]!).toBeLessThan(state.membership.mock.invocationCallOrder[0]!);
    } else expect(state.membership).not.toHaveBeenCalled();
    vi.clearAllMocks();
    state.limit.mockRejectedValueOnce(new RateLimitExceededError('dice_request', 60));
    expect((await action()).status).toBe(kind === 'reconcile' ? 'unknown' : 'pre_refused');
    expect(state.membership).not.toHaveBeenCalled();
    for (const diceService of [state.free, state.check, state.override, state.reconcile]) expect(diceService).not.toHaveBeenCalled();
  });
  it('returns a reload message for a stale override and masks unexpected errors', async () => {
    state.override.mockRejectedValue(new DiceServiceError('conflict'));
    expect(await overrideRollAction(form())).toMatchObject({ status: 'conflict' });
    state.free.mockRejectedValue(new Error('SECRET faces')); expect(await freeRollAction(form())).toEqual({ status: 'unknown', message: 'Dice service is unavailable. Retry with the same request ID.' });
  });
  it('rejects invalid input before service', async () => { const f = form(); f.set('requestId', 'bad'); expect((await freeRollAction(f)).status).toBe('pre_refused'); expect(state.free).not.toHaveBeenCalled(); });
  it.each(['forbidden', 'not_found', 'conflict', 'invalid', 'limit', 'unavailable'] as const)('maps %s service errors without leaking details', async code => {
    state.free.mockRejectedValue(new DiceServiceError(code));
    const result = await freeRollAction(form());
    expect(result.status).toBe(code === 'unavailable' ? 'unknown' : 'refused');
    expect(JSON.stringify(result)).not.toContain('SECRET');
  });
  it('keeps a committed lost response through reload and a throttled retry, then replays the original', async () => {
    const stored = new Map<string, string>();
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => stored.set(k,v), removeItem: (k: string) => stored.delete(k) });
    const values = Object.fromEntries([...form().entries()].filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
    const intent: DiceIntent = { form: 'free', requestId: request, values };
    const committed: string[] = []; state.free.mockImplementation(async () => { if (!committed.length) { committed.push(roll); throw new Error('lost after commit'); } return { id: committed[0] }; });
    saveIntent('key', intent); const first = await freeRollAction(intentForm(intent)); expect(first.status).toBe('unknown'); expect(intentResolved(first.status)).toBe(false);
    const restored = readIntent('key')!; expect(restored).toEqual(intent);
    state.limit.mockRejectedValueOnce(new RateLimitExceededError('dice_request', 60));
    const throttled = await freeRollAction(intentForm(restored)); expect(throttled.status).toBe('pre_refused'); expect(intentResolved(throttled.status)).toBe(false);
    const retry = await freeRollAction(intentForm(restored)); expect(retry).toEqual({ status: 'ok', rollId: roll }); expect(state.free).toHaveBeenCalledTimes(2);
    expect(state.free.mock.calls[0]).toEqual(state.free.mock.calls[1]); expect(committed).toEqual([roll]);
    saveIntent('key', null); expect(readIntent('key')).toBeNull(); vi.unstubAllGlobals();
  });
  it('reconciles using only the session actor and reports no receipt data', async () => {
    state.reconcile.mockResolvedValueOnce({ id: roll, faces: ['SECRET'] });
    expect(await reconcileRollAction(story, request)).toEqual({ status: 'found' });
    expect(state.reconcile).toHaveBeenCalledWith(story, 'session-user', request);
    state.reconcile.mockResolvedValueOnce(null); expect(await reconcileRollAction(story, request)).toEqual({ status: 'missing' });
  });
});
