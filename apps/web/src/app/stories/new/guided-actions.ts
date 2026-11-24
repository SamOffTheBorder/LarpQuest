'use server';

import { redirect } from 'next/navigation';

import { readWorldPitch } from '@/lib/ai/world-pitch-call';
import { resolvePlatformApiKey } from '@/lib/ai/api-key';
import { resolveCreationPreset, subscriptionChoiceSchema } from '@/lib/ai/roles';
import { readSubscriptionChoice } from '@/lib/engine/premise-schema';
import { createBudgetGuard } from '@/lib/ai/spend';
import { createUsageRecorder } from '@/lib/ai/usage';
import { requireUser } from '@/lib/auth';
import { assertWithinRateLimit, RateLimitExceededError } from '@/lib/rate-limit';
import { createDraft } from '@/lib/research/drafts';

/**
 * The guided path: one sentence in, a researched world out.
 *
 * The plain form already turns a pitch into a premise. What it could not do
 * was turn "a story about the anime Tokyo Ghoul" into a *universe* — so the
 * story got no entity schema, no canon bible, and no validation rules, and
 * the narrator wrote the world from the model's own recall each chapter.
 *
 * This action closes that gap. It reads the pitch to find the world, starts
 * the research pipeline on it, and sends the GM to the draft's review page,
 * where the existing Realtime progress UI reports each stage. Publishing the
 * finished universe and starting a story inside it continue from there.
 *
 * It deliberately does not create the story yet. Research is asynchronous,
 * and a story pinned to a half-researched universe would generate chapters
 * against canon that is still being written.
 */

export type GuidedState =
  | { status: 'idle' }
  | { status: 'error'; message: string };

export async function startGuidedWorldAction(
  _prevState: GuidedState,
  formData: FormData,
): Promise<GuidedState> {
  const user = await requireUser();

  const pitch = formData.get('pitch');
  if (typeof pitch !== 'string' || pitch.trim().length === 0) {
    return { status: 'error', message: 'Describe the story you want first.' };
  }

  const sourceText = formData.get('sourceText');

  // Default to the local preset rather than the hosted one.
  //
  // The `useLocalModelPreset` checkbox lives inside the form's collapsed
  // "More options" section, so on the default screen it never renders and
  // never submits — an absent value therefore means "the GM never saw the
  // choice", not "the GM declined local". Reading `=== 'on'` here sent the
  // one-click path to the paid hosted default and failed with a credit
  // error before research even started.
  //
  // `modelPreset` is submitted by the guided button itself, so an explicit
  // 'hosted' still opts out; anything else, including absence, stays local.
  const rawChoice = readSubscriptionChoice(formData);
  const parsedChoice = subscriptionChoiceSchema.optional().safeParse(rawChoice);
  if (!parsedChoice.success) return { status: 'error', message: parsedChoice.error.issues[0]?.message ?? 'Invalid subscription choice.' };
  if (rawChoice && formData.get('useLocalModelPreset') === 'on') return { status: 'error', message: 'Choose either the local or Claude subscription preset.' };
  const modelPreset = rawChoice ? 'claude' : formData.get('modelPreset') === 'hosted' ? 'hosted' : 'local';

  try {
    await assertWithinRateLimit('universe_draft_create', user.id);
  } catch (error) {
    if (error instanceof RateLimitExceededError) {
      return { status: 'error', message: error.message };
    }
    throw error;
  }

  let draftId: string;

  try {
    const { pitch: world } = await readWorldPitch(
      {
        apiKey: resolvePlatformApiKey().key,
        usage: createUsageRecorder(null, user.id),
        budget: createBudgetGuard(null, user.id),
      },
      pitch.trim(),
      resolveCreationPreset(modelPreset, parsedChoice.data),
    );

    const draft = await createDraft(user.id, {
      name: world.universeName,
      // Optional by design: with nothing pasted the researcher works from the
      // world's name alone, which is the whole point of the one-sentence flow.
      ...(typeof sourceText === 'string' && sourceText.trim().length > 0
        ? { sourceText: sourceText.trim() }
        : {}),
      // Every research stage runs on this preset; see runStage.
      modelPreset,
      ...(parsedChoice.data ? { subscriptionChoice: parsedChoice.data } : {}),
    });

    draftId = draft.id;
  } catch (error) {
    return {
      status: 'error',
      message: error instanceof Error ? error.message : 'Could not work out which world this is.',
    };
  }

  // Outside the try — `redirect` signals by throwing, so calling it inside
  // one risks the catch swallowing the navigation.
  redirect(`/universes/${draftId}/review`);
}
