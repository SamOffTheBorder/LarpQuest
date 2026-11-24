import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The validator loop orchestrator (validator-loop capability), tested against
 * a mocked `runValidatorCall` so each severity/retry path is exercised
 * directly rather than through the full turns.ts generation loop (that
 * integration is covered by turns.test.ts and exit-criterion.test.ts).
 */

const state = vi.hoisted(() => ({
  violations: [] as { rule_id: string; violated: boolean; description: string; entity_id?: string; capability_id?: string }[],
  canonExceptionRows: [] as Record<string, unknown>[],
  usageRecords: [] as { role: string; succeeded: boolean }[],
  violatedIds: null as string[] | null,
  namedCapability: null as string | null,
  schemas: [] as { schema: { safeParse: (v: unknown) => { success: boolean } }; ids: string[] }[],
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

vi.mock('@/lib/ai/usage', () => ({
  createUsageRecorder: () => ({
    record: async (entry: { role: string; succeeded: boolean }) => {
      state.usageRecords.push({ role: entry.role, succeeded: entry.succeeded });
    },
  }),
}));

vi.mock('@/lib/ai/gateway', () => ({
  StructuredOutputError: class FakeStructuredOutputError extends Error {},
  callStructured: async (deps: { usage: { record: (entry: Record<string, unknown>) => Promise<void> } }, options: { userPrompt: string; schema: { parse: (v: unknown) => unknown } }) => {
    await deps.usage.record({ role: 'validator', model: 'm', promptTokens: 0, completionTokens: 0, costUsd: 0, succeeded: true, usedFallbackModel: false });
    if (state.violatedIds) {
      // Answer exactly as a model would: one entry per unique rule id listed in the prompt, parsed through the call's own schema.
      const ids = [...new Set([...options.userPrompt.matchAll(/^- id: (.+)$/gm)].map((m) => m[1]!))];
      const compact = options.userPrompt.indexOf('severity:') === -1;
      const entries = ids.map((id) => compact
        ? { rule_id: id, violated: state.violatedIds!.includes(id), reason_code: state.violatedIds!.includes(id) ? 'contradiction' : 'no_violation', entity_id: null, capability_id: state.violatedIds!.includes(id) ? state.namedCapability : null }
        : { rule_id: id, violated: state.violatedIds!.includes(id), description: 'd', ...(state.namedCapability && state.violatedIds!.includes(id) ? { capability_id: state.namedCapability } : {}) });
      state.schemas.push({ schema: options.schema as never, ids });
      return { data: options.schema.parse({ violations: entries }), resolvedModel: 'm', usedFallbackModel: false };
    }
    return {
      data: { violations: state.violations },
      resolvedModel: 'm',
      usedFallbackModel: false,
    };
  },
}));

vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          then: (resolve: (v: { data: unknown[]; error: null }) => void) => {
            resolve({ data: state.canonExceptionRows, error: null });
          },
        }),
      }),
    }),
  }),
}));

const { runValidation, loadCanonExceptions, buildBlockRetryAddendum, toValidationReportJson } = await import(
  '@/lib/engine/validator'
);

beforeEach(() => {
  state.violations = [];
  state.canonExceptionRows = [];
  state.usageRecords = [];
  state.violatedIds = null;
  state.namedCapability = null;
  state.schemas = [];
});

const baseArgs = {
  storyId: 'story-1',
  chapterDraft: 'A chapter draft.',
  progressionModel: 'ability_unlock',
  researchRules: [],
  entities: [],
  canonExceptions: [],
  modelConfig: null,
  userId: 'user-1',
};

describe('runValidation', () => {
  it('uses rule severity and exceptions with compact responses across the retry limit', async () => {
    state.violations = [{ rule_id: 'standard.dead_entity_acts', violated: true, reason_code: 'contradiction', entity_id: null, capability_id: null }] as unknown as typeof state.violations;
    const modelConfig = { passes: { validator: 'compact' as const } };
    for (const [attemptCount, action] of [[1, 'retry'], [2, 'retry'], [3, 'fail']] as const) {
      const outcome = await runValidation({ ...baseArgs, modelConfig, attemptCount });
      expect(outcome.action).toBe(action);
      expect(outcome.flags[0]?.severity).toBe('block');
    }
    const suppressed = await runValidation({ ...baseArgs, modelConfig, attemptCount: 1, canonExceptions: [{ ruleId: 'standard.dead_entity_acts', entityId: null, capabilityId: null }] });
    expect(suppressed.action).toBe('publish');
  });
  it('compact validates a batch with a duplicated rule id and yields the same flags as standard', async () => {
    // A research rule reusing a standard id, and a private rule plus the private batch's added canon rule sharing an id.
    const researchRules = [
      { id: 'standard.dead_entity_acts', source: 'user' as const, severity: 'log' as const, check: 'Research duplicate' },
      { id: 'standard.canon_contradiction', source: 'user' as const, severity: 'warn' as const, visibility: 'gm' as const, check: 'Private canon' },
    ];
    state.violatedIds = ['standard.dead_entity_acts', 'standard.canon_contradiction'];
    const standard = await runValidation({ ...baseArgs, researchRules, attemptCount: 1, privateCanonText: 'PRIV' });
    const compact = await runValidation({ ...baseArgs, researchRules, attemptCount: 1, privateCanonText: 'PRIV', modelConfig: { passes: { validator: 'compact' as const } } });
    const shape = (flags: typeof standard.flags) => flags.map((f) => ({ ruleId: f.ruleId, severity: f.severity, visibility: f.visibility }));
    expect(shape(compact.flags)).toEqual(shape(standard.flags));
    expect(compact.flags.length).toBeGreaterThan(0);
    // Duplicate ids resolve as under standard: evaluateRules keeps the last rule with that id, so the research rule supplies the severity.
    expect(compact.flags.find((f) => f.ruleId === 'standard.dead_entity_acts')?.severity).toBe('log');
  });
  describe('capability attribution under compact', () => {
    const entitySchema = { entity_types: { character: { label: 'Character', fields: [{ key: 'powers', label: 'Powers', type: 'capability_list' }, { key: 'rank', label: 'Rank', type: 'string' }] } } } as never;
    const entity = { id: 'e1', type: 'character', name: 'Ann', status: 'active', data: { powers: [{ id: 'cap1', name: 'Fire', status: 'available' }, { name: 'no id', status: 'x' }], rank: 'cap-not-a-capability' } };
    const exception = [{ ruleId: 'standard.dead_entity_acts', entityId: null, capabilityId: 'cap1' }];
    const run = (passes: 'compact' | undefined, extra: object = {}) => runValidation({ ...baseArgs, attemptCount: 1, entities: [entity], canonExceptions: exception, entitySchema, ...(passes ? { modelConfig: { passes: { validator: passes } } } : {}), ...extra } as never);
    it('suppresses a capability-scoped exception exactly as standard does', async () => {
      state.violatedIds = ['standard.dead_entity_acts']; state.namedCapability = 'cap1';
      const standard = await run(undefined);
      const compact = await run('compact');
      expect(standard.action).toBe('publish'); expect(standard.flags).toEqual([]);
      expect(compact.action).toBe('publish'); expect(compact.flags).toEqual([]);
    });
    // Whether call `i`'s schema accepts a full answer in which the first rule is violated and names `cap`.
    const accepts = (i: number, cap: string | null) => {
      const { schema, ids } = state.schemas[i]!;
      return schema.safeParse({ violations: ids.map((id, n) => n === 0
        ? { rule_id: id, violated: true, reason_code: 'contradiction', entity_id: null, capability_id: cap }
        : { rule_id: id, violated: false, reason_code: 'no_violation', entity_id: null, capability_id: null }) }).success;
    };
    it('accepts a capability id present in the call entities and rejects one that is not', async () => {
      state.violatedIds = []; await run('compact');
      expect(accepts(0, 'cap1')).toBe(true);
      expect(accepts(0, 'foreign')).toBe(false);
    });
    it('does not throw for an unknown entity type or a malformed capability value, and stays null-only without a schema', async () => {
      const odd = [{ ...entity, id: 'e2', type: 'ghost' }, { ...entity, id: 'e3', data: { powers: 'oops' } }, { ...entity, id: 'e4', data: {} }];
      state.violatedIds = []; await run('compact', { entities: odd });
      expect(accepts(0, 'cap1')).toBe(false); expect(accepts(0, null)).toBe(true);
      state.schemas = []; await run('compact', { entitySchema: undefined });
      expect(accepts(0, 'cap1')).toBe(false); expect(accepts(0, null)).toBe(true);
    });
    it('builds each call set from that call entities only (both audience calls get the same entities today, so a private-only entity cannot arise yet)', async () => {
      const gm = { id: 'private', source: 'user' as const, severity: 'warn' as const, visibility: 'gm' as const, check: 'Secret' };
      state.violatedIds = []; await run('compact', { researchRules: [gm], privateCanonText: 'P' });
      expect(state.schemas).toHaveLength(2);
      expect([accepts(0, 'cap1'), accepts(1, 'cap1')]).toEqual([true, true]);
    });
  });
  it('publishes when no violations are reported', async () => {
    state.violations = [];

    const outcome = await runValidation({ ...baseArgs, attemptCount: 1 });

    expect(outcome.action).toBe('publish');
    expect(outcome.flags).toEqual([]);
  });

  it('publishes with warn/log flags recorded rather than blocking', async () => {
    state.violations = [
      { rule_id: 'standard.intent_not_addressed', violated: true, description: 'Ignored a submission.' },
    ];

    const outcome = await runValidation({ ...baseArgs, attemptCount: 1 });

    expect(outcome.action).toBe('publish');
    expect(outcome.flags).toHaveLength(1);
    expect(outcome.flags[0]?.severity).toBe('warn');
  });

  it('retries on a block-severity flag under the retry cap', async () => {
    state.violations = [
      { rule_id: 'standard.dead_entity_acts', violated: true, description: 'A dead entity acted.' },
    ];

    const outcome = await runValidation({ ...baseArgs, attemptCount: 1 });

    expect(outcome).toMatchObject({ action: 'retry', blockingRuleIds: ['standard.dead_entity_acts'] });
  });

  it('still retries on the second block-severity attempt (attemptCount 2, cap 2)', async () => {
    state.violations = [
      { rule_id: 'standard.dead_entity_acts', violated: true, description: 'A dead entity acted.' },
    ];

    const outcome = await runValidation({ ...baseArgs, attemptCount: 2 });

    expect(outcome.action).toBe('retry');
  });

  it('fails the turn once the retry cap is exceeded', async () => {
    state.violations = [
      { rule_id: 'standard.dead_entity_acts', violated: true, description: 'A dead entity acted.' },
    ];

    const outcome = await runValidation({ ...baseArgs, attemptCount: 3 });

    expect(outcome).toMatchObject({ action: 'fail', blockingRuleIds: ['standard.dead_entity_acts'] });
  });

  it('records usage for the validator call', async () => {
    state.violations = [];

    await runValidation({ ...baseArgs, attemptCount: 1 });

    expect(state.usageRecords).toContainEqual({ role: 'validator', succeeded: true });
  });

  it('suppresses a violation matching a canon exception, so it does not block', async () => {
    state.violations = [
      { rule_id: 'standard.dead_entity_acts', violated: true, description: 'A dead entity acted.' },
    ];

    const outcome = await runValidation({
      ...baseArgs,
      attemptCount: 1,
      canonExceptions: [{ ruleId: 'standard.dead_entity_acts', entityId: null, capabilityId: null }],
    });

    expect(outcome.action).toBe('publish');
  });
});

describe('loadCanonExceptions', () => {
  it('maps rows into CanonException shape', async () => {
    state.canonExceptionRows = [{ rule_id: 'r1', entity_id: 'e1', capability_id: null }];

    const exceptions = await loadCanonExceptions('story-1');

    expect(exceptions).toEqual([{ ruleId: 'r1', entityId: 'e1', capabilityId: null }]);
  });
});

describe('buildBlockRetryAddendum', () => {
  it('includes only block-severity flags in the addendum', () => {
    const addendum = buildBlockRetryAddendum([
      { ruleId: 'r1', severity: 'block', description: 'block violation' },
      { ruleId: 'r2', severity: 'warn', description: 'warn violation' },
    ]);

    expect(addendum).toContain('block violation');
    expect(addendum).not.toContain('warn violation');
  });
});

describe('toValidationReportJson', () => {
  it('serializes flags with null defaults for absent entity/capability ids', () => {
    const json = toValidationReportJson([{ ruleId: 'r1', severity: 'log', description: 'd' }]);

    expect(json).toEqual([{ rule_id: 'r1', severity: 'log', description: 'd', entity_id: null, capability_id: null }]);
  });
});
