import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { describe, expect, it } from 'vitest';

import { ChapterQuickStatus, formatData, selectQuickStatusEntities } from './chapter-quick-status';

const entities = [
  { id: 'pc-1', name: 'Aya', type: 'character', status: 'active', controlledBy: 'user-1', data: {} },
  { id: 'pc-2', name: 'Bo', type: 'character', status: 'active', controlledBy: 'user-2', data: {} },
  { id: 'npc-1', name: 'Guide', type: 'character', status: 'active', controlledBy: null, data: {} },
  { id: 'retired', name: 'Old Guide', type: 'character', status: 'retired', controlledBy: null, data: {} },
];

describe('ChapterQuickStatus', () => {
  it('starts closed and lists player-controlled entities before deduplicated chapter relevance', () => {
    const markup = renderToStaticMarkup(
      createElement(ChapterQuickStatus, { entities, chapterEntityIds: ['npc-1', 'pc-1', 'retired'] }),
    );

    expect(markup).toContain('<details');
    expect(markup).not.toContain('<details open');
    expect(selectQuickStatusEntities(entities, ['npc-1', 'pc-1', 'retired']).map((entity) => entity.id))
      .toEqual(['pc-1', 'pc-2', 'npc-1']);
  });

  it('renders only concise current-state values and skips the full character profile', () => {
    expect(formatData({
      current_state_location: '**Forest of Death**',
      current_state_condition: '*Healthy*',
      current_state_chakra: '32/55',
      description: 'A very long character sheet.',
      chakra_profile: 'Fire and lightning affinity.',
      chakra_budget: '55 CP.',
      gear: ['kunai', 'wire'],
      relationships: { ally: 'Gino', rival: 'Noah' },
      jutsu: [{ name: 'Fireball' }],
    })).toEqual([
      { label: 'Location', value: 'Forest of Death' },
      { label: 'Condition', value: 'Healthy' },
      { label: 'Chakra', value: '32/55' },
    ]);
  });
});
