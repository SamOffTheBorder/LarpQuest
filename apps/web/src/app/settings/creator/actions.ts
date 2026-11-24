'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { requireUser } from '@/lib/auth';
import { ProfileRequiredError, setCreatorEnabled } from '@/lib/engine/profiles';
import { parseForm } from '@/app/stories/[storyId]/creator-form';

export type CreatorSwitchResult = { status: 'ok' | 'error'; enabled?: boolean; message: string };

// The only field is the state the switch should move to. The account is always the signed-in user.
const switchSchema = z.strictObject({ enabled: z.enum(['true', 'false']) });

export async function setCreatorEnabledAction(formData: FormData): Promise<CreatorSwitchResult> {
  const user = await requireUser();

  const parsed = parseForm(formData, switchSchema);
  if (parsed === null) {
    return { status: 'error', message: 'That request was not valid. Reload the page and try again.' };
  }

  try {
    const enabled = await setCreatorEnabled(user.id, parsed.enabled === 'true');
    revalidatePath('/settings/creator');
    return {
      status: 'ok',
      enabled,
      message: enabled ? 'Creator mode is on.' : 'Creator mode is off.',
    };
  } catch (error) {
    if (error instanceof ProfileRequiredError) {
      return { status: 'error', message: 'Choose a username on the Account page first, then try again.' };
    }
    return { status: 'error', message: 'Something went wrong and nothing was changed. Try again in a moment.' };
  }
}
