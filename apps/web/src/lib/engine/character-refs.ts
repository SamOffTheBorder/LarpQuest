import { stripGmNotes } from '@/lib/markdown/gm-notes';

/**
 * Pure helpers for sending character reference images with a chapter image
 * render. No I/O here; `character-refs-loader.ts` does the reads.
 *
 * Privacy: only entities the chapter itself touched (`chapters.entity_ids`,
 * the same set the prompt writer sees) are candidates, matched by the name
 * that already appears in the public prompt. Entity field data has no public
 * visibility annotation (see `image-context.ts`), so none of it is used.
 */

/** One rule for "is this entity a character": trimmed, case-insensitive `character`. */
export function isCharacterType(type: unknown): boolean {
  return typeof type === 'string' && type.trim().toLowerCase() === 'character';
}

/** Characters whose reference image is sent with one render. */
export const MAX_REFERENCE_CHARACTERS = 3;
/** Reference images per character. */
export const MAX_IMAGES_PER_CHARACTER = 1;
/** A larger stored image is skipped, not shrunk. */
export const MAX_REFERENCE_IMAGE_BYTES = 2 * 1024 * 1024;
export const REFERENCE_CONTENT_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp'];

export interface ReferenceCandidate { id: string; story_id: string; name: string; aliases?: readonly string[] | null }
export interface ReferenceImage { name: string; bytes: Uint8Array; contentType: string }

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** One printable line, no markup that could read as an instruction. */
export function safeReferenceName(name: string): string {
  return stripGmNotes(name).replace(/[\u0000-\u001f\u007f<>"`]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Candidates named in the prompt, in order of first appearance. Whole-name,
 * case-insensitive match; names under 2 characters never match.
 */
export function pickDepictedCharacters<T extends ReferenceCandidate>(prompt: string, candidates: readonly T[], storyId: string): T[] {
  const found: { entity: T; index: number }[] = [];
  const seen = new Set<string>();
  // Longer names first; each match is blanked (same length, so indexes stay
  // valid) so a shorter name inside it ("Mary" in "Mary Jane") cannot match.
  const named = candidates
    .filter((entity) => entity.story_id === storyId)
    .flatMap((entity) => [entity.name, ...(entity.aliases ?? [])].map((raw) => ({ entity, name: safeReferenceName(String(raw)) })))
    .filter((item) => item.name.length >= 2)
    .sort((a, b) => b.name.length - a.name.length);
  let masked = prompt;
  for (const { entity, name } of named) {
    if (seen.has(entity.id)) continue;
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(name)}(?![\\p{L}\\p{N}])`, 'giu');
    const matches = [...masked.matchAll(pattern)];
    if (matches.length === 0) continue;
    seen.add(entity.id);
    found.push({ entity, index: matches[0]!.index });
    for (const match of matches) masked = masked.slice(0, match.index) + ' '.repeat(match[0].length) + masked.slice(match.index + match[0].length);
  }
  return found.sort((a, b) => a.index - b.index).map((item) => item.entity);
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

/** Timestamp order that does not depend on string collation; unparseable values sort last. */
export function compareCreatedAt(a: { id: string; created_at?: string | null }, b: { id: string; created_at?: string | null }): number {
  const time = (value: string | null | undefined) => { const t = Date.parse(String(value ?? '')); return Number.isNaN(t) ? Infinity : t; };
  const ta = time(a.created_at);
  const tb = time(b.created_at);
  if (ta !== tb) return ta < tb ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** One entity's images with the primary first, then oldest first. */
export function orderReferenceRows<T extends { id: string; is_primary?: boolean | null; created_at?: string | null }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => Number(b.is_primary === true) - Number(a.is_primary === true) || compareCreatedAt(a, b));
}

/** Upload check by the bytes themselves; the claimed type and file name are never trusted. */
export function checkReferenceUpload(bytes: Uint8Array): { contentType: string; extension: string } | { error: string } {
  if (bytes.length === 0) return { error: 'The file is empty.' };
  if (bytes.length > MAX_REFERENCE_IMAGE_BYTES) return { error: 'The image is larger than 2 MB.' };
  const contentType = sniffReferenceImageType(bytes);
  if (contentType === null) return { error: 'Only PNG, JPEG or WebP images are accepted.' };
  return { contentType, extension: contentType === 'image/jpeg' ? 'jpg' : contentType.slice('image/'.length) };
}

/** The image type the leading bytes actually show, or null if not png/jpeg/webp. */
export function sniffReferenceImageType(bytes: Uint8Array): string | null {
  const at = (i: number) => bytes[i];
  if (bytes.length >= 8 && at(0) === 0x89 && at(1) === 0x50 && at(2) === 0x4e && at(3) === 0x47 && at(4) === 0x0d && at(5) === 0x0a && at(6) === 0x1a && at(7) === 0x0a) return 'image/png';
  if (bytes.length >= 3 && at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return 'image/jpeg';
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  if (bytes.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  return null;
}

/** Keep depicted characters that have an image, in order, up to the cap. */
export function capReferences<T extends { id: string }, I>(depicted: readonly T[], imagesByEntity: ReadonlyMap<string, readonly I[]>): { entity: T; images: I[] }[] {
  const out: { entity: T; images: I[] }[] = [];
  for (const entity of depicted) {
    const images = (imagesByEntity.get(entity.id) ?? []).slice(0, MAX_IMAGES_PER_CHARACTER);
    if (images.length === 0) continue;
    out.push({ entity, images });
    if (out.length >= MAX_REFERENCE_CHARACTERS) break;
  }
  return out;
}

/** Appends the "Character reference" block; no references leaves the prompt untouched. */
export function withCharacterReferences(prompt: string, references: readonly { name: string }[]): string {
  if (references.length === 0) return prompt;
  const named = references.map((ref, i) => `image ${i + 1} is ${safeReferenceName(ref.name)}`).join('; ');
  return `${prompt}\n\nCharacter reference: ${named}. Use the reference images where provided to keep these characters' skin tone, hair, build and clothing consistent.`;
}
