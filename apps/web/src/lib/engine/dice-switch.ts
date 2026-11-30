import 'server-only';

import { z } from 'zod';

import { isDiceEnabled } from '@/lib/engine/dice-enabled';
import { requireRole } from '@/lib/engine/membership';
import { toJson } from '@/lib/supabase/json';
import { createServiceRoleClient } from '@/lib/supabase/server';

/** Reads `stories.turn_config.dice.enabled`. Missing story, missing or invalid config: off. */
export async function getStoryDiceEnabled(storyId: string): Promise<boolean> {
  const { data, error } = await createServiceRoleClient().from('stories').select('turn_config').eq('id', storyId).maybeSingle();
  if (error) throw new Error(`Failed to read story turn_config: ${error.message}`);
  return data !== null && isDiceEnabled(data.turn_config);
}

/**
 * Owner/GM only. Merges `dice.enabled` into turn_config and leaves every other
 * dice key (hiddenAudience) and the stored resolution model, config and past
 * rolls untouched: turning dice off deletes nothing.
 */
export async function setStoryDiceEnabled(storyId: string, actorId: string, enabled: boolean): Promise<void> {
  const parsed = z.boolean().parse(enabled);
  await requireRole(storyId, actorId, ['owner', 'gm']);
  const db = createServiceRoleClient();
  const { data, error } = await db.from('stories').select('turn_config').eq('id', storyId).maybeSingle();
  if (error) throw new Error(`Failed to read story turn_config: ${error.message}`);
  if (data === null) throw new Error('Story not found.');
  // A non-object turn_config or dice value throws (ZodError) rather than being overwritten.
  const current = z.record(z.string(), z.unknown()).parse(data.turn_config ?? {});
  const dice = z.record(z.string(), z.unknown()).parse(current.dice ?? {});
  const result = await db.from('stories').update({ turn_config: toJson({ ...current, dice: { ...dice, enabled: parsed } }) }).eq('id', storyId);
  if (result.error) throw new Error(`Failed to update story turn_config: ${result.error.message}`);
}
