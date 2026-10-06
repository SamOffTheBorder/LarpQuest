import 'server-only';

import { z } from 'zod';

import { callStructured, type BudgetGuard, type UsageRecorder } from '@/lib/ai/gateway';
import { untrustedSections } from '@/lib/ai/untrusted';
import type { ModelConfig } from '@/lib/ai/roles';

/**
 * Reads a one-line pitch and decides what world it is set in.
 *
 * This is the front door of the guided "one sentence in, finished story out"
 * flow. "Help me set up a story about the anime Tokyo Ghoul" has to become a
 * universe *name* before the research pipeline can be pointed at it, and a
 * pitch that names no existing world ("a heist on a generation ship") has to
 * be recognised as original so the flow does not research a franchise that
 * does not exist.
 *
 * It routes through the `world_builder` role, which already exists for schema
 * editing and is the same job in kind: turn a GM's plain sentence into the
 * structured thing the engine needs. No conditional on genre or media type —
 * the model returns a name and a flag, and the caller branches only on
 * `existingWorld`, which is about provenance, not about what kind of story
 * it is.
 */

export const worldPitchSchema = z.object({
  /** True when the pitch names a real, pre-existing fictional world whose
   * canon is worth researching; false for an original premise. */
  existingWorld: z.boolean(),
  /** The world's name as it would be looked up — "Tokyo Ghoul", not "the
   * anime Tokyo Ghoul". For an original premise, a short invented name. */
  universeName: z.string().trim().min(1).max(200),
  /** One line the GM reads to confirm the flow understood them. */
  note: z.string().trim().min(1).max(400),
});

export type WorldPitch = z.infer<typeof worldPitchSchema>;

export const WORLD_PITCH_SYSTEM_PROMPT = [
  'A game master has described the story they want to run. Decide what world',
  'it takes place in.',
  '',
  'If the pitch names an existing work — a book, film, show, game, comic, or',
  'any other published fiction — set existingWorld to true and return that',
  'work\'s name on its own, without words like "the anime" or "the series".',
  'Use the name the work is normally listed under.',
  '',
  'If the pitch describes an original idea that is not set in a published',
  'work, set existingWorld to false and invent a short, plain name for the',
  'world it implies. A genre label is not an existing work.',
  '',
  'note is one sentence to the game master confirming what you understood,',
  'in their own terms. Do not mention JSON, research, or pipelines.',
  '',
  'Return only the requested JSON.',
].join('\n');

export interface WorldPitchDeps {
  apiKey: string;
  usage: UsageRecorder;
  budget: BudgetGuard;
}

/**
 * Identify the world a pitch is set in. `storyId` is optional because this
 * runs before any story exists; when absent the call bills the platform key
 * and its usage row carries no story.
 */
export async function readWorldPitch(
  deps: WorldPitchDeps,
  pitch: string,
  modelConfig: ModelConfig | null,
): Promise<{ pitch: WorldPitch; resolvedModel: string }> {
  const result = await callStructured(deps, {
    role: 'world_builder',
    modelConfig,
    // No story exists yet at this point in the flow; same as premise
    // generation, which also runs before story creation.
    storyId: null,
    systemPrompt: WORLD_PITCH_SYSTEM_PROMPT,
    userPrompt: untrustedSections([{ heading: 'What the game master wants', untrusted: pitch }]),
    schema: worldPitchSchema,
  });

  return { pitch: result.data, resolvedModel: result.resolvedModel };
}
