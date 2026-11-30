import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_LOOK_ID,
  LOOKS,
  applyLookToDom,
  buildLookInitScript,
  isLookExcludedPath,
  nextLookIndex,
  getLook,
  readStoredLook,
  readStoredReduceMotion,
  resolveLookId,
  tierLabel,
  writeStoredLook,
  writeStoredReduceMotion,
} from './looks';

const throwing = {
  getItem: (): string | null => {
    throw new Error('blocked');
  },
  setItem: (): void => {
    throw new Error('blocked');
  },
};

function runInit(ls: unknown, pathname = '/stories') {
  const attrs: Record<string, string> = {};
  const root = {
    setAttribute: (k: string, v: string) => {
      attrs[k] = v;
    },
  };
  new Function('document', 'localStorage', 'location', buildLookInitScript())(
    { documentElement: root },
    ls,
    { pathname },
  );
  return attrs;
}

describe('looks registry', () => {
  it('is well-formed', () => {
    expect(LOOKS.length).toBeGreaterThanOrEqual(6);
    const ids = LOOKS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const l of LOOKS) {
      expect(l.id).toMatch(/^[a-z][a-z0-9-]*$/);
      expect(l.name.length).toBeGreaterThan(0);
      expect(l.description.length).toBeGreaterThan(0);
      expect(['free', 'sample-premium']).toContain(l.tier);
      expect(l.swatch).toHaveLength(3);
      if (l.animated) expect(l.tier).toBe('sample-premium');
    }
    expect(ids).toContain(DEFAULT_LOOK_ID);
    expect(LOOKS.filter((l) => l.animated)).toHaveLength(3);
  });

  it('labels only sample-premium looks', () => {
    expect(tierLabel(getLook('stars'))).toBe('Sample of a paid look');
    expect(tierLabel(getLook('classic'))).toBeNull();
  });

  it('falls back to default for unknown ids', () => {
    expect(resolveLookId('nope')).toBe(DEFAULT_LOOK_ID);
    expect(resolveLookId(null)).toBe(DEFAULT_LOOK_ID);
    expect(resolveLookId(42)).toBe(DEFAULT_LOOK_ID);
    expect(resolveLookId('water')).toBe('water');
    expect(getLook('nope').id).toBe(DEFAULT_LOOK_ID);
  });
});

describe('look storage', () => {
  it('reads and ignores stale stored ids', () => {
    expect(readStoredLook({ getItem: () => 'stars' })).toBe('stars');
    expect(readStoredLook({ getItem: () => 'removed-look' })).toBe(DEFAULT_LOOK_ID);
  });

  it('does not throw when storage throws or is missing', () => {
    expect(readStoredLook(throwing)).toBe(DEFAULT_LOOK_ID);
    expect(readStoredReduceMotion(throwing)).toBe(false);
    expect(writeStoredLook('stars', throwing)).toBe(false);
    expect(readStoredLook(null)).toBe(DEFAULT_LOOK_ID);
    expect(writeStoredLook('stars', null)).toBe(false);
    const setItem = vi.fn();
    expect(writeStoredLook('stars', { setItem })).toBe(true);
    expect(setItem).toHaveBeenCalledWith('storyforge.look', 'stars');
  });
});

describe('init script', () => {
  it('survives throwing storage and sets the default', () => {
    expect(runInit(throwing)['data-look']).toBe(DEFAULT_LOOK_ID);
  });

  it('applies a stored look and reduce-motion, rejects unknown ids', () => {
    const store: Record<string, string> = { 'storyforge.look': 'water', 'storyforge.reduce-motion': '1' };
    const ls = { getItem: (k: string) => store[k] ?? null };
    const a = runInit(ls);
    expect(a['data-look']).toBe('water');
    expect(a['data-reduce-motion']).toBe('true');
    store['storyforge.look'] = 'gone';
    expect(runInit(ls)['data-look']).toBe(DEFAULT_LOOK_ID);
  });
});

describe('init script routes', () => {
  it('does nothing on overlay, viewers and share routes', () => {
    const ls = { getItem: () => 'water' };
    expect(runInit(ls, '/overlay/abc')).toEqual({});
    expect(runInit(ls, '/viewers')).toEqual({});
    expect(runInit(ls, '/share/tok')).toEqual({});
    expect(runInit(ls, '/stories')['data-look']).toBe('water');
  });

  it('matches the exclusion helper', () => {
    expect(isLookExcludedPath('/overlay/x')).toBe(true);
    expect(isLookExcludedPath('/viewers')).toBe(true);
    expect(isLookExcludedPath('/share/x')).toBe(true);
    expect(isLookExcludedPath('/viewers-guide')).toBe(false);
    expect(isLookExcludedPath('/settings/appearance')).toBe(false);
  });
});

describe('writeStoredReduceMotion', () => {
  it('writes 1 or 0 and never throws', () => {
    const setItem = vi.fn();
    expect(writeStoredReduceMotion(true, { setItem })).toBe(true);
    expect(setItem).toHaveBeenLastCalledWith('storyforge.reduce-motion', '1');
    expect(writeStoredReduceMotion(false, { setItem })).toBe(true);
    expect(setItem).toHaveBeenLastCalledWith('storyforge.reduce-motion', '0');
    expect(writeStoredReduceMotion(true, throwing)).toBe(false);
    expect(writeStoredReduceMotion(true, null)).toBe(false);
  });
});

describe('applyLookToDom', () => {
  function fakeRoot() {
    const attrs: Record<string, string> = {};
    const root = {
      setAttribute: (k: string, v: string) => {
        attrs[k] = v;
      },
      removeAttribute: (k: string) => {
        delete attrs[k];
      },
    };
    return { attrs, root: root as unknown as HTMLElement };
  }

  it('sets look and reduce-motion, and clears reduce-motion', () => {
    const { attrs, root } = fakeRoot();
    applyLookToDom('aurora', true, root);
    expect(attrs).toEqual({ 'data-look': 'aurora', 'data-reduce-motion': 'true' });
    applyLookToDom('aurora', false, root);
    expect(attrs).toEqual({ 'data-look': 'aurora' });
  });

  it('falls back to the default for unknown ids', () => {
    const { attrs, root } = fakeRoot();
    applyLookToDom('gone', false, root);
    expect(attrs['data-look']).toBe(DEFAULT_LOOK_ID);
  });
});

describe('nextLookIndex', () => {
  it('moves with arrows, wraps, and handles Home and End', () => {
    expect(nextLookIndex(0, 'ArrowRight', 6)).toBe(1);
    expect(nextLookIndex(5, 'ArrowRight', 6)).toBe(0);
    expect(nextLookIndex(0, 'ArrowLeft', 6)).toBe(5);
    expect(nextLookIndex(3, 'ArrowUp', 6)).toBe(2);
    expect(nextLookIndex(3, 'ArrowDown', 6)).toBe(4);
    expect(nextLookIndex(3, 'Home', 6)).toBe(0);
    expect(nextLookIndex(3, 'End', 6)).toBe(5);
    expect(nextLookIndex(3, 'a', 6)).toBeNull();
    expect(nextLookIndex(0, 'ArrowRight', 0)).toBeNull();
  });
});
