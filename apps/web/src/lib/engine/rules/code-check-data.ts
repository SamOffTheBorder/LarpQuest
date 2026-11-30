/**
 * Status vocabulary for the deterministic validator pre-checks
 * (model-call-reduction, slice 1). Pure data, keyed by status vocabulary and
 * never by universe, genre or media type. Matching is whole-value and
 * case-insensitive (see code-checks.ts); a value that merely contains one of
 * these words never matches.
 */

/** An entity whose `status` equals one of these cannot take a deliberate action. */
export const TERMINAL_ENTITY_STATUS_TERMS: readonly string[] = [
  'dead',
  'deceased',
  'killed',
  'slain',
  'incapacitated',
  'unconscious',
  'comatose',
];

/** An entity whose `status` equals one of these stays destroyed. */
export const DESTROYED_STATUS_TERMS: readonly string[] = [
  'destroyed',
  'ruined',
  'demolished',
  'razed',
  'obliterated',
  'shattered',
];
