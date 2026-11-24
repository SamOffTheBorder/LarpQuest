import { describe, expect, it } from 'vitest';

import {
  isStorySectionActive,
  storyIdFromPathname,
  storySectionHref,
  storyToolHref,
  STORY_SECTIONS,
  STORY_TOOLS,
  type StorySection,
  visibleStorySections,
} from '@/lib/story-sections';

function section(label: string): StorySection {
  const found = STORY_SECTIONS.find((s) => s.label === label);
  if (found === undefined) throw new Error(`no section ${label}`);
  return found;
}

const labels = (role: Parameters<typeof visibleStorySections>[0]) =>
  visibleStorySections(role).map((section) => section.label);

const MEMBER_LABELS = ['Play', 'Chapters', 'Cast', 'World', 'Rules', 'Members'];
const GM_LABELS = [...MEMBER_LABELS, 'Voice', 'Settings'];

describe('visibleStorySections', () => {
  it('shows every section to the owner', () => {
    expect(labels('owner')).toEqual(GM_LABELS);
  });

  it('shows every section to a GM', () => {
    expect(labels('gm')).toEqual(GM_LABELS);
  });

  it('hides Voice and Settings from a player', () => {
    expect(labels('player')).toEqual(MEMBER_LABELS);
  });

  it('treats a spectator like a player', () => {
    expect(labels('spectator')).toEqual(MEMBER_LABELS);
  });

  it('shows a non-member nothing', () => {
    expect(labels(null)).toEqual([]);
  });

  it('keeps the static list in design order', () => {
    expect(STORY_SECTIONS.map((section) => section.label)).toEqual(GM_LABELS);
  });
});

describe('isStorySectionActive', () => {
  const play = section('Play');
  const cast = section('Cast');

  it('marks Play active only on the exact story home', () => {
    expect(isStorySectionActive('/stories/s1', 's1', play)).toBe(true);
    expect(isStorySectionActive('/stories/s1/entities', 's1', play)).toBe(false);
  });

  it('marks a section active on its page and sub-pages', () => {
    expect(isStorySectionActive('/stories/s1/entities', 's1', cast)).toBe(true);
    expect(isStorySectionActive('/stories/s1/entities/e9', 's1', cast)).toBe(true);
    expect(isStorySectionActive('/stories/s1/entitiesx', 's1', cast)).toBe(false);
  });
});

describe('storyIdFromPathname', () => {
  it('reads the story id inside a story', () => {
    expect(storyIdFromPathname('/stories/abc/world')).toBe('abc');
    expect(storyIdFromPathname('/stories/abc')).toBe('abc');
  });

  it('returns null outside a story', () => {
    expect(storyIdFromPathname('/stories')).toBeNull();
    expect(storyIdFromPathname('/stories/new')).toBeNull();
    expect(storyIdFromPathname('/universes/marketplace')).toBeNull();
  });
});

describe('Members section', () => {
  it('is visible to every member role, matching the Members page gate', () => {
    for (const role of ['owner', 'gm', 'player', 'spectator'] as const) {
      expect(labels(role)).toContain('Members');
    }
    expect(labels(null)).not.toContain('Members');
  });
});

describe('Tools menu', () => {
  it('lists Search, Export and Consistency under the story', () => {
    expect(STORY_TOOLS.map((tool) => tool.label)).toEqual(['Search', 'Export', 'Consistency']);
    expect(STORY_TOOLS.map((tool) => storyToolHref('s1', tool))).toEqual([
      '/stories/s1/search',
      '/stories/s1/export',
      '/stories/s1/consistency',
    ]);
  });
});

describe('storySectionHref', () => {
  it('builds hrefs under the story', () => {
    expect(storySectionHref('s1', section('Play'))).toBe('/stories/s1');
    expect(storySectionHref('s1', section('Cast'))).toBe('/stories/s1/entities');
  });
});
