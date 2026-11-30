import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { FIXTURES } from './fixtures';
import { generateWorld } from './generate';
import { atlasLayout, esc, renderSteps, renderSvg } from './render';
import { STYLES } from './styles';
import type { World } from './types';

const sha = (s: string): string => createHash('sha256').update(s).digest('hex');
const worlds = new Map<string, World>();
function world(seed: string, params?: unknown): World {
  const key = seed + JSON.stringify(params ?? null);
  let w = worlds.get(key);
  if (!w) {
    w = generateWorld(seed, params);
    worlds.set(key, w);
  }
  return w;
}
const elementCount = (svg: string): number => (svg.match(/<[A-Za-z][\w:-]*(?:\s|>|\/)/g) || []).length;

describe('escaping', () => {
  it('escapes the five XML characters', () => {
    expect(esc(`<a href="x" b='y'>&`)).toBe('&lt;a href=&quot;x&quot; b=&apos;y&apos;&gt;&amp;');
  });
  it('escapes hostile site and world names in the output', () => {
    const w = structuredClone(world('1'));
    w.name = '<script>alert(1)</script>';
    w.sites[0]!.name = '"><img src=x onerror=alert(1)>';
    const svg = renderSvg(w);
    expect(svg).not.toContain('<script>');
    expect(svg).not.toContain('<img');
    expect(svg).toContain('&lt;script&gt;');
  });
});

describe('rendering matches the prototype', () => {
  for (const f of FIXTURES) {
    it(`whole world, seed ${f.seed}`, () => {
      const svg = renderSvg(world(f.seed, f.params));
      expect(Buffer.byteLength(svg)).toBe(f.svgBytes);
      expect(elementCount(svg)).toBe(f.elements);
      expect(sha(svg)).toBe(f.svgSha);
    });
    for (const t of f.tiles) {
      it(`seed ${f.seed} tile ${t.tile}`, () => {
        const svg = renderSvg(world(f.seed, f.params), 'parchment-v1', t.tile);
        expect(Buffer.byteLength(svg)).toBe(t.svgBytes);
        expect(sha(svg)).toBe(t.svgSha);
      });
    }
  }
});

describe('determinism', () => {
  it('repeats string-identically', () => {
    const w = world('storyforge');
    expect(renderSvg(w)).toBe(renderSvg(w));
    expect(renderSvg(w, 'parchment-v1', 3)).toBe(renderSvg(w, 'parchment-v1', 3));
  });
  it('does not use the DOM', () => {
    expect((globalThis as { document?: unknown }).document).toBeUndefined();
    expect(renderSvg(world('1')).startsWith('<svg')).toBe(true);
  });
  it('yields step labels', () => {
    const labels = new Set<string>();
    const it2 = renderSteps(world('1'));
    let r = it2.next();
    while (!r.done) {
      labels.add(r.value);
      r = it2.next();
    }
    expect([...labels]).toEqual(expect.arrayContaining(['river SVG', 'site SVG']));
  });
});

describe('errors and layout', () => {
  it('rejects unknown styles including prototype keys', () => {
    expect(() => renderSvg(world('1'), 'nope')).toThrow(expect.objectContaining({ code: 'UnsupportedStyle' }));
    expect(() => renderSvg(world('1'), 'constructor')).toThrow(expect.objectContaining({ code: 'UnsupportedStyle' }));
    expect(Object.keys(STYLES)).toEqual(['parchment-v1']);
  });
  it('rejects invalid tiles', () => {
    expect(() => renderSvg(world('1'), 'parchment-v1', 16)).toThrow(expect.objectContaining({ code: 'InvalidTile' }));
  });
  it('places a label for every site without overlaps', () => {
    const w = world('extremes', FIXTURES.find((f) => f.seed === 'extremes')!.params);
    const l = atlasLayout(w);
    expect(l.labels.length).toBe(w.sites.length);
    for (let i = 0; i < l.labels.length; i++) {
      for (let j = i + 1; j < l.labels.length; j++) {
        const a = l.labels[i]!;
        const b = l.labels[j]!;
        expect(a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y).toBe(false);
      }
    }
  });
});
