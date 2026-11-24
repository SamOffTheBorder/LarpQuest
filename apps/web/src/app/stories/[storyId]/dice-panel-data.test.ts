import { expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({ rolls: [] as unknown[], emptyChecks: false }));
vi.mock('@/lib/engine/dice', () => ({ listDiceRolls: vi.fn(async () => state.rolls) }));
vi.mock('@/lib/engine/stories', () => ({ getStoryDiceSettings: vi.fn(async () => ({ model: state.emptyChecks ? 'none' : 'single_die', config: state.emptyChecks ? {} : { checks: { act: { entityType: 'x', fieldKey: 'y', scale: 1, offset: 0 } } } })) }));
import { loadDicePanelData } from './dice-panel-data';
it.each(['owner', 'gm', 'player', 'spectator', null].flatMap(role =>
  ['open', 'locked', 'generating', 'validating', 'failed', 'published'].map(status => ({ role, status }))))('projects permissions for $role / $status', async ({ role, status }) => {
  const data = await loadDicePanelData({ storyId: 's', userId: 'u', role, turn: { id: 't', status }, entities: [{ id: 'mine', name: 'Mine', controlledBy: 'u' }, { id: 'other', name: 'Other', controlledBy: 'v' }], submissions: [{ id: 'submission', entityId: 'mine' }] });
  const gm = role === 'owner' || role === 'gm';
  const canFree = status === 'open' && (gm || role === 'player');
  const canCheck = status === 'open' && gm;
  const canOverride = gm && (status === 'open' || status === 'failed');
  expect([data.canFree, data.canCheck, data.canOverride]).toEqual([canFree, canCheck, canOverride]);
  expect(data.entities.map(e => e.id)).toEqual(canFree ? (gm ? ['mine', 'other'] : ['mine']) : []);
  expect(data.submissions.length).toBe(canCheck ? 1 : 0);
  expect(data.checks.length).toBe(canCheck ? 1 : 0);
  expect(data.difficulties.length > 0).toBe(canCheck);
  expect(data.outcomes.length > 0).toBe(canOverride);
});
it('offers no configured check to a GM when the catalog is empty', async () => {
  state.emptyChecks = true;
  try {
    const data = await loadDicePanelData({ storyId: 's', userId: 'u', role: 'gm', turn: { id: 't', status: 'open' }, entities: [], submissions: [{ id: 'submission', entityId: null }] });
    expect(data.canCheck).toBe(false);
    expect([data.submissions, data.checks, data.difficulties]).toEqual([[], [], []]);
  } finally { state.emptyChecks = false; }
});
it('projects full and hidden receipts without passing planted service fields', async () => {
  state.rolls = [{ kind:'hidden', id:'h', createdAt:'now', events:[], protected:'HIDDEN_SECRET' }, { kind:'receipt', id:'r', createdAt:'now', events:[], overrides:[], notation:'1d6', faces:[3], modifiers:[], total:3, successCount:null, target:null, difficulty:null, outcome:null, effectiveOutcome:null, overrideHead:null, hidden:false, protected:'FULL_SECRET' }];
  try { const data = await loadDicePanelData({ storyId:'s', userId:'u', role:'player', turn:{id:'t',status:'open'}, entities:[], submissions:[] });
    expect(data.rolls).toHaveLength(2); expect(JSON.stringify(data)).not.toContain('HIDDEN_SECRET'); expect(JSON.stringify(data)).not.toContain('FULL_SECRET'); expect(data.rolls[0]).toEqual({ kind:'hidden', id:'h', events:[] });
  } finally { state.rolls = []; }
});
