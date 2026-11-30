import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

process.env.NEXT_PUBLIC_SITE_URL ??= 'http://localhost:3000';
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://test.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'test-anon-key';

vi.mock('server-only', () => ({}));
vi.mock('next/link', () => ({
  default: (props: { href: string; children: unknown }) => createElement('a', { href: props.href }, props.children as never),
}));
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => ({}) }));
vi.mock('@/lib/engine/membership', () => ({ assertMember: async () => {}, requireRole: async () => {}, holdsRole: async () => false }));

const { publicPremise } = await import('@/lib/engine/public-premise');
const { stripPrivateArcDirection } = await import('@/lib/engine/world-authoring');
const { PremiseCard } = await import('./premise-card');

const SECRET = 'GM-ONLY-SECRET';

describe('member-visible output carries no GM-private text', () => {
  it('premise card HTML excludes triggers, hook gates and unknown fields', () => {
    const premise = publicPremise({
      premise: {
        tldr: 'Public line',
        hooks: [{ description: SECRET, gate: SECRET }],
        cast: [{ name: 'Ann', description: 'bio', privateTrigger: { summary: SECRET, trigger: SECRET } }],
        hidden: SECRET,
      },
    });
    const html = renderToStaticMarkup(createElement(PremiseCard, { premise, storyTitle: 'S', isGM: false }));
    expect(html).toContain('Public line');
    expect(html).not.toContain(SECRET);
  });

  it('empty premise shows a note to members and the editor link only to the GM', () => {
    const member = renderToStaticMarkup(createElement(PremiseCard, { premise: null, storyTitle: 'S', isGM: false }));
    const gm = renderToStaticMarkup(createElement(PremiseCard, { premise: null, storyTitle: 'S', isGM: true }));
    expect(member).toContain('No premise');
    expect(member).not.toContain('#author');
    expect(gm).toContain('#author');
  });

  it('arc direction for members drops private arcs, unfired beats and revision notes', () => {
    const plan = [
      {
        name: 'Shared',
        summary: 'ok',
        visibility: 'shared',
        beats: [
          { summary: `${SECRET}-pending`, status: 'pending' },
          { summary: 'fired', status: 'fired', revisionNote: SECRET },
        ],
      },
      { name: `${SECRET}-arc`, summary: SECRET, visibility: 'gm_private' },
    ] as unknown as Parameters<typeof stripPrivateArcDirection>[0];
    expect(JSON.stringify(stripPrivateArcDirection(plan))).not.toContain(SECRET);
  });
});
