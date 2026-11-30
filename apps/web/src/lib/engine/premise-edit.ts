import 'server-only';

import { z } from 'zod';

import { requireRole } from '@/lib/engine/membership';
import { PREMISE_EDIT_KEYS } from '@/lib/engine/premise-sections';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { toJson } from '@/lib/supabase/json';

/**
 * GM premise editor persistence.
 *
 * Edits only the four prose sections of `stories.world_ledger.premise`. The
 * title, cast, hooks and every other ledger key are left exactly as stored.
 *
 * NOTE: the narrator reads `world_ledger` (see `context.ts`, "World Ledger"
 * section), so these edits also steer narration, not just what members read.
 *
 * No `entity_history` row: this is story configuration, not entity state.
 * Instead the `apply_premise_edit` RPC writes the ledger change and a
 * `story_plan_edits` before/after row (premise subtree only) in one
 * transaction.
 *
 * Concurrency: read-merge-write guarded by an optimistic `updated_at` check
 * (the column is bumped by trigger). The RPC repeats the check under a row
 * lock and reports a conflict, so a concurrent canon edit or advisor apply is
 * never silently overwritten.
 *
 * Stale form: when the form's original prefill values are supplied, a changed
 * section whose stored value no longer equals its original also conflicts, so
 * a write made while the form was open is not reverted.
 *
 * Length cap: only sections the GM actually changed are validated. A stored
 * section longer than the cap (generated sections have no cap) is left alone
 * when untouched, so it cannot make every save fail.
 */

const section = z.string().trim().max(8_000);

const inputSchema = z.object({
  tldr: z.string(),
  setting: z.string(),
  openingSituation: z.string(),
  toneGuidance: z.string(),
});

export const premiseEditSchema = z.object({
  tldr: section,
  setting: section,
  openingSituation: section,
  toneGuidance: section,
});

export type PremiseEditInput = z.infer<typeof premiseEditSchema>;

export class PremiseEditError extends Error {}

export const PREMISE_CONFLICT_MESSAGE =
  'The story changed while you were editing; reload and try again.';

/** Typed conflict: the story row changed between the read and the write. */
export class PremiseEditConflictError extends PremiseEditError {
  constructor() {
    super(PREMISE_CONFLICT_MESSAGE);
    this.name = 'PremiseEditConflictError';
  }
}

/** Browsers submit textarea newlines as CRLF; compare and store LF. */
function normalize(text: string): string {
  return text.replace(/\r\n?/g, '\n').trim();
}

/** Set the premise prose sections. An empty string removes that section. */
export async function setPremiseSections(
  storyId: string,
  userId: string,
  input: unknown,
  originals?: unknown,
): Promise<void> {
  await requireRole(storyId, userId, ['owner', 'gm']);

  const parsedInput = inputSchema.safeParse(input);
  if (!parsedInput.success) {
    throw new PremiseEditError('Premise sections must be text.');
  }

  // The values the form was prefilled with. When given, a section the GM
  // changed conflicts if the stored value no longer equals its original.
  const parsedOriginals = originals === undefined ? null : inputSchema.safeParse(originals);
  if (parsedOriginals && !parsedOriginals.success) {
    throw new PremiseEditError('Premise sections must be text.');
  }
  const original = parsedOriginals?.success ? parsedOriginals.data : null;

  const client = createServiceRoleClient();
  const { data, error } = await client
    .from('stories')
    .select('world_ledger, updated_at')
    .eq('id', storyId)
    .single();
  if (error || !data) throw new PremiseEditError('Story not found.');

  const ledger =
    data.world_ledger !== null && typeof data.world_ledger === 'object' && !Array.isArray(data.world_ledger)
      ? (data.world_ledger as Record<string, unknown>)
      : {};
  const existing =
    ledger.premise !== null && typeof ledger.premise === 'object' && !Array.isArray(ledger.premise)
      ? (ledger.premise as Record<string, unknown>)
      : {};

  const premise: Record<string, unknown> = { ...existing };
  let changed = false;
  for (const key of PREMISE_EDIT_KEYS) {
    const submitted = normalize(parsedInput.data[key]);
    const stored = typeof existing[key] === 'string' ? normalize(existing[key] as string) : '';
    if (original) {
      // Changed means different from what the form showed. Untouched sections
      // keep whatever is stored now, even if another writer changed them.
      const shown = normalize(original[key]);
      if (submitted === shown) continue;
      if (stored !== shown) throw new PremiseEditConflictError();
    } else if (submitted === stored) {
      continue; // untouched: keep exactly as stored
    }

    const checked = section.safeParse(submitted);
    if (!checked.success) {
      throw new PremiseEditError('Premise sections must be text of at most 8,000 characters each.');
    }
    changed = true;
    if (submitted === '') delete premise[key];
    else premise[key] = submitted;
  }

  // Nothing changed: no write and no history row.
  if (!changed) return;

  const { data: outcome, error: rpcError } = await client.rpc('apply_premise_edit', {
    p_story_id: storyId,
    p_user_id: userId,
    p_expected_updated_at: data.updated_at,
    p_premise: toJson(premise),
  });
  if (rpcError) throw new PremiseEditError('Could not save the premise.');
  if (outcome === 'conflict') throw new PremiseEditConflictError();
}
