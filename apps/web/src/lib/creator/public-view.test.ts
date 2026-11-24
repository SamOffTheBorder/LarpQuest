import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { buildPublicPoll } from './public-view';

function snapshot(overrides: Record<string, unknown> = {}) {
  return {
    outcome: 'ok',
    poll: {
      id: 'SECRET-POLL-ID',
      status: 'open',
      title: 'Which way?',
      options: [
        { id: 'o1', text: 'Left', secret: 'SECRET-OPTION-FIELD' },
        { id: 'o2', text: 'Right' },
      ],
      tallies: [
        { optionId: 'o1', count: 3, voters: ['SECRET-DIGEST'] },
        { optionId: 'o2', count: 1 },
      ],
      require_sign_in: true,
      closes_at: 'SECRET-DEADLINE',
      server_time: 'SECRET-TIME',
      creator_id: 'SECRET-CREATOR',
      story_id: 'SECRET-STORY',
      turn_id: 'SECRET-TURN',
      entity_id: 'SECRET-ENTITY',
      winning_option: 'SECRET-WINNER',
      submission_id: 'SECRET-SUBMISSION',
      ...overrides,
    },
  };
}

describe('buildPublicPoll', () => {
  it('returns exactly the four keys at the top level and in options and tallies', () => {
    const view = buildPublicPoll(snapshot());
    expect(view).not.toBeNull();
    expect(Object.keys(view!).sort()).toEqual(['options', 'status', 'tallies', 'title']);
    for (const option of view!.options) expect(Object.keys(option).sort()).toEqual(['id', 'text']);
    for (const tally of view!.tallies) expect(Object.keys(tally).sort()).toEqual(['count', 'optionId']);
    expect(view).toEqual({
      title: 'Which way?',
      options: [
        { id: 'o1', text: 'Left' },
        { id: 'o2', text: 'Right' },
      ],
      tallies: [
        { optionId: 'o1', count: 3 },
        { optionId: 'o2', count: 1 },
      ],
      status: 'open',
    });
  });

  it('leaks none of the planted secret sentinels anywhere in the output', () => {
    expect(JSON.stringify(buildPublicPoll(snapshot()))).not.toContain('SECRET');
    expect(JSON.stringify(buildPublicPoll(snapshot({ status: 'closed' })))).not.toContain('SECRET');
  });

  it('shows a closed poll', () => {
    expect(buildPublicPoll(snapshot({ status: 'closed' }))?.status).toBe('closed');
  });

  it('returns null for a draft, whatever text it carries', () => {
    expect(buildPublicPoll(snapshot({ status: 'draft', title: 'DRAFT TEXT' }))).toBeNull();
  });

  it('returns null for a cancelled poll, no poll, and a non-ok or malformed snapshot', () => {
    expect(buildPublicPoll(snapshot({ status: 'cancelled' }))).toBeNull();
    expect(buildPublicPoll({ outcome: 'ok', poll: null })).toBeNull();
    expect(buildPublicPoll({ outcome: 'refused_actor' })).toBeNull();
    expect(buildPublicPoll(null)).toBeNull();
    expect(buildPublicPoll('x')).toBeNull();
    expect(buildPublicPoll(snapshot({ options: 'nope' }))).toBeNull();
    expect(buildPublicPoll(snapshot({ options: [{ id: 'o1' }] }))).toBeNull();
    expect(buildPublicPoll(snapshot({ tallies: [{ optionId: 'o1', count: -1 }] }))).toBeNull();
  });

  it('imports only zod: no story, entity, chapter or rules loader', () => {
    const source = readFileSync(join(__dirname, 'public-view.ts'), 'utf8');
    const imports = [...source.matchAll(/^\s*import\s[^;]*?from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]);
    expect(imports).toEqual(['zod']);
    expect(source).not.toMatch(/require\(|import\(/);
  });
});
