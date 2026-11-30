import { z } from 'zod';

/**
 * Per-story dice switch: `stories.turn_config.dice.enabled`. A feature flag
 * read from story config (not a genre, universe or media branch). Missing,
 * malformed or anything but a literal `true` means off, so every story that
 * predates the switch is off. Call this at entry points (pages, server actions,
 * the engine's input assembly); never inside the dice engine itself.
 */
const diceFlagSchema = z.object({ dice: z.object({ enabled: z.boolean() }).passthrough() }).passthrough();

export function isDiceEnabled(turnConfig: unknown): boolean {
  const parsed = diceFlagSchema.safeParse(turnConfig);
  return parsed.success && parsed.data.dice.enabled === true;
}

export const DICE_OFF_MESSAGE = 'Dice is turned off for this story';
