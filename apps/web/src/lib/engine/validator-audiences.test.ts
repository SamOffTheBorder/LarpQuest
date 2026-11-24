import { beforeEach, expect, it, vi } from 'vitest';
import type { RunValidationArgs } from './validator';
const calls = vi.hoisted(() => vi.fn(async (_args: unknown) => [] as { rule_id: string; violated: boolean; description: string }[]));
vi.mock('@/lib/ai/validator-call', () => ({ runValidatorCall: calls, ValidatorOutputError: class extends Error {} }));
vi.mock('@/lib/ai/gateway', () => ({ callStructured: vi.fn(), StructuredOutputError: class extends Error {} }));
vi.mock('@/lib/ai/api-key', () => ({ resolveStoryApiKey: vi.fn() }));
vi.mock('@/lib/ai/usage', () => ({ createUsageRecorder: () => ({}) }));
vi.mock('@/lib/ai/spend', () => ({ createBudgetGuard: () => ({}) }));
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: vi.fn() }));
import { runValidation } from './validator';
import { splitPrivateFlags } from './rule-visibility';
const base: RunValidationArgs = { storyId: 's', chapterDraft: 'Draft', canonText: 'PUBLIC_CANON', privateCanonText: 'PRIVATE_CANON', attemptCount: 1, progressionModel: 'none', researchRules: [], entities: [], canonExceptions: [], modelConfig: null, userId: null };
beforeEach(() => calls.mockReset().mockResolvedValue([]));
it('F3 validates public canon and private-only canon in separate audiences', async () => {
  calls.mockImplementation(async () => [{ rule_id: 'standard.canon_contradiction', violated: true, description: 'PRIVATE detail' }]);
  const result = await runValidation(base);
  expect(calls).toHaveBeenCalledTimes(2);
  const member = calls.mock.calls[0]![0] as { canonText: string };
  const privateBatch = calls.mock.calls[1]![0] as { canonText: string; rules: { id: string }[] };
  expect(member.canonText).toBe('PUBLIC_CANON');
  expect(privateBatch.canonText).toContain('PUBLIC_CANON'); expect(privateBatch.canonText).toContain('PRIVATE_CANON');
  expect(privateBatch.rules.map(rule => rule.id)).toContain('standard.canon_contradiction');
  expect(result.flags[1]).toMatchObject({ visibility: 'gm', ruleId: 'standard.canon_contradiction' });
  expect(splitPrivateFlags([result.flags[1]!]).memberFlags[0]!.description).toBe('A GM-only rule flagged this chapter.');
});
it('F3 retains public canon with private rules and classifies the entire second batch privately', async () => {
  const gm = { id: 'private', source: 'user' as const, severity: 'warn' as const, visibility: 'gm' as const, check: 'Secret' };
  await runValidation({ ...base, researchRules: [gm] });
  expect(calls).toHaveBeenCalledTimes(2);
  expect(calls.mock.calls[0]![0]).toMatchObject({ canonText: 'PUBLIC_CANON' });
  const rules = (calls.mock.calls[1]![0] as { rules: { id: string }[] }).rules;
  expect(rules.map(rule => rule.id)).toEqual(['private', 'standard.canon_contradiction']);
});
it('F3 empty private context behaves as legacy with one public canon batch', async () => {
  await runValidation({ ...base, privateCanonText: null });
  expect(calls).toHaveBeenCalledTimes(1);
  expect(calls.mock.calls[0]![0]).toMatchObject({ canonText: 'PUBLIC_CANON' });
});

it('keeps compact prompts and schema IDs isolated by audience', async () => {
  const { buildCompactValidatorSchema } = await vi.importActual<typeof import('@/lib/ai/validator-call')>('@/lib/ai/validator-call');
  // The mock exposes the same per-batch input received by the real validator call.
  const gm = { id: 'private-id-marker', source: 'user' as const, severity: 'block' as const, visibility: 'gm' as const, check: 'PRIVATE_RULE_MARKER' };
  await runValidation({ ...base, modelConfig: { passes: { validator: 'compact' } }, researchRules: [gm] });
  const member = calls.mock.calls[0]![0] as { rules: { id: string; check: string }[]; canonText: string };
  const privateBatch = calls.mock.calls[1]![0] as { rules: { id: string; check: string }[]; canonText: string };
  expect(JSON.stringify(member)).not.toContain('PRIVATE_RULE_MARKER');
  expect(JSON.stringify(member)).not.toContain('PRIVATE_CANON');
  expect(JSON.stringify(member)).not.toContain('private-id-marker');
  expect(JSON.stringify(privateBatch)).toContain('PRIVATE_RULE_MARKER');
  expect(buildCompactValidatorSchema(member.rules.map(r => r.id), [], []).safeParse({ violations: member.rules.map((r, i) => ({ rule_id: i === 0 ? 'private-id-marker' : r.id, violated: false, reason_code: 'no_violation', entity_id: null, capability_id: null })) }).success).toBe(false);
});
