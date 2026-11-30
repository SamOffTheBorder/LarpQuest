import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allowAllBudget } from '@/lib/ai/budget.test-helpers';
process.env.ENCRYPTION_MASTER_KEY ??= Buffer.alloc(32).toString('base64');
process.env.SUPABASE_SERVICE_ROLE_KEY ??= 'test-service-role-key';
process.env.OPENROUTER_API_KEY ??= 'platform-key';
process.env.NEXT_PUBLIC_SITE_URL ??= 'http://localhost:3000';
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://test.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'test-anon-key';
process.env.WORKER_SECRET ??= 'test-worker-secret-value';
const db = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], delay: false }));
vi.mock('@/lib/ai/api-key', () => ({ resolveStoryApiKey: async () => ({ key: 'test-key', source: 'platform' }) }));
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => ({
  from: () => { const filters: Record<string, unknown> = {};
    const query = { select: () => query, eq: (k: string, v: unknown) => { filters[k] = v; return query; }, maybeSingle: async () => ({ data: db.rows.find(row => Object.entries(filters).every(([k, v]) => row[k] === v)) ?? null, error: null }) }; return query; },
  rpc: async (_name: string, args: Record<string, unknown>) => { if (db.delay) await new Promise(resolve => setTimeout(resolve, 30));
    const row = Object.fromEntries(Object.entries(args).map(([k, v]) => [k.slice(2), v])); Object.assign(row, { id: `id-${row.submission_id}`, adjudication_revision: 1 }); db.rows.push(row); return { data: row, error: null }; },
}) }));
const { evaluateProposal, evaluateProposals } = await import('./gatekeeper');
type Entry = Parameters<import('@/lib/ai/gateway').UsageRecorder['record']>[0];
const usageEntries: Entry[] = [];
const usage = { record: async (entry: Entry) => { usageEntries.push(entry); } };
const args = (id: string, key: string) => ({ storyId: 'story', turnId: 'turn', submissionId: id, entityId: null, proposal: `proposal-${id}`, progressionModel: 'progress', universeRulesText: 'rules', entity: null, canonExceptions: [], modelConfig: { gatekeeper: 'custom/model' }, usage, budget: allowAllBudget, diceEnabled: true, checks: { keys: [key], tiers: ['standard'], guidance: 'Use these checks.' } });
const verdict = (key: string) => ({ verdict: 'allow', reasoning: 'ok', uncertain: true, check_key: key, difficulty_tier: 'standard' });
const response = (value: unknown) => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(value) } }], usage: { prompt_tokens: 3, completion_tokens: 2, cost: 0.01 } }));
let requests: { messages: { content: string }[] }[];
function installFetch(handler: (body: { messages: { content: string }[] }) => Promise<Response> | Response) { vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => { const body = JSON.parse(String(init.body)); requests.push(body); return handler(body); })); }
beforeEach(() => { db.rows = []; db.delay = false; usageEntries.length = 0; requests = []; });
afterEach(() => vi.unstubAllGlobals());
describe('round 2 real gateway adapter', () => {
  it('1 retries an invalid check and persists unavailable fallback', async () => {
    installFetch(() => response(verdict('foreign'))); const result = await evaluateProposal(args('a', 'alpha'));
    expect(requests).toHaveLength(2); expect(requests[1]!.messages[1]!.content).toContain('check_key'); expect(requests[1]!.messages[1]!.content).toContain('failed validation');
    expect(usageEntries.map(e => [e.role, e.succeeded])).toEqual([['gatekeeper', false], ['gatekeeper', false]]);
    expect(result).toMatchObject({ source: 'fallback', check: null, checkUnavailable: true, verdict: { verdict: 'allow_with_limits' } }); expect(db.rows[0]).toMatchObject({ source: 'fallback' });
  });
  it('2 accepts a valid check after a failed first response', async () => {
    installFetch(() => response(verdict(requests.length === 1 ? 'foreign' : 'alpha'))); const result = await evaluateProposal(args('a', 'alpha'));
    expect(requests).toHaveLength(2); expect(usageEntries.map(e => [e.role, e.succeeded])).toEqual([['gatekeeper', false], ['gatekeeper', true]]); expect(result.check).toEqual({ key: 'alpha', tier: 'standard' }); expect(result.checkUnavailable).toBe(false);
  });
  it('3 validates sibling catalogs in batches and falls back to each own schema', async () => {
    const a = args('a', 'alpha'); const b = args('b', 'beta'); const batch = (wrong: boolean) => ({ actions: [{ submission_id: 'a', ...verdict(wrong ? 'beta' : 'alpha') }, { submission_id: 'b', ...verdict('beta') }] });
    installFetch(body => response(body.messages[0]!.content.includes('Return an actions array') ? batch(true) : verdict(body.messages[1]!.content.includes('proposal-a') ? 'alpha' : 'beta')));
    const fallback = await evaluateProposals([a, b]); expect(requests).toHaveLength(4); expect(requests[1]!.messages[1]!.content).toContain('check_key'); expect(fallback.map(r => [r.mode, r.check])).toEqual([['per_action_fallback', { key: 'alpha', tier: 'standard' }], ['per_action_fallback', { key: 'beta', tier: 'standard' }]]);
    db.rows = []; requests = []; usageEntries.length = 0; installFetch(() => response(batch(false))); const success = await evaluateProposals([a, b]); expect(requests).toHaveLength(1); expect(success.map(r => [r.mode, r.check])).toEqual([['batch', { key: 'alpha', tier: 'standard' }], ['batch', { key: 'beta', tier: 'standard' }]]);
  });
  it('4 drains every sibling before rethrowing a per-action transport failure', async () => {
    db.delay = true; installFetch(body => { if (body.messages[0]!.content.includes('Return an actions array')) return response({ actions: [] }); if (body.messages[1]!.content.includes('proposal-a')) throw new Error('transport failure'); return response(verdict(body.messages[1]!.content.includes('proposal-b') ? 'beta' : 'gamma')); });
    await expect(evaluateProposals([args('a', 'alpha'), args('b', 'beta'), args('c', 'gamma')])).rejects.toThrow('transport failure'); expect(db.rows.map(r => r.submission_id).sort()).toEqual(['b', 'c']); expect(db.rows.every(r => r.source === 'model' && r.mode === 'per_action_fallback')).toBe(true);
  });
  it('5 keeps reject check fields when present and never returns a check', async () => {
    const plain = { verdict: 'reject', reasoning: 'no' }; const withFields = { ...verdict('alpha'), verdict: 'reject' }; installFetch(() => response(requests.length === 1 ? plain : withFields));
    const first = await evaluateProposal(args('a', 'alpha')); const second = await evaluateProposal(args('b', 'alpha')); expect(first).toMatchObject({ check: null, checkUnavailable: false }); expect(second).toMatchObject({ check: null, checkUnavailable: false }); expect(db.rows.map(r => r.verdict)).toEqual([plain, withFields]);
  });
});
