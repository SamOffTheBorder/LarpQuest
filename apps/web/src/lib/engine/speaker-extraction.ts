import 'server-only';

import { resolveStoryApiKey } from '@/lib/ai/api-key';
import { callStructured, StructuredOutputError } from '@/lib/ai/gateway';
import { createBudgetGuard } from '@/lib/ai/spend';
import { createUsageRecorder } from '@/lib/ai/usage';
import { createEntity, SchemaValidationError } from '@/lib/engine/entities';
import {
  buildSpeakerTagPrompt,
  buildStoredSpeakerTags,
  parseStoredSpeakerTags,
  promptLines,
  sanitizeSpeakerTags,
  SPEAKER_TAG_SYSTEM_PROMPT,
  SpeakerTagError,
  speakerTagsResultSchema,
  type SpeakerTag,
} from '@/lib/engine/speaker-tags';
import { toJson } from '@/lib/supabase/json';
import { createServiceRoleClient } from '@/lib/supabase/server';

/**
 * Post-publish speaker step (speaker-npc-extraction, chapter-speaker-tags).
 *
 * Runs after the chapter is published and after diff extraction is marked
 * complete, so nothing here can delay, block or reverse publication. One
 * structured call tags who speaks each dialogue line; the tags are stored on
 * the chapter, and every named speaker with no entity (by name or alias) in the
 * story becomes a new NPC (`controlledBy` null) through `createEntity`, which
 * writes the `entity_history` creation row.
 *
 * A failure re-queues the job on the existing extraction queue, bounded by
 * `MAX_SPEAKER_ATTEMPTS`, and is otherwise swallowed. No genre or media-type
 * branching: the entity type is one engine-level constant.
 */

/** The entity type an extracted speaker is created as. */
export const SPEAKER_NPC_TYPE = 'character';

/**
 * A speaker-step failure that retrying cannot fix (the pinned schema rejects the
 * NPC, the story has no owner). It is recorded, never re-queued.
 */
export class SpeakerStepPermanentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SpeakerStepPermanentError';
  }
}

/** Queue attempts (counting the first) before a speaker failure stops retrying. */
export const MAX_SPEAKER_ATTEMPTS = 3;

/**
 * Words a tagger may emit instead of a name. They are not characters, so they
 * never become NPCs. Compared lower-case.
 */
const NON_NAMES = new Set([
  'narrator',
  'unknown',
  'unnamed',
  'none',
  'n/a',
  'everyone',
  'everybody',
  'crowd',
  'voice',
  'a voice',
  'the voice',
  'someone',
  'somebody',
  'all',
  'both',
]);

function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

export interface SpeakerEntity {
  name: string;
  aliases: readonly string[] | null;
}

/**
 * Distinct speaker names (first spelling kept) that match no entity name or
 * alias, case-insensitively, and are not placeholder words.
 */
export function findUnknownSpeakers(
  tags: readonly SpeakerTag[],
  entities: readonly SpeakerEntity[],
): string[] {
  const known = new Set<string>();

  for (const entity of entities) {
    known.add(normalizeName(entity.name));
    for (const alias of entity.aliases ?? []) {
      known.add(normalizeName(alias));
    }
  }

  // A single-token speaker that is the first token of exactly one existing name
  // ("Kestrel" for "Kestrel Vane") is that character, not a new one.
  const firstTokenCount = new Map<string, number>();

  for (const entity of entities) {
    const first = normalizeName(entity.name).split(' ')[0] ?? '';
    firstTokenCount.set(first, (firstTokenCount.get(first) ?? 0) + 1);
  }

  const seen = new Set<string>();
  const unknown: string[] = [];

  for (const tag of tags) {
    const key = normalizeName(tag.speaker);

    if (key.length === 0 || NON_NAMES.has(key) || known.has(key) || seen.has(key)) {
      continue;
    }

    if (!key.includes(' ') && firstTokenCount.get(key) === 1) {
      continue;
    }

    seen.add(key);
    unknown.push(tag.speaker.trim().replace(/\s+/g, ' '));
  }

  return unknown;
}

export interface GenerateSpeakerTagsArgs {
  storyId: string;
  prose: string;
  knownCharacters: readonly SpeakerEntity[];
  modelConfig: unknown;
}

/**
 * One tagging call. The gateway retries once with the parse error appended; a
 * second failure surfaces here as the typed `SpeakerTagError`.
 */
export async function generateSpeakerTags(args: GenerateSpeakerTagsArgs): Promise<SpeakerTag[]> {
  try {
    const result = await callStructured(
      {
        apiKey: (await resolveStoryApiKey(args.storyId)).key,
        usage: createUsageRecorder(args.storyId, null),
        budget: createBudgetGuard(args.storyId, null),
      },
      {
        role: 'extractor',
        modelConfig: args.modelConfig as never,
        systemPrompt: SPEAKER_TAG_SYSTEM_PROMPT,
        userPrompt: buildSpeakerTagPrompt({ prose: args.prose, knownCharacters: args.knownCharacters }),
        schema: speakerTagsResultSchema,
        storyId: args.storyId,
      },
    );

    return sanitizeSpeakerTags(
      result.data.tags,
      new Set(promptLines(args.prose).map((line) => line.index)),
    );
  } catch (cause) {
    if (cause instanceof StructuredOutputError) {
      throw new SpeakerTagError(cause);
    }
    throw cause;
  }
}

export interface SpeakerStepResult {
  tagged: number;
  created: string[];
}

/**
 * Tag the chapter (reusing stored tags on a retry) and create NPCs for unknown
 * speakers. Throws if tagging fails or any NPC could not be created; NPCs that
 * were created stay, and a retry finds them by name and skips them.
 */
export async function processChapterSpeakers(
  chapterId: string,
  storyId: string,
): Promise<SpeakerStepResult> {
  const supabase = createServiceRoleClient();

  const [chapterResult, storyResult, entityResult] = await Promise.all([
    supabase.from('chapters').select('prose, speaker_tags').eq('id', chapterId).single(),
    supabase.from('stories').select('model_config, owner_id').eq('id', storyId).single(),
    supabase.from('entities').select('name, aliases').eq('story_id', storyId),
  ]);

  if (chapterResult.error !== null) {
    throw new Error(`Failed to read chapter: ${chapterResult.error.message}`);
  }

  if (storyResult.error !== null) {
    throw new Error(`Failed to read story: ${storyResult.error.message}`);
  }

  if (entityResult.error !== null) {
    throw new Error(`Failed to read entities: ${entityResult.error.message}`);
  }

  const entities: SpeakerEntity[] = entityResult.data.map((row) => ({
    name: row.name,
    aliases: row.aliases,
  }));

  const prose = chapterResult.data.prose;
  const stored = chapterResult.data.speaker_tags;
  let tags = parseStoredSpeakerTags(stored, prose);

  if (tags === null) {
    if (stored !== null && stored !== undefined) {
      // Tags stored for different prose (a prose edit) or malformed: clear them
      // first so no reader sees them if regeneration fails.
      const { error: clearError } = await supabase
        .from('chapters')
        .update({ speaker_tags: null })
        .eq('id', chapterId);

      if (clearError !== null) {
        throw new Error(`Failed to clear stale speaker tags: ${clearError.message}`);
      }
    }

    tags = await generateSpeakerTags({
      storyId,
      prose,
      knownCharacters: entities,
      modelConfig: storyResult.data.model_config,
    });

    const { error } = await supabase
      .from('chapters')
      .update({ speaker_tags: toJson(buildStoredSpeakerTags(prose, tags)) })
      .eq('id', chapterId);

    if (error !== null) {
      throw new Error(`Failed to store speaker tags: ${error.message}`);
    }
  }

  const created: string[] = [];
  const failures: string[] = [];
  let transientFailure = false;
  const unknownSpeakers = findUnknownSpeakers(tags, entities);
  const ownerId = storyResult.data.owner_id;

  if (unknownSpeakers.length > 0 && ownerId === null) {
    throw new SpeakerStepPermanentError(
      'Cannot create speaker NPCs: the story has no owner to record as creator.',
    );
  }

  for (const name of unknownSpeakers) {
    try {
      await createEntity(storyId, ownerId as string, {
        type: SPEAKER_NPC_TYPE,
        name,
        data: {},
        controlledBy: null,
      });
      created.push(name);
    } catch (cause) {
      if (!(cause instanceof SchemaValidationError)) {
        transientFailure = true;
      }
      failures.push(`${name}: ${cause instanceof Error ? cause.message : String(cause)}`);
    }
  }

  if (failures.length > 0) {
    const message = `Failed to create speaker NPCs: ${failures.join('; ')}`;
    // Only schema rejections: retrying cannot change the outcome.
    throw transientFailure ? new Error(message) : new SpeakerStepPermanentError(message);
  }

  return { tagged: tags.length, created };
}

/**
 * The worker-facing wrapper. Never throws. The job is already `complete` when
 * this runs. A transient failure sets the queue row back to `queued` with the
 * error recorded (while `attempt_count` is under `MAX_SPEAKER_ATTEMPTS`), so the
 * existing queue retries just this step. A permanent failure, or one on the last
 * attempt, records `last_error` and leaves the status alone. The chapter is not
 * touched.
 */
export async function runSpeakerStep(job: {
  id: string;
  chapter_id: string;
  story_id: string;
  attempt_count?: number | null;
}): Promise<void> {
  try {
    await processChapterSpeakers(job.chapter_id, job.story_id);
  } catch (cause) {
    try {
      const message = cause instanceof Error ? cause.message : String(cause);
      const permanent = cause instanceof SpeakerStepPermanentError;
      const lastAttempt = (job.attempt_count ?? 0) >= MAX_SPEAKER_ATTEMPTS;
      const label = permanent ? 'speaker step (permanent)' : 'speaker step';
      const values: { status?: string; last_error: string } = {
        last_error: `${label}: ${message}`.slice(0, 2000),
      };

      if (!permanent && !lastAttempt) {
        values.status = 'queued';
      }

      // supabase returns write errors instead of throwing; check it. This
      // wrapper must not throw, so a failed write is logged and the row stays
      // `complete` (the speaker step is then simply not retried).
      const { error } = await createServiceRoleClient()
        .from('extraction_queue')
        .update(values)
        .eq('id', job.id)
        // Only touch the row while it is still the finished job this step ran
        // for. A prose edit may have re-queued it and another worker claimed it.
        .eq('status', 'complete');

      if (error !== null) {
        console.error(`speaker step: could not record failure for job ${job.id}: ${error.message}`);
      }
    } catch {
      // Best effort only.
    }
  }
}
