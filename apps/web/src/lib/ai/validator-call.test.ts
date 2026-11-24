import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
const gateway = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock('@/lib/ai/gateway', () => ({ callStructured: gateway.call, StructuredOutputError: class extends Error {} }));
vi.mock('@/lib/ai/api-key', () => ({ resolveStoryApiKey: async () => ({ key: 'test' }) }));
import { buildCompactValidatorSchema, buildValidatorPrompt, validatorResponseSchema, VALIDATOR_SYSTEM_PROMPT, runValidatorCall, ValidatorOutputError } from './validator-call';
const rules = [{ id: 'r1', source: 'user' as const, severity: 'block' as const, check: 'Check one' }, { id: 'r2', source: 'user' as const, severity: 'warn' as const, check: 'Check two' }];
const row = { rule_id: 'r1', violated: true, reason_code: 'contradiction', entity_id: 'e1', capability_id: 'c1' };
const clean = { rule_id: 'r2', violated: false, reason_code: 'no_violation', entity_id: null, capability_id: null };
const schema = buildCompactValidatorSchema(['r1', 'r2'], ['e1'], ['c1']);
const valid = { violations: [row, clean] };
const args = { chapterDraft: 'Draft', rules, entitiesText: '[{"id":"e1"}]', entityIds: ['e1'], capabilityIds: ['c1'], modelConfig: { validator: 'chosen/model', passes: { validator: 'compact' as const } }, storyId: 's', usage: { record: vi.fn() }, budget: { assertWithinBudget: vi.fn() } };
describe('compact validator schema', () => {
  it('accepts exact coverage', () => expect(schema.safeParse(valid).success).toBe(true));
  it.each([
    ['duplicate', { violations: [row, row] }], ['missing', { violations: [row] }],
    ['unknown rule', { violations: [row, { ...clean, rule_id: 'foreign' }] }],
    ['unknown entity', { violations: [{ ...row, entity_id: 'foreign' }, clean] }],
    ['unknown capability', { violations: [{ ...row, capability_id: 'foreign' }, clean] }],
    ['false with violation code', { violations: [row, { ...clean, reason_code: 'other' }] }],
    ['true with no violation', { violations: [{ ...row, reason_code: 'no_violation' }, clean] }],
    ['long detail', { violations: [{ ...row, detail: 'x'.repeat(601) }, clean] }],
    ['extra severity', { violations: [{ ...row, severity: 'warn' }, clean] }],
  ])('rejects %s', (_label, value) => expect(schema.safeParse(value).success).toBe(false));
  it('allows only null for empty catalogs', () => {
    const empty = buildCompactValidatorSchema(['r1'], [], []);
    expect(empty.safeParse({ violations: [{ ...row, entity_id: null, capability_id: null }] }).success).toBe(true);
    expect(empty.safeParse({ violations: [{ ...row, capability_id: null }] }).success).toBe(false);
    expect(empty.safeParse({ violations: [{ ...row, entity_id: null }] }).success).toBe(false);
  });
});
it('pins the standard prompt and JSON schema', () => {
  const prompt = buildValidatorPrompt(args).replace(/id="[0-9a-f]{16}"/g, 'id="NONCE"');
  expect({ system: VALIDATOR_SYSTEM_PROMPT, prompt, schema: z.toJSONSchema(validatorResponseSchema, { target: 'draft-07' }) }).toMatchSnapshot();
});
it('uses the compact contract and maps only violations with configured role and model', async () => {
  gateway.call.mockReset().mockImplementation(async (_deps, options) => ({ data: options.schema.parse({ violations: [{ ...row, detail: 'Details.' }, clean] }) }));
  expect(await runValidatorCall(args)).toEqual([{ rule_id: 'r1', violated: true, description: 'The chapter contradicts an established fact or rule. Details.', entity_id: 'e1', capability_id: 'c1' }]);
  const options = gateway.call.mock.calls[0]![1];
  expect(options.role).toBe('validator'); expect(options.modelConfig).toEqual(args.modelConfig); expect(options.userPrompt).not.toContain('severity');
});
it('builds the compact schema from unique rule ids when a batch repeats an id, and still lists rules as given', async () => {
  const dup = { ...rules[0]!, severity: 'log' as const, check: 'Check one again' };
  const batch = [rules[0]!, dup, rules[1]!];
  gateway.call.mockReset().mockImplementation(async (_deps, options) => ({ data: options.schema.parse({ violations: [{ ...row, entity_id: null, capability_id: null }, clean] }) }));
  expect(await runValidatorCall({ ...args, rules: batch })).toEqual([{ rule_id: 'r1', violated: true, description: 'The chapter contradicts an established fact or rule.' }]);
  const options = gateway.call.mock.calls[0]![1];
  expect(options.userPrompt.match(/- id: r1/g)).toHaveLength(2);
  expect(options.schema.safeParse({ violations: [row, row, clean] }).success).toBe(false);
  expect(options.schema.safeParse({ violations: [row] }).success).toBe(false);
  expect(options.schema.safeParse({ violations: [row, { ...clean, rule_id: 'foreign' }] }).success).toBe(false);
  expect(buildCompactValidatorSchema(['r1', 'r1', 'r2'], ['e1'], ['c1']).safeParse(valid).success).toBe(true);
});
it('uses the standard schema and config by default', async () => {
  gateway.call.mockReset().mockResolvedValue({ data: { violations: [] } });
  await runValidatorCall({ ...args, modelConfig: { validator: 'chosen/model' } });
  expect(gateway.call.mock.calls[0]![1]).toMatchObject({ role: 'validator', modelConfig: { validator: 'chosen/model' }, schema: validatorResponseSchema });
});
it('translates structured errors, propagates transport errors, and skips empty rules', async () => {
  const { StructuredOutputError } = await import('@/lib/ai/gateway');
  gateway.call.mockReset().mockRejectedValueOnce(new StructuredOutputError('validator', 2, '', new Error('invalid')));
  await expect(runValidatorCall(args)).rejects.toBeInstanceOf(ValidatorOutputError);
  const error = new Error('transport'); gateway.call.mockRejectedValueOnce(error);
  await expect(runValidatorCall(args)).rejects.toBe(error);
  gateway.call.mockClear(); expect(await runValidatorCall({ ...args, rules: [] })).toEqual([]); expect(gateway.call).not.toHaveBeenCalled();
});



it('retries compact schema failures once and records each physical attempt', async () => {
  vi.stubEnv('ENCRYPTION_MASTER_KEY', Buffer.alloc(32).toString('base64'));
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
  vi.stubEnv('OPENROUTER_API_KEY', 'platform-key');
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'http://localhost:3000');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://test.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'test-anon-key');
  vi.stubEnv('WORKER_SECRET', 'test-worker-secret-value');
  const actual = await vi.importActual<typeof import('./gateway')>('./gateway');
  const reply = (body: unknown) => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(body) } }] }));
  const fetchImpl = vi.fn().mockResolvedValueOnce(reply({ violations: [row, row] })).mockResolvedValueOnce(reply(valid));
  const record = vi.fn();
  const request = { role: 'validator' as const, modelConfig: { validator: 'custom/judge' }, systemPrompt: 'system', userPrompt: 'prompt', schema, storyId: 's' };
  const deps = { apiKey: 'test', fetchImpl, usage: { record }, budget: { assertWithinBudget: vi.fn() } };
  await expect(actual.callStructured(deps, request)).resolves.toMatchObject({ data: valid, resolvedModel: 'custom/judge' });
  expect(fetchImpl).toHaveBeenCalledTimes(2); expect(record).toHaveBeenCalledTimes(2);
  expect(JSON.parse(fetchImpl.mock.calls[1]![1].body).messages[1].content).toContain('failed validation');
  fetchImpl.mockReset().mockImplementation(async () => reply({ violations: [row, row] })); record.mockClear();
  await expect(actual.callStructured(deps, request)).rejects.toBeInstanceOf(actual.StructuredOutputError);
  expect(fetchImpl).toHaveBeenCalledTimes(2); expect(record).toHaveBeenCalledTimes(2);
  vi.unstubAllEnvs();
});
