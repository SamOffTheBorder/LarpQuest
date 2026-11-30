import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import type { Story } from '@/lib/engine/stories';
import { turnPanelStory } from './turn-panel-story';

const SECRET = 'GM-ONLY-SECRET';

describe('props handed to client components carry no GM-private ledger text', () => {
  it('turnPanelStory drops worldLedger, triggers and hook gates', () => {
    const story = {
      id: 's',
      title: 'T',
      status: 'active',
      currentTurn: 3,
      worldLedger: {
        premise: {
          cast: [{ name: 'Ann', privateTrigger: { summary: SECRET, trigger: SECRET } }],
          hooks: [{ description: SECRET, gate: SECRET }],
        },
      },
    } as unknown as Story;
    const props = turnPanelStory(story);
    expect(props).toEqual({ status: 'active', currentTurn: 3 });
    expect('worldLedger' in props).toBe(false);
    expect(JSON.stringify(props)).not.toContain(SECRET);
  });

  it('the story page never passes the whole story to TurnPanel', () => {
    const source = readFileSync(join(__dirname, 'page.tsx'), 'utf8');
    expect(source).toContain('story={turnPanelStory(story)}');
    expect(source).not.toMatch(/story=\{story\}/);
  });
});
