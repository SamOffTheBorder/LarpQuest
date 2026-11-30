// Import character reference images from a folder of character notes.
//   node scripts/import-reference-images.mjs <story-id> <character-notes-folder> [--images <images-folder>] [--apply] [--allow-remote]
// Dry run by default: prints what it would do and writes nothing. --apply uploads and inserts rows.
// Environment (set by the caller, never read from files here): NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
// For each .md note: find embedded images (![[file.png]] and ![](path)), resolve them inside the folder only, match the
// note to the story's character by name or alias, upload to entity-reference-images at <story>/<entity>/<uuid>.<ext>,
// insert the row, and mark the first image of the note primary (when the character has no primary yet). Images already
// imported (same SHA-256) are skipped. If a note mentions "secret" anywhere (any spelling a reader would see as that word), only images that appear
// before the first such line are imported; images in front matter are never imported. Only file names and character names are
// printed, never note text. No new dependencies.
// --images <folder>: images live in another folder (for example a sibling "Images/files"). Notes are still read from the
// notes folder; image references resolve inside the images folder only (see resolveImage).
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const BUCKET = 'entity-reference-images';
export const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

const SECRET = /secret/;
// Look-alike letters (lower case, after case-folding) that can spell "secret" or hide inside it.
const LOOKALIKES = {
  'а': 'a', 'е': 'e', 'ѕ': 's', 'с': 'c', 'г': 'r', 'т': 't', 'і': 'i', 'о': 'o', 'р': 'p', 'ԁ': 'd',
  'ᴇ': 'e', 'ʀ': 'r', 'ᴄ': 'c', 'ꜱ': 's', 'ᴛ': 't',
  'ε': 'e', 'ϲ': 'c', 'ς': 's', 'τ': 't', 'ο': 'o', 'ρ': 'p', 'ι': 'i', 'α': 'a', 'ѵ': 'v',
};
const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', shy: '', zwnj: '', zwj: '', lrm: '', rlm: '', mdash: '—', ndash: '–', hellip: '…', rarr: '→', larr: '←', harr: '-', uarr: '↑', darr: '↓', times: '×', divide: '/', middot: '.', bull: '.', deg: '°', copy: '©', reg: '®', trade: '™', laquo: '"', raquo: '"', lsquo: "'", rsquo: "'", ldquo: '"', rdquo: '"', minus: '-', sect: '§', para: '¶', plusmn: '±', emsp: ' ', ensp: ' ', thinsp: ' ',
  iecy: 'е', scy: 'с', dscy: 'ѕ', tcy: 'т', gcy: 'г', acy: 'а', ocy: 'о',
  ast: '*', lowbar: '_', grave: '`', num: '#', excl: '!', colon: ':', lsqb: '[', rsqb: ']',
};
// Only the breaks CommonMark and Obsidian use; other separators stay inside one rendered line.
const LINE_BREAK = /\r\n|\r|\n/;

const decodeEntities = (text) => {
  let current = text;
  for (let pass = 0; pass < 3; pass += 1) {
    const next = current.replace(/&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|([A-Za-z][A-Za-z0-9]*));?/g, (whole, dec, hex, name) => {
      if (name !== undefined) return Object.hasOwn(NAMED_ENTITIES, name.toLowerCase()) ? NAMED_ENTITIES[name.toLowerCase()] : whole;
      const code = dec !== undefined ? Number(dec) : parseInt(hex, 16);
      return Number.isInteger(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    });
    if (next === current) break;
    current = next;
  }
  return current;
};

/**
 * Text as a reader would see the letters: NFKC, HTML entities decoded, invisible and format characters, accents and
 * Markdown emphasis markers (* _ ~ = and backticks) removed, case-folded, common Cyrillic/Greek look-alikes mapped to Latin.
 * Newlines produced by entities become spaces, so one source line stays one line.
 */
export function normalizeForSecret(text) {
  let out = decodeEntities(text.normalize('NFKC'));
  out = out.replace(/[\r\n\u2028\u2029]/g, ' ').normalize('NFKC');
  out = out.normalize('NFD').replace(/[\p{M}\p{Cf}\u00AD\u200B-\u200F\u2060-\u2064\uFEFF]/gu, '').normalize('NFKC');
  out = out.replace(/[*_~=`]/g, '').toLowerCase();
  return [...out].map((ch) => LOOKALIKES[ch] ?? ch).join('');
}

const ACCENT_ENTITY = /^([a-z])(?:acute|grave|circ|uml|tilde|cedil|ring|caron|macr|breve|ogon|dot|strok)$/i;
const MATH_ENTITY = /^([a-z])(?:fr|opf|scr)$/i;
const GREEK_ENTITIES = { epsilon: 'e', epsiv: 'e', epsi: 'e', tau: 't', rho: 'p', omicron: 'o', alpha: 'a', iota: 'i', sigma: 's', sigmaf: 's', sigmav: 's', varepsilon: 'e', straightepsilon: 'e' };
/** Entities that render as a letter map to that letter; known punctuation entities stay; an unknown one becomes a wildcard (fails closed). */
const skeletonEntities = (text) => text.replace(/&([A-Za-z][A-Za-z0-9]*);?/g, (whole, name) => {
  if (Object.hasOwn(NAMED_ENTITIES, name.toLowerCase())) return whole;
  const m = ACCENT_ENTITY.exec(name) ?? MATH_ENTITY.exec(name);
  if (m) return m[1];
  const lower = name.toLowerCase();
  return Object.hasOwn(GREEK_ENTITIES, lower) ? GREEK_ENTITIES[lower] : 'qzq';
});
const stripMarkup = (text, multiline) => {
  const any = multiline ? '[\\s\\S]*?' :'.*?';
  return text
    .replace(new RegExp(`%%${any}(%%|$)`, 'g'), '')
    .replace(new RegExp(`<!--${any}(-->|$)`, 'g'), '')
    .replace(/<\/?[A-Za-z][A-Za-z0-9-]*(?:[^<>"']|"[^"]*"|'[^']*')*>|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<![A-Za-z][^>]*>/g, '')
    .replace(/\]\[[^\]]*\]/g, '')
    .replace(/\]\([^)]*\)/g, '')
    .replace(/\[\[[^\]|]*\|/g, '');
};
const lettersOnly = (text) => normalizeForSecret(text).replace(/[^\p{L}]/gu, '').replace(/qzq/g, ' ');
// A space is a wildcard for an unknown entity (names not listed above); two wildcards at the start of the match are rejected,
// so a run of unknown entities alone is not "secret". Wildcards in the middle or at the end still match (fails closed).
const SKEL = /(?=[s ][e ][c ][r ][e ][t ])(?! {2})/;
const skeletonHit = (k) => SECRET.test(k.replace(/ /g, '')) || SKEL.test(k);

/** True when the line, as a reader would see it (also with any inline HTML tags removed), contains "secret". */
export function mentionsSecret(line) {
  const normal = normalizeForSecret(line);
  if (SECRET.test(normal) || SECRET.test(normal.replace(/<\/?[a-z][^<>]*>/g, ''))) return true;
  // Letters-only skeleton: markup that renders as nothing (or only link text) cannot split the word.
  return skeletonHit(lettersOnly(stripMarkup(skeletonEntities(line), false)));
}

/** Whole-body check for markup that spans line breaks (tags, comments, %% blocks). Fails closed. */
export function bodyMentionsSecret(lines) {
  const body = lines.slice(frontMatterEndLine(lines)).join('\n');
  return skeletonHit(lettersOnly(stripMarkup(skeletonEntities(body), true)));
}

/** Index of the first line after front matter (0 when there is none). Unclosed front matter runs to the end. */
export function frontMatterEndLine(lines) {
  if (lines.length === 0 || lines[0].replace(/^\uFEFF/, '').trimEnd() !== '---') return 0;
  for (let i = 1; i < lines.length; i += 1) {
    const t = lines[i].trimEnd();
    if (t === '---' || t === '...') return i + 1;
  }
  return lines.length;
}

/** { present, closed, end }: whether the note opens with a front matter fence, whether it is closed, and the first body line index. */
export function frontMatterInfo(lines) {
  const present = lines.length > 0 && lines[0].replace(/^﻿/, '').trimEnd() === '---';
  if (!present) return { present: false, closed: true, end: 0 };
  for (let i = 1; i < lines.length; i += 1) {
    const t = lines[i].trimEnd();
    if (t === '---' || t === '...') return { present: true, closed: true, end: i + 1 };
  }
  return { present: true, closed: false, end: lines.length };
}

function parseImageRefs(text) {
  const found = [];
  const pattern = /!\[\[([^\]\n]+?)\]\]|!\[[^\]\n]*\]\(\s*(<[^>\n]+>|[^)\s\n]+)(?:\s+"[^"\n]*")?\s*\)/g;
  for (const match of text.matchAll(pattern)) {
    if (match[1] !== undefined) {
      const target = match[1].split('|')[0].split('#')[0].trim();
      if (target) found.push({ kind: 'wiki', target });
    } else {
      let target = match[2].replace(/^<|>$/g, '');
      if (/^[a-z][a-z0-9+.-]*:/i.test(target) && !/^[A-Za-z]:[\/]/.test(target)) continue;
      try { target = decodeURIComponent(target); } catch { /* keep raw */ }
      target = target.split('#')[0];
      if (target) found.push({ kind: 'markdown', target });
    }
  }
  return found.filter((ref) => IMAGE_EXTENSIONS.includes(extname(ref.target).toLowerCase()));
}

// Lenient percent-decoding of a whole line, up to 3 passes. A run of %XX bytes that fails to decode is kept as it is,
// except that its ASCII bytes are still decoded one by one; a stray % is left alone and decoding goes on with the rest.
const decodeRun = (run) => {
  try { return decodeURIComponent(run); } catch {
    return run.replace(/%([0-7][0-9a-fA-F])/g, (_w, h) => String.fromCharCode(parseInt(h, 16)));
  }
};
const lenientDecode = (text) => {
  let current = text;
  for (let pass = 0; pass < 3 && current.includes('%'); pass += 1) {
    const next = current.replace(/(?:%[0-9a-fA-F]{2})+/g, decodeRun);
    if (next === current) break;
    current = next;
  }
  return current;
};

const ATX_LINE = /^[\s>]*#{1,6}(?:\s|$)/;

/**
 * Index of the line where imports stop, or -1 when the note never says "secret". Unless the first such line is itself an
 * ATX heading, the cut moves up to the start of its paragraph (a run of non-blank lines, not crossing an ATX heading), so
 * an image that is part of a multi-line setext heading is cut too.
 */
export function cutLine(lines) {
  // Each whole line is tested raw and after lenient percent-decoding (before any split on # or ?, and for any target kind),
  // so %73ecret, %23 and %2573ecret cut exactly like a raw match; the cut is the earlier of the two matches.
  const cut0 = lines.findIndex((line) => {
    if (mentionsSecret(line)) return true;
    const decoded = lenientDecode(line);
    return decoded !== line && mentionsSecret(decoded);
  });
  let cut = cut0;
  // No single line matches: markup spanning lines may still split the word. Then nothing in the body is public.
  if (cut === -1) return bodyMentionsSecret(lines) ? frontMatterEndLine(lines) : -1;
  // A split word above the first matching line (markup spanning lines) also hides the image above it.
  if (bodyMentionsSecret(lines.slice(0, cut))) return frontMatterEndLine(lines);
  if (ATX_LINE.test(lines[cut])) return cut;
  while (cut > 0 && lines[cut - 1].trim() !== '' && !ATX_LINE.test(lines[cut - 1])) cut -= 1;
  return cut;
}

/**
 * { refs, skipped }. The cut rule: if the normalised note text contains "secret" anywhere, only images whose reference
 * starts on a line before the first such line (or before the start of that line's paragraph) are returned. Images in front matter are never returned. `skipped` is true
 * when the cut left no images although the note had some.
 */
export function analyzeNote(markdown) {
  const lines = markdown.split(LINE_BREAK);
  const perLine = lines.map((line) => parseImageRefs(line));
  const hasImages = perLine.some((refs) => refs.length > 0);
  const frontMatterEnd = frontMatterEndLine(lines);
  const cut = cutLine(lines);
  const limit = cut === -1 ? lines.length : cut;
  const refs = [];
  for (let i = Math.max(frontMatterEnd, 0); i < limit; i += 1) refs.push(...perLine[i]);
  return { refs, skipped: cut !== -1 && hasImages && refs.length === 0 };
}

/** Embedded image targets in reading order: { kind: 'wiki' | 'markdown', target }. Remote and data URLs are dropped. */
export function extractImageRefs(markdown) {
  return analyzeNote(markdown).refs;
}

/** True when `url` has a local host (localhost, 127.0.0.1, ::1); userinfo tricks do not count. */
export function isLocalUrl(url) {
  try {
    const host = new URL(url).hostname;
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1';
  } catch { return false; }
}

/** True when `candidate` is strictly inside `root`. */
export function isInside(root, candidate) {
  const rel = relative(root, candidate);
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
}

function listFiles(root) {
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) files.push(full);
    }
  };
  walk(root);
  return files;
}

const relPath = (root, file) => relative(root, file).split('\\').join('/');

/**
 * Look up an indexed file by whole trailing path segments, compared case-insensitively. The longest suffix that matches any
 * file wins; if it matches more than one file the result is { error } (ambiguous), never a guess. { file } on a unique hit.
 */
function findBySuffix(rootReal, fileIndex, target) {
  const wanted = target.split(/[\\/]/).filter((p) => p !== '' && p !== '.').map((p) => p.toLowerCase());
  const entries = (fileIndex ?? listFiles(rootReal))
    .filter((file) => isInside(rootReal, file))
    .map((file) => ({ file, parts: relative(rootReal, file).split(/[\\/]/).map((p) => p.toLowerCase()) }));
  for (let k = wanted.length; k >= 1; k -= 1) {
    const suffix = wanted.slice(wanted.length - k);
    const hits = entries.filter((e) => e.parts.length >= k && suffix.every((p, i) => e.parts[e.parts.length - k + i] === p));
    if (hits.length === 1) return { file: hits[0].file, matched: k, wanted: wanted.length };
    if (hits.length > 1) return { error: 'ambiguous: ' + hits.length + ' files match in the folder' };
  }
  return { error: 'not found in the folder' };
}

/**
 * Resolve one reference to a real file inside `root`, or { error }. Never reads outside the folder.
 * With `imagesRoot` the image must be inside that folder instead of `root`: a wikilink without a slash is found by file
 * name through `fileIndex` (an index of the images folder); any other reference is tried relative to the note folder, then
 * (when it has no ".." part) relative to the images folder, then by its file name inside the images folder.
 */
export function resolveImage(root, noteDir, ref, fileIndex, imagesRoot) {
  if (imagesRoot !== undefined) return resolveInImages(imagesRoot, noteDir, ref, fileIndex);
  const rootReal = realpathSync(root);
  let candidate;
  if (ref.kind === 'wiki' && !/[\\/]/.test(ref.target)) {
    const found = findBySuffix(rootReal, fileIndex, ref.target);
    if (found.error) return { error: found.error };
    candidate = found.file;
  } else {
    if (isAbsolute(ref.target) || /^[A-Za-z]:/.test(ref.target)) return { error: 'absolute paths are not allowed' };
    candidate = resolve(noteDir, ref.target);
    if (!isInside(rootReal, candidate)) return { error: 'path escapes the folder' };
    // A wiki embed with a slash is also tried from the root folder (Obsidian resolves from the vault root).
    if (ref.kind === 'wiki' && !existsSync(candidate)) {
      const fromRoot = resolve(rootReal, ref.target);
      if (!isInside(rootReal, fromRoot)) return { error: 'path escapes the folder' };
      candidate = fromRoot;
    }
  }
  if (!existsSync(candidate) || !statSync(candidate).isFile()) return { error: 'not found in the folder' };
  // Symlinks are resolved, so a link pointing outside the folder is refused too.
  const real = realpathSync(candidate);
  if (!isInside(rootReal, real)) return { error: 'path escapes the folder' };
  return { path: real, rel: relPath(rootReal, real) };
}

function resolveInImages(imagesRoot, noteDir, ref, fileIndex) {
  const rootReal = realpathSync(imagesRoot);
  const isFile = (f) => existsSync(f) && statSync(f).isFile();
  let candidate;
  let byName = false; // true when only the bare file name matched a reference that had more than one path segment
  if (ref.kind === 'wiki' && !/[\\/]/.test(ref.target)) {
    const found = findBySuffix(rootReal, fileIndex, ref.target);
    if (found.error) return { error: found.error };
    candidate = found.file;
  } else {
    if (isAbsolute(ref.target) || /^[A-Za-z]:/.test(ref.target)) return { error: 'absolute paths are not allowed' };
    const fromNote = resolve(noteDir, ref.target);
    if (isInside(rootReal, fromNote) && isFile(fromNote)) candidate = fromNote;
    else if (ref.target.split(/[\\/]/).includes('..')) return { error: 'path escapes the folder' };
    else {
      const fromRoot = resolve(rootReal, ref.target);
      if (!isInside(rootReal, fromRoot)) return { error: 'path escapes the folder' };
      if (isFile(fromRoot)) candidate = fromRoot;
      else {
        // Longest whole-segment path suffix first (Tobin/portrait.png before portrait.png); several matches are skipped.
        const found = findBySuffix(rootReal, fileIndex, ref.target);
        if (found.error) return { error: found.error };
        candidate = found.file;
        byName = found.matched === 1 && found.wanted > 1;
      }
    }
  }
  if (!candidate || !isFile(candidate)) return { error: 'not found in the folder' };
  const real = realpathSync(candidate);
  if (!isInside(rootReal, real)) return { error: 'path escapes the folder' };
  return byName ? { path: real, rel: relPath(rootReal, real), byName: true } : { path: real, rel: relPath(rootReal, real) };
}

/** Log text only: control characters (C0, DEL, C1, line and paragraph separators, bidi controls) become visible escapes.
 * Every character is written as \xNN (or \uNNNN for code points >= 0x80); named escapes like \r, \t or \n are never used,
 * because a named escape can add a letter that spells "secret" in a log label (sec%0Det.png -> sec\ret.png). */
export function escapeControl(text) {
  const bs = String.fromCharCode(92);
  return String(text).replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, (c) => {
    const code = c.charCodeAt(0);
    if (code >= 0x80) return bs + 'u' + code.toString(16).padStart(4, '0');
    return bs + 'x' + code.toString(16).padStart(2, '0');
  });
}

/** The label a log line uses for one reference; shows the reference too when it was matched by file name only. */
export function describeRef(ref, resolved) {
  const rel = resolved.rel === undefined ? undefined : escapeControl(resolved.rel);
  if (rel !== undefined && resolved.byName) return `${escapeControl(ref.target)} -> ${rel} (matched by name)`;
  return rel ?? escapeControl(resolved.error?.startsWith('ambiguous') ? ref.target : basename(ref.target));
}

const normalize = (value) => String(value).trim().toLowerCase().replace(/\s+/g, ' ');

/** The story's character whose name or alias equals the note name; same-name ties go to the oldest. */
export function matchCharacter(noteName, characters) {
  const wanted = normalize(noteName);
  if (wanted.length < 2) return null;
  const hits = characters.filter((c) => [c.name, ...(c.aliases ?? [])].some((n) => normalize(n) === wanted));
  hits.sort((a, b) => (Date.parse(a.created_at) - Date.parse(b.created_at)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return hits[0] ?? null;
}

export function sniffImage(bytes) {
  const b = bytes;
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return { contentType: 'image/png', extension: 'png' };
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { contentType: 'image/jpeg', extension: 'jpg' };
  const ascii = (from, to) => String.fromCharCode(...b.slice(from, to));
  if (b.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return { contentType: 'image/webp', extension: 'webp' };
  return null;
}

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function parseArgs(argv) {
  const usage = { error: 'usage: node scripts/import-reference-images.mjs <story-id> <character-notes-folder> [--images <images-folder>] [--apply] [--allow-remote]' };
  const flags = new Set();
  const positional = [];
  let images;
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--images') {
      const value = argv[i + 1];
      if (images !== undefined || value === undefined || value === '' || value.startsWith('--')) return usage;
      images = value;
      i += 1;
    } else if (a.startsWith('--images=')) return { error: '--images takes its value as the next argument (use --images <folder>)' };
    else if (a.startsWith('--')) flags.add(a);
    else positional.push(a);
  }
  const unknown = [...flags].filter((f) => f !== '--apply' && f !== '--allow-remote');
  if (positional.length !== 2 || unknown.length > 0) return usage;
  const [storyId, folder] = positional;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(storyId)) return { error: 'story id must be a UUID' };
  return { storyId, folder, images, apply: flags.has('--apply'), allowRemote: flags.has('--allow-remote') };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.error) { console.error(args.error); process.exit(2); }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) { console.error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment.'); process.exit(2); }
  if (!args.allowRemote && !isLocalUrl(url)) { console.error('Refusing a non-local Supabase URL without --allow-remote.'); process.exit(2); }
  const root = resolve(args.folder);
  if (!existsSync(root) || !statSync(root).isDirectory()) { console.error('Folder not found.'); process.exit(2); }
  const rootReal = realpathSync(root);
  let imagesReal;
  if (args.images !== undefined) {
    const imagesRoot = resolve(args.images);
    if (!existsSync(imagesRoot) || !statSync(imagesRoot).isDirectory()) { console.error('Images folder not found or not a folder.'); process.exit(2); }
    imagesReal = realpathSync(imagesRoot);
  }

  const { createClient } = createRequire(import.meta.url)('@supabase/supabase-js');
  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const characters = await supabase.from('entities').select('id, name, aliases, created_at, type').eq('story_id', args.storyId);
  if (characters.error) { console.error(`Could not read characters: ${characters.error.message}`); process.exit(1); }

  // Same rule as isCharacterType in src/lib/engine/character-refs.ts: trimmed, case-insensitive 'character'.
  characters.data = characters.data.filter((row) => typeof row.type === 'string' && row.type.trim().toLowerCase() === 'character');

  const noteFiles = listFiles(rootReal);
  const fileIndex = imagesReal === undefined ? noteFiles : listFiles(imagesReal);
  const notes = noteFiles.filter((f) => extname(f).toLowerCase() === '.md').sort();
  console.log(`${args.apply ? 'APPLY' : 'DRY RUN'}: ${notes.length} notes, ${characters.data.length} characters in story.`);
  const totals = { uploaded: 0, duplicate: 0, skipped: 0, unmatched: 0 };

  for (const notePath of notes) {
    const noteName = basename(notePath, '.md');
    const { refs, skipped } = analyzeNote(readFileSync(notePath, 'utf8'));
    if (skipped) { console.log(`- ${noteName}: skipped (possible Secret content)`); continue; }
    if (refs.length === 0) continue;
    const character = matchCharacter(noteName, characters.data);
    if (!character) { console.log(`- ${noteName}: no matching character (${refs.length} images skipped)`); totals.unmatched += refs.length; continue; }

    const existing = await supabase.from('entity_reference_images').select('storage_path, is_primary').eq('story_id', args.storyId).eq('entity_id', character.id);
    if (existing.error) { console.error(`Could not read existing images for ${character.name}: ${existing.error.message}`); process.exit(1); }
    const knownHashes = new Set();
    for (const row of existing.data) {
      const file = await supabase.storage.from(BUCKET).download(row.storage_path);
      if (!file.error && file.data) knownHashes.add(sha256(new Uint8Array(await file.data.arrayBuffer())));
    }
    let hasPrimary = existing.data.some((row) => row.is_primary);

    for (const ref of refs) {
      const resolved = resolveImage(rootReal, dirname(notePath), ref, fileIndex, imagesReal);
      const label = describeRef(ref, resolved);
      if (resolved.error) { console.log(`  ${character.name}: ${label} skipped (${resolved.error})`); totals.skipped += 1; continue; }
      const bytes = new Uint8Array(readFileSync(resolved.path));
      const type = sniffImage(bytes);
      if (!type) { console.log(`  ${character.name}: ${label} skipped (not png, jpeg or webp)`); totals.skipped += 1; continue; }
      if (bytes.length > MAX_IMAGE_BYTES) { console.log(`  ${character.name}: ${label} skipped (over 2 MB)`); totals.skipped += 1; continue; }
      const hash = sha256(bytes);
      if (knownHashes.has(hash)) { console.log(`  ${character.name}: ${label} already imported`); totals.duplicate += 1; continue; }
      knownHashes.add(hash);
      // The first image of the note is primary; if it was a duplicate, the first new one is, when none exists yet.
      const makePrimary = !hasPrimary;
      const storagePath = `${args.storyId}/${character.id}/${randomUUID()}.${type.extension}`;
      if (!args.apply) {
        console.log(`  ${character.name}: would upload ${label}${makePrimary ? ' (primary)' : ''}`);
        totals.uploaded += 1;
        if (makePrimary) hasPrimary = true;
        continue;
      }
      const up = await supabase.storage.from(BUCKET).upload(storagePath, bytes, { contentType: type.contentType });
      if (up.error) { console.error(`  ${character.name}: upload of ${label} failed: ${up.error.message}`); process.exit(1); }
      const ins = await supabase.from('entity_reference_images').insert({ entity_id: character.id, story_id: args.storyId, storage_path: storagePath, is_primary: makePrimary });
      if (ins.error) {
        await supabase.storage.from(BUCKET).remove([storagePath]);
        console.error(`  ${character.name}: row for ${label} failed: ${ins.error.message}`);
        process.exit(1);
      }
      if (makePrimary) hasPrimary = true;
      console.log(`  ${character.name}: uploaded ${label}${makePrimary ? ' (primary)' : ''}`);
      totals.uploaded += 1;
    }
  }
  console.log(`Done: ${totals.uploaded} ${args.apply ? 'uploaded' : 'to upload'}, ${totals.duplicate} already imported, ${totals.skipped} skipped, ${totals.unmatched} in unmatched notes.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => { console.error(`Failed: ${error instanceof Error ? error.message : String(error)}`); process.exit(1); });
}
