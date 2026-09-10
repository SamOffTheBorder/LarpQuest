/**
 * Universe builder (campaign-import capability, design D1/D2).
 *
 * Builds the `entity_schema` + `progression_model`/`progression_config` for
 * an imported campaign's universe version. Deterministic, no AI calls (design
 * D4) — this is a fixed mapping from the NarutoLarp rules files' documented
 * conventions (confirmed by reading `rules/universe.md`, `progression.md`,
 * `chakra-tracking.md`, `house-rules.md` directly) onto the engine's eleven
 * schema primitives (`schema.ts`) and the `gated_capability_ladder`
 * progression model registered in section 1 of this change.
 *
 * The cause-tag set below is fixed, not derived by NLP/heuristic
 * extraction from the rules prose — `progression.md`'s "How New Capability
 * Is Earned" section lists five bullet mechanisms in prose form; mapping
 * each to a short tag is an editorial judgment call (the same kind made for
 * this change's own tasks.md wording), not a parseable structure in the
 * source file, so it's declared directly rather than "extracted" by a
 * parser that would just be re-encoding this same judgment less legibly:
 *
 * - "Training under a mentor... with a stated method" -> `training`
 * - "A real mission or fight forcing a technique into existence under
 *   pressure" -> `forced-by-fight`
 * - "Near-death breakthrough" -> `near-death`
 * - "Discovery of a scroll, sealed technique, or inherited clan knowledge"
 *   -> `discovery`
 * - "A summoning contract or bloodline trait surfacing through an actual
 *   in-story trigger" -> `bloodline-trigger`
 */

import type { EntitySchema, Field } from '../engine/schema';
import type { Rule } from '../engine/rules/types';

export const NARUTOLARP_CAUSE_TAGS = [
  'training',
  'forced-by-fight',
  'near-death',
  'discovery',
  'bloodline-trigger',
] as const;

/**
 * The `character` entity type's fields, matching `toEntityData`'s output
 * shape in `entity-sheet-parser.ts` field-for-field. `village_or_team`,
 * `rank`, `age`, and `clan` are free-text `string` fields rather than
 * `enum` — real header values are prose ("Konohagakure — Team 11, with
 * Gino Uzumaki and Rin Kaji, under Hoshiko Amagai (ch. 1)"), not a closed
 * set (confirmed across all 9 real sheets), so an `enum` would reject
 * every one of them.
 */
export function buildNarutoLarpEntitySchema(): EntitySchema {
  const characterFields: Field[] = [
    { key: 'description', label: 'Character Description', type: 'text' },
    { key: 'quick_reference', label: 'Quick Reference', type: 'text' },
    { key: 'identity', label: 'Identity', type: 'text' },
    { key: 'chakra_profile', label: 'Chakra Profile', type: 'text' },
    { key: 'chakra_budget', label: 'Chakra Budget', type: 'text' },
    { key: 'gear', label: 'Gear', type: 'text' },
    { key: 'village_or_team', label: 'Village / Team', type: 'string' },
    { key: 'rank', label: 'Rank', type: 'string' },
    { key: 'age', label: 'Age', type: 'string' },
    { key: 'clan', label: 'Clan', type: 'string' },
    { key: 'jutsu', label: 'Jutsu', type: 'capability_list' },
    // 500 is a headroom ceiling, not a real value: the field-level `max` on
    // a `resource` primitive is a schema-wide cap every entity's own `data`
    // must stay under (see `fieldValueSchema`'s `resource` case in
    // `schema.ts`), and the highest real pool among the 9 character files
    // is David's 120 CP — 500 leaves room for in-story chakra growth
    // without being an unbounded/meaningless ceiling.
    { key: 'chakra_pool', label: 'Chakra Pool', type: 'resource', max: 500 },
    { key: 'relationships', label: 'Relationships', type: 'relationship_map' },
    { key: 'current_state_location', label: 'Location', type: 'string' },
    { key: 'current_state_condition', label: 'Condition', type: 'string' },
    { key: 'current_state_chakra', label: 'Current Chakra', type: 'string' },
    { key: 'current_state_notes', label: 'Current State Notes', type: 'text' },
  ];

  return {
    entity_types: {
      character: { label: 'Character', fields: characterFields },
      faction: {
        label: 'Faction',
        fields: [
          { key: 'description', label: 'Description', type: 'text' },
          { key: 'current_state_notes', label: 'Current State', type: 'text' },
        ],
      },
      location: {
        label: 'Location',
        fields: [
          { key: 'description', label: 'Description', type: 'text' },
          { key: 'current_state_notes', label: 'Current State', type: 'text' },
        ],
      },
    },
  };
}

export function buildNarutoLarpProgressionConfig(): { causeTags: readonly string[] } {
  return { causeTags: NARUTOLARP_CAUSE_TAGS };
}

export const NARUTOLARP_PROGRESSION_MODEL = 'gated_capability_ladder';

/** Assemble every discovered rule source into the canon bible. Keeping path
 * and source text together makes omissions reviewable and handles new files
 * without a Naruto-specific allow-list. */
export function buildCampaignCanonBible(
  rulesFiles: Readonly<Record<string, string>>,
): Record<string, unknown> {
  const ruleFiles = Object.fromEntries(
    Object.entries(rulesFiles)
      .filter(([, content]) => content.trim().length > 0)
      .sort(([left], [right]) => left.localeCompare(right)),
  );
  return Object.keys(ruleFiles).length > 0 ? { rule_files: ruleFiles } : {};
}

/**
 * Keep one reviewable validator rule for every supplied source document.
 * This is intentionally deterministic: importer completeness must not depend
 * on a model or a hand-maintained list of Naruto-specific filenames.
 */
export function buildCampaignValidationRules(
  rulesFiles: Readonly<Record<string, string>>,
): Rule[] {
  return Object.entries(rulesFiles)
    .filter(([, content]) => content.trim().length > 0)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([path, content]) => ({
      id: `campaign-source-${path.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-').replaceAll(/^-|-$/g, '')}`,
      source: 'user' as const,
      severity: 'block' as const,
      check: `Honor the complete campaign rule source from ${path}:\n\n${content}`,
    }));
}
