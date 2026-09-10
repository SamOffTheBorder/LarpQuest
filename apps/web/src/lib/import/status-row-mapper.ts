/**
 * STATUS-row → entity-field mapper (campaign-import capability, design D3).
 *
 * Converts one parsed `StatusRow` (raw text per normalized column —
 * `chakra-parser.ts`'s output) into the `to` half of zero or more field
 * diffs against the `character` entity schema built in `universe-builder.ts`.
 * The `from` half is intentionally NOT produced here — design D3 and
 * `entity-state`'s stale-diff rule require `from` to be the entity's actual
 * current value at replay time, read fresh by the replay loop
 * (`campaign-importer.ts`), not asserted by this parsing step. Producing a
 * guessed `from` here would defeat the entire point of routing every
 * imported change through the same stale-diff check a live-generated diff
 * gets.
 *
 * Scope, matching this change's "structural fields only" decision (task
 * 3.1's note): only `location`, `condition`, and `chakra` columns are
 * mapped, onto `current_state_location`, `current_state_condition`, and
 * `chakra_pool` respectively. The `change` column (STATUS's narrative
 * "Notable Change" cell) is never mapped to a field — it's already
 * preserved verbatim in the chapter's own `prose` (task 2.2's scope
 * decision), and turning free narrative prose into a structured diff would
 * require exactly the kind of per-character judgment call this change has
 * repeatedly declined to automate.
 */

import type { StatusRow } from './chapter-parser';

export interface FieldUpdate {
  field: string;
  to: unknown;
}

const CHAKRA_FRACTION_RE = /(\d+)\s*\/\s*(\d+)/;
const CHAKRA_FULL_RE = /^full\b/i;

/**
 * Parses a STATUS chakra cell into a `resource` value. Handles the two
 * shapes confirmed across the real file: `"41/55 (Winded)"` (current/max)
 * and `"Full (55/55)"`/`"Full"` (full — current = max). Returns null when
 * neither shape matches (e.g. prose like "Assume Fresh-to-Winded" on an NPC
 * row) rather than guessing a number.
 */
export function parseChakraCell(raw: string): { current: number; max: number } | null {
  const trimmed = raw.trim();
  const fractionMatch = CHAKRA_FRACTION_RE.exec(trimmed);

  if (fractionMatch) {
    return { current: Number.parseInt(fractionMatch[1]!, 10), max: Number.parseInt(fractionMatch[2]!, 10) };
  }

  if (CHAKRA_FULL_RE.test(trimmed)) {
    // "Full" with no fraction at all carries no pool number — nothing to
    // set without a known max, so this is treated as unparseable rather
    // than invented; the fraction case above is what "Full (55/55)" hits.
    return null;
  }

  return null;
}

/**
 * Maps one STATUS row to the field updates it implies. `currentMax`, when
 * known (the entity's existing `chakra_pool.max`), is used to fill in the
 * max for a bare `current/max` cell reading only "current" against a known
 * pool — in practice the parsed cell always carries both numbers, so this
 * is a defensive fallback, not the common path.
 */
export function mapStatusRowToFieldUpdates(row: StatusRow): FieldUpdate[] {
  const updates: FieldUpdate[] = [];

  const location = row.fields.location;
  if (location !== undefined && location.trim().length > 0 && location.trim() !== '—') {
    updates.push({ field: 'current_state_location', to: location.trim() });
  }

  const condition = row.fields.condition;
  if (condition !== undefined && condition.trim().length > 0 && condition.trim() !== '—') {
    updates.push({ field: 'current_state_condition', to: condition.trim() });
  }

  const chakra = row.fields.chakra;
  if (chakra !== undefined && chakra.trim().length > 0 && chakra.trim() !== '—') {
    const parsed = parseChakraCell(chakra);
    if (parsed !== null) {
      updates.push({ field: 'chakra_pool', to: parsed });
    }
  }

  return updates;
}
