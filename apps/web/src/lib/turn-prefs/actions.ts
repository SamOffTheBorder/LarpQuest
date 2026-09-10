'use server';

import { requireUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import {
  CHARACTER_ACTION_LABELS,
  type CharacterActionLabel,
} from '@/lib/turn-prefs/types';

/**
 * Persist the character-action label style to the signed-in user's
 * user_preferences row. Rejects an out-of-range value rather than writing it.
 */
export async function persistTurnPrefsAction(label: CharacterActionLabel): Promise<void> {
  const user = await requireUser();

  if (!(CHARACTER_ACTION_LABELS as readonly string[]).includes(label)) {
    throw new Error(`Invalid character action label: ${label}`);
  }

  const supabase = await createClient();
  await supabase.from('user_preferences').upsert(
    {
      user_id: user.id,
      character_action_label: label,
    },
    { onConflict: 'user_id' },
  );
}
