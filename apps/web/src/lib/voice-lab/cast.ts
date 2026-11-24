import { z } from 'zod';

/**
 * The per-story voiced cast: the characters the GM chose to voice. Pure logic
 * with an injected repository so it is testable without a database; the real
 * repository lives in `cast-repo.ts`.
 */

export const VOICE_LAB_DESCRIPTION_LIMIT = 2_000;

export function voiceLabDescription(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length === 0) return undefined;
  if (value.length <= VOICE_LAB_DESCRIPTION_LIMIT) return value;

  const marker = '\n\n[Description continues on the StoryForge entity tab.]';
  return `${value.slice(0, VOICE_LAB_DESCRIPTION_LIMIT - marker.length)}${marker}`;
}

export interface CastableEntity {
  id: string;
  type: string;
  name: string;
  status: string;
  data: { description?: unknown } & Record<string, unknown>;
  updatedAt: string;
}

export interface SnapshotCharacter {
  entityId: string;
  name: string;
  description: string | undefined;
  type: 'character';
  updatedAt: string;
}

export function isActiveCharacter(entity: Pick<CastableEntity, 'type' | 'status'>): boolean {
  return entity.status !== 'archived' && entity.type.trim().toLowerCase() === 'character';
}

/** Characters the snapshot exposes: active characters that are in the cast. */
export function buildSnapshotCharacters(
  entities: readonly CastableEntity[],
  castEntityIds: ReadonlySet<string>,
): SnapshotCharacter[] {
  return entities
    .filter((entity) => castEntityIds.has(entity.id) && isActiveCharacter(entity))
    .map((entity) => ({
      entityId: entity.id,
      name: entity.name,
      description: voiceLabDescription(entity.data.description),
      type: 'character' as const,
      updatedAt: entity.updatedAt,
    }));
}

export interface VoiceCastRepo {
  listCastEntityIds(storyId: string): Promise<Set<string>>;
  /** Returns true when the member was newly added (an entity_history row is written). */
  add(storyId: string, entityId: string, userId: string): Promise<boolean>;
  /** Returns true when a member was removed (a compensating entity_history row is written). */
  remove(storyId: string, entityId: string, userId: string): Promise<boolean>;
}

const entityIdsSchema = z.array(z.uuid()).min(1).max(200);

export interface CastChangeResult {
  changed: string[];
  unchanged: string[];
}

async function applyChange(
  entityIds: readonly string[],
  change: (entityId: string) => Promise<boolean>,
): Promise<CastChangeResult> {
  const unique = [...new Set(entityIdsSchema.parse(entityIds))];
  const result: CastChangeResult = { changed: [], unchanged: [] };
  for (const entityId of unique) {
    (await change(entityId) ? result.changed : result.unchanged).push(entityId);
  }
  return result;
}

export function addCastMembers(
  repo: VoiceCastRepo,
  storyId: string,
  userId: string,
  entityIds: readonly string[],
): Promise<CastChangeResult> {
  return applyChange(entityIds, (entityId) => repo.add(storyId, entityId, userId));
}

/** Removal writes compensating history in the repo; history is never deleted. */
export function removeCastMembers(
  repo: VoiceCastRepo,
  storyId: string,
  userId: string,
  entityIds: readonly string[],
): Promise<CastChangeResult> {
  return applyChange(entityIds, (entityId) => repo.remove(storyId, entityId, userId));
}

/** Error from reading the cast table; keeps the database error code so a missing table can be told apart. */
export class VoiceCastQueryError extends Error {
  readonly code: string | undefined;
  constructor(message: string, code?: string) {
    super(message);
    this.name = 'VoiceCastQueryError';
    this.code = code;
  }
}

/** Postgres 42P01 (undefined_table) or PostgREST PGRST205 (table not in schema cache). Nothing else counts. */
export function isMissingCastTableError(error: unknown): boolean {
  return error instanceof VoiceCastQueryError && (error.code === '42P01' || error.code === 'PGRST205');
}

/**
 * INTERIM (voice-lab-revamp task 1.4 removes this fallback): until the cast screen ships and the
 * voice_cast migration is applied, a missing cast table or an empty cast means "no cast chosen",
 * and the snapshot exposes every active character as it did before the cast change.
 * Any other error is rethrown so auth and database failures still fail.
 */
export async function resolveSnapshotCast(load: () => Promise<Set<string>>): Promise<Set<string> | null> {
  try {
    const ids = await load();
    return ids.size === 0 ? null : ids;
  } catch (error) {
    if (isMissingCastTableError(error)) return null;
    throw error;
  }
}

/** INTERIM (voice-lab-revamp 1.4): null cast = every active character; a non-empty cast still filters. */
export function buildSnapshotCharactersWithFallback(
  entities: readonly CastableEntity[],
  castEntityIds: ReadonlySet<string> | null,
): SnapshotCharacter[] {
  if (castEntityIds === null) return buildSnapshotCharacters(entities, new Set(entities.filter(isActiveCharacter).map((entity) => entity.id)));
  return buildSnapshotCharacters(entities, castEntityIds);
}
