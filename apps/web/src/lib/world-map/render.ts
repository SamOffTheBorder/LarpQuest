// SVG atlas renderer. Returns a string; every label and name is escaped. No DOM access.
// Style variation comes from the STYLES table, never from engine branches.
import { canonical, clamp, drain, isqrt, lerp, rng } from './random';
import { regionSteps, tileBounds, triangleBiome } from './region';
import type { PinResolution } from './overrides';
import { STYLES } from './styles';
import { adjacency } from './terrain';
import {
  H,
  Q,
  W,
  type Biome,
  type Bounds,
  type CellPoint,
  type FlowPt,
  type Pt,
  type Steps,
  type World,
  WorldMapError,
} from './types';

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
export const esc = (s: unknown): string => String(s).replace(/[&<>"']/g, (c) => ESC[c]!);

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export interface Furniture extends Box {
  kind: string;
  backing: boolean;
}
export interface LabelBox extends Box {
  id: string;
  name: string;
  siteX: number;
  siteY: number;
  leader: boolean;
}
export interface Layout {
  labels: LabelBox[];
  marks: (Box & { id: string })[];
  furniture: Furniture[];
  reserved: Box[];
}

export function atlasLayout(world: World, tile: number | null = null): Layout {
  const bounds: Bounds = tile === null ? { x0: 0, y0: 0, x1: W, y1: H } : tileBounds(tile);
  const scale = tile === null ? 1 : 4;
  const pos = (p: Pt): Pt => ({ x: ((p.x - bounds.x0) * scale) / 1000, y: ((p.y - bounds.y0) * scale) / 1000 });
  const sites = world.sites.filter((p) => p.x >= bounds.x0 && p.x < bounds.x1 && p.y >= bounds.y0 && p.y < bounds.y1);
  const landBoxes: Box[] = world.triangles
    .filter((t) => t.vertexIds.some((i) => world.vertices[i]!.land))
    .map((t) => {
      const ps = t.vertexIds.map((i) => pos(world.vertices[i]!));
      const xs = ps.map((p) => p.x);
      const ys = ps.map((p) => p.y);
      return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    });
  const reserved: Box[] = [
    { x: 300, y: 24, w: 424, h: 61 },
    { x: 24, y: 601, w: 315, h: 18 },
  ];
  const furniture: Furniture[] = [];
  const specs: [string, number, number, [number, number][]][] = [
    ['compass', 100, 115, [[32, 470], [892, 470], [32, 96], [892, 96]]],
    ['scale', 168, 40, [[816, 570], [40, 554], [816, 102], [40, 102]]],
  ];
  for (const [kind, w, h, corners] of specs) {
    const options = corners.map(([x, y]) => ({ kind, x, y, w, h })).filter((b) => !reserved.some((r) => overlaps(b, r)));
    const clear = options.find((b) => !landBoxes.some((l) => overlaps(b, l)));
    const box: Furniture = { ...(clear || options[0]!), backing: !clear };
    furniture.push(box);
    reserved.push(box);
  }
  const marks = sites.map((site) => ({ id: site.id, x: pos(site).x - 8, y: pos(site).y - 8, w: 16, h: 16 }));
  const coastBoxes: Box[] = world.coastSegments.map((c) => {
    const [a, b] = c.points.map(pos) as [Pt, Pt];
    return { x: Math.min(a.x, b.x) - 2, y: Math.min(a.y, b.y) - 2, w: Math.abs(a.x - b.x) + 4, h: Math.abs(a.y - b.y) + 4 };
  });
  const labels: LabelBox[] = [];
  for (const site of sites) {
    const p = pos(site);
    // eslint-disable-next-line no-control-regex
    const w = (/^[\x00-\x7F]*$/.test(site.name) ? 7 : 14) * [...site.name].length + 4;
    const h = 18;
    const candidates: Box[] = [];
    for (const gap of [9, 20, 34, 52, 76]) {
      const offsets: [number, number][] = [
        [gap, -h - 2],
        [gap, 4],
        [-w - gap, -h - 2],
        [-w - gap, 4],
        [-w / 2, -h - gap],
        [-w / 2, gap],
      ];
      for (const [dx, dy] of offsets) candidates.push({ x: p.x + dx, y: p.y + dy, w, h });
    }
    const valid = (b: Box): boolean =>
      b.x >= 22 &&
      b.y >= 22 &&
      b.x + b.w <= 1002 &&
      b.y + b.h <= 618 &&
      !reserved.some((r) => overlaps(b, r)) &&
      !marks.some((r) => overlaps(b, r)) &&
      !labels.some((r) => overlaps(b, r));
    let box: Box | undefined = candidates.find((b) => valid(b) && !coastBoxes.some((c) => overlaps(b, c))) || candidates.find(valid);
    if (!box) {
      for (let y = 90; y < 600 && !box; y += 20) {
        for (let x = 24; x < 1000 - w; x += 16) {
          const b = { x, y, w, h };
          if (valid(b)) {
            box = b;
            break;
          }
        }
      }
    }
    if (!box) throw new WorldMapError('LabelCapacity');
    labels.push({
      ...box,
      id: site.id,
      name: site.name,
      siteX: p.x,
      siteY: p.y,
      leader: Math.abs(box.x - p.x) > w + 12 || Math.abs(box.y - p.y) > 30,
    });
  }
  return { labels, marks, furniture, reserved };
}

type ShapePt = CellPoint & { id?: number; land?: boolean };
interface RenderCell {
  id: number | string;
  parentId: number;
  biome: Biome;
  points: ShapePt[];
}

export function* renderSteps(world: World, styleId = 'parchment-v1', tile: number | null = null): Steps<string> {
  if (!Object.prototype.hasOwnProperty.call(STYLES, styleId)) throw new WorldMapError('UnsupportedStyle');
  const s = STYLES[styleId]!;
  const reg = tile === null ? null : yield* regionSteps(world, tile);
  const bounds: Bounds = reg ? reg.bounds : { x0: 0, y0: 0, x1: W, y1: H };
  const scale = reg ? 4 : 1;
  const pos = (p: Pt): Pt => ({ x: ((p.x - bounds.x0) * scale) / 1000, y: ((p.y - bounds.y0) * scale) / 1000 });
  const fmt = (n: number): string => String(Math.floor(n * 1000) / 1000);
  const xy = (p: Pt): string => {
    const q = pos(p);
    return fmt(q.x) + ',' + fmt(q.y);
  };
  const poly = (ps: Pt[]): string => ps.map(xy).join(' ');
  const path = (ps: Pt[]): string => 'M' + ps.map(xy).join('L');
  const layout = atlasLayout(world, tile);
  const regionNo = reg ? ' · Region ' + (tile! + 1) : '';
  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" font-family="Georgia,serif" viewBox="0 0 1024 640" role="img" aria-labelledby="atlas-title atlas-desc"><title id="atlas-title">${esc(world.name)}${regionNo}</title><desc id="atlas-desc">Seeded fantasy atlas. Select settlements for approximate land travel, or select terrain to zoom.</desc><metadata>${esc(canonical(world.descriptor))}</metadata><style>.site .hover-label{display:none}.site:hover .hover-label,.site:focus .hover-label{display:block}</style><defs><pattern id="grain" width="17" height="19" patternUnits="userSpaceOnUse"><path d="M2 4h1M11 13h1M6 17h.5" stroke="${s.ink}" stroke-width=".6" opacity=".12"/></pattern><g id="mountain"><path d="M-6 4L0-8 7 4 1 1-1 3Z" fill="#ddcda9" stroke="${s.ink}" stroke-width=".65"/><path d="M0-8L1 1 4 3M0-6L-2-2 0-3 2-2" fill="none" stroke="${s.ink}" stroke-width=".5"/></g><g id="forest" fill="#929d79" stroke="${s.ink}" stroke-width=".45"><path d="M0 0v5M-3 1v3M3 1v3"/><circle cx="-3" cy="0" r="2.5"/><circle cx="3" cy="0" r="2.5"/><circle cy="-3" r="3"/></g><filter id="biome-soft" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="3.5"/></filter><clipPath id="sheet"><rect x="14" y="14" width="996" height="612"/></clipPath></defs><rect width="1024" height="640" fill="${s.paper}"/><g clip-path="url(#sheet)"><rect width="1024" height="640" fill="${s.water}"/>`,
  ];
  const cells: RenderCell[] = reg
    ? reg.cells
    : world.triangles.map((t) => ({
        id: t.id,
        parentId: t.id,
        biome: triangleBiome(world, t),
        points: t.vertexIds.map((i) => world.vertices[i]!),
      }));
  const landShapes: string[] = [];
  const biomeShapes: string[] = [];
  // Clip mixed land triangles at exactly the same scalar sea contour as marching triangles.
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i]!;
    const src = c.points;
    let ps: Pt[] = [];
    if (!reg) {
      for (let j = 0; j < src.length; j++) {
        const a = src[j]!;
        const b = src[(j + 1) % src.length]!;
        if (a.land) ps.push(a);
        if (a.land !== b.land) {
          const [lo, hi] = a.id! < b.id! ? [a, b] : [b, a];
          const t = Math.floor(((world.seaLevel - lo.elevation!) * Q) / (hi.elevation! - lo.elevation!));
          ps.push({ x: lerp(lo.x, hi.x, t), y: lerp(lo.y, hi.y, t) });
        }
      }
    } else {
      for (let j = 0; j < src.length; j++) {
        const a = src[j]!;
        const b = src[(j + 1) % src.length]!;
        const al = a.elevation! > world.seaLevel;
        const bl = b.elevation! > world.seaLevel;
        if (al) ps.push(a);
        if (al !== bl) {
          const f = Math.floor(((world.seaLevel - a.elevation!) * Q) / (b.elevation! - a.elevation!));
          ps.push({ x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f) });
        }
      }
    }
    if (ps.length >= 3) {
      const biome: Biome = c.biome === 'water' ? 'grassland' : c.biome;
      landShapes.push('M' + ps.map(xy).join('L') + 'Z');
      biomeShapes.push(
        `<polygon points="${poly(ps)}" fill="${s.biomes[biome]}" stroke="${s.biomes[biome]}" stroke-width="2"><title>${esc(biome)}</title></polygon>`,
      );
    }
    if (i % 128 === 0) yield 'terrain SVG';
  }
  const landPath = landShapes.join('');
  out.push(
    `<defs><clipPath id="land"><path d="${landPath}"/></clipPath></defs><path d="${landPath}" fill="${s.land}"/><g clip-path="url(#land)"><g filter="url(#biome-soft)">${biomeShapes.join('')}</g></g>`,
  );
  const coast: { points: readonly Pt[]; water: Pt }[] = reg ? reg.overlays.coasts : world.coastSegments;
  const coastPath = coast.map((c) => path(c.points as Pt[])).join('');
  out.push(
    `<path d="${coastPath}" fill="none" stroke="${s.ink}" stroke-width="6" opacity=".08"/><path d="${coastPath}" fill="none" stroke="${s.ink}" stroke-width="${s.coast}" stroke-linejoin="round"/>`,
  );
  let hatch = '';
  for (const c of coast) {
    const a = c.points[0]!;
    const b = c.points[1]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = isqrt(dx * dx + dy * dy);
    if (!len) continue;
    let nx = -dy;
    let ny = dx;
    const mid = { x: Math.floor((a.x + b.x) / 2), y: Math.floor((a.y + b.y) / 2) };
    if (nx * (c.water.x - mid.x) + ny * (c.water.y - mid.y) < 0) {
      nx = -nx;
      ny = -ny;
    }
    const step = 12000 / scale;
    for (let k = step / 2; k < len; k += step) {
      const q = { x: a.x + Math.floor((dx * k) / len), y: a.y + Math.floor((dy * k) / len) };
      const e = { x: q.x + Math.floor((nx * 4000) / scale / len), y: q.y + Math.floor((ny * 4000) / scale / len) };
      hatch += path([q, e]);
    }
  }
  out.push(`<path d="${hatch}" stroke="${s.ink}" stroke-width="${s.hatch}" opacity=".38"/>`);
  const rivers: { id: number | string; points: FlowPt[] }[] = reg ? reg.overlays.rivers : world.rivers;
  for (const r of rivers) {
    const ps = r.points.map((p) => ({ ...pos(p), flow: p.flow }));
    const left: Pt[] = [];
    const right: Pt[] = [];
    for (let i = 0; i < ps.length; i++) {
      const a = ps[Math.max(0, i - 1)]!;
      const b = ps[Math.min(ps.length - 1, i + 1)]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length = isqrt(Math.floor((dx * dx + dy * dy) * 1000000)) / 1000 || 1;
      const width = 0.12 + Math.min(2.1, (ps[i]!.flow / world.riverThreshold) * 0.3);
      left.push({ x: ps[i]!.x - ((dy / length) * width) / 2, y: ps[i]!.y + ((dx / length) * width) / 2 });
      right.push({ x: ps[i]!.x + ((dy / length) * width) / 2, y: ps[i]!.y - ((dx / length) * width) / 2 });
    }
    const coords = (pts: Pt[]): string => pts.map((p) => fmt(p.x) + ',' + fmt(p.y)).join('L');
    out.push(`<path data-river="${esc(r.id)}" d="M${coords(left)}L${coords(right.reverse())}Z" fill="#688b8e" clip-path="url(#land)"/>`);
  }
  yield 'river SVG';
  const roads: { points: readonly Pt[] }[] = reg
    ? reg.overlays.roads
    : world.roads.map((r) => ({ points: r.vertexIds.map((i) => world.vertices[i]!) }));
  out.push(
    `<path d="${roads.map((r) => path(r.points as Pt[])).join('')}" fill="none" stroke="#856449" stroke-width="${s.road}" stroke-dasharray="3 3" stroke-linecap="round"/>`,
  );
  // Seeded positions inside triangles, with a screen-space spacing grid.
  const occupied = new Map<string, Pt[]>();
  const glyphs: Box[] = [];
  const glyphAdj = adjacency(world);
  const blocked: Box[] = [
    ...layout.labels.map((b) => ({ ...b, x: b.x - 6, y: b.y - 6, w: b.w + 12, h: b.h + 12 })),
    ...layout.marks,
    ...layout.reserved,
  ];
  const candidates = cells
    .filter((c) => c.biome === 'alpine' || c.biome === 'forest')
    .map((c) => ({ c, height: Math.floor(c.points.reduce((v, p) => v + (p.elevation || 0), 0) / c.points.length) }));
  // IDs are ASCII; use explicit lexical ordering rather than runtime locale.
  candidates.sort(
    (a, b) => b.height - a.height || (String(a.c.id) < String(b.c.id) ? -1 : String(a.c.id) > String(b.c.id) ? 1 : 0),
  );
  let glyphTick = 0;
  for (const { c } of candidates) {
    const r = rng(world.descriptor.seed, 'glyph:' + tile, c.id);
    if (c.points.some((p) => p.elevation! <= world.seaLevel)) continue;
    const weights = c.points.map(() => 100 + r(1000));
    const total = weights.reduce((a, b) => a + b, 0);
    const q = pos({
      x: Math.floor(c.points.reduce((a, p, i) => a + p.x * weights[i]!, 0) / total),
      y: Math.floor(c.points.reduce((a, p, i) => a + p.y * weights[i]!, 0) / total),
    });
    const parent = world.triangles[c.parentId]!;
    const peak = parent.vertexIds.map((i) => world.vertices[i]!).sort((a, b) => b.elevation - a.elevation || a.id - b.id)[0]!;
    const neighbors = glyphAdj[peak.id]!.map((e) => world.vertices[e.to]!);
    const ridge = peak.elevation - Math.floor(neighbors.reduce((n, v) => n + v.elevation, 0) / neighbors.length);
    if (c.biome === 'alpine' && ridge < 0 && r(100) > 18) continue;
    const forestCount = parent.vertexIds.filter((i) => world.vertices[i]!.biome === 'forest').length;
    if (c.biome === 'forest' && r(100) >= 25 + forestCount * 23) continue;
    const size = (84 + r(33)) / 100;
    const spacing = c.biome === 'alpine' ? 12 : 10;
    const box: Box = { x: q.x - 8 * size, y: q.y - 10 * size, w: 16 * size, h: 16 * size };
    if (q.x < 24 || q.x > 1000 || q.y < 24 || q.y > 616 || blocked.some((b) => overlaps(box, b))) continue;
    const gx = Math.floor(q.x / 16);
    const gy = Math.floor(q.y / 16);
    let near = false;
    for (let y = gy - 1; y <= gy + 1; y++) {
      for (let x = gx - 1; x <= gx + 1; x++) {
        for (const p of occupied.get(x + ':' + y) || []) {
          if ((p.x - q.x) * (p.x - q.x) + (p.y - q.y) * (p.y - q.y) < spacing * spacing) near = true;
        }
      }
    }
    if (near) continue;
    const key = gx + ':' + gy;
    if (!occupied.has(key)) occupied.set(key, []);
    occupied.get(key)!.push(q);
    glyphs.push({ ...box, kind: c.biome } as Box);
    out.push(
      `<use href="#${c.biome === 'alpine' ? 'mountain' : 'forest'}" transform="translate(${fmt(q.x)} ${fmt(q.y)}) scale(${size})" opacity=".8" clip-path="none"/>`,
    );
    if (++glyphTick % 64 === 0) yield 'glyph SVG';
  }
  out.push(
    `<metadata id="atlas-layout">${esc(canonical({ ...layout, glyphs }))}</metadata><rect width="1024" height="640" fill="url(#grain)" pointer-events="none"/>`,
  );
  const sites = reg ? reg.sites : world.sites;
  const KINDS = ['', 'village', 'town', 'capital'];
  const RADII = [0, 2.8, 3.8, 5];
  for (const site of sites) {
    const p = pos(site);
    const r = RADII[site.rank]!;
    const box = layout.labels.find((b) => b.id === site.id)!;
    const leader = box.leader
      ? `<path d="M${fmt(p.x)},${fmt(p.y)}L${fmt(clamp(p.x, box.x, box.x + box.w))},${fmt(clamp(p.y, box.y, box.y + box.h))}" stroke="${s.ink}" stroke-width=".4" opacity=".6"/>`
      : '';
    const label = `<text data-label="${esc(site.id)}" x="${fmt(box.x + 2)}" y="${fmt(box.y + 13)}" font-size="12" paint-order="stroke" stroke="${s.paper}" stroke-width="3" fill="${s.ink}">${esc(site.name)}</text>`;
    out.push(
      `<g class="site" data-site="${esc(site.id)}" tabindex="0" role="button" aria-label="${esc(site.name)}"><title>${esc(site.name)} - ${KINDS[site.rank]}</title>${leader}<circle cx="${fmt(p.x)}" cy="${fmt(p.y)}" r="${r}" fill="${s.paper}" stroke="${s.ink}" stroke-width="1.2"/>${site.rank === 3 ? `<circle cx="${fmt(p.x)}" cy="${fmt(p.y)}" r="1.6" fill="${s.ink}"/>` : ''}${label}<text class="hover-label" x="${fmt(clamp(p.x + 8, 24, 930))}" y="${fmt(clamp(p.y - 10, 30, 610))}" font-size="14" stroke="${s.paper}" stroke-width="4" paint-order="stroke" fill="${s.ink}">${esc(site.name)}</text></g>`,
    );
  }
  yield 'site SVG';
  const compass = layout.furniture[0]!;
  const bar = layout.furniture[1]!;
  const backing = (b: Furniture): string =>
    b.backing ? `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="4" fill="${s.paper}" stroke-width=".5"/>` : '';
  const scaleKm = world.descriptor.params.widthKm / (reg ? 4 : 1) / 8;
  const survey = (reg ? 'REGION ' + (tile! + 1) + ' · ' : '') + 'SURVEY OF THE KNOWN LANDS';
  out.push(
    `</g><g fill="${s.ink}" stroke="${s.ink}" font-family="Georgia, serif"><rect x="8" y="8" width="1008" height="624" fill="none" stroke-width="2"/><rect x="13" y="13" width="998" height="614" fill="none" stroke-width=".6"/><path d="M302 30H722L710 80H314Z" fill="${s.paper}" stroke-width="1.2"/><path d="M322 35H702M332 75H692" stroke-width=".5"/><text x="512" y="58" text-anchor="middle" stroke="none" font-size="23" letter-spacing="2">${esc(world.name)}</text><text x="512" y="72" text-anchor="middle" stroke="none" font-size="8" letter-spacing="2">${survey}</text>${backing(compass)}<g transform="translate(${compass.x + 50} ${compass.y + 64})"><circle r="38" fill="${s.paper}" opacity=".8" stroke-width=".6"/><path d="M0-42L7-7 35 0 7 7 0 42-7 7-35 0-7-7Z" fill="${s.paper}" stroke-width=".9"/><path d="M0-42V0L7-7ZM35 0H0L7 7ZM0 42V0L-7 7ZM-35 0H0L-7-7Z"/><text y="-48" text-anchor="middle" stroke="none" font-size="13">N</text></g>${backing(bar)}<g transform="translate(${bar.x + 20} ${bar.y + 14})"><path d="M0-5V4H128V-5M64-3V4" fill="none" stroke-width="1.2"/><text x="0" y="17" font-size="10" stroke="none">0</text><text x="128" y="17" font-size="10" text-anchor="end" stroke="none">${scaleKm} km</text></g><text x="30" y="610" font-size="9" stroke="none" letter-spacing="1">THE SEED ATLAS · PARCHMENT SURVEY I</text></g></svg>`,
  );
  return out.join('');
}

export function renderSvg(world: World, styleId = 'parchment-v1', tile: number | null = null): string {
  return drain(renderSteps(world, styleId, tile));
}

/** Marker shape and radius per pin kind: data, so styles never branch on what a place is. */
const PIN_MARKS: Readonly<Record<string, { r: number; path: string }>> = Object.freeze({
  city: { r: 5, path: 'M0-5L5 0 0 5-5 0Z' },
  town: { r: 4, path: 'M-3.5-3.5H3.5V3.5H-3.5Z' },
  harbor: { r: 4, path: 'M0-4L4 3H-4Z' },
  island: { r: 4.5, path: 'M-4.5 0A4.5 4.5 0 1 0 4.5 0A4.5 4.5 0 1 0-4.5 0Z' },
  mountain: { r: 5, path: 'M0-5L5 4H-5Z' },
  region: { r: 4.5, path: 'M-4.5-2.5L0-4.5 4.5-2.5V2.5L0 4.5-4.5 2.5Z' },
  forest: { r: 4, path: 'M-4 0H4M0-4V4' },
  wetland: { r: 4, path: 'M-4-1Q-2-4 0-1T4-1M-4 2Q-2-1 0 2T4 2' },
  landmark: { r: 4.5, path: 'M0-5L1.5-1.5 5-1.5 2.2 .8 3.2 4.5 0 2.4-3.2 4.5-2.2 .8-5-1.5-1.5-1.5Z' },
});

/** Pin markers and labels as one SVG fragment, in whole-world viewBox units. Pure; all text is escaped. */
export function renderPins(world: World, res: PinResolution, styleId = 'parchment-v1'): string {
  if (!Object.prototype.hasOwnProperty.call(STYLES, styleId)) throw new WorldMapError('UnsupportedStyle');
  const s = STYLES[styleId]!;
  const layout = atlasLayout(world);
  const fmt = (n: number): string => String(Math.floor(n * 1000) / 1000);
  const items = [
    ...res.placed.map((p) => ({ pin: p.pin, wx: p.wx, wy: p.wy, ok: true })),
    ...res.rejected.map((p) => ({ pin: p.pin, wx: p.wx, wy: p.wy, ok: false })),
  ].sort((a, b) => (a.pin.id < b.pin.id ? -1 : a.pin.id > b.pin.id ? 1 : 0));
  const pts = items.map((i) => ({ x: i.wx / 1000, y: i.wy / 1000 }));
  const markers: Box[] = pts.map((p) => ({ x: p.x - 7, y: p.y - 7, w: 14, h: 14 }));
  const taken: Box[] = [...layout.reserved, ...layout.marks, ...layout.labels, ...markers];
  const parts: string[] = [];
  items.forEach((it, idx) => {
    const p = pts[idx]!;
    const mark = PIN_MARKS[it.pin.kind]!;
    // eslint-disable-next-line no-control-regex
    const w = (/^[\x00-\x7F]*$/.test(it.pin.name) ? 7 : 14) * [...it.pin.name].length + 4;
    const h = 18;
    let box: Box | undefined;
    outer: for (const gap of [mark.r + 3, 20, 34, 52]) {
      for (const [dx, dy] of [
        [gap, -h / 2],
        [-w - gap, -h / 2],
        [-w / 2, -h - gap],
        [-w / 2, gap],
        [gap, -h - 2],
        [gap, 4],
        [-w - gap, -h - 2],
        [-w - gap, 4],
      ] as [number, number][]) {
        const b = { x: p.x + dx, y: p.y + dy, w, h };
        if (b.x >= 22 && b.y >= 22 && b.x + b.w <= 1002 && b.y + b.h <= 618 && !taken.some((t) => overlaps(b, t))) {
          box = b;
          break outer;
        }
      }
    }
    if (box) taken.push(box);
    const status = it.ok ? '' : ' (in water, not placed on land)';
    const markAttrs = it.ok
      ? `fill="${s.paper}" stroke="${s.ink}" stroke-width="1.2"`
      : `fill="none" stroke="#a33" stroke-width="1.2" stroke-dasharray="2 2"`;
    const label = box
      ? `<text data-pin-label="${esc(it.pin.id)}" x="${fmt(box.x + 2)}" y="${fmt(box.y + 13)}" font-size="12" font-style="italic" paint-order="stroke" stroke="${s.paper}" stroke-width="3" fill="${s.ink}">${esc(it.pin.name)}</text>`
      : '';
    parts.push(
      `<g class="pin${it.ok ? '' : ' pin-rejected'}" data-pin="${esc(it.pin.id)}" role="img" aria-label="${esc(it.pin.name)}${esc(status)}"><title>${esc(it.pin.name)} - ${esc(it.pin.kind)}${esc(status)}</title><path d="${mark.path}" transform="translate(${fmt(p.x)} ${fmt(p.y)})" ${markAttrs}/>${label}</g>`,
    );
  });
  return `<g id="pins">${parts.join('')}</g>`;
}

/** The whole-world atlas with pins drawn over it. The base SVG is unchanged byte for byte before the pins. */
export function renderSvgWithPins(world: World, res: PinResolution, styleId = 'parchment-v1'): string {
  const base = renderSvg(world, styleId);
  return base.slice(0, -'</svg>'.length) + renderPins(world, res, styleId) + '</svg>';
}
