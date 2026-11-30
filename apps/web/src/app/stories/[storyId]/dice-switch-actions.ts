'use server';

import { revalidatePath } from 'next/cache';

import { requireUser } from '@/lib/auth';
import { setStoryDiceEnabled } from '@/lib/engine/dice-switch';
import { InsufficientRoleError } from '@/lib/engine/membership';

export type DiceSwitchState = { status: 'ok' | 'error'; message: string };

/** Owner/GM: turns dice on or off for this story. Off keeps the model, config and past rolls. */
export async function setDiceEnabledAction(storyId: string, enabled: unknown): Promise<DiceSwitchState> {
  const user = await requireUser();
  if (typeof enabled !== 'boolean' || typeof storyId !== 'string' || storyId.length === 0) {
    return { status: 'error', message: 'Invalid dice setting.' };
  }
  try {
    await setStoryDiceEnabled(storyId, user.id, enabled);
  } catch (error) {
    if (error instanceof InsufficientRoleError) return { status: 'error', message: 'Only the owner or a GM can change dice.' };
    return { status: 'error', message: 'Could not save the dice setting.' };
  }
  revalidatePath(`/stories/${storyId}`);
  revalidatePath(`/stories/${storyId}/settings`);
  revalidatePath(`/stories/${storyId}/chapters`);
  return { status: 'ok', message: enabled ? 'Dice is on.' : 'Dice is off. Settings and past rolls are kept.' };
}
