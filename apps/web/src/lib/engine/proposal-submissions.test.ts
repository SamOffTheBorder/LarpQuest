import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/env', () => ({
  serverEnv: () => ({ OPENROUTER_API_KEY: 'test-key' }),
  clientEnv: {},
}));

const { buildProposalSubmissions } = await import('@/lib/engine/turns');

/**
 * The pure mapping from submission rows to Gatekeeper-bound proposals.
 * Covers: a character action always contributes a proposal (its content is
 * written as one); a no-proposal row contributes nothing; `take_as_fact` is
 * honored only for an owner/GM's entity-attached row.
 */

const MANAGERS = new Set(['owner-1', 'gm-1']);

function row(over: Partial<Parameters<typeof buildProposalSubmissions>[0][number]>) {
  return {
    id: 'sub-1',
    entity_id: 'ent-1',
    user_id: 'owner-1',
    proposals: { text: 'Sammy cuts the rope.' },
    take_as_fact: false,
    ...over,
  };
}

describe('buildProposalSubmissions', () => {
  it('a character action contributes a proposal to evaluate', () => {
    const out = buildProposalSubmissions([row({})], MANAGERS);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ entityId: 'ent-1', proposal: 'Sammy cuts the rope.', takeAsFact: false });
  });

  it('a row with no {text} proposal contributes nothing', () => {
    const out = buildProposalSubmissions(
      [row({ proposals: null }), row({ id: 'sub-2', proposals: {} })],
      MANAGERS,
    );
    expect(out).toHaveLength(0);
  });

  it('honors take_as_fact for an owner/GM entity-attached row', () => {
    const out = buildProposalSubmissions([row({ take_as_fact: true, user_id: 'gm-1' })], MANAGERS);
    expect(out[0]?.takeAsFact).toBe(true);
    expect(out[0]?.createdBy).toBe('gm-1');
  });

  it('drops take_as_fact from a non-manager', () => {
    const out = buildProposalSubmissions(
      [row({ take_as_fact: true, user_id: 'player-1' })],
      MANAGERS,
    );
    expect(out[0]?.takeAsFact).toBe(false);
  });

  it('drops take_as_fact from a no-entity (story) submission', () => {
    const out = buildProposalSubmissions(
      [row({ take_as_fact: true, entity_id: null })],
      MANAGERS,
    );
    // No entity, but it still carries a {text} proposal, so it maps — just not as fact.
    expect(out[0]?.takeAsFact).toBe(false);
  });
});
