import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const STORY = 'story-1';
const entity = (id: string, name: string, story = STORY) => ({ id, story_id: story, name });

type Row = Record<string, unknown>;
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1];
const JPEG = [0xff, 0xd8, 0xff, 0xe0, 1];

const supa = vi.hoisted(() => ({
  chapters: [] as Row[],
  entities: [] as Row[],
  images: [] as Row[],
  files: new Map<string, { type: string; size: number; bytes: number[] }>(),
  fail: false,
  downloads: [] as string[],
  queries: [] as { table: string; eqs: [string, unknown][] }[],
}));

// The fake enforces eq/in filters like the real tables, so dropping a filter in the loader fails a test.
vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => {
    if (supa.fail) throw new Error('db down');
    const builder = (table: string) => {
      const eqs: [string, unknown][] = [];
      const ins: [string, unknown[]][] = [];
      const rows = () => (table === 'chapters' ? supa.chapters : table === 'entities' ? supa.entities : supa.images)
        .filter((row) => eqs.every(([c, v]) => row[c] === v) && ins.every(([c, vs]) => vs.includes(row[c])));
      supa.queries.push({ table, eqs });
      const chain: Record<string, unknown> = {};
      chain.select = () => chain;
      chain.order = () => chain;
      chain.eq = (column: string, value: unknown) => { eqs.push([column, value]); return chain; };
      chain.in = (column: string, values: unknown[]) => { ins.push([column, values]); return chain; };
      chain.single = async () => {
        const found = rows()[0];
        return found ? { data: found, error: null } : { data: null, error: { message: 'none' } };
      };
      chain.then = (resolve: (v: unknown) => void) => resolve({ data: rows(), error: null });
      return chain;
    };
    return {
      from: builder,
      storage: {
        from: () => ({
          download: async (path: string) => {
            supa.downloads.push(path);
            const f = supa.files.get(path);
            return f
              ? { data: { type: f.type, size: f.size, arrayBuffer: async () => new Uint8Array(f.bytes).buffer }, error: null }
              : { data: null, error: { message: 'missing' } };
          },
        }),
      },
    };
  },
}));

import { capReferences, checkReferenceUpload, compareCreatedAt, isUuid, orderReferenceRows, MAX_REFERENCE_CHARACTERS, pickDepictedCharacters, sniffReferenceImageType, withCharacterReferences } from './character-refs';
import { loadCharacterReferences } from './character-refs-loader';

describe('pickDepictedCharacters', () => {
  const cast = [entity('a', 'Mira Vale'), entity('b', 'Tobin'), entity('c', 'Ox'), entity('d', 'Sera'), entity('e', 'X')];

  it('matches names whole-word and case-insensitively, in order of appearance', () => {
    const picked = pickDepictedCharacters('tobin follows MIRA VALE across the bridge; Oxen graze', cast, STORY);
    expect(picked.map((c) => c.id)).toEqual(['b', 'a']);
  });

  it('ignores one-letter names, other stories and duplicates', () => {
    const picked = pickDepictedCharacters('X meets Sera', [...cast, entity('f', 'Sera', 'other'), entity('d', 'Sera')], STORY);
    expect(picked.map((c) => c.id)).toEqual(['d']);
  });

  it('only candidates that were passed in can match, so untouched characters never appear', () => {
    expect(pickDepictedCharacters('Mira Vale and Tobin', [entity('a', 'Mira Vale')], STORY).map((c) => c.id)).toEqual(['a']);
  });

  it('does not pick a shorter name that sits inside a longer depicted name', () => {
    const mary = entity('m', 'Mary');
    const maryJane = entity('mj', 'Mary Jane');
    expect(pickDepictedCharacters('Mary Jane waves from the dock', [mary, maryJane], STORY).map((c) => c.id)).toEqual(['mj']);
    expect(pickDepictedCharacters('Mary Jane waves from the dock', [maryJane, mary], STORY).map((c) => c.id)).toEqual(['mj']);
  });

  it('still picks both when the short name also appears on its own', () => {
    const picked = pickDepictedCharacters('Mary greets Mary Jane', [entity('mj', 'Mary Jane'), entity('m', 'Mary')], STORY);
    expect(picked.map((c) => c.id)).toEqual(['m', 'mj']);
  });
});

describe('sniffReferenceImageType', () => {
  it('identifies png, jpeg and webp by signature and rejects anything else', () => {
    expect(sniffReferenceImageType(new Uint8Array(PNG))).toBe('image/png');
    expect(sniffReferenceImageType(new Uint8Array(JPEG))).toBe('image/jpeg');
    const webp = new Uint8Array([...'RIFF'].map((c) => c.charCodeAt(0)).concat([0, 0, 0, 0], [...'WEBP'].map((c) => c.charCodeAt(0))));
    expect(sniffReferenceImageType(webp)).toBe('image/webp');
    expect(sniffReferenceImageType(new Uint8Array([0x3c, 0x68, 0x74, 0x6d, 0x6c]))).toBeNull();
  });
});

describe('capReferences and the prompt block', () => {
  it('applies the character cap and skips characters with no image', () => {
    const depicted = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }));
    const images = new Map(depicted.filter((d) => d.id !== 'b').map((d) => [d.id, [`${d.id}1`, `${d.id}2`]]));
    const capped = capReferences(depicted, images);
    expect(capped.map((r) => r.entity.id)).toEqual(['a', 'c', 'd']);
    expect(capped).toHaveLength(MAX_REFERENCE_CHARACTERS);
    expect(capped.every((r) => r.images.length === 1)).toBe(true);
  });

  it('names which image is whose, strips GM notes, and leaves a prompt alone with no references', () => {
    expect(withCharacterReferences('scene', [])).toBe('scene');
    const text = withCharacterReferences('scene', [{ name: 'Mira' }, { name: 'Tobin\n\n**GM note:** secret' }]);
    expect(text).toContain('image 1 is Mira; image 2 is Tobin');
    expect(text).not.toContain('secret');
  });

  it('stays true when the route drops the images', () => {
    const text = withCharacterReferences('scene', [{ name: 'Mira' }]);
    expect(text).toContain('where provided');
    expect(text).not.toContain('exactly as shown');
  });
});

describe('loadCharacterReferences', () => {
  const reset = () => {
    supa.chapters = [{ id: 'chapter-1', story_id: STORY, entity_ids: ['a', 'b'] }];
    supa.entities = [
      { ...entity('a', 'Mira Vale'), type: 'character' },
      { ...entity('b', 'Tobin'), type: 'character' },
    ];
    supa.images = [
      { entity_id: 'a', story_id: STORY, storage_path: `${STORY}/a/1.png` },
      { entity_id: 'a', story_id: STORY, storage_path: `${STORY}/a/2.png` },
      { entity_id: 'b', story_id: STORY, storage_path: `${STORY}/b/1.png` },
    ];
    supa.files = new Map([
      [`${STORY}/a/1.png`, { type: 'image/png', size: 9, bytes: PNG }],
      [`${STORY}/a/2.png`, { type: 'image/png', size: 9, bytes: [...PNG, 9] }],
      [`${STORY}/b/1.png`, { type: 'text/html', size: 3, bytes: [7, 7, 7] }],
    ]);
    supa.fail = false;
    supa.downloads.length = 0;
    supa.queries.length = 0;
  };

  it('loads one image for a depicted character and skips a non-image file', async () => {
    reset();
    const refs = await loadCharacterReferences(STORY, 'chapter-1', 'Mira Vale and Tobin at the gate');
    expect(refs).toHaveLength(1);
    expect(refs[0]).toMatchObject({ name: 'Mira Vale', contentType: 'image/png' });
    expect([...refs[0]!.bytes]).toEqual(PNG);
    expect(supa.downloads).toEqual([`${STORY}/a/1.png`, `${STORY}/b/1.png`]);
  });

  it('returns nothing when the prompt names no character or the chapter touched none', async () => {
    reset();
    expect(await loadCharacterReferences(STORY, 'chapter-1', 'an empty gate')).toEqual([]);
    reset();
    supa.chapters = [{ id: 'chapter-1', story_id: STORY, entity_ids: [] }];
    expect(await loadCharacterReferences(STORY, 'chapter-1', 'Mira Vale')).toEqual([]);
  });

  it('skips oversized images and never throws on a failure', async () => {
    reset();
    supa.files.set(`${STORY}/a/1.png`, { type: 'image/png', size: 50 * 1024 * 1024, bytes: [1] });
    expect(await loadCharacterReferences(STORY, 'chapter-1', 'Mira Vale')).toEqual([]);
    reset();
    supa.fail = true;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await loadCharacterReferences(STORY, 'chapter-1', 'Mira Vale')).toEqual([]);
    warn.mockRestore();
  });

  it('enforces the story, character-type, chapter and touched-entity filters', async () => {
    reset();
    supa.entities.push({ ...entity('n', 'Gatekeeper'), type: 'location' });
    supa.entities.push({ ...entity('o', 'Orla', 'other-story'), type: 'character' });
    supa.entities.push({ ...entity('u', 'Untouched'), type: 'character' });
    supa.chapters[0]!.entity_ids = ['a', 'n', 'o'];
    supa.images.push(
      { entity_id: 'n', story_id: STORY, storage_path: `${STORY}/n/1.png` },
      { entity_id: 'o', story_id: 'other-story', storage_path: `other-story/o/1.png` },
      { entity_id: 'u', story_id: STORY, storage_path: `${STORY}/u/1.png` },
    );
    for (const id of ['n', 'o', 'u']) supa.files.set(id === 'o' ? 'other-story/o/1.png' : `${STORY}/${id}/1.png`, { type: 'image/png', size: 9, bytes: PNG });
    const refs = await loadCharacterReferences(STORY, 'chapter-1', 'Mira Vale, Gatekeeper, Orla and Untouched');
    expect(refs.map((r) => r.name)).toEqual(['Mira Vale']);
    expect(supa.downloads).toEqual([`${STORY}/a/1.png`]);
    // A chapter from another story is not readable through this story id.
    supa.chapters[0]!.story_id = 'other-story';
    expect(await loadCharacterReferences(STORY, 'chapter-1', 'Mira Vale')).toEqual([]);
  });

  it('skips a row whose storage path is outside this story and character', async () => {
    reset();
    supa.images = [{ entity_id: 'a', story_id: STORY, storage_path: 'story-2/a/1.png' }];
    supa.files.set('story-2/a/1.png', { type: 'image/png', size: 9, bytes: PNG });
    expect(await loadCharacterReferences(STORY, 'chapter-1', 'Mira Vale')).toEqual([]);
    expect(supa.downloads).toEqual([]);
    supa.images = [{ entity_id: 'a', story_id: STORY, storage_path: `${STORY}/b/1.png` }];
    expect(await loadCharacterReferences(STORY, 'chapter-1', 'Mira Vale')).toEqual([]);
    expect(supa.downloads).toEqual([]);
  });

  it('sends the story filter on every query', async () => {
    reset();
    await loadCharacterReferences(STORY, 'chapter-1', 'Mira Vale and Tobin');
    for (const table of ['chapters', 'entities', 'entity_reference_images']) {
      const seen = supa.queries.filter((q) => q.table === table);
      expect(seen.length).toBeGreaterThan(0);
      for (const q of seen) expect(q.eqs).toContainEqual(['story_id', STORY]);
    }
  });

  it('rejects storage paths that could escape the character folder', async () => {
    const bad = [
      `${STORY}/a/../../story-2/a/1.png`,
      `${STORY}/a/../b/1.png`,
      `${STORY}/a/./1.png`,
      `${STORY}/a/..`,
      `${STORY}/a//1.png`,
      `${STORY}/a/sub/1.png`,
      `${STORY}/a/x\\1.png`,
      `${STORY}/a/%2e%2e.png`,
      `${STORY}/a/1\n.png`,
      `${STORY}/a/`,
    ];
    for (const path of bad) {
      reset();
      supa.images = [{ entity_id: 'a', story_id: STORY, storage_path: path }];
      supa.files.set(path, { type: 'image/png', size: 9, bytes: PNG });
      expect(await loadCharacterReferences(STORY, 'chapter-1', 'Mira Vale'), path).toEqual([]);
      expect(supa.downloads, path).toEqual([]);
    }
  });

  it('picks the same character for same-name rows whatever order they arrive in', async () => {
    const rows = [
      { ...entity('z', 'Mira'), type: 'character', created_at: '2026-01-01' },
      { ...entity('y', 'MIRA'), type: 'character', created_at: '2026-01-01' },
      { ...entity('x', 'mira'), type: 'character', created_at: '2026-02-01' },
    ];
    const results: string[] = [];
    for (const order of [rows, [...rows].reverse(), [rows[1]!, rows[2]!, rows[0]!]]) {
      reset();
      supa.chapters[0]!.entity_ids = ['x', 'y', 'z'];
      supa.entities = order;
      supa.images = ['x', 'y', 'z'].map((id) => ({ entity_id: id, story_id: STORY, storage_path: `${STORY}/${id}/1.png` }));
      for (const id of ['x', 'y', 'z']) supa.files.set(`${STORY}/${id}/1.png`, { type: 'image/png', size: 9, bytes: PNG });
      await loadCharacterReferences(STORY, 'chapter-1', 'Mira waits');
      results.push(supa.downloads.join(','));
    }
    expect(new Set(results).size).toBe(1);
    expect(results[0]).toBe(`${STORY}/y/1.png`);
  });

  it('sends the primary image when one exists, else the oldest', async () => {
    reset();
    const png = { type: 'image/png', size: 9, bytes: PNG };
    for (const n of ['p1', 'p2', 'p3']) supa.files.set(`${STORY}/a/${n}.png`, png);
    const row = (n: string, created_at: string, is_primary = false) => ({ id: n, entity_id: 'a', story_id: STORY, storage_path: `${STORY}/a/${n}.png`, created_at, is_primary });
    supa.images = [row('p2', '2026-01-02T10:00:00+00:00'), row('p1', '2026-01-02T10:00:00.5+00:00'), row('p3', '2026-03-01T00:00:00+00:00', true)];
    await loadCharacterReferences(STORY, 'chapter-1', 'Mira Vale');
    expect(supa.downloads).toEqual([`${STORY}/a/p3.png`]);
    // No primary: the oldest by time (an exact-second stamp is older than a later fraction), not by string collation.
    reset();
    for (const n of ['p1', 'p2']) supa.files.set(`${STORY}/a/${n}.png`, png);
    supa.images = [row('p1', '2026-01-02T10:00:00.5+00:00'), row('p2', '2026-01-02T10:00:00+00:00')];
    await loadCharacterReferences(STORY, 'chapter-1', 'Mira Vale');
    expect(supa.downloads).toEqual([`${STORY}/a/p2.png`]);
  });

  it('treats a row typed Character (capitalised or padded) as a character', async () => {
    reset();
    supa.entities = [
      { ...entity('a', 'Mira Vale'), type: 'Character' },
      { ...entity('b', 'Tobin'), type: ' CHARACTER ' },
    ];
    const refs = await loadCharacterReferences(STORY, 'chapter-1', 'Mira Vale at the gate');
    expect(refs.map((r) => r.name)).toEqual(['Mira Vale']);
  });

  it('matches a character by an alias', async () => {
    reset();
    supa.entities = [{ ...entity('a', 'Mira Vale'), type: 'character', created_at: '2026-01-01', aliases: ['the Ferrywoman'] }];
    const refs = await loadCharacterReferences(STORY, 'chapter-1', 'The ferrywoman poles the boat');
    expect(refs.map((r) => r.name)).toEqual(['Mira Vale']);
  });

  it('skips an image whose bytes do not match the stored type', async () => {
    reset();
    supa.files.set(`${STORY}/a/1.png`, { type: 'image/png', size: 5, bytes: JPEG });
    expect(await loadCharacterReferences(STORY, 'chapter-1', 'Mira Vale')).toEqual([]);
    supa.files.set(`${STORY}/a/1.png`, { type: 'image/png', size: 5, bytes: [0x3c, 0x68, 0x74, 0x6d, 0x6c] });
    expect(await loadCharacterReferences(STORY, 'chapter-1', 'Mira Vale')).toEqual([]);
  });
});

describe('upload helpers', () => {
  it('checks bytes, not claims', () => {
    expect(checkReferenceUpload(new Uint8Array(PNG))).toEqual({ contentType: 'image/png', extension: 'png' });
    expect(checkReferenceUpload(new Uint8Array(JPEG))).toEqual({ contentType: 'image/jpeg', extension: 'jpg' });
    expect(checkReferenceUpload(new Uint8Array([...new TextEncoder().encode('RIFF'), 0, 0, 0, 0, ...new TextEncoder().encode('WEBP')]))).toEqual({ contentType: 'image/webp', extension: 'webp' });
    expect(checkReferenceUpload(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toHaveProperty('error');
    expect(checkReferenceUpload(new Uint8Array())).toHaveProperty('error');
  });
  it('recognises uuids only', () => {
    expect(isUuid('22222222-2222-4222-8222-222222222222')).toBe(true);
    for (const bad of ['../x', 'entity-1', '', 5, null]) expect(isUuid(bad)).toBe(false);
  });
  it('orders timestamps by time with an id tie-break, primary first', () => {
    expect(compareCreatedAt({ id: 'a', created_at: '2026-01-01T10:00:00+00:00' }, { id: 'b', created_at: '2026-01-01T10:00:00.5+00:00' })).toBe(-1);
    expect(compareCreatedAt({ id: 'b', created_at: '2026-01-01' }, { id: 'a', created_at: '2026-01-01' })).toBe(1);
    expect(orderReferenceRows([{ id: 'a', created_at: '2026-01-01' }, { id: 'b', created_at: '2026-02-01', is_primary: true }]).map((r) => r.id)).toEqual(['b', 'a']);
  });
});
