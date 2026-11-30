/**
 * Raw stored premise prose sections, for the GM-only editor prefill.
 *
 * Unlike `publicPremise` this applies no length filter and drops nothing that
 * is a string, so the editor shows exactly what is stored. NEVER pass the
 * result to a member-facing surface; it exists only for the GM editor.
 * Pure: no server dependency.
 */

export const PREMISE_EDIT_KEYS = ['tldr', 'setting', 'openingSituation', 'toneGuidance'] as const;

export type PremiseSections = Record<(typeof PREMISE_EDIT_KEYS)[number], string>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function rawPremiseSections(worldLedger: unknown): PremiseSections {
  const premise =
    isRecord(worldLedger) && isRecord(worldLedger.premise) ? worldLedger.premise : {};
  const out = {} as PremiseSections;
  for (const key of PREMISE_EDIT_KEYS) {
    const value = premise[key];
    out[key] = typeof value === 'string' ? value : '';
  }
  return out;
}
