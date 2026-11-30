/**
 * Site looks. A look is a `data-look` value on <html>; the CSS for it lives in
 * `src/app/looks.css`. To add a look: add one entry to LOOKS and a matching
 * `html[data-look="<id>"]` block in looks.css. No component changes needed.
 *
 * `tier` is a label only. Nothing is paid or gated; "sample-premium" marks
 * looks shown as an idea of what a paid tier could offer.
 */

export type LookTier = 'free' | 'sample-premium';

export interface Look {
  id: string;
  name: string;
  description: string;
  tier: LookTier;
  /** Preview swatch colours: [surface, text, accent]. Plain CSS colours. */
  swatch: readonly [string, string, string];
  /** True when the look animates a small accent region. */
  animated: boolean;
}

export const DEFAULT_LOOK_ID = 'classic';

export const LOOKS: readonly Look[] = [
  {
    id: 'classic',
    name: 'Classic',
    description: 'The current StoryForge look, driven by your theme and accent.',
    tier: 'free',
    swatch: ['oklch(0.2 0.014 290)', 'oklch(0.94 0.01 290)', 'oklch(0.6 0.14 300)'],
    animated: false,
  },
  {
    id: 'paper',
    name: 'Paper and Ink',
    description:
      'Calm reading look: warm paper, soft ink, roomy lines. Dark themes get a sepia night variant.',
    tier: 'free',
    swatch: ['oklch(0.965 0.012 80)', 'oklch(0.26 0.02 60)', 'oklch(0.42 0.09 40)'],
    animated: false,
  },
  {
    id: 'contrast',
    name: 'High Contrast',
    description:
      'Near-black and white with a bright accent, bolder text and strong borders. Sharp edges, tight controls.',
    tier: 'free',
    swatch: ['oklch(0.1 0 0)', 'oklch(0.99 0 0)', 'oklch(0.88 0.17 95)'],
    animated: false,
  },
  {
    id: 'stars',
    name: 'Shooting Stars',
    description: 'Stars streak across the top bar. Everything else stays still.',
    tier: 'sample-premium',
    swatch: ['oklch(0.14 0.03 265)', 'oklch(0.94 0.01 265)', 'oklch(0.9 0.1 90)'],
    animated: true,
  },
  {
    id: 'water',
    name: 'Water Stream',
    description: 'A slow stream of ripples flows along the top bar.',
    tier: 'sample-premium',
    swatch: ['oklch(0.18 0.04 225)', 'oklch(0.94 0.02 210)', 'oklch(0.72 0.12 215)'],
    animated: true,
  },
  {
    id: 'aurora',
    name: 'Slow Gradient',
    description: 'A soft gradient drifts along the top bar.',
    tier: 'sample-premium',
    swatch: ['oklch(0.17 0.02 290)', 'oklch(0.94 0.01 290)', 'oklch(0.7 0.15 330)'],
    animated: true,
  },
];

/**
 * Routes that never take a look: the OBS overlay and the viewer-facing pages
 * keep their own styling. Mirrored in the inline init script below.
 */
export const LOOK_EXCLUDED_PATH_PATTERN = '^/(overlay|viewers|share)(/|$)';

export function isLookExcludedPath(pathname: string): boolean {
  return new RegExp(LOOK_EXCLUDED_PATH_PATTERN).test(pathname);
}

/** Roving-tabindex arrow-key target for the radio group; null for other keys. */
export function nextLookIndex(current: number, key: string, count: number): number | null {
  if (count <= 0) return null;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return (current + 1) % count;
    case 'ArrowLeft':
    case 'ArrowUp':
      return (current - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}

export const LOOK_STORAGE_KEY = 'storyforge.look';
export const REDUCE_MOTION_STORAGE_KEY = 'storyforge.reduce-motion';

export function isLookId(value: unknown): value is string {
  return typeof value === 'string' && LOOKS.some((l) => l.id === value);
}

/** Unknown, missing or non-string ids fall back to the default look. */
export function resolveLookId(value: unknown): string {
  return isLookId(value) ? value : DEFAULT_LOOK_ID;
}

export function getLook(value: unknown): Look {
  const id = resolveLookId(value);
  return LOOKS.find((l) => l.id === id) ?? (LOOKS[0] as Look);
}

export function tierLabel(look: Look): string | null {
  return look.tier === 'sample-premium' ? 'Sample of a paid look' : null;
}

type ReadStorage = { getItem: (key: string) => string | null };
type WriteStorage = { setItem: (key: string, value: string) => void };

function defaultStorage(): (ReadStorage & WriteStorage) | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function readStoredLook(storage: ReadStorage | null = defaultStorage()): string {
  try {
    return resolveLookId(storage?.getItem(LOOK_STORAGE_KEY));
  } catch {
    return DEFAULT_LOOK_ID;
  }
}

export function readStoredReduceMotion(storage: ReadStorage | null = defaultStorage()): boolean {
  try {
    return storage?.getItem(REDUCE_MOTION_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/** Returns false when storage is unavailable; the look still applies for the page. */
export function writeStoredLook(id: string, storage: WriteStorage | null = defaultStorage()): boolean {
  try {
    if (storage === null) return false;
    storage.setItem(LOOK_STORAGE_KEY, resolveLookId(id));
    return true;
  } catch {
    return false;
  }
}

export function writeStoredReduceMotion(
  on: boolean,
  storage: WriteStorage | null = defaultStorage(),
): boolean {
  try {
    if (storage === null) return false;
    storage.setItem(REDUCE_MOTION_STORAGE_KEY, on ? '1' : '0');
    return true;
  } catch {
    return false;
  }
}

export function applyLookToDom(id: string, reduceMotion: boolean, root: HTMLElement = document.documentElement) {
  root.setAttribute('data-look', resolveLookId(id));
  if (reduceMotion) root.setAttribute('data-reduce-motion', 'true');
  else root.removeAttribute('data-reduce-motion');
}

/**
 * Inline script run before first paint. Self-contained, wrapped in try/catch,
 * validates the stored id against the registry so a stale value is ignored.
 */
export function buildLookInitScript(): string {
  const ids = JSON.stringify(LOOKS.map((l) => l.id));
  const lookKey = JSON.stringify(LOOK_STORAGE_KEY);
  const motionKey = JSON.stringify(REDUCE_MOTION_STORAGE_KEY);
  const def = JSON.stringify(DEFAULT_LOOK_ID);
  const excluded = JSON.stringify(LOOK_EXCLUDED_PATH_PATTERN);
  return (
    `(function(){try{if(new RegExp(${excluded}).test(location.pathname))return;` +
    `var r=document.documentElement,ids=${ids},l=null,m=null;` +
    `try{l=localStorage.getItem(${lookKey});m=localStorage.getItem(${motionKey})}catch(e){}` +
    `r.setAttribute('data-look',ids.indexOf(l)>-1?l:${def});` +
    `if(m==='1')r.setAttribute('data-reduce-motion','true')}catch(e){}})();`
  );
}
