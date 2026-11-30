import { describe, expect, it, vi } from 'vitest';

import { allowAllBudget } from '@/lib/ai/budget.test-helpers';
import { BASE_FIELD_KEYS } from '@/lib/engine/base-fields';
import { registeredProgressionModels } from '@/lib/engine/progression-models';
import { describeMergeNote, schemaDerivationMergeNotes, schemaDerivationParseNote } from '@/lib/research/merge-notes';
import { buildSchemaDerivationPrompt, SCHEMA_DERIVATION_SYSTEM_PROMPT } from '@/lib/research/prompts';
import { schemaDerivationResultSchema } from '@/lib/research/schemas';

process.env.ENCRYPTION_MASTER_KEY ??= Buffer.alloc(32).toString('base64');
process.env.SUPABASE_SERVICE_ROLE_KEY ??= 'test-service-role-key';
process.env.OPENROUTER_API_KEY ??= 'platform-key';
process.env.NEXT_PUBLIC_SITE_URL ??= 'http://localhost:3000';
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://test.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'test-anon-key';
process.env.WORKER_SECRET ??= 'test-worker-secret-value';

const { callStructured, StructuredOutputError } = await import('@/lib/ai/gateway');

const slug = registeredProgressionModels()[0];

function derivation(overrides: Record<string, unknown> = {}) {
  return {
    entity_schema: {
      entity_types: {
        hero: { label: 'Hero', character_like: true, fields: [{ key: 'rank', type: 'string' }] },
        town: { label: 'Town', character_like: false, fields: [] },
      },
    },
    progression_model: slug,
    progression_config: {},
    ...overrides,
  };
}

describe('schema derivation prompt (profile-character-library 1.4)', () => {
  it('no longer instructs the model to define backstory', () => {
    expect(SCHEMA_DERIVATION_SYSTEM_PROMPT).not.toMatch(/\bbackstory\b[^.]*\b(define|add|include|use)\b/i);
    expect(SCHEMA_DERIVATION_SYSTEM_PROMPT).not.toMatch(/(define|add|include)[^.]*\bbackstory\b[^.]*field/i);
  });

  it('lists every base key as engine-provided and requires character_like', () => {
    for (const key of BASE_FIELD_KEYS) expect(SCHEMA_DERIVATION_SYSTEM_PROMPT).toContain(key);
    expect(SCHEMA_DERIVATION_SYSTEM_PROMPT).toContain('Do not define them');
    expect(SCHEMA_DERIVATION_SYSTEM_PROMPT).toContain('character_like');
  });

  it('builds the progression slug list from the registry', () => {
    for (const model of registeredProgressionModels()) expect(SCHEMA_DERIVATION_SYSTEM_PROMPT).toContain(model);
  });

  it('still builds the user prompt', () => {
    expect(buildSchemaDerivationPrompt({ name: 'Invented' }, {}, null, {})).toContain('Skipped');
  });
});

describe('schema derivation result (profile-character-library 1.4)', () => {
  it('accepts a registered progression_model slug', () => {
    expect(schemaDerivationResultSchema.safeParse(derivation()).success).toBe(true);
  });

  it('rejects an unregistered progression_model slug', () => {
    const result = schemaDerivationResultSchema.safeParse(derivation({ progression_model: 'made_up_model' }));
    expect(result.success).toBe(false);
  });

  it('an unknown slug takes exactly one retry and then a typed error', async () => {
    const bad = JSON.stringify(derivation({ progression_model: 'made_up_model' }));
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: bad } }] })));
    const usage = { record: async () => {} };

    await expect(
      callStructured(
        { apiKey: 'k', fetchImpl: fetchImpl as unknown as typeof fetch, usage, budget: allowAllBudget },
        { role: 'extractor', modelConfig: {}, systemPrompt: 'sys', userPrompt: 'user', schema: schemaDerivationResultSchema, storyId: null },
      ),
    ).rejects.toBeInstanceOf(StructuredOutputError);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});

describe('schemaDerivationMergeNotes', () => {
  it('reports a different-type clash with a base key and describes it', () => {
    const content = derivation({
      entity_schema: {
        entity_types: { hero: { label: 'Hero', character_like: true, fields: [{ key: 'ambitions', type: 'number' }] } },
      },
    });
    const notes = schemaDerivationMergeNotes(content);
    expect(notes).toEqual([{ typeKey: 'hero', fieldKey: 'ambitions', winner: 'base', baseType: 'text', otherType: 'number' }]);
    expect(describeMergeNote(notes[0]!)).toContain('hero.ambitions');
  });

  it('says the draft does not parse instead of showing nothing', () => {
    expect(schemaDerivationParseNote({ nope: true })).toMatch(/does not parse/);
    expect(schemaDerivationParseNote(derivation())).toBeNull();
  });

  it('reports nothing for a clean derivation or unparseable content', () => {
    expect(schemaDerivationMergeNotes(derivation())).toEqual([]);
    expect(schemaDerivationMergeNotes({ nope: true })).toEqual([]);
  });
});
