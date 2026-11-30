import { z } from 'zod';

/**
 * The player-safe view of a story's premise.
 *
 * `stories.world_ledger.premise` is written by `approvePremise` (resolved
 * from the reviewed premise document) or by the GM premise editor. It can hold
 * GM-only material: a cast member's `privateTrigger` and the hooks' gates. This
 * module is the single named reader for member-facing surfaces. It is an
 * ALLOWLIST: every output field is read and validated individually and the
 * result object is built field by field. The stored object is never copied and
 * pruned, so a field added to the ledger later stays hidden until it is added
 * here on purpose.
 *
 * Pure: no server dependency, so it can run in a server component or a test.
 */

export const PUBLIC_PREMISE_TEXT_KEYS = ['tldr', 'setting', 'openingSituation', 'toneGuidance'] as const;

export interface PublicPremise {
  title: string | null;
  tldr: string | null;
  setting: string | null;
  openingSituation: string | null;
  toneGuidance: string | null;
  cast: { name: string; description: string }[];
}

const textSchema = z.string().trim().min(1).max(20_000);
const castItemSchema = z.object({
  name: z.string().trim().min(1),
  description: z.string().trim().min(1),
});

function readText(source: Record<string, unknown>, key: string): string | null {
  const parsed = textSchema.safeParse(source[key]);
  return parsed.success ? parsed.data : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Member-safe premise from a story's `world_ledger`, or null when there is
 * nothing displayable (no premise, malformed premise, or every section
 * rejected/empty). Sections the owner rejected are absent from the ledger, so
 * they are absent here too. Never throws.
 */
export function publicPremise(worldLedger: unknown): PublicPremise | null {
  if (!isRecord(worldLedger) || !isRecord(worldLedger.premise)) return null;
  const premise = worldLedger.premise;

  const cast: PublicPremise['cast'] = [];
  if (Array.isArray(premise.cast)) {
    for (const item of premise.cast) {
      const parsed = castItemSchema.safeParse(item);
      // Only the two allowlisted fields are copied out of the parsed item.
      if (parsed.success) cast.push({ name: parsed.data.name, description: parsed.data.description });
    }
  }

  const result: PublicPremise = {
    title: readText(premise, 'title'),
    tldr: readText(premise, 'tldr'),
    setting: readText(premise, 'setting'),
    openingSituation: readText(premise, 'openingSituation'),
    toneGuidance: readText(premise, 'toneGuidance'),
    cast,
  };

  const hasContent =
    result.tldr !== null ||
    result.setting !== null ||
    result.openingSituation !== null ||
    result.toneGuidance !== null ||
    cast.length > 0;
  return hasContent ? result : null;
}

/** A short blurb for small surfaces: the tldr, else the start of the setting. */
export function premiseBlurb(premise: PublicPremise | null, maxLength = 280): string | null {
  const text = premise?.tldr ?? premise?.setting ?? null;
  if (text === null) return null;
  return text.length <= maxLength ? text : `${text.slice(0, maxLength).trimEnd()}…`;
}
