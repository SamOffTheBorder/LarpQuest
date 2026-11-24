import 'server-only';

import { z } from 'zod';

import { callStructured, StructuredOutputError } from '@/lib/ai/gateway';
import { resolveStoryApiKey } from '@/lib/ai/api-key';
import type { ModelConfig } from '@/lib/ai/roles';
import { createBudgetGuard } from '@/lib/ai/spend';
import { createUsageRecorder } from '@/lib/ai/usage';
import { untrustedSections, withUntrustedPreamble } from '@/lib/ai/untrusted';
import { stripGmNotes } from '@/lib/markdown/gm-notes';
import { createServiceRoleClient } from '@/lib/supabase/server';
import {
  armBeat,
  getArcPlanForEngine,
  liveArcs,
  type ArcPlan,
} from '@/lib/engine/world-authoring';

/**
 * The post-publish scheduled-beat check.
 *
 * After a chapter publishes, this asks the `beat_checker` role whether any
 * `pending` beat's narrative trigger condition is now satisfied by that
 * chapter. A beat the model reports is moved `pending` → `armed` (via
 * `armBeat`, which is idempotent), which tells the narrator to be ready for it
 * next chapter; the GM still confirms `fired` by hand.
 *
 * Three hard rules, all inherited from how extraction and the fight
 * continuation already behave:
 *   1. Never blocks or reverses publication — the caller invokes this in an
 *      isolated try/catch AFTER `publish_chapter` has committed, and a failure
 *      here is logged, not propagated.
 *   2. No model call when there is nothing to check — a story with no
 *      `pending`/`armed` beats on any live arc costs zero tokens.
 *   3. Declares its role, parses through a Zod schema (one retry inside
 *      `callStructured`, then a typed error), and every attempt writes a
 *      `usage_log` row via the usage recorder.
 */

/** The model's beat-check output could not be validated after a retry. */
export class BeatCheckError extends Error {
  constructor(override readonly cause: unknown) {
    super('The beat check could not produce a usable result.');
    this.name = 'BeatCheckError';
  }
}

export const beatCheckResultSchema = z.object({
  fired: z
    .array(
      z.object({
        arcName: z.string().trim().min(1),
        beatIndex: z.number().int().min(0),
        why: z.string().trim().min(1).max(600),
      }),
    )
    .max(50),
});

export const BEAT_CHECKER_PROMPT = withUntrustedPreamble(
  [
    "You are StoryForge's scheduled-beat watcher. You are given the chapter that",
    'just published and a numbered list of pending story beats, each with a',
    'narrative trigger condition written by the game master.',
    '',
    'For each beat, decide: does THIS chapter actually satisfy that trigger —',
    'has the thing the trigger describes genuinely happened on the page? Be',
    'strict. A trigger that merely became more likely, or is being set up, is',
    'NOT satisfied. Only report a beat whose condition the chapter actually',
    'meets now.',
    '',
    'Return ONLY JSON: { "fired": [ { "arcName", "beatIndex", "why" }, ... ] }.',
    'Use the exact arcName and 0-based beatIndex from the list. `why` is one',
    'sentence pointing at what in the chapter satisfies the trigger. If nothing',
    'is satisfied, return { "fired": [] }.',
  ].join('\n'),
);

export interface EligibleBeat {
  arcName: string;
  beatIndex: number;
  summary: string;
  trigger: string;
  status: 'pending' | 'armed';
}

/** Every `pending`/`armed` beat on a live arc, flattened with its address. */
function eligibleBeats(plan: ArcPlan): EligibleBeat[] {
  const out: EligibleBeat[] = [];
  for (const arc of liveArcs(plan)) {
    (arc.beats ?? []).forEach((beat, beatIndex) => {
      if (beat.status === 'pending' || beat.status === 'armed') {
        out.push({
          arcName: arc.name,
          beatIndex,
          summary: beat.summary,
          trigger: beat.trigger,
          status: beat.status,
        });
      }
    });
  }
  return out;
}

export interface BeatCheckOutcome {
  /** True when the check was skipped because there was nothing to check. */
  skipped: boolean;
  /** Beats moved `pending` → `armed` by this run. */
  armed: { arcName: string; beatIndex: number; summary: string; why: string }[];
}

/**
 * Run the beat check for a just-published chapter. Safe to call fire-and-forget
 * from the post-publish path; the caller should still isolate it in a
 * try/catch so a throw never touches the published chapter.
 */
export function buildBeatCheckPrompt(chapter: { prose: unknown; turn_number: number }, beats: readonly EligibleBeat[]): string {
  const prose = stripGmNotes(String(chapter.prose ?? '')).slice(-16_000);

  return untrustedSections([
    { heading: `Chapter ${chapter.turn_number} (just published)`, untrusted: prose },
    {
      heading: 'Pending beats',
      untrusted: beats
        .map(
          (beat, index) =>
            `${index}. arcName: ${beat.arcName}  beatIndex: ${beat.beatIndex}\n   beat: ${beat.summary}\n   trigger: ${beat.trigger}`,
        )
        .join('\n'),
    },
  ]);
}

export async function runBeatCheck(storyId: string, chapterId: string): Promise<BeatCheckOutcome> {
  const plan = await getArcPlanForEngine(storyId);
  const beats = eligibleBeats(plan);

  if (beats.length === 0) {
    return { skipped: true, armed: [] };
  }

  const supabase = createServiceRoleClient();

  const { data: chapter, error: chapterError } = await supabase
    .from('chapters')
    .select('prose, turn_number, story_id')
    .eq('id', chapterId)
    .single();

  if (chapterError !== null || chapter === null) {
    throw new Error(chapterError?.message ?? `Chapter ${chapterId} not found for beat check.`);
  }
  if (chapter.story_id !== storyId) {
    throw new Error(`Chapter ${chapterId} does not belong to story ${storyId}.`);
  }

  const { data: story, error: storyError } = await supabase
    .from('stories')
    .select('owner_id, model_config')
    .eq('id', storyId)
    .single();

  if (storyError !== null || story === null || story.owner_id === null) {
    throw new Error(storyError?.message ?? `Story ${storyId} has no owner to attribute the beat check to.`);
  }

  const modelConfig = (story.model_config ?? null) as ModelConfig | null;
  const userPrompt = buildBeatCheckPrompt(chapter, beats);

  let result: z.infer<typeof beatCheckResultSchema>;
  try {
    const { data } = await callStructured(
      {
        apiKey: (await resolveStoryApiKey(storyId)).key,
        usage: createUsageRecorder(storyId, null),
        budget: createBudgetGuard(storyId, null),
      },
      {
        role: 'beat_checker',
        modelConfig,
        systemPrompt: BEAT_CHECKER_PROMPT,
        userPrompt,
        schema: beatCheckResultSchema,
        storyId,
      },
    );
    result = data;
  } catch (error) {
    if (error instanceof StructuredOutputError) {
      throw new BeatCheckError(error);
    }
    throw error;
  }

  // Only arm beats that are still `pending` and that the model addressed by a
  // real address in our list — ignore a hallucinated arc/index.
  const eligibleAddresses = new Set(beats.filter((b) => b.status === 'pending').map((b) => `${b.arcName}#${b.beatIndex}`));
  const armed: BeatCheckOutcome['armed'] = [];

  for (const hit of result.fired) {
    const key = `${hit.arcName}#${hit.beatIndex}`;
    if (!eligibleAddresses.has(key)) {
      continue;
    }
    await armBeat(
      storyId,
      story.owner_id,
      { arcName: hit.arcName, beatIndex: hit.beatIndex },
      `armed by beat check at chapter ${chapter.turn_number}: ${hit.why}`,
    );
    const source = beats.find((b) => `${b.arcName}#${b.beatIndex}` === key)!;
    armed.push({ arcName: hit.arcName, beatIndex: hit.beatIndex, summary: source.summary, why: hit.why });
    eligibleAddresses.delete(key); // arm each beat at most once per run
  }

  return { skipped: false, armed };
}
