import { beforeEach, describe, expect, it, vi } from 'vitest';
import { allowAllBudget } from '@/lib/ai/budget.test-helpers';

/**
 * The Gatekeeper (gatekeeper capability), tested against a mocked
 * `callStructured` and a fake `proposals` insert. The suppression path and
 * the retry-then-typed-error path are the two invariants that matter most:
 * a proposal must never reach the Narrator un-adjudicated, and an excepted
 * proposal must never be re-rejected.
 */

const state = vi.hoisted(() => ({
  verdictToReturn: { verdict: 'allow', reasoning: 'Fits established capability.' } as {
    verdict: 'allow' | 'allow_with_limits' | 'reject';
    reasoning: string;
  },
  shouldThrowStructuredError: false,
  shouldThrowTransportError: false,
  batchInvalid: false,
  insertedProposals: [] as Record<string, unknown>[],
  callStructuredCalls: 0,
  rulings: [] as Record<string, unknown>[],
  requests: [] as Record<string, unknown>[],
  usageRecords: [] as Record<string, unknown>[],
  readError: false,
  saveError: false,
  raceWinner: null as Record<string, unknown> | null,
}));

vi.mock('server-only', () => ({}));

vi.mock('@/lib/ai/api-key', () => ({
  resolveStoryApiKey: async () => ({ key: 'test-key', source: 'platform' }),
  resolvePlatformApiKey: () => ({ key: 'test-key', source: 'platform' }),
}));

vi.mock('@/lib/env', () => ({
  serverEnv: () => ({ OPENROUTER_API_KEY: 'test-key' }),
  clientEnv: {},
}));

class FakeStructuredOutputError extends Error {}

vi.mock('@/lib/ai/gateway', () => ({
  StructuredOutputError: FakeStructuredOutputError,
  callStructured: async (deps: { usage: { record: (entry: unknown) => Promise<void> } }, args: Record<string, unknown>) => {
    state.requests.push(args);
    await deps.usage.record({ role: 'gatekeeper', model: 'actual/model', succeeded: !state.shouldThrowStructuredError && !state.shouldThrowTransportError });
    state.callStructuredCalls += 1;

    if (state.shouldThrowStructuredError) {
      throw new FakeStructuredOutputError('malformed output after retry');
    }

    if (state.shouldThrowTransportError) {
      throw new Error('network down');
    }

    if (String(args.systemPrompt).includes('Return an actions array')) {
      if (state.batchInvalid) throw new FakeStructuredOutputError('invalid batch twice');
      const ids = [...String(args.userPrompt).matchAll(/## Submission id\n<untrusted[^>]*>\n([^\n]+)/g)].map((match) => match[1]!);
      const schema = args.schema as { parse: (value: unknown) => unknown };
      return { data: schema.parse({ actions: ids.map((submission_id) => ({ submission_id, ...state.verdictToReturn })).reverse() }), resolvedModel: 'm', usedFallbackModel: false };
    }
    const parsed = (args.schema as { safeParse: (v: unknown) => { success: boolean; data?: unknown } }).safeParse(state.verdictToReturn);
    if (!parsed.success) throw new FakeStructuredOutputError('invalid output twice');
    return { data: parsed.data, resolvedModel: 'm', usedFallbackModel: false };
  },
}));

vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => ({
    from: () => {
      const filters: Record<string, unknown> = {};
      const builder = {
        select: () => builder,
        eq: (key: string, value: unknown) => { filters[key] = value; return builder; },
        maybeSingle: async () => ({ data: state.rulings.find((row) => Object.entries(filters).every(([k, v]) => row[k] === v)) ?? null,
          error: state.readError ? { message: 'read unavailable' } : null }),
      };
      return builder;
    },
    rpc: async (_name: string, args: Record<string, unknown>) => {
      if (state.saveError) return { data: null, error: { message: 'atomic save failed' } };
      let saved = state.rulings.find((row) => row.turn_id === args.p_turn_id && row.submission_id === args.p_submission_id && row.input_hash === args.p_input_hash);
      if (!saved) {
        saved = Object.fromEntries(Object.entries(args).map(([k, v]) => [k.slice(2), v]));
        saved.id = `ruling-${state.rulings.length + 1}`;
        saved.adjudication_revision = state.rulings.filter((r) => r.turn_id === saved!.turn_id && r.submission_id === saved!.submission_id).length + 1;
        if (state.raceWinner) Object.assign(saved, state.raceWinner);
        state.rulings.push(saved);
      }
      if (!state.insertedProposals.some((p) => p.turn_id === saved!.turn_id && p.submission_id === saved!.submission_id && p.adjudication_revision === saved!.adjudication_revision)) {
        const verdict = saved.verdict as Record<string, unknown>;
        state.insertedProposals.push({ story_id: saved.story_id, turn_id: saved.turn_id, submission_id: saved.submission_id,
          adjudication_revision: saved.adjudication_revision, entity_id: saved.entity_id, proposal: saved.proposal,
          verdict: verdict.verdict, reasoning: saved.private_context ? 'A GM-only rule was considered in this ruling.' : verdict.reasoning,
          imposed_limits: saved.private_context ? null : verdict.imposed_limits ?? null,
          suggested_alternative: saved.private_context ? null : verdict.suggested_alternative ?? null,
          narrative_cost: saved.private_context ? null : verdict.narrative_cost ?? null });
      }
      return { data: saved, error: null };
    },
  }),
}));

const { evaluateProposal } = await import('@/lib/engine/gatekeeper');

const nullUsage = { record: async () => {} };

const abilityUnlockEntity = {
  id: 'entity-1',
  type: 'character',
  name: 'Yuji',
  status: 'active',
  data: { abilities: [{ id: 'a1', name: 'Black Flash', status: 'available' }] },
};

const noneModelEntity = {
  id: 'entity-2',
  type: 'character',
  name: 'Detective Holt',
  status: 'active',
  data: { knows: ['the victim had a spare key'] },
};

beforeEach(() => {
  state.verdictToReturn = { verdict: 'allow', reasoning: 'Fits established capability.' };
  state.shouldThrowStructuredError = false;
  state.shouldThrowTransportError = false;
  state.batchInvalid = false;
  state.insertedProposals = [];
  state.callStructuredCalls = 0;
  state.rulings = [];
  state.requests = [];
  state.usageRecords = [];
  state.readError = false;
  state.saveError = false;
  state.raceWinner = null;
});

describe('evaluateProposal', () => {
  it('calls the model and persists the resulting verdict', async () => {
    state.verdictToReturn = { verdict: 'reject', reasoning: 'No established basis for this power.' };

    const { verdict, suppressed } = await evaluateProposal({
      storyId: 'story-1', turnId: 'turn-1', submissionId: 'sub-1',
      entityId: abilityUnlockEntity.id,
      proposal: 'I want to unlock Domain Expansion.',
      progressionModel: 'ability_unlock',
      universeRulesText: '[]',
      entity: abilityUnlockEntity,
      canonExceptions: [],
      modelConfig: null,
      usage: nullUsage,
      budget: allowAllBudget,
    });

    expect(verdict.verdict).toBe('reject');
    expect(suppressed).toBe(false);
    expect(state.insertedProposals).toHaveLength(1);
    expect(state.insertedProposals[0]).toMatchObject({
      story_id: 'story-1',
      entity_id: abilityUnlockEntity.id,
      verdict: 'reject',
    });
  });

  it('degrades to a fallback allow_with_limits verdict when output is unparseable after retry', async () => {
    state.shouldThrowStructuredError = true;

    const { verdict, suppressed } = await evaluateProposal({
      storyId: 'story-1', turnId: 'turn-1', submissionId: 'sub-1',
      entityId: abilityUnlockEntity.id,
      proposal: 'I want to unlock Domain Expansion.',
      progressionModel: 'ability_unlock',
      universeRulesText: '[]',
      entity: abilityUnlockEntity,
      canonExceptions: [],
      modelConfig: null,
      usage: nullUsage,
      budget: allowAllBudget,
    });

    expect(suppressed).toBe(false);
    expect(verdict.verdict).toBe('allow_with_limits');
    expect(verdict.reasoning).toMatch(/^FALLBACK —/);

    // The fallback verdict is still persisted so the degradation is visible.
    expect(state.insertedProposals).toHaveLength(1);
    expect(state.insertedProposals[0]).toMatchObject({
      story_id: 'story-1',
      entity_id: abilityUnlockEntity.id,
      verdict: 'allow_with_limits',
    });
  });

  it('still propagates a non-parse failure (transport/auth/budget) — the turn fails', async () => {
    state.shouldThrowTransportError = true;

    await expect(
      evaluateProposal({
        storyId: 'story-1', turnId: 'turn-1', submissionId: 'sub-1',
        entityId: abilityUnlockEntity.id,
        proposal: 'I want to unlock Domain Expansion.',
        progressionModel: 'ability_unlock',
        universeRulesText: '[]',
        entity: abilityUnlockEntity,
        canonExceptions: [],
        modelConfig: null,
        usage: nullUsage,
        budget: allowAllBudget,
      }),
    ).rejects.toThrow('network down');

    expect(state.insertedProposals).toHaveLength(0);
  });

  it('suppresses a proposal matching a story-wide canon exception without a model call', async () => {
    const { verdict, suppressed } = await evaluateProposal({
      storyId: 'story-1', turnId: 'turn-1', submissionId: 'sub-1',
      entityId: abilityUnlockEntity.id,
      proposal: 'I want to unlock Domain Expansion.',
      progressionModel: 'ability_unlock',
      universeRulesText: '[]',
      entity: abilityUnlockEntity,
      canonExceptions: [{ ruleId: 'gatekeeper.proposal', entityId: null, capabilityId: null }],
      modelConfig: null,
      usage: nullUsage,
      budget: allowAllBudget,
    });

    expect(suppressed).toBe(true);
    expect(verdict.verdict).toBe('allow');
    expect(state.callStructuredCalls).toBe(0);
    expect(state.insertedProposals).toHaveLength(1);
  });

  it('does not suppress a proposal when the exception is scoped to a different entity', async () => {
    const { suppressed } = await evaluateProposal({
      storyId: 'story-1', turnId: 'turn-1', submissionId: 'sub-1',
      entityId: abilityUnlockEntity.id,
      proposal: 'I want to unlock Domain Expansion.',
      progressionModel: 'ability_unlock',
      universeRulesText: '[]',
      entity: abilityUnlockEntity,
      canonExceptions: [{ ruleId: 'gatekeeper.proposal', entityId: 'some-other-entity', capabilityId: null }],
      modelConfig: null,
      usage: nullUsage,
      budget: allowAllBudget,
    });

    expect(suppressed).toBe(false);
    expect(state.callStructuredCalls).toBe(1);
  });

  it('records usage on both success and failure', async () => {
    const records: { succeeded: boolean }[] = [];
    const usage = { record: async (entry: { succeeded: boolean }) => { records.push({ succeeded: entry.succeeded }); } };

    await evaluateProposal({
      storyId: 'story-1', turnId: 'turn-1', submissionId: 'sub-1',
      entityId: null,
      proposal: 'I want to unlock Domain Expansion.',
      progressionModel: 'none',
      universeRulesText: '[]',
      entity: null,
      canonExceptions: [],
      modelConfig: null,
      usage,
      budget: allowAllBudget,
    });

    expect(records).toEqual([{ succeeded: true }]);
    state.shouldThrowTransportError = true;
    await expect(evaluateProposal({ ...retryArgs(), submissionId: 'failed-call', usage })).rejects.toThrow('network down');
    expect(records).toEqual([{ succeeded: true }, { succeeded: false }]);
    expect(state.callStructuredCalls).toBe(2);
  });

  it('runs the same code path for an ability_unlock entity and a none-model entity', async () => {
    await evaluateProposal({
      storyId: 'story-1', turnId: 'turn-1', submissionId: 'sub-1',
      entityId: abilityUnlockEntity.id,
      proposal: 'Unlock a new technique.',
      progressionModel: 'ability_unlock',
      universeRulesText: '[]',
      entity: abilityUnlockEntity,
      canonExceptions: [],
      modelConfig: null,
      usage: nullUsage,
      budget: allowAllBudget,
    });

    await evaluateProposal({
      storyId: 'story-1', turnId: 'turn-1', submissionId: 'sub-1',
      entityId: noneModelEntity.id,
      proposal: 'Deduce who had access to the key.',
      progressionModel: 'none',
      universeRulesText: '[]',
      entity: noneModelEntity,
      canonExceptions: [],
      modelConfig: null,
      usage: nullUsage,
      budget: allowAllBudget,
    });

    expect(state.insertedProposals).toHaveLength(2);
    expect(state.callStructuredCalls).toBe(2);
  });
});


it('keeps the internal private-context ruling but stores only a generic public explanation', async () => {
  state.verdictToReturn = { verdict: 'reject', reasoning: 'Secret lineage determines this ruling.' };
  const result = await evaluateProposal({ storyId: 'story-1', turnId: 'turn-1', submissionId: 'sub-1', entityId: null, proposal: 'An action.', progressionModel: 'none', universeRulesText: 'Secret rule.', privateContext: true, entity: null, canonExceptions: [], modelConfig: null, usage: nullUsage, budget: allowAllBudget });
  expect(result.verdict.reasoning).toContain('Secret lineage');
  expect(JSON.stringify(state.insertedProposals)).not.toContain('Secret');
  expect(state.insertedProposals[0]).toMatchObject({ verdict: 'reject', imposed_limits: null, suggested_alternative: null, narrative_cost: null });
});

const retryArgs = () => ({ storyId: 'story-1', turnId: 'turn-1', submissionId: 'sub-1', entityId: null,
  proposal: 'I find a new technique.', progressionModel: 'none', universeRulesText: '[]', entity: null,
  canonExceptions: [], modelConfig: null, budget: allowAllBudget,
  usage: { record: async (entry: unknown) => { state.usageRecords.push(entry as Record<string, unknown>); } } });

describe('saved adjudications', () => {
  it('reuses an unchanged action after a model settings change without another call or proposal', async () => {
    const args = retryArgs();
    const first = await evaluateProposal(args);
    expect(await evaluateProposal({ ...args, modelConfig: { gatekeeper: 'different/model' } })).toEqual(first);
    expect(state.callStructuredCalls).toBe(1);
    expect(state.insertedProposals).toHaveLength(1);
    expect(state.rulings).toHaveLength(1);
    expect(state.rulings[0]?.input_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(state.rulings[0]?.resolved_model).toBe('m');
    expect(state.usageRecords).toHaveLength(1);
  });

  it('keeps first-generation role, prompts, schema and one usage record per physical call', async () => {
    const { GATEKEEPER_SYSTEM_PROMPT, buildGatekeeperPrompt } = await import('./gatekeeper');
    const { gatekeeperVerdictSchema } = await import('@/lib/ai/gatekeeper-schema');
    const args = retryArgs();
    await evaluateProposal(args);
    const request = state.requests[0]!;
    expect(state.requests).toHaveLength(1);
    expect({ ...request, userPrompt: normalizeFences(request.userPrompt as string) }).toEqual({ role: 'gatekeeper', modelConfig: null, systemPrompt: GATEKEEPER_SYSTEM_PROMPT,
      userPrompt: normalizeFences(buildGatekeeperPrompt(args)),
      schema: gatekeeperVerdictSchema, storyId: args.storyId });
    expect(state.usageRecords).toEqual([{ role: 'gatekeeper', model: 'actual/model', succeeded: true }]);
  });

  it('re-rules only the edited submission and keeps both revisions', async () => {
    const args = retryArgs();
    await evaluateProposal(args);
    await evaluateProposal({ ...args, submissionId: 'sub-2' });
    await evaluateProposal({ ...args, proposal: 'Edited intent.' });
    await evaluateProposal({ ...args, submissionId: 'sub-2' });
    expect(state.callStructuredCalls).toBe(3);
    expect(state.rulings.map((r) => r.adjudication_revision)).toEqual([1, 1, 2]);
    expect(state.insertedProposals).toHaveLength(3);
  });

  it.each(['universeRulesText', 'privateContext', 'entity', 'progressionModel'] as const)('invalidates a changed %s', async (field) => {
    const args = retryArgs();
    await evaluateProposal(args);
    const change = { universeRulesText: 'Changed canon', privateContext: true, entity: abilityUnlockEntity, progressionModel: 'ability_unlock' };
    await evaluateProposal({ ...args, [field]: change[field] });
    expect(state.callStructuredCalls).toBe(2);
  });

  it('reuses a saved parse-failure FALLBACK and records the actual attempted model', async () => {
    state.shouldThrowStructuredError = true;
    const args = retryArgs();
    const first = await evaluateProposal(args);
    state.shouldThrowStructuredError = false;
    expect(await evaluateProposal(args)).toEqual(first);
    expect(first.verdict.reasoning).toMatch(/^FALLBACK/);
    expect(state.rulings[0]).toMatchObject({ source: 'fallback', resolved_model: 'actual/model' });
    expect(state.callStructuredCalls).toBe(1);
    expect(state.insertedProposals).toHaveLength(1);
  });

  it('saves a suppressed action once with no call and a new revision when exception coverage changes', async () => {
    const args = { ...retryArgs(), canonExceptions: [{ ruleId: 'gatekeeper.proposal', entityId: null, capabilityId: null }] };
    const first = await evaluateProposal(args);
    expect(await evaluateProposal(args)).toEqual(first);
    expect(state.callStructuredCalls).toBe(0);
    expect(state.rulings[0]).toMatchObject({ source: 'suppressed', resolved_model: null });
    expect(state.insertedProposals).toHaveLength(1);
    await evaluateProposal({ ...args, canonExceptions: [] });
    expect(state.callStructuredCalls).toBe(1);
    expect(state.rulings).toHaveLength(2);
  });

  it('repairs a lost projection without asking the model', async () => {
    const args = retryArgs();
    const first = await evaluateProposal(args);
    state.insertedProposals = [];
    state.shouldThrowTransportError = true;
    expect(await evaluateProposal(args)).toEqual(first);
    expect(state.insertedProposals).toHaveLength(1);
    expect(state.callStructuredCalls).toBe(1);
    expect(state.rulings).toHaveLength(1);
  });

  it('persists fixed private text and null details while reusing the full internal ruling', async () => {
    Object.assign(state.verdictToReturn, { reasoning: 'Secret lineage.', imposed_limits: ['Secret limit'], suggested_alternative: 'Secret alternative', narrative_cost: 'Secret cost' });
    const args = { ...retryArgs(), privateContext: true };
    const first = await evaluateProposal(args);
    expect(await evaluateProposal(args)).toEqual(first);
    expect(first.verdict.imposed_limits).toEqual(['Secret limit']);
    expect(state.insertedProposals[0]).toMatchObject({ reasoning: 'A GM-only rule was considered in this ruling.', imposed_limits: null, suggested_alternative: null, narrative_cost: null });
    expect(JSON.stringify(state.insertedProposals)).not.toContain('Secret');
  });

  it('saves nothing for a transport failure and can retry', async () => {
    state.shouldThrowTransportError = true;
    await expect(evaluateProposal(retryArgs())).rejects.toThrow('network down');
    expect(state.rulings).toEqual([]);
    expect(state.insertedProposals).toEqual([]);
    state.shouldThrowTransportError = false;
    await evaluateProposal(retryArgs());
    expect(state.rulings).toHaveLength(1);
  });

  it('adopts the durable winner when a stale-recovery generator wins the race', async () => {
    state.raceWinner = { verdict: { verdict: 'reject', reasoning: 'Other generator won.' }, source: 'model' };
    expect((await evaluateProposal(retryArgs())).verdict.reasoning).toBe('Other generator won.');
    expect((await evaluateProposal(retryArgs())).verdict.reasoning).toBe('Other generator won.');
    expect(state.callStructuredCalls).toBe(1);
    expect(state.insertedProposals).toHaveLength(1);
  });

  it('fails closed on storage errors', async () => {
    state.readError = true;
    await expect(evaluateProposal(retryArgs())).rejects.toThrow('read unavailable');
    expect(state.callStructuredCalls).toBe(0);
    state.readError = false;
    state.saveError = true;
    await expect(evaluateProposal(retryArgs())).rejects.toThrow('atomic save failed');
    expect(state.rulings).toEqual([]);
  });
});

function normalizeFences(prompt: string): string {
  return prompt.replace(/id="[a-f0-9]{16}"/g, 'id="NONCE"');
}

it('adds previous options only when provided, as an untrusted per-action section', async () => {
  const { gatekeeperPromptParts, gatekeeperBatchPromptParts } = await import('./gatekeeper');
  const args = retryArgs();
  const base = gatekeeperPromptParts(args);
  expect(gatekeeperPromptParts({ ...args, previousOptions: '  ' })).toEqual(base);
  const withOptions = gatekeeperPromptParts({ ...args, previousOptions: '1. Go' });
  expect(withOptions.sections.find((section) => section.heading === 'Previous options for this character')).toEqual({ heading: 'Previous options for this character', untrusted: 'A bare number or "n"/"and" list in the proposal is a pick from this list.\n1. Go' });
  expect(gatekeeperBatchPromptParts([{ submissionId: 'one', parts: withOptions }]).sections).toContainEqual(withOptions.sections[1]);
});

it('renders exactly the hashed pre-fence parts, preserving all fields and fresh physical fence ids', async () => {
  const { gatekeeperPromptParts, buildGatekeeperPrompt } = await import('./gatekeeper');
  const { untrustedSections } = await import('@/lib/ai/untrusted');
  const { createHash } = await import('node:crypto');
  const args = { ...retryArgs(), entity: abilityUnlockEntity };
  const parts = gatekeeperPromptParts(args);
  // JSON round-trip is the exact stable value hashed by evaluateProposal.
  const hashedParts = JSON.parse(JSON.stringify(parts));
  const expected = normalizeFences(untrustedSections(hashedParts.sections));
  const first = buildGatekeeperPrompt(args);
  const second = buildGatekeeperPrompt(args);
  expect(normalizeFences(first)).toBe(expected);
  expect(normalizeFences(second)).toBe(expected);
  expect(first).not.toBe(second);
  await evaluateProposal(args);
  expect(state.rulings[0]?.input_hash).toBe(createHash('sha256').update(JSON.stringify([hashedParts, false, false])).digest('hex'));
  expect(normalizeFences(state.requests[0]!.userPrompt as string)).toBe(expected);
  expect(state.requests[0]!.systemPrompt).toBe(hashedParts.systemPrompt);
  const firstIds = [...(state.requests[0]!.userPrompt as string).matchAll(/<untrusted[^>]*id="([a-f0-9]{16})"/g)].map((m) => m[1]);
  await evaluateProposal({ ...args, submissionId: 'sub-2' });
  const secondIds = [...(state.requests[1]!.userPrompt as string).matchAll(/<untrusted[^>]*id="([a-f0-9]{16})"/g)].map((m) => m[1]);
  expect(firstIds).toHaveLength(3);
  expect(secondIds).toHaveLength(3);
  expect(secondIds.every((id) => !firstIds.includes(id))).toBe(true);
  expect(normalizeFences(state.requests[1]!.userPrompt as string)).toBe(expected);
});


describe('batch Gatekeeper adapter', () => {
  const actions = (count: number) => Array.from({ length: count }, (_, i) => ({ ...retryArgs(), submissionId: `sub-${i}`, proposal: `Proposal ${i}` }));

  it('requires independent batch rulings without changing the per-action request bytes', async () => {
    const { evaluateProposals } = await import('./gatekeeper');
    const { createHash } = await import('node:crypto');
    // Literal contract, deliberately independent of the prompt-producing helper.
    const instruction = "Rule on each action independently, as if it were the only action submitted, against the rules, canon and its own entity. Do not let one action's proposal change another action's verdict, limits or reasoning. Do not refer to other actions in an action's reasoning. How the actions combine is the narrator's job.";
    await evaluateProposals(actions(4));
    expect(state.requests[0]!.systemPrompt).toContain(instruction);

    await evaluateProposal({ ...retryArgs(), submissionId: 'single-action' });
    const request = state.requests[1]!;
    expect(request.systemPrompt).not.toContain(instruction);
    // Frozen from the part 1 before-image, not from today's prompt helper.
    expect(createHash('sha256').update(String(request.systemPrompt)).digest('hex'))
      .toBe('7a1dc1b76c786ed97b584dd3af2d1e6c31144e5974db6afc84546811c2ac6049');
    expect(normalizeFences(String(request.userPrompt))).toBe([
      '## Proposal',
      '<untrusted label="Proposal" id="NONCE">',
      'I find a new technique.',
      '</untrusted id="NONCE">',
      '',
      '## Progression model',
      'none',
      '',
      '## Universe rules',
      '<untrusted label="Universe rules" id="NONCE">',
      '[]',
      '</untrusted id="NONCE">',
      '',
      '## Proposing entity',
      '<untrusted label="Proposing entity" id="NONCE">',
      '{"id":"","type":"","name":"(unclaimed entity)","status":"active","data":{}}',
      '</untrusted id="NONCE">',
    ].join('\n'));
  });

  it.each([[0, 0], [1, 1], [2, 1], [4, 1], [8, 1], [9, 2]])('rules %i unfinished actions with %i calls and reuses on retry', async (count, calls) => {
    const { evaluateProposals } = await import('./gatekeeper');
    const args = actions(count);
    const first = await evaluateProposals(args);
    expect(first).toHaveLength(count);
    expect(state.callStructuredCalls).toBe(calls);
    expect(state.rulings).toHaveLength(count);
    expect(state.usageRecords).toHaveLength(calls);
    expect(state.requests.every((request) => request.role === 'gatekeeper')).toBe(true);
    expect(state.rulings.every((ruling) => ruling.mode === (count === 1 ? 'per_action' : 'batch'))).toBe(true);
    expect(await evaluateProposals(args)).toEqual(first);
    expect(state.callStructuredCalls).toBe(calls);
  });

  it('batches only two unsaved actions of four, and shares reuse across modes', async () => {
    const { evaluateProposals } = await import('./gatekeeper');
    const args = actions(4);
    await Promise.all(args.slice(0, 2).map(evaluateProposal));
    await evaluateProposals(args);
    expect(state.callStructuredCalls).toBe(3);
    expect(state.rulings.map((row) => row.mode)).toEqual(['per_action', 'per_action', 'batch', 'batch']);
    await Promise.all(args.map(evaluateProposal));
    expect(state.callStructuredCalls).toBe(3);
  });

  it('excludes suppression before counting the single remaining action', async () => {
    const { evaluateProposals } = await import('./gatekeeper');
    const args = actions(2);
    args[0]!.canonExceptions = [{ ruleId: 'gatekeeper.proposal', entityId: null, capabilityId: null }] as typeof args[0]['canonExceptions'];
    await evaluateProposals(args);
    expect(state.callStructuredCalls).toBe(1);
    expect(state.rulings.map((r) => r.source)).toContain('suppressed');
    expect(state.requests[0]!.systemPrompt).not.toContain('Return an actions array');
  });

  it('falls back for exactly the invalid batch and keeps visible per-action FALLBACK', async () => {
    const { evaluateProposals } = await import('./gatekeeper');
    state.batchInvalid = true;
    await evaluateProposals(actions(4));
    expect(state.callStructuredCalls).toBe(5);
    expect(state.rulings.every((row) => row.mode === 'per_action_fallback')).toBe(true);
    state.rulings = []; state.insertedProposals = [];
    state.shouldThrowStructuredError = true;
    const rulings = await evaluateProposals(actions(2));
    expect(rulings.every((row) => row.verdict.reasoning.startsWith('FALLBACK'))).toBe(true);
    expect(state.rulings.every((row) => row.mode === 'per_action_fallback' && row.source === 'fallback')).toBe(true);
  });

  it('propagates batch transport without fallback or saves', async () => {
    const { evaluateProposals } = await import('./gatekeeper');
    state.shouldThrowTransportError = true;
    await expect(evaluateProposals(actions(4))).rejects.toThrow('network down');
    expect(state.callStructuredCalls).toBe(1);
    expect(state.rulings).toEqual([]);
  });

  it('renders all batch content from the individually hashed parts with fresh fences', async () => {
    const { evaluateProposals, gatekeeperPromptParts, gatekeeperBatchPromptParts } = await import('./gatekeeper');
    const { untrustedSections } = await import('@/lib/ai/untrusted');
    const { createHash } = await import('node:crypto');
    const args = actions(2);
    const stable = args.map((args) => ({ submissionId: args.submissionId, parts: gatekeeperPromptParts(args) }));
    const batchParts = gatekeeperBatchPromptParts(stable);
    const expected = [
      ...stable[0]!.parts.sections.filter((s) => ['Progression model', 'Universe rules'].includes(s.heading)),
      ...stable.flatMap(({ submissionId, parts }) => [
        { heading: 'Submission id', untrusted: submissionId },
        ...parts.sections.filter((s) => !['Progression model', 'Universe rules'].includes(s.heading)),
      ]),
    ];
    expect(batchParts.sections).toEqual(expected);
    await evaluateProposals(args);
    expect(normalizeFences(String(state.requests[0]!.userPrompt))).toBe(normalizeFences(untrustedSections(expected)));
    expect(state.requests[0]!.systemPrompt).toBe(batchParts.systemPrompt);
    for (const { submissionId, parts } of stable) {
      expect(state.rulings.find((r) => r.submission_id === submissionId)?.input_hash)
        .toBe(createHash('sha256').update(JSON.stringify([parts, false, false])).digest('hex'));
    }
    const firstPrompt = state.requests[0]!.userPrompt;
    state.rulings = []; state.insertedProposals = [];
    await evaluateProposals(args);
    expect(state.requests[1]!.userPrompt).not.toBe(firstPrompt);
    expect(normalizeFences(String(state.requests[1]!.userPrompt))).toBe(normalizeFences(String(firstPrompt)));
  });
});

it('adapts an enabled check and keeps the winning provenance', async () => {
  Object.assign(state.verdictToReturn, { uncertain: true, check_key: 'focus', difficulty_tier: 'standard' });
  const result = await evaluateProposal({ ...retryArgs(), diceEnabled: true, checks: { keys: ['focus'], tiers: ['standard'], guidance: 'Use the catalog.' } });
  expect(result.check).toEqual({ key: 'focus', tier: 'standard' });
  expect(result.checkUnavailable).toBe(false);
  expect(state.rulings[0]?.verdict).toMatchObject({ uncertain: true, check_key: 'focus', difficulty_tier: 'standard' });
});

it('pins the legacy input hash before adapter changes', async () => {
  await evaluateProposal(retryArgs());
  expect(state.rulings[0]?.input_hash).toBe('ba82e4ed6832359a5e34b5aca107eccb3a54b36857ed2cd38b76de678fabdc8b');
});

describe('check-enabled adjudication', () => {
  const checks = { keys: ['focus'], tiers: ['standard'], guidance: 'Use the catalog.' };
  it('keeps empty catalogs identical and changes identity for catalog changes', async () => {
    const { gatekeeperPromptParts, buildGatekeeperPrompt } = await import('./gatekeeper');
    const a = retryArgs(); const b = { ...a, diceEnabled: true, checks: { ...checks, keys: [] } };
    expect(gatekeeperPromptParts(a)).toEqual(gatekeeperPromptParts(b));
    expect(normalizeFences(buildGatekeeperPrompt(a))).toBe(normalizeFences(buildGatekeeperPrompt(b)));
    const first = await evaluateProposal(a); expect(await evaluateProposal(b)).toEqual(first);
    expect(first.check).toBeNull(); expect(first.checkUnavailable).toBe(false);
    const enabled = { ...a, checks, diceEnabled: true }; const e = await evaluateProposal(enabled);
    expect(await evaluateProposal(enabled)).toEqual(e);
    const variants = [{ ...checks, keys: [...checks.keys, 'other'] }, { ...checks, tiers: ['different'] }, { ...checks, guidance: 'Different' }];
    const results = await Promise.all(variants.map((c) => evaluateProposal({ ...a, checks: c, diceEnabled: true })));
    expect(new Set([e.inputHash, ...results.map((r) => r.inputHash)]).size).toBe(4);
  });
  it('handles rejection, suppression and exhausted parsing', async () => {
    const a = { ...retryArgs(), checks, diceEnabled: true };
    Object.assign(state.verdictToReturn, { verdict: 'reject', uncertain: true, check_key: 'focus', difficulty_tier: 'standard' });
    const rejected = await evaluateProposal(a); expect(rejected.check).toBeNull(); expect(rejected.checkUnavailable).toBe(false);
    const suppressed = await evaluateProposal({ ...a, submissionId: 'suppressed', canonExceptions: [{ ruleId: 'gatekeeper.proposal', entityId: null, capabilityId: null }] });
    expect(suppressed.check).toBeNull(); expect(suppressed.checkUnavailable).toBe(false);
    Object.assign(state.verdictToReturn, { verdict: 'allow', check_key: 'foreign' });
    const fallback = await evaluateProposal({ ...a, submissionId: 'invalid' });
    expect(fallback.check).toBeNull(); expect(fallback.checkUnavailable).toBe(true); expect(fallback.source).toBe('fallback');
  });
  it('returns the saved winner metadata and check on a race and reuse', async () => {
    state.raceWinner = { id: 'winner', adjudication_revision: 7, mode: 'batch', source: 'model', verdict: { verdict: 'allow', reasoning: 'Winner', uncertain: true, check_key: 'focus', difficulty_tier: 'standard' } };
    const a = { ...retryArgs(), checks, diceEnabled: true }; const first = await evaluateProposal(a);
    expect(first).toMatchObject({ rulingId: 'winner', revision: 7, mode: 'batch', source: 'model', check: { key: 'focus', tier: 'standard' }, checkUnavailable: false });
    expect(await evaluateProposal(a)).toEqual(first); expect(state.callStructuredCalls).toBe(1);
  });
  it('uses each catalog in a mixed batch and per-action fallback', async () => {
    const { evaluateProposals } = await import('./gatekeeper');
    const a = { ...retryArgs(), submissionId: 'one', checks, diceEnabled: true }; const b = { ...retryArgs(), submissionId: 'two' };
    await evaluateProposals([b, a]);
    const schema = state.requests[0]!.schema as { safeParse: (v: unknown) => { success: boolean } };
    const verdict = { verdict: 'allow', reasoning: 'ok', uncertain: true, check_key: 'focus', difficulty_tier: 'standard' };
    expect(schema.safeParse({ actions: [{ submission_id: 'one', ...verdict }, { submission_id: 'two', ...verdict }] }).success).toBe(false);
    expect(String(state.requests[0]!.systemPrompt)).toContain('When a check is appropriate');
    state.rulings = []; state.insertedProposals = []; state.requests = []; state.batchInvalid = true;
    await evaluateProposals([a, b]); expect(state.requests).toHaveLength(3);
    expect(state.rulings.every((r) => r.mode === 'per_action_fallback')).toBe(true);
    expect((state.requests[1]!.schema as { safeParse: (v: unknown) => { success: boolean } }).safeParse(verdict).success).toBe(true);
  });
  it('propagates mixed batch transport failure without saving', async () => {
    const { evaluateProposals } = await import('./gatekeeper'); state.shouldThrowTransportError = true;
    await expect(evaluateProposals([{ ...retryArgs(), checks, diceEnabled: true }, { ...retryArgs(), submissionId: 'two' }])).rejects.toThrow('network down');
    expect(state.rulings).toEqual([]); expect(state.callStructuredCalls).toBe(1);
  });
});

describe('dice off adds no check material', () => {
  const checks = { keys: ['focus'], tiers: ['standard'], guidance: 'Use the catalog.' };
  it('drops the catalog from prompt parts, identity and the request when diceEnabled is absent or false', async () => {
    const { gatekeeperPromptParts, buildGatekeeperPrompt } = await import('./gatekeeper');
    const a = retryArgs();
    for (const flag of [undefined, false]) {
      const withChecks = { ...a, checks, ...(flag === undefined ? {} : { diceEnabled: flag }) };
      expect(gatekeeperPromptParts(withChecks)).toEqual(gatekeeperPromptParts(a));
      expect(normalizeFences(buildGatekeeperPrompt(withChecks))).toBe(normalizeFences(buildGatekeeperPrompt(a)));
      expect(gatekeeperPromptParts(withChecks).systemPrompt).not.toContain('When a check is appropriate');
    }
    Object.assign(state.verdictToReturn, { uncertain: true, check_key: 'focus', difficulty_tier: 'standard' });
    const off = await evaluateProposal({ ...a, checks });
    expect(off.check).toBeNull(); expect(off.checkUnavailable).toBe(false);
    expect(String(state.requests.at(-1)!.systemPrompt)).not.toContain('When a check is appropriate');
  });
  it('still offers checks when diceEnabled is true', async () => {
    const { gatekeeperPromptParts } = await import('./gatekeeper');
    expect(gatekeeperPromptParts({ ...retryArgs(), checks, diceEnabled: true }).systemPrompt).toContain('When a check is appropriate');
  });
});
