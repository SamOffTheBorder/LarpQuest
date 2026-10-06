/**
 * Plain-language vocabulary for the eleven entity-field primitives.
 *
 * The engine's field types (`standing_map`, `capability_list`, ...) are a
 * data-modeling vocabulary. They are correct, and they are what the schema
 * and the database store — but they are not what a GM authoring a world
 * should have to read or choose between. This module is the single place
 * that translates a `FieldType` into words a person can act on.
 *
 * Every user-facing surface that names a field type reads from here, so the
 * wording cannot drift between the entity page, the schema editor, and the
 * AI-proposed schema diff. `character-story-preset.tsx` previously carried
 * its own inline translation for three of the eleven types; it now reads
 * this table instead.
 *
 * This is a fixed lookup keyed by field type — never a branch on genre,
 * universe, or media type, and no engine behavior depends on it. It is
 * presentation only.
 */

import type { FieldType } from '@/lib/engine/schema';

export interface FieldVocabularyEntry {
  /** Two or three words naming the field type as a person would say it. */
  readonly noun: string;
  /** One sentence on what the field is for, written to the GM. */
  readonly description: string;
  /** A concrete example of this field in use, to make the noun legible. */
  readonly example: string;
}

export const FIELD_VOCABULARY: Record<FieldType, FieldVocabularyEntry> = {
  string: {
    noun: 'Short text',
    description: 'A single line of text, for a name, a title, or a short label.',
    example: 'Title — "Rokudaime Hokage"',
  },
  text: {
    noun: 'Long text',
    description: 'A paragraph or more of prose, for history, description, or notes.',
    example: 'Backstory — "Exiled from the village at twelve, Kaito..."',
  },
  enum: {
    noun: 'Story choice',
    description: 'One option picked from a fixed list you define.',
    example: 'Village — Leaf, Sand, Mist, Stone, or Cloud',
  },
  number: {
    noun: 'Number',
    description: 'A plain number, optionally with a smallest and largest allowed value.',
    example: 'Age — 27',
  },
  resource: {
    noun: 'Tracked pool',
    description: 'A pool that rises and falls during play, with a maximum it refills toward.',
    example: 'Chakra — 340 / 400',
  },
  capability_list: {
    noun: 'Abilities',
    description: 'What this character can do, each with its own progression status.',
    example: 'Shadow Clone Jutsu — mastered',
  },
  relationship_map: {
    noun: 'Relationships',
    description: 'How this character relates to other characters, one entry each.',
    example: 'Kaito — "sworn rival since the chunin exams"',
  },
  knowledge_set: {
    noun: 'What they know',
    description: 'Facts this character has learned, so the story can track who knows what.',
    example: 'Knows the Hokage survived the attack',
  },
  standing_map: {
    noun: 'How others regard them',
    description: 'This character\'s standing with factions or groups, one entry each.',
    example: 'Leaf Village — "trusted", Sand — "wanted"',
  },
  tag_list: {
    noun: 'Tags',
    description: 'A short list of keywords or traits attached to this character.',
    example: 'Traits — reckless, loyal, sleep-deprived',
  },
  reference: {
    noun: 'Link to another entity',
    description: 'Points at another character, place, or thing in this world.',
    example: 'Home village — Konohagakure',
  },
};

/** The plain-language noun for a field type. */
export function fieldTypeNoun(type: FieldType): string {
  return FIELD_VOCABULARY[type].noun;
}

/** The one-sentence explanation for a field type. */
export function fieldTypeDescription(type: FieldType): string {
  return FIELD_VOCABULARY[type].description;
}

/** A concrete example of a field type in use. */
export function fieldTypeExample(type: FieldType): string {
  return FIELD_VOCABULARY[type].example;
}
