import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const universes = vi.hoisted(() => ({
  createUniverse: vi.fn(async (): Promise<Record<string, unknown>> => ({
    universeId: 'u-new', version: 1, canonBibleSummary: { s: 1 }, canonBibleRulesOnly: { r: 1 },
  })),
  getLatestUniverseVersion: vi.fn(async () => ({
    universeId: 'u-src',
    version: 3,
    entitySchema: { entityTypes: {} },
    progressionModel: 'src_model',
    progressionConfig: { src: true },
    contextPolicy: { src_policy: true },
    resolutionModel: 'src_res',
    resolutionConfig: { r: 1 },
  })),
}));
const stories = vi.hoisted(() => ({ createStory: vi.fn() }));
const entities = vi.hoisted(() => ({ createEntity: vi.fn() }));
const supabase = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  createServiceRoleClient: vi.fn(),
}));

vi.mock('@/lib/engine/universes', () => universes);
vi.mock('@/lib/engine/stories', () => stories);
vi.mock('@/lib/engine/entities', () => entities);
vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: supabase.createServiceRoleClient.mockImplementation(() => ({ from: supabase.from, rpc: supabase.rpc })),
  createClient: supabase.createServiceRoleClient,
}));
vi.mock('@/lib/ai/usage', () => ({ createUsageRecorder: vi.fn(() => ({ kind: 'usage' })) }));
vi.mock('@/lib/ai/spend', () => ({ createBudgetGuard: vi.fn(() => ({ kind: 'budget' })) }));

import {
  DEFAULT_VAULT_EXCLUDES, describeCompressionFailures, filterExcludedTerms, formatVaultDryRun, isSafeImportError, parseVaultUniverseArgs, resolveTerms, scanVault, splitVaultNote,
} from './vault-universe';
import { buildVaultUniverseInput, importVaultUniverse } from './vault-universe-import';

let root: string;

function put(rel: string, text: string): void {
  const full = join(root, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, text, 'utf8');
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'vault-universe-'));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  vi.clearAllMocks();
});

const opts = { excludes: DEFAULT_VAULT_EXCLUDES };

describe('scanVault excludes', () => {
  it('skips default folders and non-markdown files, and lists them by path', () => {
    put('03 Lands/Places/Port.md', 'Public port text.\n');
    put('04 Characters/Hero.md', 'PCTEXT');
    put('05 Chapters/Story/ch1.md', 'CHAPTERTEXT');
    put('06 Images/pic.md', 'IMGTEXT');
    put('07 Notebooks/n.md', 'NBTEXT');
    put('Attachments/a.md', 'ATTTEXT');
    put('Templates/t.md', 'TPLTEXT');
    put('.obsidian/app.json', '{}');
    put('03 Lands/Map/map.png', 'binary');
    const scan = scanVault(root, opts);
    expect(scan.included.map((f) => f.path)).toEqual(['03 Lands/Places/Port.md']);
    const excluded = scan.excluded.map((f) => f.path);
    expect(excluded).toEqual(expect.arrayContaining([
      '04 Characters/Hero.md', '05 Chapters/Story/ch1.md', '06 Images/pic.md', '07 Notebooks/n.md',
      'Attachments/a.md', 'Templates/t.md', '.obsidian/app.json', '03 Lands/Map/map.png',
    ]));
    expect(JSON.stringify(scan.canonBible)).not.toMatch(/PCTEXT|CHAPTERTEXT|IMGTEXT|NBTEXT|ATTTEXT|TPLTEXT/);
  });

  it('honours --exclude and --include overrides', () => {
    put('03 Lands/People/p.md', 'people');
    put('Templates/t.md', 'tpl');
    const args = parseVaultUniverseArgs(['owner', root, '--name', 'N', '--exclude', '03 Lands/People', '--include', 'Templates', '--dry-run']);
    const scan = scanVault(root, { excludes: args.excludes });
    expect(scan.included.map((f) => f.path)).toEqual(['Templates/t.md']);
  });
});

describe('public/private routing', () => {
  it('routes everything from the first secret line onward to private', () => {
    put('03 Lands/Groups/g.md', 'Open paragraph one.\n\nSecret: the leader is a traitor.\nMore hidden detail.\n');
    const scan = scanVault(root, opts);
    expect(scan.canonBible['03 Lands/Groups/g.md']).toBe('Open paragraph one.');
    expect(scan.privateCanon['03 Lands/Groups/g.md']).toContain('the leader is a traitor');
    expect(scan.privateCanon['03 Lands/Groups/g.md']).toContain('More hidden detail');
    expect(JSON.stringify(scan.canonBible)).not.toContain('traitor');
  });

  it('sends a note whose front matter marks it GM/private entirely to private', () => {
    put('00 Start Here/gm.md', '---\ngm: true\n---\nPlot twist body.\n');
    put('00 Start Here/vis.md', '---\nvisibility: gm-only\n---\nOther body.\n');
    const scan = scanVault(root, opts);
    expect(scan.canonBible).toEqual({});
    expect(scan.privateCanon['00 Start Here/gm.md']).toContain('Plot twist body.');
    expect(scan.privateCanon['00 Start Here/vis.md']).toContain('Other body.');
  });

  it('does not mark a note private when the flag is false', () => {
    const split = splitVaultNote('---\ngm: false\ntitle: x\n---\nBody.\n');
    expect(split.reason).toBe('none');
    expect(split.publicText).toBe('Body.');
  });

  it('makes the whole note private when the front matter fence is unclosed', () => {
    put('02 Session Zero/z.md', '---\ntitle: Broken\nBody that follows.\n');
    const scan = scanVault(root, opts);
    expect(scan.canonBible).toEqual({});
    expect(scan.privateCanon['02 Session Zero/z.md']).toContain('Body that follows.');
  });

  it('keeps front matter out of public canon', () => {
    const split = splitVaultNote('---\ntitle: Hello\ntags: [world]\n---\nBody.\n');
    expect(split.publicText).toBe('Body.');
  });
});

describe('comments, conventions and gm-private', () => {
  it('moves inline, multi-line and unclosed comments to private', () => {
    const inline = splitVaultNote('Open %%INLINEHIDE%% text.\n\n<!-- HTMLHIDE -->\n\n%% multi\nline MULTIHIDE\n%%\nEnd.\n');
    expect(inline.publicText).not.toMatch(/INLINEHIDE|HTMLHIDE|MULTIHIDE/);
    expect(inline.publicText).toContain('End.');
    expect(inline.privateText).toMatch(/INLINEHIDE/);
    expect(inline.privateText).toMatch(/HTMLHIDE/);
    expect(inline.privateText).toMatch(/MULTIHIDE/);
    const open = splitVaultNote('Public line.\n\n<!-- UNCLOSEDHIDE\nmore tail\n');
    expect(open.publicText).toBe('Public line.');
    expect(open.privateText).toContain('UNCLOSEDHIDE');
    const open2 = splitVaultNote('Public line.\n%% UNCLOSEDPCT tail\n');
    expect(open2.publicText).toBe('Public line.');
    expect(open2.privateText).toContain('UNCLOSEDPCT');
  });

  it('normalises front matter keys before the GM flag lookup', () => {
    for (const key of ['GM Only', 'gm_only', 'GM-Only', 'GM Private']) {
      const split = splitVaultNote(`---\n${key}: yes\n---\nBody.\n`);
      expect(split.publicText, key).toBe('');
      expect(split.privateText, key).toContain('Body.');
    }
  });

  it('fails closed on publish/privacy/player-facing/visibility conventions', () => {
    for (const fm of ['publish: false', 'privacy: gm', 'privacy: private', 'privacy: secret', 'player-facing: false', 'Player Facing: no', 'visibility: private']) {
      const split = splitVaultNote(`---\n${fm}\n---\nBody.\n`);
      expect(split.publicText, fm).toBe('');
      expect(split.privateText, fm).toContain('Body.');
    }
    expect(splitVaultNote('---\npublish: true\nprivacy: public\nplayer-facing: true\n---\nBody.\n').publicText).toBe('Body.');
  });

  it('moves [!gm] and [!secret] callout blocks and gm:: lines to private', () => {
    const split = splitVaultNote('Open.\n\n> [!gm] Title\n> CALLOUTHIDE\n> more\n\nAfter.\n\nline gm:: INLINEFIELD\nTail.\n');
    expect(split.publicText).toContain('Open.');
    expect(split.publicText).toContain('After.');
    expect(split.publicText).toContain('Tail.');
    expect(split.publicText).not.toMatch(/CALLOUTHIDE|more|INLINEFIELD/);
    expect(split.privateText).toContain('CALLOUTHIDE');
    expect(split.privateText).toContain('INLINEFIELD');
    const sec = splitVaultNote('Open.\n> [!secret]\n> SECRETCALLOUT\n');
    expect(sec.publicText).not.toContain('SECRETCALLOUT');
  });

  it('keeps gm-private sections out of public text', () => {
    const split = splitVaultNote('## Town\nOpen town.\n\n## Mayor (gm-private)\nMAYORHIDE\n\n## Market\nOpen market.\n');
    expect(split.publicText).toContain('Open town.');
    expect(split.publicText).toContain('Open market.');
    expect(split.publicText).not.toMatch(/MAYORHIDE|Mayor/);
  });
});

describe('round 2: comment markers and extra conventions', () => {
  it('keeps a secret comment divider as a cut', () => {
    for (const marker of ['%% SECRET - GM only below %%', '<!-- secret -->']) {
      const split = splitVaultNote(`Open.\n\n${marker}\nGMLINE one.\n\nGMLINE two.\n`);
      expect(split.publicText, marker).toBe('Open.');
      expect(split.privateText, marker).toContain('GMLINE two.');
      expect(split.reason, marker).toBe('secret-line');
    }
  });

  it('keeps a gm-private comment on a heading, list item or paragraph', () => {
    const heading = splitVaultNote('## Town\nOpen.\n\n## Mayor <!-- gm-private -->\nMAYORHIDE\n\n## Market\nOpen market.\n');
    expect(heading.publicText).not.toMatch(/MAYORHIDE|Mayor/);
    expect(heading.publicText).toContain('Open market.');
    const heading2 = splitVaultNote('## Mayor %% gm-private %%\nMAYORHIDE\n');
    expect(heading2.publicText).not.toContain('MAYORHIDE');
    const item = splitVaultNote('- Open item\n- ITEMHIDE <!-- gm-private -->\n- Other open\n');
    expect(item.publicText).not.toContain('ITEMHIDE');
    expect(item.publicText).toContain('Other open');
    const para = splitVaultNote('Open.\n\nPARAHIDE %% gm-private %%\n\nAfter.\n');
    expect(para.publicText).not.toContain('PARAHIDE');
    expect(para.publicText).toContain('After.');
  });

  it('keeps a letter-spaced or entity-disguised secret comment as a cut', () => {
    for (const marker of ['<!-- S e c r e t -->', '%% S e c r e t %%', '<!-- S&#101;cret -->', '<!-- S e\nc r\ne t -->', '%% s\n e\n c r e t %%']) {
      const split = splitVaultNote(`Open.\n\n${marker}\nGMLINE two.\n`);
      expect(split.publicText, marker).not.toContain('GMLINE');
      expect(split.privateText, marker).toContain('GMLINE two.');
    }
  });

  it('keeps line positions when a comment spans lines', () => {
    const split = splitVaultNote('Before.\n\n<!-- a\nb\nc -->\n\nAfter.\n');
    expect(split.publicText.split('\n').length).toBe(7);
    expect(split.publicText.startsWith('Before.')).toBe(true);
    expect(split.publicText.endsWith('After.')).toBe(true);
  });

  it('runs a gm callout until the next blank line, including lazy continuation lines', () => {
    const split = splitVaultNote('Open.\n\n> [!gm]\n> first\nLAZYHIDE\n\nAfter.\n');
    expect(split.publicText).not.toMatch(/LAZYHIDE|first/);
    expect(split.publicText).toContain('After.');
  });

  it('treats [!private] callouts and gm notes fields as private', () => {
    const callout = splitVaultNote('Open.\n\n> [!private] x\n> PRIVCALL\n\nAfter.\n');
    expect(callout.publicText).not.toContain('PRIVCALL');
    for (const field of ['gm notes:: NOTE1', 'gm-notes:: NOTE1', 'gm_notes:: NOTE1', 'GM Notes:: NOTE1']) {
      const split = splitVaultNote(`Open.\n${field}\nTail.\n`);
      expect(split.publicText, field).not.toContain('NOTE1');
      expect(split.publicText, field).toContain('Tail.');
    }
  });

  it('treats quoted and nested front matter GM flags as private', () => {
    for (const fm of ['"gm only": true', "'gm': yes", 'meta:\n  gm: true', 'meta:\n  "GM Only": true', 'meta:\n  nested:\n    secret: true']) {
      const split = splitVaultNote(`---\n${fm}\n---\nBody.\n`);
      expect(split.publicText, fm).toBe('');
      expect(split.privateText, fm).toContain('Body.');
    }
    expect(splitVaultNote('---\nmeta:\n  gm: false\n---\nBody.\n').publicText).toBe('Body.');
  });

  it('reports --include values that match no default exclude, value only', () => {
    const args = parseVaultUniverseArgs(['o', root, '--name', 'N', '--include', 'Templates', '--include', '05 Chapters/Story', '--dry-run']);
    expect(args.unmatchedIncludes).toEqual(['05 Chapters/Story']);
    expect(parseVaultUniverseArgs(['o', root, '--name', 'N', '--include', 'templates/', '--dry-run']).unmatchedIncludes).toEqual([]);
  });
});

describe('failure reporting', () => {
  it('names the failed compression part without note text', () => {
    expect(describeCompressionFailures({ summary: true, rules: true })).toEqual([]);
    expect(describeCompressionFailures({ summary: false, rules: true })[0]).toContain('summary');
    const both = describeCompressionFailures({ summary: false, rules: false })[0]!;
    expect(both).toMatch(/summary, rules/);
  });

  it('reports a null compression result from createUniverse', async () => {
    universes.createUniverse.mockResolvedValueOnce({ universeId: 'u2', version: 1, canonBibleSummary: null, canonBibleRulesOnly: { r: 1 } });
    put('a.md', 'Public.\n');
    const result = await importVaultUniverse(scanVault(root, opts), { ownerId: 'o', name: 'N' });
    expect(result.compression).toEqual({ summary: false, rules: true });
  });

  it('treats not-found, budget and no-canon errors as printable, others not', () => {
    const notFound = new Error('Universe x not found.'); notFound.name = 'UniverseNotFoundError';
    const cap = new Error('cap reached'); cap.name = 'SpendCapExceededError';
    expect(isSafeImportError(notFound)).toBe(true);
    expect(isSafeImportError(cap)).toBe(true);
    expect(isSafeImportError(new Error('No public canon found in the included notes.'))).toBe(true);
    expect(isSafeImportError(new Error('Failed to create universe: contains SECRETTEXT'))).toBe(false);
    expect(isSafeImportError('string')).toBe(false);
  });

  it('propagates a bad schema universe id before createUniverse', async () => {
    const err = new Error('Universe 11111111-1111-1111-1111-111111111111 not found.'); err.name = 'UniverseNotFoundError';
    universes.getLatestUniverseVersion.mockRejectedValueOnce(err);
    put('a.md', 'Public.\n');
    await expect(importVaultUniverse(scanVault(root, opts), {
      ownerId: 'o', name: 'N', schemaFromUniverse: '11111111-1111-1111-1111-111111111111',
    })).rejects.toThrow(/not found/);
    expect(universes.createUniverse).not.toHaveBeenCalled();
  });
});

describe('dry run', () => {
  it('prints paths and counts only, never note text', () => {
    put('03 Lands/Places/Port.md', 'PUBLICSENTENCE alpha.\n\nSecret: PRIVATESENTENCE beta.\n');
    put('04 Characters/Hero.md', 'EXCLUDEDSENTENCE');
    const out = formatVaultDryRun(scanVault(root, opts), 'Test Universe');
    expect(out).toContain('03 Lands/Places/Port.md');
    expect(out).toContain('04 Characters/Hero.md');
    expect(out).toMatch(/Totals: public chars=\d+; private chars=\d+/);
    expect(out).not.toMatch(/PUBLICSENTENCE|PRIVATESENTENCE|EXCLUDEDSENTENCE|alpha|beta/);
  });
});

describe('argument parsing', () => {
  it('requires a name and rejects unknown flags and bad ids', () => {
    expect(() => parseVaultUniverseArgs(['o', root])).toThrow(/--name/);
    expect(() => parseVaultUniverseArgs(['o', root, '--name', 'N', '--bogus'])).toThrow(/Unknown flag/);
    expect(() => parseVaultUniverseArgs(['o', root, '--name', 'N', '--schema-from-universe', 'nope'])).toThrow(/UUID/);
  });

  it('requires --schema-from-universe for a real run but not a dry run', () => {
    expect(() => parseVaultUniverseArgs(['o', root, '--name', 'N'])).toThrow(/--schema-from-universe/);
    expect(parseVaultUniverseArgs(['o', root, '--name', 'N', '--dry-run']).dryRun).toBe(true);
    expect(parseVaultUniverseArgs(['o', root, '--name', 'N', '--schema-from-universe', '11111111-1111-1111-1111-111111111111']).dryRun).toBe(false);
  });
});

describe('universe-only writes', () => {
  it('calls createUniverse only; no story, entity or table writes', async () => {
    put('03 Lands/Places/Port.md', 'Public.\n\nSecret: hidden.\n');
    const scan = scanVault(root, opts);
    const result = await importVaultUniverse(scan, { ownerId: 'owner-1', name: 'My Universe' });
    expect(result).toEqual({ universeId: 'u-new', version: 1, compression: { summary: true, rules: true } });
    expect(universes.createUniverse).toHaveBeenCalledTimes(1);
    const call = universes.createUniverse.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(call[0]).toBe('owner-1');
    expect(call[1]).toMatchObject({
      name: 'My Universe',
      canonBible: { source_notes: { '03 Lands/Places/Port.md': 'Public.' } },
      privateCanonBible: { source_documents: { '03 Lands/Places/Port.md': expect.stringContaining('hidden') } },
    });
    expect(stories.createStory).not.toHaveBeenCalled();
    expect(entities.createEntity).not.toHaveBeenCalled();
    expect(supabase.from).not.toHaveBeenCalled();
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('copies schema, progression, resolution and context policy from a source universe', async () => {
    put('a.md', 'Public.\n');
    const input = await buildVaultUniverseInput(scanVault(root, opts), {
      ownerId: 'o', name: 'N', schemaFromUniverse: '11111111-1111-1111-1111-111111111111',
    });
    expect(universes.getLatestUniverseVersion).toHaveBeenCalledWith('11111111-1111-1111-1111-111111111111');
    expect(input).toMatchObject({
      progressionModel: 'src_model',
      progressionConfig: { src: true },
      resolutionModel: 'src_res',
      resolutionConfig: { r: 1 },
      contextPolicy: { src_policy: true },
    });
    expect(input.privateCanonBible).toBeUndefined();
  });

  it('refuses to create a universe with no public canon', async () => {
    put('gm.md', '---\ngm: true\n---\nx\n');
    await expect(importVaultUniverse(scanVault(root, opts), { ownerId: 'o', name: 'N' })).rejects.toThrow(/No public canon/);
    expect(universes.createUniverse).not.toHaveBeenCalled();
  });
});

describe('--exclude-term filtering', () => {
  const filter = (text: string, ...terms: string[]): string => filterExcludedTerms(text, terms, { frontMatter: false }).text;
  const filterFm = (text: string, ...terms: string[]): string => filterExcludedTerms(text, terms, { frontMatter: true }).text;
  const exact = (text: string, terms: string[], exactTerms: string[]): string => filterExcludedTerms(text, terms, { frontMatter: false, exactTerms }).text;
  const lines = (text: string): string[] => text.split('\n');

  it('drops a heading and its whole section, stopping at the next heading of the same or higher level', () => {
    const text = ['# Era', 'Intro line.', '## Zorbex Order', 'Sentinel body.', '### Child', 'Child body.', '## Other', 'Other body.', '# Next', 'Next body.'].join('\n');
    expect(filter(text, 'zorbex')).toBe(['# Era', 'Intro line.', '## Other', 'Other body.', '# Next', 'Next body.'].join('\n'));
    const deeper = ['## Keep', '### Zorbex', 'gone', '#### sub', 'gone too', '### Sibling', 'stays'].join('\n');
    expect(filter(deeper, 'Zorbex')).toBe(['## Keep', '### Sibling', 'stays'].join('\n'));
  });

  it('drops a list item with its continuation and sub-items, but not siblings', () => {
    const text = ['- keep one', '- Zorbex item', '  continued line', '  - sub item', '    - deeper', '- keep two', '- sub parent', '  - Zorbex child', '  - other child'].join('\n');
    expect(filter(text, 'Zorbex')).toBe(['- keep one', '- keep two', '- sub parent', '  - other child'].join('\n'));
  });

  it('drops only the matching table row', () => {
    const text = ['| a | b |', '| - | - |', '| Zorbex | x |', '| ok | y |'].join('\n');
    expect(filter(text, 'zorbex')).toBe(['| a | b |', '| - | - |', '| ok | y |'].join('\n'));
  });

  it('drops the whole table when its header row matches', () => {
    const text = ['Before.', '', '| Name | Zorbex |', '| --- | --- |', '| a | b |', '| c | d |', '', 'After.'].join('\n');
    expect(filter(text, 'Zorbex')).toBe(['Before.', '', '', 'After.'].join('\n'));
  });

  it('drops the paragraph (run of non-blank lines), not its neighbours', () => {
    const text = ['First paragraph.', '', 'Second starts', 'mentions Zorbex here', 'and ends.', '', 'Third paragraph.'].join('\n');
    expect(filter(text, 'Zorbex')).toBe(['First paragraph.', '', '', 'Third paragraph.'].join('\n'));
  });

  it('matches case-insensitively at word boundaries: Zorbex is not Zorbexen', () => {
    expect(filter(['Zorbexen is fine.', '', 'ZORBEX is not.', '', "Zorbex's hall."].join('\n'), 'Zorbex')).toBe('Zorbexen is fine.');
  });

  it('does not treat an underscore as a word character, and accepts _ and %20 as separators', () => {
    expect(filter(['Safe line.', '', 'file_Zorbex_notes.', '', 'Other.'].join('\n'), 'Zorbex')).toBe(['Safe line.', '', '', 'Other.'].join('\n'));
    expect(filter('Safe.\n\nSee [[Tanners_Guild]].\n\nSee Tanners%20Guild here.\n\nOk.', 'Tanners Guild')).toBe('Safe.\n\n\n\nOk.');
  });

  it('matches a term inside a wikilink, and an apostrophe term', () => {
    const text = ["See [[03 Lands/Groups/Tanners' Guild|Tanners' Guild]] now.", '', 'Safe line.', '', "the tanners' guild meets."].join('\n');
    expect(filter(text, "Tanners' Guild")).toBe('Safe line.');
    expect(filter('See [[World/Zorbex Order|the order]].\n\nSafe.', 'zorbex order')).toBe('Safe.');
  });

  it('matches curly and modifier apostrophes against a straight-apostrophe term, and the reverse', () => {
    for (const mark of ['’', '‘', 'ʼ', '′']) {
      expect(filter(`Safe.\n\nThe Tanners${mark} Guild meets.\n\nOk.`, "Tanners' Guild")).toBe('Safe.\n\n\nOk.');
    }
    expect(filter('Safe.\n\nThe Tanners’ Guild meets.\n\nOk.', 'Tanners’ Guild')).toBe('Safe.\n\n\nOk.');
  });

  it('matches across NBSP, tab, double space, a line break, a hyphen or an underscore between the words', () => {
    for (const gap of [' ', '\t', '  ', '\n', ' \n', '-', '_']) {
      expect(filter(`Safe.\n\nThe Brindle${gap}Court meets.\n\nOk.`, 'Brindle Court'), JSON.stringify(gap)).toBe('Safe.\n\n\nOk.');
    }
  });

  it('matches through NFD forms, soft hyphens, zero-width characters, wide forms and emphasis', () => {
    expect(filter('Safe.\n\nCafé Row.\n\nOk.', 'Café Row')).toBe('Safe.\n\n\nOk.');
    expect(filter('Safe.\n\nZor­bex here.\n\nZor​bex there.\n\nOk.', 'Zorbex')).toBe('Safe.\n\n\n\nOk.');
    expect(filter('Safe.\n\nThe Brindle **Court** here.\n\nOk.', 'Brindle Court')).toBe('Safe.\n\n\nOk.');
    expect(filter('Safe.\n\nThe Brin*dle* Court here.\n\nOk.', 'Brindle Court')).toBe('Safe.\n\n\nOk.');
    expect(filter('Safe.\n\nThe ==Brindle== ~~Court~~ here.\n\nOk.', 'Brindle Court')).toBe('Safe.\n\n\nOk.');
    expect(filter('Safe.\n\nＺｏｒｂｅｘ wide.\n\nOk.', 'Zorbex')).toBe('Safe.\n\n\nOk.');
  });

  it('does not match plurals; they are passed as extra terms', () => {
    expect(filter('Zorbexes gather.\n\nZorbex gathers.', 'Zorbex')).toBe('Zorbexes gather.');
    expect(filter('Zorbexes gather.\n\nZorbex gathers.', 'Zorbex', 'Zorbexes')).toBe('');
  });

  it('treats regex metacharacters literally', () => {
    expect(filter('has a.b inside\n\nhas axb inside', 'a.b')).toBe('has axb inside');
    expect(filter('x (y) z\n\nx y z', '(y)')).toBe('x y z');
  });

  it('treats a fenced code block as one opaque block, with a blank line inside it', () => {
    const text = ['Intro.', '', '```', '# Heading in code', 'Zorbex here', '', 'still code', '```', '', 'After.'].join('\n');
    expect(filter(text, 'Zorbex')).toBe(['Intro.', '', '', 'After.'].join('\n'));
    const tilde = ['Intro.', '', '~~~', 'Zorbex here', '', '- item', '~~~', '', 'After.'].join('\n');
    expect(filter(tilde, 'Zorbex')).toBe(['Intro.', '', '', 'After.'].join('\n'));
  });

  it('does not let a heading-like line inside a fence end a section, and keeps a match-free fence whole', () => {
    const text = ['## Zorbex', 'body', '```', '# not a heading', '```', 'more body', '## Next', 'kept'].join('\n');
    expect(filter(text, 'Zorbex')).toBe(['## Next', 'kept'].join('\n'));
    const clean = ['Intro.', '', '```', 'code', '', 'more code', '```', '', 'After.'].join('\n');
    expect(filter(clean, 'Zorbex')).toBe(clean);
  });

  it('treats a multi-line %% comment as one opaque block', () => {
    const text = ['Intro.', '', '%%', 'note about Zorbex', '', 'continues', '%%', '', 'After.'].join('\n');
    expect(filter(text, 'Zorbex')).toBe(['Intro.', '', '', 'After.'].join('\n'));
  });

  it('treats a setext heading as a heading when it starts a section', () => {
    const text = ['Intro.', '', 'Zorbex Order', '============', 'Section body.', '', 'More body.', '', 'Next Part', '=========', 'Kept body.'].join('\n');
    expect(filter(text, 'Zorbex')).toBe(['Intro.', '', 'Next Part', '=========', 'Kept body.'].join('\n'));
  });

  it('lets a setext heading end a section', () => {
    const text = ['# Zorbex', 'gone', '', 'Next Part', '=========', 'kept body'].join('\n');
    expect(filter(text, 'Zorbex')).toBe(['Next Part', '=========', 'kept body'].join('\n'));
    const level2 = ['## Zorbex', 'gone', '', 'Sibling', '-------', 'kept body'].join('\n');
    expect(filter(level2, 'Zorbex')).toBe(['Sibling', '-------', 'kept body'].join('\n'));
  });

  it('keeps lazy list continuation lines with their item', () => {
    const text = ['- keep one', '- starts here', 'lazy line about Zorbex', '- keep two'].join('\n');
    expect(filter(text, 'Zorbex')).toBe(['- keep one', '- keep two'].join('\n'));
    const text2 = ['- keep one', '- Zorbex item', 'lazy tail line', '- keep two'].join('\n');
    expect(filter(text2, 'Zorbex')).toBe(['- keep one', '- keep two'].join('\n'));
  });

  it('drops the list items or table rows attached to a matching paragraph, up to the blank line', () => {
    const text = ['Intro about Zorbex:', '- first member', '- second member', '', 'Kept paragraph.'].join('\n');
    expect(filter(text, 'Zorbex')).toBe('Kept paragraph.');
    const rows = ['Table about Zorbex', '| a | b |', '| - | - |', '| c | d |', '', 'Kept.'].join('\n');
    expect(filter(rows, 'Zorbex')).toBe('Kept.');
  });

  it('keeps list items that follow a clean paragraph, dropping only the matching one', () => {
    const text = ['Clean intro:', '- first', '- Zorbex second', '- third'].join('\n');
    expect(filter(text, 'Zorbex')).toBe(['Clean intro:', '- first', '- third'].join('\n'));
  });

  it('drops a matching front matter key group, and the whole block when it empties', () => {
    const some = ['---', 'title: Era', 'faction: Zorbex Order', 'tags:', '  - zorbex', 'era: old', '---', 'Body.'].join('\n');
    expect(filterFm(some, 'Zorbex')).toBe(['---', 'title: Era', 'era: old', '---', 'Body.'].join('\n'));
    const only = ['---', 'faction: Zorbex Order', '---', 'Body.'].join('\n');
    expect(filterFm(only, 'Zorbex')).toBe('Body.');
  });

  it('drops a whole front matter key group for a block scalar and keeps sibling keys', () => {
    const text = ['---', 'title: Era', 'summary: |', '  First line.', '  Zorbex line.', '  Last line.', 'era: old', 'notes: >-', '  folded text', '---', 'Body.'].join('\n');
    expect(filterFm(text, 'Zorbex')).toBe(['---', 'title: Era', 'era: old', 'notes: >-', '  folded text', '---', 'Body.'].join('\n'));
    const list = ['---', 'aliases:', '  - one', '  - Zorbex', '  - three', 'era: old', '---', 'Body.'].join('\n');
    expect(filterFm(list, 'Zorbex')).toBe(['---', 'era: old', '---', 'Body.'].join('\n'));
  });

  it('does not read front matter from text that was not told it has any', () => {
    // A horizontal-rule pair at the top of public text is body text: the matching block goes, never just one "key".
    const body = ['---', 'faction: Zorbex', '---', '', 'Kept line.'].join('\n');
    const out = filter(body, 'Zorbex');
    expect(out).not.toMatch(/Zorbex/);
    // The pair reads as a rule plus a setext heading, so the heading's section goes with it (over-dropping, never leaking).
    expect(out).toBe('---');
  });

  it('uses body rules for unclosed front matter', () => {
    const text = ['---', 'title: Era', '', 'Zorbex paragraph.', '', 'Kept paragraph.'].join('\n');
    expect(filterFm(text, 'Zorbex')).toBe(['---', 'title: Era', '', '', 'Kept paragraph.'].join('\n'));
    put('a/unclosed.md', text);
    const scan = scanVault(root, { ...opts, excludeTerms: ['Zorbex'] });
    expect(splitVaultNote(['---', 'title: Era'].join('\n')).privateHasFrontMatter).toBe(false);
    expect(scan.privateCanon['a/unclosed.md']).toContain('Kept paragraph.');
    expect(scan.privateCanon['a/unclosed.md']).not.toMatch(/Zorbex/);
  });

  it("passes front matter true to private text only when it begins with the note's own closed front matter", () => {
    put('a/gmfm2.md', ['---', 'gm: true', 'faction: Zorbex', 'era: old', '---', 'Body line.'].join('\n'));
    put('a/rulepair.md', ['---', 'title: T', '---', '---', 'faction: Zorbex', '---', '', 'Tail.'].join('\n'));
    const scan = scanVault(root, { ...opts, excludeTerms: ['Zorbex'] });
    expect(splitVaultNote(['---', 'gm: true', '---', 'Body.'].join('\n')).privateHasFrontMatter).toBe(true);
    expect(splitVaultNote('Body only.\n\nSecret stuff').privateHasFrontMatter).toBe(false);
    expect(scan.privateCanon['a/gmfm2.md']).toBe(['---', 'gm: true', 'era: old', '---', 'Body line.'].join('\n'));
    expect(JSON.stringify(scan.canonBible['a/rulepair.md'] ?? '')).not.toMatch(/Zorbex/);
  });

  it('counts dropped blocks per term and leaves untouched text byte-identical', () => {
    const text = 'Alpha one.\n\nBeta two.\n\n\n\nAlpha three and Beta.';
    const result = filterExcludedTerms(text, ['alpha', 'beta'], { frontMatter: false });
    expect(result.dropped).toBe(3);
    expect(result.perTerm).toEqual({ alpha: 2, beta: 2 });
    expect(filterExcludedTerms(text, ['gamma'], { frontMatter: false }).text).toBe(text);
  });

  it('dedupes terms after normalisation, case-insensitively for normal terms', () => {
    const result = filterExcludedTerms('Alpha one.\n\nKept.', ['Alpha', 'ALPHA', ' alpha '], { frontMatter: false });
    expect(Object.keys(result.perTerm)).toEqual(['Alpha']);
    expect(result.dropped).toBe(1);
    expect(resolveTerms(['Tanners’ Guild', "tanners' guild"]).terms).toEqual(['Tanners’ Guild']);
  });

  describe('--exclude-term-exact', () => {
    it('is case-sensitive', () => {
      expect(exact('Safe.\n\nThe Brindle Court meets.\n\nthe brindle court meets.', [], ['Brindle Court'])).toBe('Safe.\n\n\nthe brindle court meets.');
    });

    it('does not accept - as a separator, but accepts whitespace, _ and %20', () => {
      expect(exact('A Brindle-Court line.\n\nBrindle Court line.\n\nBrindle_Court line.\n\nBrindle%20Court line.', [], ['Brindle Court'])).toBe('A Brindle-Court line.');
    });

    it('keeps the same word boundaries and normalisation, and no plurals', () => {
      expect(exact('Zorbexen stay.\n\nZorbex goes.\n\nzorbex stays.', [], ['Zorbex'])).toBe('Zorbexen stay.\n\n\nzorbex stays.');
      expect(exact('Safe.\n\nThe Tanners’ Guild.\n\nOk.', [], ["Tanners' Guild"])).toBe('Safe.\n\n\nOk.');
    });

    it('dedupes exact terms case-sensitively', () => {
      const result = filterExcludedTerms('Zorbex one.\n\nzorbex two.', [], { frontMatter: false, exactTerms: ['Zorbex', 'Zorbex', 'zorbex'] });
      expect(Object.keys(result.perTerm)).toEqual(['Zorbex', 'zorbex']);
      expect(result.perTerm).toEqual({ Zorbex: 1, zorbex: 1 });
    });

    it('keeps the normal term when a term is given in both lists', () => {
      expect(resolveTerms(['Zorbex'], ['Zorbex', 'Tanner'])).toEqual({ terms: ['Zorbex'], exactTerms: ['Tanner'], overlap: 1 });
      expect(resolveTerms(['Zorbex'], ['zorbex']).exactTerms).toEqual([]);
      expect(exact('zorbex here.\n\nKept.', ['Zorbex'], ['Zorbex'])).toBe('Kept.');
    });

    it('is marked (exact) in the dry run, with one note line for a term in both lists, and prints no note text', () => {
      put('n/one.md', ['SENTINEL-KEEP-9 stays hidden.', '', 'SENTINEL-DROP-9 mentions Zorbex.', '', 'tanner lower SENTINEL-KEEP-8.'].join('\n'));
      const scan = scanVault(root, { ...opts, excludeTermsExact: ['Zorbex', 'Tanner'], excludeTerms: ['Tanner'] });
      const out = formatVaultDryRun(scan, 'demo');
      expect(out).toContain('Zorbex (exact): 1');
      expect(out).toContain('  Tanner: 1');
      expect(out).not.toContain('Tanner (exact)');
      expect(out.split('\n').filter((l) => l.startsWith('Note:'))).toHaveLength(1);
      expect(out).not.toMatch(/SENTINEL/);
    });

    it('parses repeated --exclude-term-exact values, dedupes them and rejects short ones', () => {
      const base = ['owner', 'folder', '--name', 'N', '--dry-run'];
      expect(parseVaultUniverseArgs([...base, '--exclude-term-exact', 'Zorbex', '--exclude-term-exact', "Tanners' Guild", '--exclude-term-exact', 'Zorbex']).excludeTermsExact).toEqual(['Zorbex', "Tanners' Guild"]);
      expect(parseVaultUniverseArgs(base).excludeTermsExact).toEqual([]);
      expect(() => parseVaultUniverseArgs([...base, '--exclude-term-exact', 'ab'])).toThrow(/--exclude-term-exact needs a term of at least 3/);
      expect(() => parseVaultUniverseArgs([...base, '--exclude-term-exact'])).toThrow(/at least 3/);
    });
  });

  it('never resurrects secret, GM-front-matter or gm-private text, in either canon', () => {
    put('a/secretnote.md', ['Public Zorbex line.', '', 'Public keep line.', '', '## Secret', 'PRIVATE-A Zorbex detail', 'PRIVATE-B keep'].join('\n'));
    put('a/gmfm.md', ['---', 'gm: true', '---', 'GMFM-BODY Zorbex', '', 'GMFM-OTHER'].join('\n'));
    put('a/marker.md', ['Visible line.', '', '<gm-private>', 'MARKER-HIDDEN text', '</gm-private>', '', 'Visible Zorbex line.'].join('\n'));
    const without = scanVault(root, opts);
    const withTerm = scanVault(root, { ...opts, excludeTerms: ['Zorbex'] });
    expect(JSON.stringify(withTerm.canonBible)).not.toMatch(/PRIVATE-A|PRIVATE-B|GMFM-|MARKER-HIDDEN|Zorbex/);
    expect(Object.keys(without.canonBible)).not.toContain('a/gmfm.md');
    expect(Object.keys(withTerm.canonBible)).not.toContain('a/gmfm.md');
    expect(JSON.stringify(withTerm.privateCanon)).not.toMatch(/Zorbex/);
    // Every output line is a whole line of the same canon before the filter ran, in order (line subsequence).
    const isSubsequence = (small: string[], big: string[]): boolean => {
      let at = 0;
      for (const line of small) {
        const found = big.indexOf(line, at);
        if (found === -1) return false;
        at = found + 1;
      }
      return true;
    };
    for (const [path, text] of Object.entries(withTerm.canonBible)) expect(isSubsequence(lines(text).filter((l) => l.trim() !== ''), lines(without.canonBible[path]!)), path).toBe(true);
    for (const [path, text] of Object.entries(withTerm.privateCanon)) expect(isSubsequence(lines(text).filter((l) => l.trim() !== ''), lines(without.privateCanon[path]!)), path).toBe(true);
    expect(withTerm.canonBible['a/secretnote.md']).toBe('Public keep line.');
  });

  it('prints counts and paths in the dry run but never note text, and nothing extra without terms', () => {
    put('n/one.md', ['SENTINEL-KEEP-9 stays hidden from output.', '', 'SENTINEL-DROP-9 mentions Zorbex.'].join('\n'));
    put('n/two.md', 'Clean note.');
    const scan = scanVault(root, { ...opts, excludeTerms: ['Zorbex'] });
    const out = formatVaultDryRun(scan, 'demo');
    expect(out).toContain('Zorbex: 1');
    expect(out).toContain('n/one.md | 1');
    expect(out.split('Notes that lost')[1]).not.toContain('n/two.md');
    expect(out).not.toMatch(/SENTINEL/);
    expect(formatVaultDryRun(scanVault(root, opts), 'demo')).not.toMatch(/Dropped blocks|lost at least/);
  });

  it('parses repeated --exclude-term values and rejects empty or short ones', () => {
    const base = ['owner', 'folder', '--name', 'N', '--dry-run'];
    expect(parseVaultUniverseArgs([...base, '--exclude-term', 'Zorbex', '--exclude-term', "Tanners' Guild"]).excludeTerms).toEqual(['Zorbex', "Tanners' Guild"]);
    expect(parseVaultUniverseArgs(base).excludeTerms).toEqual([]);
    expect(() => parseVaultUniverseArgs([...base, '--exclude-term', ''])).toThrow(/at least 3/);
    expect(() => parseVaultUniverseArgs([...base, '--exclude-term', '  ab '])).toThrow(/at least 3/);
    expect(() => parseVaultUniverseArgs([...base, '--exclude-term'])).toThrow(/at least 3/);
  });
});

describe('--exclude-term filtering, round 3', () => {
  const filter = (text: string, ...terms: string[]): string => filterExcludedTerms(text, terms, { frontMatter: false }).text;
  const exact = (text: string, terms: string[], exactTerms: string[]): string => filterExcludedTerms(text, terms, { frontMatter: false, exactTerms }).text;
  const L = (...parts: string[]): string => parts.join('\n');

  it('accepts a setext underline only after a paragraph line (finding 1)', () => {
    // After a thematic break, a quote line, a list marker line or indented code, the dashes are not an underline.
    expect(filter(L('---', 'Zorbex rule', '', 'Keep.'), 'Zorbex')).toBe(L('---', '', 'Keep.'));
    expect(filter(L('> quote', 'Zorbex lazy', '---', 'Kept tail.'), 'Zorbex')).toBe(L('---', 'Kept tail.'));
    expect(filter(L('- item', 'Zorbex lazy', '---', 'Kept tail.'), 'Zorbex')).toBe(L('---', 'Kept tail.'));
    expect(filter(L('    code', 'Zorbex tail', '---', 'Kept tail.'), 'Zorbex')).toBe('    code');
    // After a paragraph line it is one: the whole section goes.
    expect(filter(L('Zorbex title', '---', 'Section body.', '', '# Next', 'Kept.'), 'Zorbex')).toBe(L('# Next', 'Kept.'));
  });

  it('treats a thematic break as a break, not a list item (finding 2)', () => {
    for (const rule of ['- - -', '* * *', '___', '_ _ _', '-  -  -', '***']) {
      expect(filter(L('Zorbex intro.', rule, 'Kept after rule.'), 'Zorbex'), rule).toBe(L(rule, 'Kept after rule.'));
    }
    expect(filter(L('- real item', '- Zorbex item', '- other'), 'Zorbex')).toBe(L('- real item', '- other'));
  });

  it('checks an ATX heading before a comment that opens on its line (finding 3)', () => {
    expect(filter(L('# Era', '## Zorbex %% start', 'hidden', '%% end', 'Section body.', '## Next', 'Kept.'), 'Zorbex'))
      .toBe(L('# Era', '## Next', 'Kept.'));
    expect(filter(L('## Plain %% note', 'a Zorbex aside', '%%', 'Body.', '## Next'), 'Zorbex')).toBe('## Next');
  });

  it('continues a table without leading pipes after a matching header (finding 4)', () => {
    expect(filter(L('Zorbex | Role', '--- | ---', 'Alice | y', 'Bob | z', '', 'Kept.'), 'Zorbex')).toBe('Kept.');
    expect(filter(L('Intro.', 'Zorbex | Role', '--- | ---', 'Alice | y', '', 'Kept.'), 'Zorbex')).toBe(L('Intro.', '', 'Kept.'));
    expect(filter(L('| Zorbex | Role |', '| --- | --- |', 'Alice | y', '- item', 'tail'), 'Zorbex')).toBe(L('- item', 'tail'));
  });

  it('matches quote and callout paragraphs and list lazy lines with the markers stripped (finding 5)', () => {
    expect(filter(L('> Zorbex', '> Court', '', 'Kept.'), 'Zorbex Court')).toBe('Kept.');
    expect(filter(L('> [!note]', '> Zorbex', '> >Court', '', 'Kept.'), 'Zorbex Court')).toBe('Kept.');
    expect(filter(L('- Zorbex', '> Court', '- sibling'), 'Zorbex Court')).toBe('- sibling');
    expect(filter(L('> Zorbex', '> Court', '', 'Kept.'), 'Zorbex Court')).not.toMatch(/Court/);
  });

  it('matches through inline markup (finding 6)', () => {
    const cases = [
      'Zorbex&nbsp;Court here', 'Zorbex&#160;Court here', 'Zorbex&#xA0;Court here', 'Zorbex&amp;Court'.replace('&amp;', '&#32;'),
      '`Zorbex` Court', 'Zorbex\\_Court','[[Zorbex Court]]', '[[Zorbex Court|alias]]', '[[Zorbex|Zorbex Court]]',
      '<b>Zorbex</b> Court', 'Zor<!-- x -->bex Court', '[Zorbex](http://example.invalid/a) Court',
    ];
    for (const c of cases) expect(filter(L(c, '', 'Kept.'), 'Zorbex Court'), c).toBe('Kept.');
    expect(filter(L('Plain Zorbex Courtyard.', '', 'Kept.'), 'Zorbex Court')).toBe(L('Plain Zorbex Courtyard.', '', 'Kept.'));
  });

  it('trims blank lines only, keeping indentation of the first kept line (finding 7)', () => {
    expect(filter(L('    indented kept', '', 'Zorbex gone'), 'Zorbex')).toBe('    indented kept');
    expect(filter(L('Zorbex gone', '', '  two spaces kept', ''), 'Zorbex')).toBe('  two spaces kept');
    expect(filter(L('Zorbex gone'), 'Zorbex')).toBe('');
  });

  it('rejects a term with no letter or digit once normalised (finding 8)', () => {
    expect(() => filterExcludedTerms('Some text.', ['---'], { frontMatter: false })).toThrow(/no letter or digit/);
    expect(() => filterExcludedTerms('Some text.', ['Zorbex'], { frontMatter: false, exactTerms: ['...'] })).toThrow(/no letter or digit/);
    const base = ['owner', 'folder', '--name', 'N', '--dry-run'];
    expect(() => parseVaultUniverseArgs([...base, '--exclude-term', '___'])).toThrow(/letter or digit/);
    expect(() => parseVaultUniverseArgs([...base, '--exclude-term-exact', '- - -'])).toThrow(/letter or digit/);
    // Invisible characters do not count towards the length.
    expect(() => parseVaultUniverseArgs([...base, '--exclude-term', 'a​​b'])).toThrow(/at least 3/);
  });

  it('ignores a byte order mark inside a word (finding 9)', () => {
    expect(filter(L('Zor﻿bex line.', '', 'Kept.'), 'Zorbex')).toBe('Kept.');
    expect(filter(L('Zorbex line.', '', 'Kept.'), 'Zor﻿bex')).toBe('Kept.');
  });

  it('follows CommonMark fence rules (decision 10)', () => {
    // A backtick fence line with a backtick in its info string opens nothing.
    expect(filter(L('``` a`b', 'hide Zorbex', '', '```', 'tail'), 'Zorbex')).toBe(L('```', 'tail'));
    // Four spaces of indent make it code, not a fence.
    expect(filter(L('    ```', 'Keep me.', '', 'Zorbex gone.'), 'Zorbex')).toBe(L('    ```', 'Keep me.'));
    // A real fence still closes with up to three spaces of indent, and tildes may carry a backtick in the info.
    expect(filter(L('```js', 'Zorbex', '   ```', 'After.'), 'Zorbex')).toBe('After.');
    expect(filter(L('~~~ a`b', 'Zorbex', '~~~', 'After.'), 'Zorbex')).toBe('After.');
  });

  it('keeps over-dropping after an unpaired %% (decision 11, pinned)', () => {
    expect(filter(L('Costs 50 %% off.', 'Keep one.', '', 'Keep two.', 'Zorbex end.'), 'Zorbex')).toBe('');
    expect(filter(L('Costs 50 %% off.', 'Keep one.'), 'Zorbex')).toBe(L('Costs 50 %% off.', 'Keep one.'));
  });

  it('treats the hyphen family as a separator both ways and folds dotted and dotless i (decision 12)', () => {
    for (const dash of ['-', '‐', '‑', '‒', '–', '—', ' ']) {
      expect(filter(L(`Iron${dash}Gate watch.`, '', 'Kept.'), 'Iron-Gate'), dash).toBe('Kept.');
      expect(filter(L(`Iron${dash}Gate watch.`, '', 'Kept.'), 'Iron Gate'), dash).toBe('Kept.');
      expect(filter(L(`Iron${dash}Gate watch.`, '', 'Kept.'), 'Iron–Gate'), dash).toBe('Kept.');
    }
    // Exact terms stay whitespace-only.
    expect(exact(L('Iron-Gate watch.', '', 'Kept.'), [], ['Iron Gate'])).toBe(L('Iron-Gate watch.', '', 'Kept.'));
    expect(filter(L('İlex grove.', '', 'Kept.'), 'Ilex')).toBe('Kept.');
    expect(filter(L('ılex grove.', '', 'Kept.'), 'Ilex')).toBe('Kept.');
    expect(filter(L('Ilex grove.', '', 'Kept.'), 'İlex')).toBe('Kept.');
  });

  it('never leaks a term and only removes lines, for random block mixes (fuzz)', () => {
    const pool = [
      'Zorbex here.', 'Plain line.', '', '# Head', '## Zorbex Head', '- item', '- Zorbex item', '  cont', '> quote', '> Zorbex quote',
      '---', '- - -', '===', '| a | b |', '|---|---|', '| Zorbex | x |', 'a | b', '--- | ---', '```', '~~~', '%%', '<!--', '-->',
      '    code', 'Zorbex&nbsp;tail', '`Zorbex`', '[[Zorbex|alias]]', 'Zor-bex stays', 'ZORBEX', '1. one', '1. Zorbex one',
    ];
    let seed = 12345;
    const next = (n: number): number => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed % n; };
    for (let run = 0; run < 400; run++) {
      const input = Array.from({ length: 1 + next(14) }, () => pool[next(pool.length)]!);
      const output = filter(input.join('\n'), 'Zorbex').split('\n');
      for (const line of output) {
        // A bare `[[Zorbex|alias]]` line is still a mention, so it must never survive either.
        expect(line.toLowerCase().includes('zorbex'), `${JSON.stringify(input)} -> ${JSON.stringify(output)}`).toBe(false);
      }
      let at = 0;
      for (const line of output) {
        if (line === '' && output.length === 1) continue;
        const found = input.indexOf(line, at);
        expect(found, `${JSON.stringify(input)} -> ${JSON.stringify(output)}`).toBeGreaterThanOrEqual(0);
        at = found + 1;
      }
    }
  });
});

describe('--exclude-term filtering, round 4', () => {
  const filter = (text: string, ...terms: string[]): string => filterExcludedTerms(text, terms, { frontMatter: false }).text;
  const exact = (text: string, terms: string[], exactTerms: string[]): string => filterExcludedTerms(text, terms, { frontMatter: false, exactTerms }).text;
  const L = (...parts: string[]): string => parts.join('\n');

  it('ends an indented code unit at the first line indented less than four spaces (finding 1)', () => {
    expect(filter(L('    code', 'Zorbex tail', '---', 'Body.'), 'Zorbex')).toBe('    code');
    expect(filter(L('    code', 'Zorbex tail', '===', 'Body.'), 'Zorbex')).toBe('    code');
    expect(filter(L('    code', '    more code', 'Zorbex tail', '---', 'Body.', '', '# Next', 'Kept.'), 'Zorbex')).toBe(L('    code', '    more code', '# Next', 'Kept.'));
    expect(filter(L('    code', 'Plain tail', '---', 'Body.'), 'Zorbex')).toBe(L('    code', 'Plain tail', '---', 'Body.'));
  });

  it('matches a term split across a line that opens a comment (finding 2)', () => {
    expect(filter(L('The Zorbex', 'Court %% aside', 'x %%', '', 'Kept.'), 'Zorbex Court')).toBe('Kept.');
    expect(filter(L('The Zorbex', 'Court <!-- aside', 'x -->', '', 'Kept.'), 'Zorbex Court')).toBe('Kept.');
    expect(filter(L('Zorbex %% a', 'b %% Court', '', 'Kept.'), 'Zorbex Court')).toBe('Kept.');
    expect(filter(L('Plain %% a', 'b %%', '', 'Kept.'), 'Zorbex Court')).toBe(L('Plain %% a', 'b %%', '', 'Kept.'));
  });

  it('reduces link targets, titles, reference links and HTML tags (finding 3)', () => {
    const cases = [
      '[Zorbex](http://example.invalid/a "title") Court', "[Zorbex](<a b> 'T') Court", '[Zorbex](u (t)) Court',
      '[Zorbex][ref] Court', '[Zorbex][] Court', 'Zorbex<br>Court', 'Zorbex<br/>Court', 'Zorbex</p><p>Court',
    ];
    for (const c of cases) expect(filter(L(c, '', 'Kept.'), 'Zorbex Court'), c).toBe('Kept.');
    expect(filter(L('Zor<b>bex</b> line.', '', 'Kept.'), 'Zorbex')).toBe('Kept.');
    expect(filter(L('[Zorbex][ref] Courtyard', '', 'Kept.'), 'Zorbex Court')).toBe(L('[Zorbex][ref] Courtyard', '', 'Kept.'));
  });

  it('lets only a bullet with content or an ordered 1 marker interrupt a paragraph (finding 4)', () => {
    expect(filter(L('The Zorbex', '2. Court here', '', 'Kept.'), 'Zorbex Court')).toBe('Kept.');
    expect(filter(L('The Zorbex', '3) Court here', '', 'Kept.'), 'Zorbex Court')).toBe('Kept.');
    expect(filter(L('The Zorbex', '1. Court here', '', 'Kept.'), 'Zorbex Court')).toBe(L('The Zorbex', '1. Court here', '', 'Kept.'));
    expect(filter(L('The Zorbex', '- Court here', '', 'Kept.'), 'Zorbex Court')).toBe(L('The Zorbex', '- Court here', '', 'Kept.'));
    expect(filter(L('The Zorbex', '*', 'Court', '', 'Kept.'), 'Zorbex Court')).toBe('Kept.');
    expect(filter(L('The Zorbex', '-', 'Court body', '', '# Next', 'Kept.'), 'Zorbex')).toBe(L('# Next', 'Kept.'));
  });

  it('strips every format character, variation selector and joiner (finding 5)', () => {
    for (const ch of ['‎', '‏', '‪', '‮', '⁦', '⁩', '͏', '️', '᠎', '⁣', '\u{E0100}', '‌']) {
      expect(filter(L(`Zor${ch}bex line.`, '', 'Kept.'), 'Zorbex'), JSON.stringify(ch)).toBe('Kept.');
      expect(filter(L('Zorbex line.', '', 'Kept.'), `Zor${ch}bex`), JSON.stringify(ch)).toBe('Kept.');
    }
  });

  it('decodes named space and joiner entities (finding 6)', () => {
    for (const name of ['NonBreakingSpace', 'numsp', 'puncsp', 'thinsp', 'hairsp', 'ensp', 'emsp']) {
      expect(filter(L(`Zorbex&${name};Court here`, '', 'Kept.'), 'Zorbex Court'), name).toBe('Kept.');
    }
    for (const name of ['ZeroWidthSpace', 'shy', 'zwj', 'zwnj', 'NegativeThinSpace', 'NegativeVeryThinSpace', 'NegativeThickSpace', 'NegativeMediumSpace', 'NegativeThinSpace']) {
      expect(filter(L(`Zor&${name};bex here`, '', 'Kept.'), 'Zorbex'), name).toBe('Kept.');
    }
  });

  it('keeps blank runs inside the output; only the two ends are trimmed (finding 7)', () => {
    expect(filter(L('Keep.', '', '', 'Zorbex gone', '', '', '', 'Tail.'), 'Zorbex')).toBe(L('Keep.', '', '', '', '', '', 'Tail.'));
    expect(filter(L('```', 'a', '', '', 'b', '```', 'Zorbex x'), 'Zorbex')).toBe(L('```', 'a', '', '', 'b', '```'));
    expect(filter(L('', '', 'Zorbex gone', '', 'Tail.', '', ''), 'Zorbex')).toBe('Tail.');
  });

  it('ignores accents and accepts U+2212 and U+2015 as separators (finding 8)', () => {
    expect(filter(L('Zörbex line.', '', 'Kept.'), 'Zorbex')).toBe('Kept.');
    expect(filter(L('Zorbex line.', '', 'Kept.'), 'Zörbex')).toBe('Kept.');
    expect(filter(L('José line.', '', 'Kept.'), 'Jose')).toBe('Kept.');
    expect(filter(L('Jose line.', '', 'Kept.'), 'José')).toBe('Kept.');
    expect(filter(L('i̇lex grove.', '', 'Kept.'), 'Ilex')).toBe('Kept.');
    expect(exact(L('Zörbex line.', '', 'Kept.'), [], ['Zorbex'])).toBe('Kept.');
    for (const dash of ['−', '―']) expect(filter(L(`Iron${dash}Gate watch.`, '', 'Kept.'), 'Iron Gate'), dash).toBe('Kept.');
  });

  it('keeps a thematic break out of the list-item path (finding 9)', () => {
    expect(filter(L('- - -', 'Zorbex line', '', 'Kept.'), 'Zorbex')).toBe(L('- - -', '', 'Kept.'));
    expect(filter(L('* * *', 'Zorbex line', '', 'Kept.'), 'Zorbex')).toBe(L('* * *', '', 'Kept.'));
  });

  it('never leaks a split term, whatever blank-separated context surrounds the shape (fuzz, shapes of findings 1-6 and 8)', () => {
    const shapes: { lines: string[]; forbid: string[] }[] = [
      { lines: ['    code', 'Zorbex Court tail', '---', 'SecretBody'], forbid: ['Court', 'SecretBody'] },
      { lines: ['    code', 'Zorbex Court tail', '===', 'SecretBody'], forbid: ['Court', 'SecretBody'] },
      { lines: ['The Zorbex', 'Court %% aside', 'x %%'], forbid: ['Court', 'The Zorbex'] },
      { lines: ['The Zorbex', 'Court <!-- aside', 'x -->'], forbid: ['Court', 'The Zorbex'] },
      { lines: ['[Zorbex](u "t") Court'], forbid: ['Court'] },
      { lines: ['[Zorbex][ref] Court'], forbid: ['Court'] },
      { lines: ['[Zorbex][] Court'], forbid: ['Court'] },
      { lines: ['Zorbex<br>Court'], forbid: ['Court'] },
      { lines: ['Zorbex</p><p>Court'], forbid: ['Court'] },
      { lines: ['The Zorbex', '2. Court here'], forbid: ['Court', 'The Zorbex'] },
      { lines: ['The Zorbex', '*', 'Court'], forbid: ['Court', 'The Zorbex'] },
      { lines: ['Zor‎bex Court'], forbid: ['Court'] },
      { lines: ['Zor️bex Court'], forbid: ['Court'] },
      { lines: ['Zorbex&NonBreakingSpace;Court'], forbid: ['Court'] },
      { lines: ['Zorbex&numsp;Court'], forbid: ['Court'] },
      { lines: ['Zörbex Court'], forbid: ['Court'] },
      { lines: ['Zorbex−Court'], forbid: ['Court'] },
    ];
    const neutral = ['', '# Head', 'Plain line.', 'Other text.', '---'];
    let seed = 777;
    const next = (n: number): number => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed % n; };
    for (let run = 0; run < 600; run++) {
      const shape = shapes[next(shapes.length)]!;
      const input = [neutral[next(neutral.length)]!, '', ...shape.lines, '', neutral[next(neutral.length)]!];
      const output = filter(input.join('\n'), 'Zorbex Court');
      for (const word of shape.forbid) expect(output.includes(word), `${JSON.stringify(input)} -> ${JSON.stringify(output)}`).toBe(false);
    }
  });

  it('never leaks a term and only removes lines, for random mixes with the round 4 shapes (fuzz)', () => {
    const pool = [
      'Zorbex here.', 'Plain line.', '', '# Head', '## Zorbex Head', '- item', '- Zorbex item', '  cont', '> quote', '> Zorbex quote',
      '---', '- - -', '===', '| a | b |', '|---|---|', '| Zorbex | x |', '```', '%%', '<!--', '-->',
      '    code', '    code more', '2. one', '2. Zorbex two', '3) Zorbex three', '*', '-', '[Zorbex](u "t")', '[Zorbex][ref]', 'Zorbex<br>tail',
      'Zörbex here.', 'Zor‎bex here.', 'Zor️bex here.', 'Zorbex&thinsp;tail', 'Zor&ZeroWidthSpace;bex tail', 'Zorbex %% c', 'c %%',
    ];
    const fold = (s: string): string => s.normalize('NFKD').replace(/[\p{Mn}\p{Cf}]/gu, '').toLowerCase();
    let seed = 4242;
    const next = (n: number): number => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed % n; };
    for (let run = 0; run < 600; run++) {
      const input = Array.from({ length: 1 + next(14) }, () => pool[next(pool.length)]!);
      const output = filter(input.join('\n'), 'Zorbex').split('\n');
      for (const line of output) {
        expect(fold(line).includes('zorbex'), `${JSON.stringify(input)} -> ${JSON.stringify(output)}`).toBe(false);
      }
      let at = 0;
      for (const line of output) {
        if (line === '' && output.length === 1) continue;
        const found = input.indexOf(line, at);
        expect(found, `${JSON.stringify(input)} -> ${JSON.stringify(output)}`).toBeGreaterThanOrEqual(0);
        at = found + 1;
      }
    }
  });
});

describe('--exclude-term filtering, round 5', () => {
  const filter = (text: string, ...terms: string[]): string => filterExcludedTerms(text, terms, { frontMatter: false }).text;
  const exact = (text: string, terms: string[], exactTerms: string[]): string => filterExcludedTerms(text, terms, { frontMatter: false, exactTerms }).text;
  const L = (...parts: string[]): string => parts.join('\n');
  const KEPT = L('', 'Kept.');

  it('matches a term split by an inline comment, in both fills (R1)', () => {
    expect(filter(L('Zor%%x%%bex line.', KEPT), 'Zorbex')).toBe('Kept.');
    expect(filter(L('Zor<!--x-->bex line.', KEPT), 'Zorbex')).toBe('Kept.');
    expect(filter(L('Zorbex%%x%%Court line.', KEPT), 'Zorbex Court')).toBe('Kept.');
    expect(filter(L('Zorbex<!--x-->Court line.', KEPT), 'Zorbex Court')).toBe('Kept.');
    expect(filter(L('The Zorbex %%x%%', 'Court', KEPT), 'Zorbex Court')).toBe('Kept.');
    expect(filter(L('Plain %%x%% line.', KEPT), 'Zorbex')).toBe(L('Plain %%x%% line.', KEPT));
  });

  it('uses each multi-line comment cut fill on its own (R5)', () => {
    // Only the empty fill joins the halves of the term.
    expect(filter(L('Zor%% a', 'b %%bex tail', KEPT), 'Zorbex')).toBe('Kept.');
    expect(filter(L('Zor<!-- a', 'b -->bex tail', KEPT), 'Zorbex')).toBe('Kept.');
    // Only the space fill separates the two words.
    expect(filter(L('Zorbex%% a', 'b %%Court tail', KEPT), 'Zorbex Court')).toBe('Kept.');
    expect(filter(L('Zorbex<!-- a', 'b -->Court tail', KEPT), 'Zorbex Court')).toBe('Kept.');
    // A weak list item inside a comment chain does not end it.
    expect(filter(L('Zorbex %% a', 'b %%', '-', 'Court', KEPT), 'Zorbex Court')).toBe('Kept.');
  });

  it('decodes the listed named entities (R2)', () => {
    for (const name of ['MediumSpace', 'ThickSpace', 'ThinSpace', 'VeryThinSpace', 'emsp13', 'emsp14', 'Tab', 'NewLine']) {
      expect(filter(L(`Zorbex&${name};Court here`, KEPT), 'Zorbex Court'), name).toBe('Kept.');
    }
    for (const name of ['NoBreak', 'ic', 'it', 'af', 'InvisibleTimes', 'InvisibleComma', 'ApplyFunction', 'lrm', 'rlm']) {
      expect(filter(L(`Zor&${name};bex here`, KEPT), 'Zorbex'), name).toBe('Kept.');
    }
    for (const name of ['horbar', 'minus', 'lowbar', 'dash']) {
      expect(filter(L(`Zorbex&${name};Court here`, KEPT), 'Zorbex Court'), name).toBe('Kept.');
    }
  });

  it('tries any unknown named entity both removed and as a space, keeping the text as written (R2)', () => {
    expect(filter(L('Zor&qzx;bex here', KEPT), 'Zorbex')).toBe('Kept.');
    expect(filter(L('Zorbex&qzx;Court here', KEPT), 'Zorbex Court')).toBe('Kept.');
    expect(filter(L('Zorbex<br>Zor&qzx;bex', KEPT), 'Zorbex')).toBe('Kept.');
    expect(filter(L('Plain&qzx;text AT&T here', KEPT), 'Zorbex')).toBe(L('Plain&qzx;text AT&T here', KEPT));
    expect(filter(L('Keep&qzx;this.', '', 'Zorbex gone', KEPT), 'Zorbex')).toBe(L('Keep&qzx;this.', '', '', 'Kept.'));
  });

  it('decodes quote and dash entities (R5)', () => {
    for (const name of ['lsquo', 'rsquo']) expect(filter(L(`Zorbex&${name};s Court`, KEPT), "Zorbex's Court"), name).toBe('Kept.');
    for (const name of ['hyphen', 'ndash', 'mdash']) {
      expect(exact(L(`Iron&${name};Gate watch`, KEPT), [], ['Iron-Gate']), name).toBe('Kept.');
      expect(filter(L(`Iron&${name};Gate watch`, KEPT), 'Iron Gate'), name).toBe('Kept.');
    }
  });

  it('strips Hangul fillers, enclosing marks and the braille blank, and treats the fillers and braille blank as a gap (R3)', () => {
    for (const ch of ['ᅟ', 'ᅠ', 'ㅤ', 'ﾠ', '⃝', '⠀']) {
      expect(filter(L(`Zor${ch}bex line.`, KEPT), 'Zorbex'), JSON.stringify(ch)).toBe('Kept.');
      expect(filter(L('Zorbex line.', KEPT), `Zor${ch}bex`), JSON.stringify(ch)).toBe('Kept.');
    }
    for (const ch of ['ᅟ', 'ᅠ', 'ㅤ', 'ﾠ', '⠀']) {
      expect(filter(L(`Zorbex${ch}Court line.`, KEPT), 'Zorbex Court'), JSON.stringify(ch)).toBe('Kept.');
    }
  });

  it('handles a quoted attribute holding a greater-than sign (R4)', () => {
    expect(filter(L('Zorbex<img src="a>b">Court', KEPT), 'Zorbex Court')).toBe('Kept.');
    expect(filter(L("Zorbex<a title='x>y'>Court", KEPT), 'Zorbex Court')).toBe('Kept.');
    expect(filter(L("Zorbex<a href='x>Court", KEPT), 'Zorbex Court')).toBe('Kept.');
    expect(filter(L('Plain<img src="a>b">text', KEPT), 'Zorbex')).toBe(L('Plain<img src="a>b">text', KEPT));
  });

  it('keeps an empty bullet with trailing space, and a weak item before a setext underline, inside the paragraph (R5)', () => {
    expect(filter(L('The Zorbex', '+  ', 'Court', KEPT), 'Zorbex Court')).toBe('Kept.');
    expect(filter(L('The Zorbex', '2. Court', '---', 'Body text', '', '# Next', 'Kept.'), 'Zorbex Court')).toBe(L('# Next', 'Kept.'));
  });

  it('accepts a term written with U+2015 or U+2212 (R5)', () => {
    for (const dash of ['―', '−']) {
      expect(filter(L('Iron Gate watch', KEPT), `Iron${dash}Gate`), dash).toBe('Kept.');
      expect(filter(L('Iron-Gate watch', KEPT), `Iron${dash}Gate`), dash).toBe('Kept.');
    }
  });

  it('never leaks a split term, whatever blank-separated context surrounds the shape (fuzz, shapes of R1-R4)', () => {
    const shapes: { lines: string[]; forbid: string[] }[] = [
      { lines: ['Zor%%x%%bex Court tail'], forbid: ['Court'] },
      { lines: ['Zorbex%%x%%Court tail'], forbid: ['Court'] },
      { lines: ['Zorbex<!--x-->Court tail'], forbid: ['Court'] },
      { lines: ['The Zorbex %%x%%', 'Court'], forbid: ['Court', 'The Zorbex'] },
      { lines: ['Zor%% a', 'b %%bex Court tail'], forbid: ['Court'] },
      { lines: ['Zorbex%% a', 'b %%Court tail'], forbid: ['Court'] },
      { lines: ['Zorbex&qzx;Court tail'], forbid: ['Court'] },
      { lines: ['Zor&qzx;bex Court tail'], forbid: ['Court'] },
      { lines: ['Zorbex&MediumSpace;Court tail'], forbid: ['Court'] },
      { lines: ['Zorbex&emsp13;Court tail'], forbid: ['Court'] },
      { lines: ['Zor&InvisibleTimes;bex Court tail'], forbid: ['Court'] },
      { lines: ['Zorbex&minus;Court tail'], forbid: ['Court'] },
      { lines: ['Zorㅤbex Court tail'], forbid: ['Court'] },
      { lines: ['ZorbexㅤCourt tail'], forbid: ['Court'] },
      { lines: ['Zor⃝bex Court tail'], forbid: ['Court'] },
      { lines: ['Zorbex⠀Court tail'], forbid: ['Court'] },
      { lines: ['Zorbex<img src="a>b">Court tail'], forbid: ['Court'] },
      { lines: ["Zorbex<a title='x>y'>Court tail"], forbid: ['Court'] },
    ];
    const neutral = ['', '# Head', 'Plain line.', 'Other text.', '---'];
    let seed = 2026;
    const next = (n: number): number => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed % n; };
    for (let run = 0; run < 600; run++) {
      const shape = shapes[next(shapes.length)]!;
      const input = [neutral[next(neutral.length)]!, '', ...shape.lines, '', neutral[next(neutral.length)]!];
      const output = filter(input.join('\n'), 'Zorbex Court');
      for (const word of shape.forbid) expect(output.includes(word), `${JSON.stringify(input)} -> ${JSON.stringify(output)}`).toBe(false);
    }
  });

  it('never leaks a term and only removes lines, for random mixes with the round 5 shapes (fuzz)', () => {
    const pool = [
      'Zorbex here.', 'Plain line.', '', '# Head', '## Zorbex Head', '- item', '- Zorbex item', '  cont', '> quote', '> Zorbex quote',
      '---', '===', '| a | b |', '|---|---|', '| Zorbex | x |', '```', '%%', '<!--', '-->', '    code', '2. Zorbex two', '*', '-',
      'Zor%%x%%bex here.', 'Zor<!--x-->bex here.', 'Zorbex%% c', 'c %%', 'Zor&qzx;bex tail', 'Zor&InvisibleTimes;bex tail',
      'Zorㅤbex here.', 'Zorᅟbex here.', 'Zor⃝bex here.', 'Zor⠀bex here.', 'Zorbex<img src="a>b">tail', "Zor<b title='>'>bex tail",
      'AT&T and &qzx; stay.',
    ];
    const reader = (s: string): string => s.replace(/%%[^\n]*?%%/gu, '').replace(/<!--[\s\S]*?-->/gu, '')
      .replace(/<\/?[A-Za-z](?:[^<>"']|"[^"]*"|'[^']*')*>/gu, '').replace(/&[A-Za-z][A-Za-z0-9]*;/gu, '')
      .normalize('NFKD').replace(/[\p{Mn}\p{Me}\p{Cf}ᅟᅠㅤﾠ⠀]/gu, '').toLowerCase();
    let seed = 9090;
    const next = (n: number): number => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed % n; };
    for (let run = 0; run < 600; run++) {
      const input = Array.from({ length: 1 + next(14) }, () => pool[next(pool.length)]!);
      const output = filter(input.join('\n'), 'Zorbex').split('\n');
      // A comment can span lines, so read the whole output the way a Markdown reader would.
      for (const line of [output.join(String.fromCharCode(10))]) {
        expect(reader(line).includes('zorbex'), `${JSON.stringify(input)} -> ${JSON.stringify(output)}`).toBe(false);
      }
      let at = 0;
      for (const line of output) {
        if (line === '' && output.length === 1) continue;
        const found = input.indexOf(line, at);
        expect(found, `${JSON.stringify(input)} -> ${JSON.stringify(output)}`).toBeGreaterThanOrEqual(0);
        at = found + 1;
      }
    }
  });
});
