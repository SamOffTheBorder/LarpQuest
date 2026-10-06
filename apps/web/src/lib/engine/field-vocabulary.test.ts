import { describe, expect, it } from 'vitest';

import { FIELD_VOCABULARY, fieldTypeNoun } from '@/lib/engine/field-vocabulary';
import { fieldSchema } from '@/lib/engine/schema';

/** Every field primitive the schema accepts, read off the discriminated union
 * rather than restated here — a new primitive fails these tests until it is
 * given plain-language wording. */
const SCHEMA_FIELD_TYPES = fieldSchema.options.map((option) => option.shape.type.value);

describe('field vocabulary', () => {
  it('covers every field primitive the schema defines', () => {
    for (const type of SCHEMA_FIELD_TYPES) {
      expect(FIELD_VOCABULARY[type], `missing vocabulary for "${type}"`).toBeDefined();
    }
  });

  it('defines no wording for a type the schema does not have', () => {
    for (const type of Object.keys(FIELD_VOCABULARY)) {
      expect(SCHEMA_FIELD_TYPES, `stale vocabulary for "${type}"`).toContain(type);
    }
  });

  it('never leaks a raw snake_case type name into user-facing wording', () => {
    for (const [type, entry] of Object.entries(FIELD_VOCABULARY)) {
      expect(entry.noun, `"${type}" noun leaks the raw type`).not.toContain('_');
      expect(entry.noun.length, `"${type}" noun is empty`).toBeGreaterThan(0);
      expect(entry.description.length, `"${type}" description is empty`).toBeGreaterThan(0);
      expect(entry.example.length, `"${type}" example is empty`).toBeGreaterThan(0);
    }
  });

  it('gives each primitive a distinct noun so two types never read alike', () => {
    const nouns = SCHEMA_FIELD_TYPES.map((type) => fieldTypeNoun(type));
    expect(new Set(nouns).size).toBe(nouns.length);
  });
});
