import 'server-only';

import { getUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import {
  DEFAULT_CHARACTER_ACTION_LABEL,
  parseCharacterActionLabel,
  type TurnPrefs,
} from '@/lib/turn-prefs/types';

/**
 * The viewing user's turn-panel preferences. Uses getUser() (nullable) rather
 * than requireUser() so it is safe to call from any render path. Never throws
 * — an absent row, absent column, or signed-out visitor yields the default.
 */
export async function getServerTurnPrefs(): Promise<TurnPrefs> {
  const fallback: TurnPrefs = { characterActionLabel: DEFAULT_CHARACTER_ACTION_LABEL };

  const user = await getUser();
  if (user === null) {
    return fallback;
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from('user_preferences')
    .select('character_action_label')
    .eq('user_id', user.id)
    .maybeSingle();

  if (data === null) {
    return fallback;
  }

  return { characterActionLabel: parseCharacterActionLabel(data.character_action_label) };
}
