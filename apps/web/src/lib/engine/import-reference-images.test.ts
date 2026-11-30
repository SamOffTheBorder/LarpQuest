import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { isCharacterType } from '@/lib/engine/character-refs';
import { analyzeNote, describeRef, escapeControl, extractImageRefs, isLocalUrl, matchCharacter, mentionsSecret, normalizeForSecret, parseArgs, resolveImage } from '../../../scripts/import-reference-images.mjs';

// Fixtures only: made-up notes in a temp folder, never real campaign files.

const H = '![[hidden.png]]';
const A = '![[a.png]]';
const OK = '![[ok.png]]';
const targets = (note: string) => extractImageRefs(note).map((r) => r.target);

describe('cut rule: images before the first "secret" line are kept', () => {
  it('imports every image before the first line that says secret, and none after', () => {
    const note = ['# Mira', A, '', 'Some text', '![[b.png]]', '', '## Secret', H, '## Look', OK].join('\n');
    expect(targets(note)).toEqual(['a.png', 'b.png']);
    expect(analyzeNote(note).skipped).toBe(false);
  });

  it('keeps every image of a note that never says secret', () => {
    const note = ['# Mira', A, '## Look', OK].join('\n');
    expect(targets(note)).toEqual(['a.png', 'ok.png']);
  });

  it('finds wiki and markdown embeds in order, image files only', () => {
    const note = ['![[mira.png|300]]', 'text ![alt](art/mira%202.jpg "title") and ![[notes.md]]', '![x](https://example.com/a.png)', '![](<side view.webp>)', '![[doc.pdf]]'].join('\n');
    expect(targets(note)).toEqual(['mira.png', 'art/mira 2.jpg', 'side view.webp']);
  });

  it('an ordinary mention of the word in prose cuts there', () => {
    const note = ['# Mira', A, '', 'She keeps a secret about the ferry.', '', '![[b.png]]'].join('\n');
    expect(targets(note)).toEqual(['a.png']);
  });

  it('skips with the skip flag only when the cut left no images and the note had some', () => {
    expect(analyzeNote(['## Secret', H].join('\n'))).toEqual({ refs: [], skipped: true });
    expect(analyzeNote('She keeps a secret.')).toEqual({ refs: [], skipped: false });
    expect(analyzeNote('No images here.')).toEqual({ refs: [], skipped: false });
  });

  it('an image on the same line as the word, or in the same paragraph as a heading line saying it, is cut', () => {
    expect(targets(['# Mira', A, '', `${H} secret`].join('\n'))).toEqual(['a.png']);
    expect(targets(['# Mira', A, '## Secret', H].join('\n'))).toEqual(['a.png']);
  });
});

describe('Secret layouts never leak (round 1 and round 2 reviews)', () => {
  // Every layout has a.png (public, before) and hidden.png (only inside a Secret section).
  const layouts: Record<string, string> = {
    indentedHeading: ['# Mira', A, '   ## Secret', H].join('\n'),
    setext: ['# Mira', A, 'Secret', '------', H].join('\n'),
    blockquoteHeading: ['# Mira', A, '> ## Secret', `> ${H}`].join('\n'),
    nestedBlockquoteHeading: ['# Mira', A, '> > ### Secret', `> > ${H}`].join('\n'),
    calloutType: ['# Mira', A, '> [!secret] Notes', `> ${H}`].join('\n'),
    calloutTitle: ['# Mira', A, '> [!note] Secret', `> ${H}`].join('\n'),
    htmlHeading: ['# Mira', A, '<h2>Secret</h2>', H].join('\n'),
    boldLabel: ['# Mira', A, '**Secrets:**', H].join('\n'),
    bom: ['﻿## Secret', H].join('\n'),
    unclosedFenceBefore: ['# Mira', A, '```', 'code', '## Secret', H].join('\n'),
    mismatchedFence: ['# Mira', A, '```', '~~~', '```', '## Secret', H].join('\n'),
    pctOnStartLine: ['# Mira', A, '## Secret %%', '## Public', '%%', H].join('\n'),
    commentOnStartLine: ['# Mira', A, '## Secret <!--', '## Public', '-->', H].join('\n'),
    pctOnStartLineInline: ['# Mira', A, '## Secret %% hidden note', '## Public', 'end %%', H].join('\n'),
    htmlBlockDetails: ['# Mira', A, '## Secret', '<details>', '## Public', H, '</details>'].join('\n'),
    htmlBlockDiv: ['# Mira', A, '## Secret', '<div>', '# Public', H, '</div>'].join('\n'),
    mathBlock: ['# Mira', A, '## Secret', '$$', '# x', '$$', H].join('\n'),
    entityNumeric: ['# Mira', A, '## S&#101;cret', H].join('\n'),
    entityHex: ['# Mira', A, '## S&#x65;cret', H].join('\n'),
    entityNamedSoftHyphen: ['# Mira', A, '## Sec&shy;ret', H].join('\n'),
    zeroWidth: ['# Mira', A, '## Sec​ret', H].join('\n'),
    softHyphen: ['# Mira', A, '## Sec­ret', H].join('\n'),
    emphasisSplit: ['# Mira', A, '## Se*cr*et', H].join('\n'),
    underscoreSplit: ['# Mira', A, '## Se__cr__et', H].join('\n'),
    cyrillicE: ['# Mira', A, '## Sеcret', H].join('\n'),
    cyrillicCS: ['# Mira', A, '## Seсrеt', H].join('\n'),
    greekE: ['# Mira', A, '## Sεcret', H].join('\n'),
    fullWidth: ['# Mira', A, '## Ｓｅｃｒｅｔ', H].join('\n'),
    upperCase: ['# Mira', A, '## SECRET', H].join('\n'),
    setextMultiline: ['# Mira', A, '', H, 'Secret', '---', OK].join('\n'),
    fenceAcrossRealHeading: ['# Mira', A, '## Secret', '```', '## Public', '```', H].join('\n'),
    nestedCallouts: ['# Mira', A, '> [!note]', '> > [!secret]', `> > ${H}`, `> ${OK}`].join('\n'),
    crlf: ['# Mira', A, '## Secret', H, '## Public', OK].join('\r\n'),
    loneCR: ['# Mira', A, '## Secret', H].join('\r'),
    tabAfterHash: ['# Mira', A, '##\tSecret', H].join('\n'),
    tabIndent: ['# Mira', A, '\t## Secret', H].join('\n'),
    unclosedPctOutside: ['# Mira', A, '%%', '## Secret', H].join('\n'),
    imageNextLine: ['## Secret', H].join('\n'),
    twoSecrets: ['# Mira', A, '## Secret A', H, '## Public', OK, '## Secret B', H].join('\n'),
    calloutHeadingInside: ['> [!secret]', '> ## Public', `> ${H}`].join('\n'),
    nbspEnd: ['## Secret', H, '## Public', OK].join('\n'),
    linkTitleHeading: ['# Mira', A, '## [[GM Notes|Secret]]', H].join('\n'),
    fenceInfoSecret: ['# Mira', A, '## Secret', '```secret', '```', H, '## Public', OK].join('\n'),
    inFence: ['# Mira', A, '```', '## Secret', '```', H].join('\n'),
    inHtmlComment: ['# Mira', A, '<!-- secret -->', H].join('\n'),
    inPctComment: ['# Mira', A, '%% secret %%', H].join('\n'),
    tagSplit: ['# Mira', A, '## Se<b>cr</b>et', H].join('\n'),
    accent: ['# Mira', A, '## Sécret', H].join('\n'),
    frontMatterTag: ['---', 'tags: [secret]', '---', A, H].join('\n'),
    frontMatterTagList: ['---', 'tags:', '  - secret', '---', '# Mira', A, H].join('\n'),
  };
  for (const [name, note] of Object.entries(layouts)) {
    it(`never returns hidden.png: ${name}`, () => {
      expect(targets(note)).not.toContain('hidden.png');
      expect(targets(note)).not.toContain('ok.png');
      expect(analyzeNote(note).refs.map((r) => r.target)).not.toContain('hidden.png');
    });
  }

  it('keeps the image before the first line in layouts where that line is a clean heading', () => {
    for (const name of ['indentedHeading', 'blockquoteHeading', 'pctOnStartLine', 'htmlBlockDetails', 'entityNumeric', 'cyrillicE', 'crlf', 'twoSecrets']) {
      expect(targets(layouts[name]!), name).toEqual(['a.png']);
    }
  });

  it('images in front matter are never imported, with or without the word', () => {
    expect(targets(['---', `cover: ${A}`, '---', '# Mira', OK].join('\n'))).toEqual(['ok.png']);
    expect(targets(['---', 'title: x', '---', '![[front.png]]', OK].join('\n'))).toEqual(['front.png', 'ok.png']);
    expect(targets(['---', '![[fm.png]]', '---'].join('\n'))).toEqual([]);
  });

  it('a note that starts with an unclosed front matter fence imports nothing (fails closed)', () => {
    expect(targets(['---', 'title: x', OK].join('\n'))).toEqual([]);
  });
});

describe('Secret layouts never leak (round 3 review)', () => {
  const layouts: Record<string, string> = {
    pctInline: `## Se%%x%%cret\n${H}`,
    pctInlineEmpty: `## Se%%%%cret\n${H}`,
    mdLinkText: `## [Se](#)cret\n${H}`,
    wikiLinkText: `## [[Se]]cret\n${H}`,
    wikiAlias: `## [[note|Sec]]ret\n${H}`,
    zwspNamed: `## Se&ZeroWidthSpace;cret\n${H}`,
    noBreakNamed: `## Se&NoBreak;cret\n${H}`,
    cyrNamed: `## S&iecy;cret\n${H}`,
    tagGtAttr: `## Se<b title=">">cr</b>et\n${H}`,
    commentGt: `## Se<!-- a>b -->cret\n${H}`,
    lsSameLineAtx: `# Title ${H}   secret`,
    lsSameLinePara: `${H}  Secret notes`,
    vtSameLinePara: `${H}\v\vSecret notes`,
    nelSameLineAtx: `# T ${H}\u0085secret`,
    smallCaps: `## sᴇcʀᴇt\n${H}`,
  };
  for (const [name, note] of Object.entries(layouts)) {
    it(`skips the image: ${name}`, () => {
      expect(analyzeNote(note)).toEqual({ refs: [], skipped: true });
    });
  }

  it('does not over-skip ordinary words', () => {
    for (const word of ['She uses credit', 'Ferry notes']) {
      expect(analyzeNote(`${word}\n${H}`).refs.length, word).toBe(1);
    }
  });
});

describe('Secret layouts never leak (round 4 review)', () => {
  const layouts: Record<string, string> = {
    tagSpansLines: `Se<span\n>cret\n\n${H}`,
    tagAttrSpansLines: `Se<span\ntitle="x">cret</span>\n\n${H}`,
    commentSpansLines: `Se<!--\n-->cret\n\n${H}`,
    pctSpansLines: `Se%%\nx\n%%cret\n\n${H}`,
    refLinkText: `## [Se][r]cret\n${H}\n\n[r]: https://example.com`,
    refLinkTextFull: `## [Se][abc]cret\n${H}\n\n[abc]: https://example.com`,
    eacute: `## S&eacute;cret\n${H}`,
    egrave: `## S&egrave;cr&egrave;t\n${H}`,
    ccedil: `## Se&ccedil;ret\n${H}`,
    epsilon: `## S&epsilon;cret\n${H}`,
    tau: `## Secre&tau;\n${H}`,
    sfr: `## &Sfr;ecret\n${H}`,
    sopf: `## &sopf;ecret\n${H}`,
  };
  for (const [name, note] of Object.entries(layouts)) {
    it(`skips the image: ${name}`, () => {
      expect(analyzeNote(note)).toEqual({ refs: [], skipped: true });
    });
  }

  it('the whole-note fallback fails closed: words that only join across a line break skip the note', () => {
    expect(analyzeNote(`use\nCrete\n\n${H}`)).toEqual({ refs: [], skipped: true });
  });
});

describe('Secret layouts never leak (round 5 review)', () => {
  const layouts: Record<string, string> = {
    splitThenLaterHeading: `Se<span\n>cret\n\n${H}\n\n## Secret\nx`,
    pctSplitThenLaterHeading: `Se%%\nx\n%%cret\n\n${H}\n\n## Secret`,
    ltBeforeTagSameLine: `## HP < 5 Se<b>cret\n${H}`,
    ltBeforeTagSpansLines: `HP < 5. Se<span\n>cret\n\n${H}`,
    ltDashBeforeTag: `## a<-b Se<b>cret\n${H}`,
    varepsilon: `## S&varepsilon;cret\n${H}`,
    straightepsilon: `## S&straightepsilon;cret\n${H}`,
    dscy: `## &dscy;ecret\n${H}`,
  };
  for (const [name, note] of Object.entries(layouts)) {
    it(`skips the image: ${name}`, () => {
      expect(analyzeNote(note)).toEqual({ refs: [], skipped: true });
    });
  }

  it('does not over-skip a stray < or unknown entities that cannot spell the word', () => {
    expect(analyzeNote(`HP < 5 and > 3\n\n${H}`).refs.length).toBe(1);
    expect(analyzeNote(`&a;&b;&c;&d;&e;&f;\n\n${H}`).refs.length).toBe(1);
  });
});

describe('Secret layouts never leak (round 6 review)', () => {
  const layouts: Record<string, string> = {
    ltInDoubleQuoteHeading: `## Se<span title="<">cret\n${H}`,
    ltInSingleQuoteHeading: `## Se<span title='<'>cret\n${H}`,
    ltInQuoteParagraph: `Se<b title="a<b">cret\n\n${H}`,
    ltInQuoteAcrossLines: `Se<b title="a<b"\n>cret\n\n${H}`,
    processingInstruction: `## Se<?x?>cret\n${H}`,
    declaration: `## Se<!X y>cret\n${H}`,
    cdata: `## Se<![CDATA[x]]>cret\n${H}`,
    declarationWithTagLookalike: `## Se<!X a<b>cret\n${H}`,
    quotedDeclInTag: `## Se<b title="<!x">cret\n${H}`,
    processingInstructionAcrossLines: `Se<?x\n?>cret\n\n${H}`,
    twoLookalikeEntitiesAtStart: `## &dscy;&varepsilon;cret\n${H}`,
  };
  for (const [name, note] of Object.entries(layouts)) {
    it(`skips the image: ${name}`, () => {
      expect(analyzeNote(note)).toEqual({ refs: [], skipped: true });
    });
  }

  it('punctuation entities are not wildcards: ordinary prose still imports', () => {
    for (const line of ['Close &mdash; return later', 'use &rarr; retry', 'Raise &times; return', 'Pause&hellip; retreat', 'house &middot; retainer', 'the ages &ndash; Cretan', 'Glass &hellip; Crete']) {
      expect(analyzeNote(`${line}\n\n${H}`).refs.length, line).toBe(1);
    }
  });
});

describe('normalizeForSecret', () => {
  it('maps the spellings a reader sees as "secret" to the plain word', () => {
    for (const text of ['SECRET', 'S&#101;cret', 'Sec​ret', 'Sec­ret', 'Se*cr*et', 'Sеcret', 'Seсrеt', 'Ｓecret', 'S&#x65;cret', 'S&amp;#101;cret']) {
      expect(normalizeForSecret(text), text).toBe('secret');
    }
  });
  it('leaves other words alone', () => {
    expect(normalizeForSecretLike('Look')).toBe('look');
  });
});
function normalizeForSecretLike(text: string): string {
  return normalizeForSecret(text);
}

describe('isCharacterType', () => {
  it('trims and ignores case, nothing else', () => {
    expect(isCharacterType('character')).toBe(true);
    expect(isCharacterType('Character')).toBe(true);
    expect(isCharacterType('  CHARACTER ')).toBe(true);
    expect(isCharacterType('characters')).toBe(false);
    expect(isCharacterType('location')).toBe(false);
    expect(isCharacterType('')).toBe(false);
    expect(isCharacterType(null)).toBe(false);
    expect(isCharacterType(undefined)).toBe(false);
  });
});

describe('isLocalUrl', () => {
  it('accepts only local hosts and ignores userinfo tricks', () => {
    expect(isLocalUrl('http://127.0.0.1:55321')).toBe(true);
    expect(isLocalUrl('http://localhost:55321/x')).toBe(true);
    expect(isLocalUrl('http://[::1]:55321')).toBe(true);
    expect(isLocalUrl('http://127.0.0.1:1@evil.example')).toBe(false);
    expect(isLocalUrl('https://abc.supabase.co')).toBe(false);
    expect(isLocalUrl('not a url')).toBe(false);
  });
});

describe('resolveImage', () => {
  const root = mkdtempSync(join(tmpdir(), 'refimg-root-'));
  const outside = mkdtempSync(join(tmpdir(), 'refimg-out-'));
  mkdirSync(join(root, 'art'));
  writeFileSync(join(root, 'art', 'mira.png'), 'x');
  writeFileSync(join(outside, 'secret.png'), 'x');

  it('resolves a wiki name anywhere in the folder and a relative markdown path', () => {
    expect(resolveImage(root, root, { kind: 'wiki', target: 'MIRA.png' }).path).toMatch(/mira\.png$/);
    expect(resolveImage(root, root, { kind: 'markdown', target: 'art/mira.png' }).path).toMatch(/mira\.png$/);
  });

  it('refuses paths that escape the folder, absolute paths and missing files', () => {
    expect(resolveImage(root, root, { kind: 'markdown', target: '../' + outside.split(/[\\/]/).pop() + '/secret.png' }).error).toBe('path escapes the folder');
    expect(resolveImage(root, join(root, 'art'), { kind: 'markdown', target: '../../x.png' }).error).toBe('path escapes the folder');
    expect(resolveImage(root, root, { kind: 'markdown', target: join(outside, 'secret.png') }).error).toBe('absolute paths are not allowed');
    expect(resolveImage(root, root, { kind: 'wiki', target: '../secret.png' }).error).toBeDefined();
    expect(resolveImage(root, root, { kind: 'wiki', target: 'nope.png' }).error).toBe('not found in the folder');
  });

  it('resolves a wiki embed with a slash from the root as well as the note folder, never outside the root', () => {
    mkdirSync(join(root, 'notes'), { recursive: true });
    expect(resolveImage(root, join(root, 'notes'), { kind: 'wiki', target: 'art/mira.png' }).path).toMatch(/mira\.png$/);
    expect(resolveImage(root, join(root, 'notes'), { kind: 'wiki', target: 'art/none.png' }).error).toBe('not found in the folder');
    expect(resolveImage(root, join(root, 'notes'), { kind: 'wiki', target: '../../../x/secret.png' }).error).toBe('path escapes the folder');
  });

  it('refuses a symlink that points outside the folder', (ctx) => {
    try { symlinkSync(join(outside, 'secret.png'), join(root, 'link.png')); } catch { ctx.skip(); return; } // symlinks may need rights on Windows
    expect(resolveImage(root, root, { kind: 'markdown', target: 'link.png' }).error).toBe('path escapes the folder');
  });
});

describe('matchCharacter and parseArgs', () => {
  const rows = [
    { id: 'b', name: 'Mira Vale', aliases: [], created_at: '2026-02-01T00:00:00+00:00' },
    { id: 'a', name: 'mira vale', aliases: ['The Ferrywoman'], created_at: '2026-01-01T00:00:00+00:00' },
    { id: 'c', name: 'Tobin', aliases: null, created_at: '2026-01-01T00:00:00+00:00' },
  ];
  it('matches by name or alias, case-insensitively, oldest first on a tie', () => {
    expect(matchCharacter('Mira Vale', rows)?.id).toBe('a');
    expect(matchCharacter('the ferrywoman', rows)?.id).toBe('a');
    expect(matchCharacter('Nobody', rows)).toBeNull();
    expect(matchCharacter('X', rows)).toBeNull();
  });
  it('is a dry run unless --apply, and validates the story id', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    expect(parseArgs([id, 'folder'])).toMatchObject({ apply: false, allowRemote: false });
    expect(parseArgs([id, 'folder', '--apply'])).toMatchObject({ apply: true });
    expect(parseArgs(['nope', 'folder'])).toHaveProperty('error');
    expect(parseArgs([id, 'folder', '--force'])).toHaveProperty('error');
  });
});

describe('resolveImage with a separate images folder (--images)', () => {
  const base = mkdtempSync(join(tmpdir(), 'refimg-split-'));
  const notes = join(base, 'notes');
  const images = join(base, 'images', 'files');
  const outside = join(base, 'elsewhere');
  mkdirSync(notes, { recursive: true });
  mkdirSync(images, { recursive: true });
  mkdirSync(outside, { recursive: true });
  writeFileSync(join(images, 'mira.png'), 'x');
  writeFileSync(join(outside, 'out.png'), 'x');
  const wiki = (target: string) => resolveImage(notes, notes, { kind: 'wiki', target }, undefined, images);
  const md = (target: string) => resolveImage(notes, notes, { kind: 'markdown', target }, undefined, images);

  it('resolves a wikilink by file name and a markdown link by relative path', () => {
    expect(wiki('MIRA.png').path).toMatch(/mira\.png$/);
    expect(md('../images/files/mira.png').path).toMatch(/mira\.png$/);
  });
  it('falls back to the images folder for a path that is not relative to the note, then to the file name', () => {
    expect(md('mira.png').path).toMatch(/mira\.png$/);
    expect(md('Images/mira.png').path).toMatch(/mira\.png$/);
  });
  it('reports a missing image', () => {
    expect(wiki('nope.png').error).toBe('not found in the folder');
    expect(md('nope.png').error).toBe('not found in the folder');
  });
  it('refuses .. traversal out of the images folder', () => {
    expect(md('../../elsewhere/out.png').error).toBe('path escapes the folder');
    expect(md('../elsewhere/out.png').error).toBe('path escapes the folder');
    expect(wiki('../elsewhere/out.png').error).toBeDefined();
    expect(wiki('out.png').error).toBe('not found in the folder');
  });
  it('refuses absolute paths', () => {
    expect(md(join(outside, 'out.png')).error).toBe('absolute paths are not allowed');
    expect(wiki(join(outside, 'out.png')).error).toBe('absolute paths are not allowed');
  });
  it('refuses a symlink that points outside the images folder', (ctx) => {
    try { symlinkSync(join(outside, 'out.png'), join(images, 'link.png')); } catch { ctx.skip(); return; } // symlinks may need rights on Windows
    // Links are not indexed, so a wikilink never finds one; a path reaches the real-path gate and is refused there.
    expect(wiki('link.png').error).toBe('not found in the folder');
    expect(md('link.png').error).toBe('path escapes the folder');
  });
  it('refuses a directory junction that points outside the images folder, and never returns a path through it', (ctx) => {
    try { symlinkSync(outside, join(images, 'jx'), 'junction'); } catch (e) { ctx.skip(`junction refused: ${String(e)}`); return; }
    for (const r of [md('jx/out.png'), wiki('jx/out.png'), md('../images/files/jx/out.png'), wiki('out.png'), md('Images/jx/out.png')]) {
      expect(r.path).toBeUndefined();
      expect(r.error).toBeDefined();
    }
    expect(md('jx/out.png').error).toBe('path escapes the folder');
  });
  it('still skips images after a Secret mention in the note, whichever folder they live in', () => {
    const { refs, skipped } = analyzeNote('# Mira\n\n![[mira.png]]\n\n## Secret\n\n![[hidden.png]]\n');
    expect(refs.map((r: { target: string }) => r.target)).toEqual(['mira.png']);
    expect(skipped).toBe(false);
    expect(analyzeNote('## Secret\n\n![[mira.png]]\n')).toMatchObject({ refs: [], skipped: true });
  });
});

describe('duplicate file names never pick the wrong image', () => {
  const base = mkdtempSync(join(tmpdir(), 'refimg-dup-'));
  const notes = join(base, 'notes');
  const images = join(base, 'images');
  mkdirSync(notes, { recursive: true });
  for (const who of ['Mira', 'Tobin']) { mkdirSync(join(images, who), { recursive: true }); writeFileSync(join(images, who, 'portrait.png'), who); }
  mkdirSync(join(images, 'Tobin', 'old'), { recursive: true });
  writeFileSync(join(images, 'Tobin', 'old', 'portrait.png'), 'old');
  writeFileSync(join(images, 'solo.png'), 'x');
  const wiki = (target: string) => resolveImage(notes, notes, { kind: 'wiki', target }, undefined, images);
  const md = (target: string) => resolveImage(notes, notes, { kind: 'markdown', target }, undefined, images);

  it('matches the longest whole-segment path suffix, case-insensitively', () => {
    expect(wiki('Images/files/Tobin/portrait.png').rel).toBe('Tobin/portrait.png');
    expect(md('Pics/tobin/PORTRAIT.png').rel).toBe('Tobin/portrait.png');
    expect(md('Tobin/old/portrait.png').rel).toBe('Tobin/old/portrait.png');
    expect(wiki('mira/portrait.png').rel?.toLowerCase()).toBe('mira/portrait.png'); // the path keeps the case the reference used on a case-insensitive disk
    expect(md('Pics/solo.png').rel).toBe('solo.png');
  });
  it('matches whole segments only', () => {
    expect(md('xTobin/portrait.png').error).toMatch(/ambiguous/);
    expect(md('Pics/xTobin/nope.png').error).toBe('not found in the folder');
  });
  it('skips as ambiguous when a bare name or the longest suffix matches several files, with the count', () => {
    expect(wiki('portrait.png').error).toBe('ambiguous: 3 files match in the folder');
    expect(md('portrait.png').error).toBe('ambiguous: 3 files match in the folder');
    expect(wiki('Tobin/nope/portrait.png').error).toBe('ambiguous: 3 files match in the folder');
    expect(md('Tobin/portrait.png').path).toBeDefined();
  });
  it('also skips a bare wikilink that matches several files without --images', () => {
    expect(resolveImage(images, images, { kind: 'wiki', target: 'portrait.png' }).error).toMatch(/^ambiguous: 3 files/);
    expect(resolveImage(images, images, { kind: 'wiki', target: 'solo.png' }).rel).toBe('solo.png');
  });
});

describe('parseArgs --images', () => {
  const id = '11111111-1111-4111-8111-111111111111';
  it('rejects --images=x with a specific message', () => {
    expect(parseArgs([id, 'notes', '--images=pics'])).toEqual({ error: '--images takes its value as the next argument (use --images <folder>)' });
  });
  it('reads the value, also with --apply and in any position', () => {
    expect(parseArgs([id, 'notes', '--images', 'pics'])).toMatchObject({ images: 'pics', apply: false });
    expect(parseArgs([id, 'notes', '--images', 'pics', '--apply'])).toMatchObject({ images: 'pics', apply: true });
    expect(parseArgs(['--images', 'pics', id, 'notes', '--apply'])).toMatchObject({ folder: 'notes', images: 'pics', apply: true });
    expect(parseArgs([id, 'notes'])).toMatchObject({ images: undefined });
  });
  it('rejects a missing value and a second --images', () => {
    expect(parseArgs([id, 'notes', '--images'])).toHaveProperty('error');
    expect(parseArgs([id, 'notes', '--images', '--apply'])).toHaveProperty('error');
    expect(parseArgs([id, 'notes', '--images', 'a', '--images', 'b'])).toHaveProperty('error');
  });
});

describe('follow-ups: matched by name, decoded Secret targets, control characters in logs', () => {
  const base = mkdtempSync(join(tmpdir(), 'refimg-fu-'));
  const notes = join(base, 'notes');
  const images = join(base, 'images');
  mkdirSync(notes, { recursive: true });
  mkdirSync(join(images, 'Lena'), { recursive: true });
  writeFileSync(join(images, 'Lena', 'face.png'), 'x');
  const md = (target: string) => {
    const ref = { kind: 'markdown' as const, target };
    return describeRef(ref, resolveImage(notes, notes, ref, undefined, images));
  };

  it('prints (matched by name) only when the folder part of the path did not match', () => {
    expect(md('Elsewhere/face.png')).toBe('Elsewhere/face.png -> Lena/face.png (matched by name)');
    expect(md('Lena/face.png')).toBe('Lena/face.png');
    expect(md('Pics/Lena/face.png')).toBe('Lena/face.png');
    expect(md('Images/files/Lena/face.png')).toBe('Lena/face.png');
    expect(md('Elsewhere/Deeper/face.png')).toBe('Elsewhere/Deeper/face.png -> Lena/face.png (matched by name)');
    expect(md('face.png')).toBe('Lena/face.png');
  });
  it('drops a markdown image whose decoded target says secret', () => {
    expect(targets('![x](Folder/%73%65%63%72%65%74.png)')).toEqual([]);
    expect(targets('![x](Folder/%53ecret%20plan/pic.png)')).toEqual([]);
    expect(targets('![x](Folder/secret.png)')).toEqual([]);
    expect(targets('![x](Folder/plain.png)')).toEqual(['Folder/plain.png']);
  });
  it('a decoded Secret target cuts like a raw line: later references are dropped too, earlier ones kept', () => {
    const note = ['# Mira', '![[before.png]]', '', '![x](Folder/%73%65%63%72%65%74.png)', '', '![[after.png]]'].join('\n');
    expect(targets(note)).toEqual(['before.png']);
    expect(analyzeNote(note).skipped).toBe(false);
    const late = ['![[before.png]]', '', '![x](Folder/%53ecret%20plan/pic.png)', '![[after.png]]'].join('\n');
    expect(targets(late)).toEqual(['before.png']);
    expect(analyzeNote(['![x](Folder/%73ecret.png)', '![[after.png]]'].join('\n'))).toEqual({ refs: [], skipped: true });
  });
  it('shows control characters as escapes so a log entry stays on one line', () => {
    const ref = extractImageRefs('![x](Folder/a%0Ab%0Bc.png)')[0]!;
    expect(ref.target).toContain('\n');
    const line = `  Lena: ${describeRef(ref, { error: 'ambiguous: 2 files match in the folder' })} skipped`;
    const bs = String.fromCharCode(92);
    expect(line).toBe(`  Lena: Folder/a${bs}x0ab${bs}x0bc.png skipped`);
    expect(line.includes('\n')).toBe(false);
    expect(escapeControl('a\u007fb\u0000')).toBe(`a${bs}x7fb${bs}x00`);
  });

  it('hex-only escapes: \\r, \\t and \\n never appear in a label (sec%0Det.png and secre%09.png do not spell secret)', () => {
    const bs = String.fromCharCode(92);
    // U+000D (CR) must escape as \x0d, not \r — otherwise sec\ret.png would spell "secret" in the log
    const refCR = { kind: 'markdown' as const, target: 'sec\x0det.png' };
    const labelCR = describeRef(refCR, { error: 'not found in the folder' });
    expect(labelCR).toBe(`sec${bs}x0det.png`);
    expect(mentionsSecret(labelCR)).toBe(false);
    // U+0009 (HT) must escape as \x09, not \t — otherwise secre\t.png would spell "secret"
    const refHT = { kind: 'markdown' as const, target: 'secre\x09.png' };
    const labelHT = describeRef(refHT, { error: 'not found in the folder' });
    expect(labelHT).toBe(`secre${bs}x09.png`);
    expect(mentionsSecret(labelHT)).toBe(false);
    // U+000A (LF) must also escape as \x0a, not \n
    expect(escapeControl('a\nb')).toBe(`a${bs}x0ab`);
  });
});

describe('round 3: encoded Secret on any line, and log escapes', () => {
  const para = (line: string) => targets(['![[before.png]]', '', line, '![[after.png]]'].join('\n'));
  it('cuts on a Secret hidden in a fragment, a query, a remote or non-image target', () => {
    for (const line of [
      '![x](pic.png%23%73ecret)',
      '![x](pic.png#%73ecret)',
      '![x](pic.png%3F%73ecret)',
      '![x](https://example.com/%73ecret.png)',
      '![x](Folder/%73ecret%20notes.md)',
      '![[pic.png#%73ecret]]',
    ]) expect(para(line)).toEqual(['before.png']);
  });
  it('cuts when a target fails to decode elsewhere, and on double encoding', () => {
    expect(para('![x](Folder/%.png) %73ecret')).toEqual(['before.png']);
    expect(para('![x](Folder/%ZZ.png) %73ecret')).toEqual(['before.png']);
    expect(para('![x](Folder/%E0%A4%A.png) %73ecret')).toEqual(['before.png']);
    expect(para('![x](Folder/%2573ecret.png)')).toEqual(['before.png']);
    expect(para('![x](Folder/%252573ecret.png)')).toEqual(['before.png']);
    expect(para('![x](Folder/%.png)')).toEqual(['before.png', 'Folder/%.png', 'after.png']);
  });
  it('a decoded match moves up through its paragraph, and on a heading line it cuts at the heading', () => {
    expect(targets(['![[before.png]]', '', '![[up.png]]', '![x](%73ecret.png)'].join('\n'))).toEqual(['before.png']);
    expect(targets(['![[before.png]]', '# %73ecret', '![[after.png]]'].join('\n'))).toEqual(['before.png']);
    expect(targets(['![[before.png]]', '', '## a%20%73ecret', '![[after.png]]'].join('\n'))).toEqual(['before.png']);
  });
  it('in front matter a decoded match leaves nothing', () => {
    expect(analyzeNote(['---', 'k: %73ecret', '---', '![[a.png]]'].join('\n'))).toEqual({ refs: [], skipped: true });
  });
  it('escapes C1 controls, line separators and bidi controls in a rel label, leaving the stored path alone', () => {
    const bs = String.fromCharCode(92);
    const rel = 'Lena/a\u0085b\u2028c\u2029d\u009be\u202ef\u2066g\u200eh\u200fi.png';
    const label = describeRef({ kind: 'markdown', target: 'x.png' }, { rel });
    expect(label).toBe(`Lena/a${bs}u0085b${bs}u2028c${bs}u2029d${bs}u009be${bs}u202ef${bs}u2066g${bs}u200eh${bs}u200fi.png`);
    expect(rel).toContain('\u2028');
  });
  it('a 5,000-line note is cut quickly', () => {
    const lines = Array.from({ length: 5000 }, (_, i) => `line ${i} ![[img${i}.png]] ![x](a%20b${i}.png)`);
    const start = Date.now();
    analyzeNote(lines.join('\n'));
    expect(Date.now() - start).toBeLessThan(2000);
  });
});
