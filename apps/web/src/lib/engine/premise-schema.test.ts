import { describe, expect, it } from 'vitest';

import {
  effectiveContent,
  fromGenerated,
  isPinned,
  keptCast,
  premiseInputSchema,
  type GeneratedPremise,
} from '@/lib/engine/premise-schema';

/**
 * The premise schemas.
 *
 * Two invariants matter most here. An edit is stored *alongside* the
 * generated content rather than replacing it, so the model's original stays
 * recoverable. And the intent schema captures only open text and numbers —
 * there is no genre field for anything downstream to branch on.
 */

const validIntent = {
  pitch: 'A heist that goes wrong in the first ninety seconds.',
  contentRating: 'teen' as const,
};

const generated: GeneratedPremise = {
  title: 'The Long Fall',
  tldr: 'A crew takes one last job.',
  setting: 'A city built vertically, in perpetual rain.',
  openingSituation: 'The vault door closes early, with three of them inside.',
  cast: [
    { name: 'Vesper', type: 'character', role: 'fixer', description: 'Runs the crew.', capabilities: [] },
    { name: 'Tan', type: 'character', role: 'infiltrator', description: 'Gets inside.', capabilities: [] },
    { name: 'Ord', type: 'character', role: 'driver', description: 'Gets them out.', capabilities: [] },
  ],
  hooks: [{ description: 'Someone tipped off the arcology.', gate: '' }],
  toneGuidance: 'Wry and tense. Never grim for its own sake.',
};

describe('premiseInputSchema', () => {
  it('accepts a pitch alone and defaults the optional fields', () => {
    const parsed = premiseInputSchema.parse(validIntent);

    expect(parsed.pitch).toBe(validIntent.pitch);
    expect(parsed.settingSketch).toBe('');
    expect(parsed.castSize).toBe(3);
    expect(parsed.universeId).toBeNull();
  });

  it('accepts a setting sketch with no pitch', () => {
    const parsed = premiseInputSchema.parse({
      settingSketch: 'A generation ship that stopped accelerating.',
      contentRating: 'teen',
    });

    expect(parsed.settingSketch).toContain('generation ship');
  });

  it('rejects intent with neither a pitch nor a setting sketch', () => {
    const result = premiseInputSchema.safeParse({ contentRating: 'teen', toneNotes: 'bleak' });

    expect(result.success).toBe(false);
  });

  it('rejects a cast size outside the supported range', () => {
    expect(premiseInputSchema.safeParse({ ...validIntent, castSize: 0 }).success).toBe(false);
    expect(premiseInputSchema.safeParse({ ...validIntent, castSize: 9 }).success).toBe(false);
    expect(premiseInputSchema.safeParse({ ...validIntent, castSize: 8 }).success).toBe(true);
  });

  it('coerces a form-submitted cast size string', () => {
    expect(premiseInputSchema.parse({ ...validIntent, castSize: '5' }).castSize).toBe(5);
  });

  it('defaults useLocalModelPreset to false and accepts an explicit true', () => {
    expect(premiseInputSchema.parse(validIntent).useLocalModelPreset).toBe(false);
    expect(
      premiseInputSchema.parse({ ...validIntent, useLocalModelPreset: true }).useLocalModelPreset,
    ).toBe(true);
  });

  it('defaults modelConfig to an empty map and accepts per-role overrides', () => {
    expect(premiseInputSchema.parse(validIntent).modelConfig).toEqual({});
    expect(
      premiseInputSchema.parse({
        ...validIntent,
        modelConfig: { premise: 'anthropic/claude-sonnet-4.5', narrator: 'x-ai/grok-4' },
      }).modelConfig,
    ).toEqual({ premise: 'anthropic/claude-sonnet-4.5', narrator: 'x-ai/grok-4' });
  });

  it('rejects an unknown role in modelConfig', () => {
    expect(
      premiseInputSchema.safeParse({ ...validIntent, modelConfig: { not_a_role: 'x/y' } }).success,
    ).toBe(false);
  });
});

describe('readCreationModelConfig', () => {
  it('keeps tier choices above all-free preset entries and explicit overrides above both', async () => {
    const { readCreationModelConfig } = await import('@/lib/engine/premise-schema');
    const fields: Record<string, string> = {
      'tier.judge': 'custom/judge', 'preset.moderator': 'openrouter/free',
      'preset.narrator': 'openrouter/free', 'model.validator': 'custom/validator',
    };
    expect(readCreationModelConfig((name) => fields[name] ?? null)).toEqual({
      validator: 'custom/validator', narrator: 'openrouter/free', tiers: { judge: 'custom/judge' },
    });
  });
  it('collects model.<role> fields, trims them, and skips blanks', async () => {
    const { readCreationModelConfig } = await import('@/lib/engine/premise-schema');
    const fields: Record<string, string> = {
      'model.premise': ' anthropic/claude-sonnet-4.5 ',
      'model.narrator': 'x-ai/grok-4',
      'model.validator': '',
      pitch: 'ignored',
    };

    expect(readCreationModelConfig((name) => fields[name] ?? null)).toEqual({
      premise: 'anthropic/claude-sonnet-4.5',
      narrator: 'x-ai/grok-4',
    });
  });

  it('returns an empty object when nothing is picked', async () => {
    const { readCreationModelConfig } = await import('@/lib/engine/premise-schema');
    expect(readCreationModelConfig(() => null)).toEqual({});
  });
});

describe('fromGenerated', () => {
  it('wraps every section as pending and keeps every cast member', () => {
    const document = fromGenerated(generated);

    expect(document.tldr.status).toBe('pending');
    expect(document.cast.status).toBe('pending');
    expect(document.cast.content.every((member) => member.kept)).toBe(true);
    expect(document.title).toBe('The Long Fall');
  });

  it('carries hooks through as description/gate pairs', () => {
    const document = fromGenerated(generated);

    expect(document.hooks.content).toEqual([
      { description: 'Someone tipped off the arcology.', gate: '' },
    ]);
  });
});

describe('premiseCastMemberSchema — operable fields', () => {
  it('parses a cast member with every operable field present', async () => {
    const { premiseCastMemberSchema } = await import('@/lib/engine/premise-schema');

    const member = premiseCastMemberSchema.parse({
      name: 'Vesper',
      type: 'character',
      role: 'fixer',
      description: 'Runs the crew.',
      capabilities: [{ name: 'Reads a room', limit: 'Only face to face.' }],
      refusal: 'Never leaves a crew member behind.',
      tell: 'Taps two fingers on her thigh.',
      privateTrigger: { summary: 'She learns the truth.', trigger: 'The informant is unmasked.' },
    });

    expect(member.capabilities).toHaveLength(1);
    expect(member.refusal).toBe('Never leaves a crew member behind.');
    expect(member.tell).toBe('Taps two fingers on her thigh.');
    expect(member.privateTrigger).toEqual({
      summary: 'She learns the truth.',
      trigger: 'The informant is unmasked.',
    });
  });

  it('defaults every operable field when absent', async () => {
    const { premiseCastMemberSchema } = await import('@/lib/engine/premise-schema');

    const member = premiseCastMemberSchema.parse({
      name: 'Tan',
      type: 'character',
      role: 'infiltrator',
      description: 'Gets inside.',
    });

    expect(member.capabilities).toEqual([]);
    expect(member.refusal).toBeUndefined();
    expect(member.tell).toBeUndefined();
    expect(member.privateTrigger).toBeUndefined();
  });

  it('rejects more than the maximum number of capabilities', async () => {
    const { premiseCastMemberSchema, MAX_CAPABILITIES } = await import('@/lib/engine/premise-schema');

    const tooMany = Array.from({ length: MAX_CAPABILITIES + 1 }, (_, i) => ({
      name: `Capability ${i}`,
      limit: 'Some limit.',
    }));

    expect(
      premiseCastMemberSchema.safeParse({
        name: 'Vesper',
        type: 'character',
        role: 'fixer',
        description: 'Runs the crew.',
        capabilities: tooMany,
      }).success,
    ).toBe(false);
  });
});

describe('hooks — gate-shaped and legacy-string compatible', () => {
  it('parses a hook with description and gate', () => {
    const document = fromGenerated({
      ...generated,
      hooks: [{ description: 'A debt comes due.', gate: 'The creditor shows up in person.' }],
    });

    expect(document.hooks.content).toEqual([
      { description: 'A debt comes due.', gate: 'The creditor shows up in person.' },
    ]);
  });

  it('upgrades a legacy bare-string hook to a gate-shaped one on read', async () => {
    const { premiseDocumentSchema } = await import('@/lib/engine/premise-schema');
    const base = fromGenerated(generated);

    const legacy = premiseDocumentSchema.parse({
      ...base,
      hooks: { status: 'pending', content: ['An old-shape hook with no gate.'] },
    });

    expect(legacy.hooks.content).toEqual([
      { description: 'An old-shape hook with no gate.', gate: '' },
    ]);
  });
});

describe('effectiveContent', () => {
  it('returns generated content when the section is untouched', () => {
    const document = fromGenerated(generated);

    expect(effectiveContent(document, 'tldr')).toBe('A crew takes one last job.');
  });

  it('prefers the edit while leaving the original recoverable', () => {
    const base = fromGenerated(generated);
    const document = {
      ...base,
      tldr: { status: 'edited' as const, content: base.tldr.content, editedContent: 'Mine now.' },
    };

    expect(effectiveContent(document, 'tldr')).toBe('Mine now.');
    expect(document.tldr.content).toBe('A crew takes one last job.');
  });
});

describe('isPinned', () => {
  it('treats accepted and edited as settled, pending and rejected as open', () => {
    expect(isPinned('accepted')).toBe(true);
    expect(isPinned('edited')).toBe(true);
    expect(isPinned('pending')).toBe(false);
    expect(isPinned('rejected')).toBe(false);
  });
});

describe('keptCast', () => {
  it('returns every member of an untouched cast', () => {
    expect(keptCast(fromGenerated(generated))).toHaveLength(3);
  });

  it('omits cut members while retaining them in the document', () => {
    const base = fromGenerated(generated);
    const cut = base.cast.content.map((member, index) =>
      index === 1 ? { ...member, kept: false } : member,
    );
    const document = {
      ...base,
      cast: { status: 'edited' as const, content: base.cast.content, editedContent: cut },
    };

    expect(keptCast(document).map((member) => member.name)).toEqual(['Vesper', 'Ord']);
    // Cut, not deleted — the cut stays reversible.
    expect(document.cast.editedContent).toHaveLength(3);
  });

  it('returns nothing when the whole cast section was rejected', () => {
    const base = fromGenerated(generated);
    const document = { ...base, cast: { ...base.cast, status: 'rejected' as const } };

    expect(keptCast(document)).toEqual([]);
  });
});
