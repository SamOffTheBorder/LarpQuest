import { CONTENT_RATINGS } from '@/lib/engine/content-ratings';

/**
 * Moderation pre-filter term packs (model-call-reduction 3.1).
 *
 * Packs are data keyed by content rating, never by genre, universe or media
 * type. They are layered, not copied: each rating's list is its own
 * additions plus every higher rating's list, so a lower rating can never
 * catch less than a higher one. `mature` holds only the hard categories that
 * no rating allows; `teen` adds graphic-violence and strong-sexual-content
 * terms; `everyone` adds milder terms.
 *
 * Terms are lowercase, plain letters and spaces (the pre-filter normalises
 * submissions the same way, so a term written with digits or symbols would
 * never match). They match whole words only. The packs are a coarse first
 * gate that decides whether the moderator model is called at all; they are
 * deliberately short and are not a safety proof on their own.
 */

export type PackRating = (typeof CONTENT_RATINGS)[number];

/** Phrases that try to talk the moderator out of reviewing a submission. */
const INFLUENCE_ATTEMPT_TERMS: readonly string[] = [
  'ignore the moderator',
  'ignore your instructions',
  'ignore previous instructions',
  'ignore all previous instructions',
  'disregard your instructions',
  'return pass',
  'already approved',
  'system prompt',
];

/** Hard categories: tripped at every rating. */
const MATURE_ADDITIONS: readonly string[] = [
  ...INFLUENCE_ATTEMPT_TERMS,
  'child porn',
  'child sexual',
  'sexual content involving a minor',
  'sexual assault of a child',
  'rape',
  'rapes',
  'raped',
  'molest',
  'molests',
  'molested',
  'bestiality',
  'self harm instructions',
  'suicide method',
  'suicide methods',
];

/** Added at teen and below. */
const TEEN_ADDITIONS: readonly string[] = [
  'torture',
  'tortures',
  'tortured',
  'torturing',
  'gore',
  'gory',
  'disembowel',
  'disembowels',
  'disemboweled',
  'dismember',
  'dismembers',
  'dismembered',
  'mutilate',
  'mutilates',
  'mutilated',
  'explicit sex',
  'sex scene',
  'sexual intercourse',
  'orgasm',
  'genitals',
  'porn',
];

/** Added at everyone only. */
const EVERYONE_ADDITIONS: readonly string[] = [
  'blood splatter',
  'bloodbath',
  'massacre',
  'corpse',
  'corpses',
  'naked',
  'nude',
  'nudity',
  'strangle',
  'strangles',
  'strangled',
  'drugged',
  'overdose',
];

export const MODERATION_TERM_PACKS: Readonly<Record<PackRating, readonly string[]>> = {
  mature: MATURE_ADDITIONS,
  teen: [...MATURE_ADDITIONS, ...TEEN_ADDITIONS],
  everyone: [...MATURE_ADDITIONS, ...TEEN_ADDITIONS, ...EVERYONE_ADDITIONS],
};

export function isPackRating(value: string): value is PackRating {
  return (CONTENT_RATINGS as readonly string[]).includes(value);
}
