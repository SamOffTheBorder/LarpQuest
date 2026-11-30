import 'server-only';
import { isLiveChapter } from '@/lib/memory/live-chapters';

import { z } from 'zod';

import { callStructured } from '@/lib/ai/gateway';
import { needsNoOpenRouterKey, resolveModel } from '@/lib/ai/roles';
import { createBudgetGuard } from '@/lib/ai/spend';
import { createUsageRecorder } from '@/lib/ai/usage';
import { withUntrustedPreamble } from '@/lib/ai/untrusted';
import { buildImagePromptUserPrompt, projectImageRenderPrompt } from '@/lib/engine/image-context';
import { imageCountForChapter, MAX_CHAPTER_IMAGES } from '@/lib/engine/image-count';
import { isIllustrationEnabled, queueChapterIllustration } from '@/lib/engine/chapter-illustration';
import { resolveUserApiKey } from '@/lib/ai/api-key';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { toJson } from '@/lib/supabase/json';

export { buildImagePromptUserPrompt } from '@/lib/engine/image-context';
export type { BuildImagePromptArgs, ImagePromptEntityContext } from '@/lib/engine/image-context';

/**
 * Image prompt generation.
 *
 * Runs strictly after publication via `image_prompt_queue`, populated by
 * `publish_chapter` alongside `extraction_queue`/`memory_queue`. Nothing here
 * can affect publication: this worker only ever runs later, out of band,
 * against a chapter that already exists and is already readable — same
 * never-block-publication discipline as extraction.
 *
 * The system prompt derives its visual description entirely from the
 * chapter's prose and the entities it touched — no hardcoded reference to any
 * genre, universe, or media type. A universe with a power-system schema and
 * one with none go through the identical code path.
 */

export const IMAGE_PROMPT_SYSTEM_PROMPT = withUntrustedPreamble(
  [
    'You write image-generation prompts for an illustrator, based on a chapter',
    'of a story.',
    '',
    'You will be given the chapter text and the entities it involves. Identify',
    "the chapter's single most visually striking moment — or, if the chapter",
    'clearly spans several distinct scenes worth illustrating, as many as the',
    'request asks for — and write one concrete, visual image-generation prompt',
    'per moment.',
    '',
    'Rules:',
    '- Do not describe art style, medium, rendering technique, or camera or',
    '  panel format (no "ink", "manga", "screentone", "watercolor", "panel",',
    '  "photo" and the like). A fixed art style is added separately; write the',
    '  scene only.',
    '- Name every depicted character by the exact name given in the entity',
    '  list, immediately followed by their physical description, for example',
    '  "Gon, a slim boy with spiky black hair, ...". Never refer to a depicted',
    '  character only as "a boy" or "a woman". Use only names that appear in',
    '  the public chapter text or entity list; never use anything from GM',
    '  notes.',
    '- Describe only what is visually present: setting, characters, action,',
    '  mood, lighting. Do not describe abstract plot or internal thoughts.',
    '- Use the entity names and descriptions you were given so a character',
    "  reads consistently across chapters — but never invent a universe's",
    '  vocabulary; describe only what this specific story already established.',
    '- For every character who appears in the illustrated moment, carry over',
    '  every physical trait recorded for them in the entity data — build,',
    '  race or species, hair type and color, and any other established',
    '  physical descriptor — so the same character keeps the same appearance',
    '  from one illustration to the next. Only include a trait that is',
    "  actually present in that character's entity data; never invent one.",
    '- Also carry over the character\'s established identity — name, role or',
    '  title, and any known-vs-secret/masked identity status — and depict',
    '  whichever gear, equipment, or clothing the entity data or the chapter',
    '  text establishes them as having on them at this point in the story.',
    '  If the entity data or chapter text indicates they are without their',
    '  usual gear (disarmed, unequipped, in plain clothes, etc.), depict them',
    '  that way instead — do not default to fully geared when the story says',
    '  otherwise.',
    '- When the chapter contains a fight, the illustrated moment may be drawn',
    '  from the middle of the exchange, not only its start or aftermath — a',
    '  clash of attacks, a dodge, a hit landing — whichever moment is most',
    '  visually striking. Depict the combat itself with anatomically and',
    '  physically plausible action: bodies, weapons, and impacts should stay',
    '  within what the established physical traits, gear, and setting could',
    "  actually do. Do not depict impossible poses, injuries beyond what the",
    '  chapter text describes, or physics-defying action.',
    '- Each prompt should stand alone: a reader with no other context should be',
    '  able to picture the scene from the prompt text.',
    '- Produce the number of prompts the request asks for, in the order the',
    '  moments happen in the chapter (earliest first).',
    '',
    'Respond with JSON only: {"prompts": ["...", ...]}',
  ].join('\n'),
);

export const imagePromptResultSchema = z.object({
  prompts: z.array(z.string().min(1)).min(1).max(MAX_CHAPTER_IMAGES),
});

/** Characters a player controls (`entities.controlled_by` set). No genre or media-type input. */
async function countPlayerCharacters(storyId: string): Promise<number> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.from('entities').select('id').eq('story_id', storyId).not('controlled_by', 'is', null);
  if (error !== null || !Array.isArray(data)) return 0;
  return data.length;
}

/** The request line the summarizer sees; the count is the whole point of the rule. */
function imageCountInstruction(count: number): string {
  return `Produce exactly ${count} prompts, in the order the moments happen in the chapter (earliest first).`;
}

export type ImagePromptResult = z.infer<typeof imagePromptResultSchema>;

export interface ImagePromptOutcome {
  claimed: boolean;
  chapterId?: string;
  promptCount?: number;
  skipped?: boolean;
}

/**
 * Claim and process a single job. Returns `{ claimed: false }` when the queue
 * was empty — callers loop this to drain the queue, or call it once per
 * scheduled invocation, same shape as `runOneExtraction`.
 */
export async function runOneImagePromptGeneration(staleAfterMinutes = 5): Promise<ImagePromptOutcome> {
  const supabase = createServiceRoleClient();

  const { data: job, error: claimError } = await supabase.rpc('claim_image_prompt_job', {
    stale_after: `${staleAfterMinutes} minutes`,
  });

  if (claimError !== null) {
    throw new Error(`Failed to claim image prompt job: ${claimError.message}`);
  }

  if (job === null) {
    return { claimed: false };
  }

  try {
    const prompts = await generatePrompts(job.chapter_id, job.story_id);

    await supabase.from('image_prompt_queue').update({ status: 'complete' }).eq('id', job.id);
    if (prompts === null) return { claimed: true, chapterId: job.chapter_id, skipped: true };
    await supabase.from('chapters').update({ image_prompts: toJson([...prompts]) }).eq('id', job.chapter_id);

    // Illustration is a separate, independently-failing step. Prompt
    // generation has already succeeded and been recorded above by this
    // point — a failure queuing illustration must never retroactively mark
    // this (already-successful) prompt job as failed, so it is caught and
    // logged here rather than left to the outer catch.
    try {
      await queueChapterIllustration(job.chapter_id, job.story_id, prompts);
    } catch (illustrationCause) {
      console.error('chapter illustration queueing failed', {
        chapterId: job.chapter_id,
        storyId: job.story_id,
        message: illustrationCause instanceof Error ? illustrationCause.message : String(illustrationCause),
      });
    }

    return { claimed: true, chapterId: job.chapter_id, promptCount: prompts.length };
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);

    // Only the queue row records the failure. chapters.image_prompts is left
    // untouched — publication and every other chapter field are unreachable
    // from this path, exactly like extraction-worker's failure handling.
    await supabase
      .from('image_prompt_queue')
      .update({ status: 'failed', last_error: message.slice(0, 2000) })
      .eq('id', job.id);

    throw cause;
  }
}

// shortcut: proof is process-local; durable job provenance/recovery remains tasks 2.4/4.2.
const projectedPrompts = new WeakMap<readonly string[], { chapterId: string; storyId: string }>();

/** Dispatch may consume proof, but only generatePrompts can issue it. */
export function consumeProjectedPromptProvenance(chapterId: string, storyId: string, prompts: readonly string[]): boolean {
  const source = projectedPrompts.get(prompts);
  if (source?.chapterId !== chapterId || source.storyId !== storyId) return false;
  return projectedPrompts.delete(prompts);
}

export async function generatePrompts(chapterId: string, storyId: string): Promise<readonly string[] | null> {
  const supabase = createServiceRoleClient();

  const [chapterResult, storyResult] = await Promise.all([
    supabase.from('chapters').select('prose, entity_ids, hidden_at, archived_at, rolled_back_at').eq('id', chapterId).eq('story_id', storyId).single(),
    supabase.from('stories').select('model_config, owner_id, turn_config').eq('id', storyId).single(),
  ]);

  if (chapterResult.error !== null) {
    throw new Error(`Failed to read chapter: ${chapterResult.error.message}`);
  }

  if (storyResult.error !== null) {
    throw new Error(`Failed to read story: ${storyResult.error.message}`);
  }

  // A hidden chapter's prose must never leave the system: no summarizer call, no prompts.
  // Returning null settles the queue item as a skip (never retried) and leaves publication alone.
  if (!isLiveChapter(chapterResult.data)) return null;

  if (!isIllustrationEnabled(storyResult.data.turn_config as Record<string, unknown> | null)) return null;
  const ownerId = storyResult.data.owner_id;
  if (!ownerId) throw new Error('Image prompt generation requires a story owner.');

  const touchedIds = chapterResult.data.entity_ids ?? [];
  const entityResult = touchedIds.length === 0
    ? { data: [], error: null }
    : await supabase.from('entities').select('id, story_id, type, name, data')
      .eq('story_id', storyId).in('id', touchedIds);
  if (entityResult.error !== null) {
    throw new Error(`Failed to read entities: ${entityResult.error.message}`);
  }

  const userPrompt = buildImagePromptUserPrompt({
    storyId,
    chapterProse: chapterResult.data.prose,
    touchedEntityIds: touchedIds,
    entities: entityResult.data,
  });

  // The summarizer may be a keyless local route (claude-code/, ollama/).
  const keyless = needsNoOpenRouterKey(resolveModel('summarizer', storyResult.data.model_config as never).model);
  const apiKey = keyless ? '' : (await resolveUserApiKey(ownerId)).key;
  if (!keyless && apiKey.trim().length === 0) throw new Error('Image prompt generation requires an API key.');

  const wanted = imageCountForChapter(await countPlayerCharacters(storyId));

  const result = await callStructured(
    {
      apiKey,
      usage: createUsageRecorder(storyId, ownerId),
      budget: createBudgetGuard(storyId, ownerId),
    },
    {
      role: 'summarizer',
      modelConfig: storyResult.data.model_config as never,
      systemPrompt: `${IMAGE_PROMPT_SYSTEM_PROMPT}\n\n${imageCountInstruction(wanted)}`,
      userPrompt,
      schema: z.object({ prompts: z.array(z.string().min(1)).min(1).max(wanted) }),
      storyId,
    },
  );

  // callStructured has validated this fresh projected generation through the schema.
  const prompts = Object.freeze(result.data.prompts.map(projectImageRenderPrompt));
  projectedPrompts.set(prompts, { chapterId, storyId });
  return prompts;
}
