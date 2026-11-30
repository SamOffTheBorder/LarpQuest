import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { parseClaudeCodeModel, formatClaudeCodeModel, ClaudeCodeModelError, claudeSubscriptionModelConfig } from './roles';

describe('Claude subscription model configuration', () => {
  it('rejects malformed reserved role and tier values at their field paths', () => {
    for (const [input, path] of [[{ narrator: 'claude-code/' }, ['narrator']], [{ tiers: { writer: 'claude-code/sonnet@turbo' } }, ['tiers', 'writer']]] as const) {
      const result = modelConfigSchema.safeParse(input);
      expect(result.success).toBe(false);
      if (!result.success) expect(result.error.issues).toContainEqual(expect.objectContaining({ path, message: 'Invalid Claude subscription model.' }));
    }
    expect(modelConfigSchema.safeParse({ narrator: 'claude-code/sonnet@high', tiers: { writer: 'claude-code/opus' } }).success).toBe(true);
    expect(modelConfigSchema.safeParse({ narrator: 'unverified/custom' }).success).toBe(true);
    expect(modelConfigSchema.safeParse({ tiers: { writer: 'claude-code/sonnet ' } }).success).toBe(false);
    for (const role of MODEL_ROLES) {
      const result = modelConfigSchema.safeParse({ [role]: 'claude-code/invalid@turbo' });
      expect(result.success).toBe(false);
      if (!result.success) expect(result.error.issues).toContainEqual(expect.objectContaining({ path: [role], message: 'Invalid Claude subscription model.' }));
    }
    for (const tier of Object.keys(MODEL_TIER_ROLES)) {
      const result = modelConfigSchema.safeParse({ tiers: { [tier]: 'claude-code/invalid@turbo' } });
      expect(result.success).toBe(false);
      if (!result.success) expect(result.error.issues).toContainEqual(expect.objectContaining({ path: ['tiers', tier], message: 'Invalid Claude subscription model.' }));
    }
  });
  it.each(['claude-code/sonnet', 'claude-code/opus@high', 'claude-code/model.v1[abc]@max'])('round trips %s', (input) => {
    expect(formatClaudeCodeModel(parseClaudeCodeModel(input))).toBe(input);
  });
  it.each(['claude-code/', 'claude-code/x@unknown', 'claude-code/a b', 'claude-code/a"b', 'claude-code/a&b', 'claude-code/a@low@high', 'claude-code/a\n', `claude-code/${'a'.repeat(65)}`])('rejects %s', (input) => {
    expect(() => parseClaudeCodeModel(input)).toThrow(ClaudeCodeModelError);
  });
  it('selects default models by tier and applies an explicit choice to every text role', () => {
    const defaults = claudeSubscriptionModelConfig();
    const selected = claudeSubscriptionModelConfig({ model: 'opus', effort: 'high' });
    expect([...CONFIGURABLE_TEXT_ROLES, 'premise'].sort()).toEqual([...MODEL_TIER_ROLES.writer, ...MODEL_TIER_ROLES.judge, ...MODEL_TIER_ROLES.bookkeeper, ...MODEL_TIER_ROLES.author].sort());
    for (const role of [...CONFIGURABLE_TEXT_ROLES, 'premise'] as const) {
      const cheap = [...MODEL_TIER_ROLES.judge, ...MODEL_TIER_ROLES.bookkeeper] as readonly string[];
      expect(defaults[role]).toBe(cheap.includes(role) ? 'claude-code/haiku@low' : 'claude-code/sonnet@medium');
      expect(selected[role]).toBe('claude-code/opus@high');
    }
    expect(modelConfigSchema.safeParse({ tiers: { artist: 'claude-code/sonnet' } }).success).toBe(false);
  });
  it('covers every text role and excludes other roles', () => {
    for (const config of [claudeSubscriptionModelConfig(), claudeSubscriptionModelConfig({ model: 'opus', effort: 'high' })]) {
      expect(modelConfigSchema.safeParse(config).success).toBe(true);
      for (const role of [...CONFIGURABLE_TEXT_ROLES, 'premise'] as const) expect(config[role]).toMatch(/^claude-code\//);
      for (const role of ['embedder', 'illustrator', 'videographer'] as const) expect(config[role]).toBeUndefined();
    }
  });
  it.each(['embedder', 'illustrator', 'videographer'] as const)('rejects the route for %s', (role) => {
    expect(modelConfigSchema.safeParse({ [role]: 'claude-code/sonnet' }).success).toBe(false);
  });
});

import {
  CONFIGURABLE_TEXT_ROLES,
  EXPERIMENTAL_MODELS,
  previewModel,
  isModelAllowedForRole,
  ExperimentalModelRoleError,
  experimentalModelsForPicker,
  DEFAULT_MODELS,
  MODEL_ROLES,
  MODEL_TIER_ROLES,
  LEGACY_DEFAULT_MODELS,
  mergeModelPreset,
  resolveValidatorRules,
  resolveRetrieval,
  resolveModeration,
  resolvePostPublish,
  withNewStoryPassDefaults,
  resolveInheritedModel,
  reconcileModelFormState,
  countTierOverrides,
  defaultModelConfig,
  allFreeOpenRouterModelConfig,
  fastDefaultModelConfig,
  isOllamaModel,
  localModelConfig,
  modelConfigSchema,
  resolveModel,
  stripOllamaPrefix,
  contextualizeSystemPrompt,
} from './roles';

// Historical HEAD values, intentionally independent of the resolver's tables.
const headDefaults: Record<string, string> = {
  researcher: 'anthropic/claude-opus-4.1', arc_planner: 'anthropic/claude-haiku-4.5',
  beat_checker: 'anthropic/claude-haiku-4.5', premise: 'anthropic/claude-sonnet-4.5',
  character_designer: 'anthropic/claude-sonnet-4.5', world_builder: 'anthropic/claude-sonnet-4.5',
  narrator: 'anthropic/claude-sonnet-4.5', validator: 'anthropic/claude-haiku-4.5',
  extractor: 'anthropic/claude-haiku-4.5', summarizer: 'anthropic/claude-haiku-4.5',
  gatekeeper: 'anthropic/claude-sonnet-4.5', embedder: 'openai/text-embedding-3-small',
  moderator: 'anthropic/claude-haiku-4.5', illustrator: 'google/gemini-2.5-flash-image', videographer: 'kling-v2.1',
  // Changed 2026-11-24 (item 32): the unset fallback is the free router, not a paid model.
  voice_caster: 'openrouter/free',
};
const headFast: Record<string, string> = {
  researcher: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M',
  arc_planner: 'anthropic/claude-haiku-4.5', beat_checker: 'anthropic/claude-haiku-4.5',
  premise: 'openrouter/free', character_designer: 'openrouter/free', world_builder: 'openrouter/free', narrator: 'openrouter/free',
  validator: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M',
  extractor: 'ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M', summarizer: 'ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M',
  gatekeeper: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M', moderator: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M',
  voice_caster: 'ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M',
};
const headLocal: Record<string, string> = {
  researcher: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M', arc_planner: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M',
  beat_checker: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M', premise: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M',
  character_designer: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M', world_builder: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M',
  narrator: 'ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M', validator: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M',
  extractor: 'ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M', summarizer: 'ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M',
  gatekeeper: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M', moderator: 'ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M',
  voice_caster: 'ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M',
};
const headAllFree: Record<string, string> = {
  researcher: 'openrouter/free', arc_planner: 'openrouter/free', beat_checker: 'openrouter/free', premise: 'openrouter/free',
  character_designer: 'openrouter/free', world_builder: 'openrouter/free', narrator: 'openrouter/free', validator: 'openrouter/free',
  extractor: 'openrouter/free', summarizer: 'openrouter/free', gatekeeper: 'openrouter/free', moderator: 'openrouter/free', voice_caster: 'openrouter/free',
};

describe('model role resolution', () => {
  it('retains unrelated pending fields when a committed role changes', () => {
    const initial = { narrator: 'saved/A' };
    const pending = { committed: initial, explicit: { narrator: 'saved/A', validator: 'pending/B' }, tiers: { author: 'pending/C' } };
    const next = reconcileModelFormState(pending, { narrator: 'saved/D' });
    expect(next.explicit.narrator).toBe('saved/D');
    expect(next.explicit.validator).toBe('pending/B');
    expect(next.tiers.author).toBe('pending/C');
    expect(countTierOverrides('judge', next.explicit)).toBe(1);
    expect(resolveInheritedModel('researcher', { ...next.explicit, tiers: next.tiers })).toBe('pending/C');
  });
  it('drops pending edits when their committed roles and tiers change', () => {
    const savedTiers = { writer: 'saved', judge: 'saved', bookkeeper: 'saved', author: 'saved', artist: 'saved' };
    const pendingTiers = { writer: 'pending', judge: 'pending', bookkeeper: 'pending', author: 'pending', artist: 'pending' };
    const profileTiers = { writer: 'profile', judge: 'profile', bookkeeper: 'profile', author: 'profile', artist: 'profile' };
    const saved = Object.fromEntries(MODEL_ROLES.map((role) => [role, 'saved']));
    const edits = Object.fromEntries(MODEL_ROLES.map((role) => [role, 'pending']));
    const profile = Object.fromEntries(MODEL_ROLES.map((role) => [role, 'profile']));
    const pending = { committed: { ...saved, tiers: savedTiers }, explicit: edits, tiers: pendingTiers };
    const committed = { ...profile, tiers: profileTiers };
    const next = reconcileModelFormState(pending, committed);
    for (const role of MODEL_ROLES) expect(next.explicit[role]).toBe('profile');
    expect(next.tiers).toEqual(profileTiers);
  });
  it('reconciles counts after scoped clear or profile refresh, and keeps edits on unrelated renders', () => {
    const initial = { narrator: 'saved/writer', tiers: { writer: 'tier/writer' } };
    const pending = { committed: initial, explicit: { ...initial, validator: 'pending/judge' }, tiers: initial.tiers };
    expect(reconcileModelFormState(pending, { ...initial })).toBe(pending);
    const afterClear = reconcileModelFormState(pending, { tiers: { writer: 'tier/writer' } });
    expect(countTierOverrides('writer', afterClear.explicit)).toBe(0);
    const afterProfile = reconcileModelFormState(afterClear, { narrator: 'profile/writer', validator: 'profile/judge' });
    expect(countTierOverrides('writer', afterProfile.explicit)).toBe(1);
    expect(countTierOverrides('judge', afterProfile.explicit)).toBe(1);
    expect(afterProfile.tiers).toEqual({});
  });
  it('counts pending explicit role overrides when added and cleared', () => {
    expect(countTierOverrides('judge', {})).toBe(0);
    expect(countTierOverrides('judge', { validator: 'custom/model' })).toBe(1);
    expect(countTierOverrides('judge', { validator: '' })).toBe(0);
    expect(countTierOverrides('writer', { validator: 'custom/model' })).toBe(0);
  });
  it('computes live inheritance for tier, role, cleared tier, preset and artist', () => {
    const preset = { narrator: 'preset/writer' };
    expect(resolveInheritedModel('narrator', { tiers: { writer: 'tier/writer' } }, preset)).toBe('tier/writer');
    expect(resolveInheritedModel('narrator', { narrator: 'role/writer', tiers: { writer: 'tier/writer' } }, preset)).toBe('role/writer');
    expect(resolveInheritedModel('narrator', { tiers: { writer: undefined } }, preset)).toBe('preset/writer');
    expect(resolveInheritedModel('validator', {}, { validator: 'preset/judge' })).toBe('preset/judge');
    expect(resolveInheritedModel('illustrator', { tiers: { artist: LEGACY_DEFAULT_MODELS.illustrator } })).toBe(LEGACY_DEFAULT_MODELS.illustrator);
    expect(modelConfigSchema.safeParse({ tiers: { artist: LEGACY_DEFAULT_MODELS.narrator } }).success).toBe(false);
  });
  it('resolves role before tier before legacy defaults and flags defaults', () => {
    expect(resolveModel('validator', { validator: 'role/model' })).toEqual({ role: 'validator', model: 'role/model', usedFallback: false });
    expect(resolveModel('validator', { tiers: { judge: 'tier/model' } })).toEqual({ role: 'validator', model: 'tier/model', usedFallback: false });
    expect(resolveModel('validator', { validator: 'role/model', tiers: { judge: 'tier/model' } }).model).toBe('role/model');
    expect(resolveModel('validator', {}).model).toBe(LEGACY_DEFAULT_MODELS.validator);
  });

  it('rejects unknown keys and known incompatible tier models but accepts unverified ids', () => {
    expect(modelConfigSchema.safeParse({ tiers: { mystery: 'a' } }).success).toBe(false);
    expect(modelConfigSchema.safeParse({ defaults_version: 'future' }).success).toBe(false);
    expect(modelConfigSchema.safeParse({ tiers: { writer: LEGACY_DEFAULT_MODELS.illustrator } }).success).toBe(false);
    expect(modelConfigSchema.safeParse({ tiers: { artist: LEGACY_DEFAULT_MODELS.narrator } }).success).toBe(false);
    expect(modelConfigSchema.safeParse({ tiers: { artist: 'unknown/model', writer: 'ollama/custom' } }).success).toBe(true);
  });

  it('preserves every resolved model for legacy role maps and presets', () => {
    expect([...MODEL_ROLES]).toEqual(Object.keys(headDefaults));
    const cases = [
      [null, {}], [{}, {}], [{ narrator: 'custom/narrator' }, { narrator: 'custom/narrator' }],
      [defaultModelConfig(), headDefaults], [fastDefaultModelConfig(), headFast],
      [localModelConfig(), headLocal], [allFreeOpenRouterModelConfig(), headAllFree],
    ] as const;
    for (const [config, historical] of cases) {
      for (const role of MODEL_ROLES) {
        const explicit = (historical as Record<string, string>)[role];
        expect(resolveModel(role, config)).toEqual({ role, model: explicit ?? headDefaults[role], usedFallback: explicit === undefined });
      }
    }
  });

  it('keeps explicit roles above tiers and tiers above preset values', () => {
    const config = mergeModelPreset(localModelConfig(), { tiers: { judge: 'custom/judge' }, validator: 'custom/validator' });
    expect(resolveModel('validator', config).model).toBe('custom/validator');
    expect(resolveModel('moderator', config).model).toBe('custom/judge');
    expect(resolveModel('narrator', config).model).toBe(localModelConfig().narrator);
  });
  it('assigns each role to one tier or the fixed roles', () => {
    const tiered = Object.values(MODEL_TIER_ROLES).flat();
    expect(new Set(tiered).size).toBe(tiered.length);
    expect([...tiered, 'embedder', 'videographer'].sort()).toEqual([...MODEL_ROLES].sort());
    expect(LEGACY_DEFAULT_MODELS).toEqual(DEFAULT_MODELS);
    expect(Object.isFrozen(LEGACY_DEFAULT_MODELS)).toBe(true);
  });
  it('uses the story-configured model when present', () => {
    const resolved = resolveModel('narrator', { narrator: 'custom/model' });

    expect(resolved.model).toBe('custom/model');
    expect(resolved.usedFallback).toBe(false);
  });

  it('falls back to the default rather than failing', () => {
    const resolved = resolveModel('narrator', {});

    expect(resolved.model).toBe(DEFAULT_MODELS.narrator);
    expect(resolved.usedFallback).toBe(true);
  });

  it('falls back on a null or undefined config', () => {
    expect(resolveModel('extractor', null).usedFallback).toBe(true);
    expect(resolveModel('extractor', undefined).usedFallback).toBe(true);
  });

  it('treats an empty model string as absent', () => {
    const resolved = resolveModel('narrator', { narrator: '' });

    expect(resolved.model).toBe(DEFAULT_MODELS.narrator);
    expect(resolved.usedFallback).toBe(true);
  });

  it('resolves roles independently of one another', () => {
    const config = { narrator: 'model/a', extractor: 'model/b' };

    expect(resolveModel('narrator', config).model).toBe('model/a');
    expect(resolveModel('extractor', config).model).toBe('model/b');
  });

  it('has a default for every role', () => {
    for (const role of MODEL_ROLES) {
      expect(DEFAULT_MODELS[role]).toBeTruthy();
    }
  });

  it('seeds a runnable config at story creation', () => {
    const config = defaultModelConfig();

    for (const role of MODEL_ROLES) {
      expect(resolveModel(role, config).usedFallback).toBe(false);
    }
  });

  it('rejects a role outside the defined table', () => {
    const result = modelConfigSchema.safeParse({ novelist: 'some/model' });
    expect(result.success).toBe(false);
  });

  it('resolves an ollama/-prefixed override like any other model string', () => {
    const resolved = resolveModel('narrator', { narrator: 'ollama/qwen3.6:35b-a3b' });

    expect(resolved.model).toBe('ollama/qwen3.6:35b-a3b');
    expect(resolved.usedFallback).toBe(false);
  });
});

describe('local model preset', () => {
  it('gives local roles an explicit job identity while leaving remote prompts unchanged', () => {
    expect(contextualizeSystemPrompt('narrator', 'ollama/qwen3', 'Write the chapter.')).toContain('StoryForge\'s storyteller');
    expect(contextualizeSystemPrompt('extractor', 'ollama/qwen3', 'Return JSON.')).toContain('bookkeeping state extractor');
    expect(contextualizeSystemPrompt('researcher', 'ollama/qwen3', 'Answer.')).toContain('universe scholar and World Advisor');
    expect(contextualizeSystemPrompt('arc_planner', 'ollama/qwen3', 'Plan.')).toContain('campaign arc planner');
    expect(contextualizeSystemPrompt('beat_checker', 'ollama/qwen3', 'Check.')).toContain('scheduled-beat watcher');
    expect(contextualizeSystemPrompt('narrator', 'anthropic/model', 'Write the chapter.')).toBe('Write the chapter.');
  });

  it('resolves every configurable text role to a local ollama model', () => {
    const config = localModelConfig();

    for (const role of CONFIGURABLE_TEXT_ROLES) {
      const resolved = resolveModel(role, config);
      expect(resolved.usedFallback).toBe(false);
      expect(isOllamaModel(resolved.model)).toBe(true);
    }
  });

  it('resolves the strict-schema roles (validator, gatekeeper, researcher) to a different local model than the prose roles', () => {
    // Qwen3 returned unreliable structured output for validator (empty {}),
    // for gatekeeper once character actions started routing through it every
    // turn (character-action-labels-and-gatekeeping), and for researcher
    // once the World Advisor made it a strict-schema caller; the preset
    // splits all three onto Dolphin3 while the prose roles stay on Qwen3.
    const config = localModelConfig();

    const validatorModel = resolveModel('validator', config).model;
    const gatekeeperModel = resolveModel('gatekeeper', config).model;
    const researcherModel = resolveModel('researcher', config).model;
    const narratorModel = resolveModel('narrator', config).model;
    const premiseModel = resolveModel('premise', config).model;

    expect(validatorModel).toContain('dolphin3-abliterated');
    expect(gatekeeperModel).toContain('dolphin3-abliterated');
    expect(researcherModel).toContain('dolphin3-abliterated');
    expect(premiseModel).toContain('dolphin3-abliterated');
    expect(narratorModel).toContain('qwen3-abliterated');
    expect(validatorModel).not.toBe(narratorModel);
    expect(gatekeeperModel).not.toBe(narratorModel);
    expect(researcherModel).not.toBe(narratorModel);
  });

  it('leaves embedder, illustrator, and videographer unset, falling back to their remote defaults', () => {
    const config = localModelConfig();

    for (const role of ['embedder', 'illustrator', 'videographer'] as const) {
      const resolved = resolveModel(role, config);
      expect(resolved.usedFallback).toBe(true);
      expect(resolved.model).toBe(DEFAULT_MODELS[role]);
    }
  });

  it('does not change defaultModelConfig()', () => {
    const config = defaultModelConfig();

    for (const role of CONFIGURABLE_TEXT_ROLES) {
      expect(resolveModel(role, config).model).toBe(DEFAULT_MODELS[role]);
    }
  });

  it('seeds the balanced fast profile for new stories', () => {
    const config = fastDefaultModelConfig();

    expect(config.narrator).toBe('openrouter/free');
    expect(config.extractor).toContain('ollama/huihui_ai/qwen3-abliterated');
    expect(config.validator).toContain('ollama/huihui_ai/dolphin3-abliterated');
    expect(config.gatekeeper).toContain('ollama/huihui_ai/dolphin3-abliterated');
    expect(config.researcher).toContain('ollama/huihui_ai/dolphin3-abliterated');
  });
});

describe('all-free OpenRouter preset', () => {
  it('sets every text role, including premise, to the free router', () => {
    const config = allFreeOpenRouterModelConfig();

    for (const role of ['premise', ...CONFIGURABLE_TEXT_ROLES] as const) {
      expect(config[role]).toBe('openrouter/free');
    }
  });
});

describe('ollama routing prefix', () => {
  it('recognizes an ollama/-prefixed model', () => {
    expect(isOllamaModel('ollama/qwen3.6:35b-a3b')).toBe(true);
    expect(isOllamaModel('anthropic/claude-sonnet-4.5')).toBe(false);
  });

  it('strips the prefix to the id Ollama itself expects', () => {
    expect(stripOllamaPrefix('ollama/qwen3.6:35b-a3b')).toBe('qwen3.6:35b-a3b');
  });
});


describe('optional Gatekeeper pass config', () => {
  it('round-trips legacy config without inserting passes or changing resolution', () => {
    const config = { narrator: 'custom/writer' };
    expect(JSON.stringify(modelConfigSchema.parse(config))).toBe(JSON.stringify(config));
    expect(resolveModel('gatekeeper', config)).toEqual(resolveModel('gatekeeper', { ...config, passes: { gatekeeper: 'batch' } }));
  });
  it.each(['per_action', 'batch'] as const)('accepts %s without affecting model resolution', (gatekeeper) => {
    expect(modelConfigSchema.parse({ passes: { gatekeeper } })).toEqual({ passes: { gatekeeper } });
  });
  it.each([
    { canon: 'combined' },
    { canon: 'separate' },
    { gatekeeper: 'batch' },
    { gatekeeper: 'per_action', canon: 'combined' },
    {},
  ])('accepts passes %j with either key alone, both, or neither', (passes) => {
    expect(modelConfigSchema.parse({ passes })).toEqual({ passes });
  });
  it('parses a config stored before the canon key unchanged', () => {
    const stored = { narrator: 'custom/writer', passes: { gatekeeper: 'batch' } };
    expect(modelConfigSchema.parse(stored)).toEqual(stored);
  });
  it.each([{ gatekeeper: 'auto' }, { canon: 'both' }, { canon: 'combined', extra: true }, { gatekeeper: 'batch', extra: true }, { moderator: 'batch' }])('rejects invalid passes %j', (passes) => {
    expect(modelConfigSchema.safeParse({ passes }).success).toBe(false);
  });
});


describe('experimental judge models', () => {
  const model = EXPERIMENTAL_MODELS[0].id;
  it('allows only eligible tiers and role overrides, with precise issue paths', () => {
    for (const tier of Object.keys(MODEL_TIER_ROLES) as (keyof typeof MODEL_TIER_ROLES)[]) {
      const result = modelConfigSchema.safeParse({ tiers: { [tier]: model } });
      if (tier === 'judge') expect(result.success).toBe(true);
      else { expect(result.success).toBe(false); if (!result.success) expect(result.error.issues[0]?.path).toEqual(['tiers', tier]); }
    }
    for (const role of MODEL_ROLES) {
      const allowed = (MODEL_TIER_ROLES.judge as readonly string[]).includes(role);
      const result = modelConfigSchema.safeParse({ [role]: model });
      expect(result.success).toBe(allowed);
      if (!result.success) expect(result.error.issues[0]?.path).toEqual([role]);
    }
  });
  it('does not change any other tier through inheritance for any existing profile', () => {
    for (const config of [{}, defaultModelConfig(), fastDefaultModelConfig(), localModelConfig(), allFreeOpenRouterModelConfig()]) {
      for (const tier of ['writer', 'bookkeeper', 'author', 'artist'] as const) {
        for (const role of MODEL_TIER_ROLES[tier]) {
          expect(resolveModel(role, { ...config, tiers: { judge: model } })).toEqual(resolveModel(role, config));
        }
      }
    }
  });
  it('offers the table entry only in judge settings fields', () => {
    for (const tier of Object.keys(MODEL_TIER_ROLES)) expect(experimentalModelsForPicker(`tier.${tier}`).length).toBe(tier === 'judge' ? 1 : 0);
    for (const role of MODEL_ROLES) {
      expect(experimentalModelsForPicker(role).length).toBe((MODEL_TIER_ROLES.judge as readonly string[]).includes(role) ? 1 : 0);
      expect(experimentalModelsForPicker(`model.${role}`)).toEqual([]);
    }
    expect(experimentalModelsForPicker('tier.judge')[0]).toEqual(EXPERIMENTAL_MODELS[0]);
  });
});


it('refuses experimental models in hand-built writer, bookkeeper and author configs', () => {
  const model = EXPERIMENTAL_MODELS[0].id;
  for (const role of ['narrator', 'extractor', 'world_builder'] as const) {
    expect(() => resolveModel(role, { [role]: model })).toThrow(/experimental.*role/i);
  }
});


it('recognizes experimental model variants without conflating different prefixes', () => {
  const id = EXPERIMENTAL_MODELS[0].id;
  for (const variant of [id, `  ${id}  `, id.toUpperCase(), `${id}:free`, `${id}:nitro`]) {
    expect(isModelAllowedForRole(variant, 'narrator')).toBe(false);
    expect(isModelAllowedForRole(variant, 'validator')).toBe(true);
    expect(modelConfigSchema.safeParse({ narrator: variant }).success).toBe(false);
    expect(() => resolveModel('narrator', { narrator: variant })).toThrow(ExperimentalModelRoleError);
  }
  for (const other of [`ollama/${id}`, `openrouter/${id}`, `other/${id}`]) {
    expect(isModelAllowedForRole(other, 'narrator')).toBe(true);
    expect(modelConfigSchema.safeParse({ narrator: other }).success).toBe(true);
  }
  expect(() => resolveModel('narrator', { tiers: { writer: id } })).toThrow(ExperimentalModelRoleError);
});

it('previews a refusal while the gateway rejects before a request', async () => {
  const id = EXPERIMENTAL_MODELS[0].id;
  expect(previewModel('narrator', { narrator: id })).toMatchObject({ model: id, refused: true, message: expect.stringMatching(/experimental.*role narrator/i) });
  process.env.ENCRYPTION_MASTER_KEY ??= Buffer.alloc(32).toString('base64');
  process.env.SUPABASE_SERVICE_ROLE_KEY ??= 'test-service-role-key';
  process.env.NEXT_PUBLIC_SITE_URL ??= 'http://localhost:3000';
  process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://test.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'test-anon-key';
  process.env.WORKER_SECRET ??= 'test-worker-secret-value';
  const { callStructured } = await import('./gateway');
  const fetchImpl = vi.fn();
  await expect(callStructured({ apiKey: 'test', fetchImpl, usage: { record: vi.fn() }, budget: { assertWithinBudget: vi.fn() } }, { role: 'narrator', modelConfig: { narrator: id }, storyId: null, systemPrompt: 's', userPrompt: 'u', schema: z.object({}) })).rejects.toThrow(ExperimentalModelRoleError);
  expect(fetchImpl).not.toHaveBeenCalled();
});

it('accepts only the independent validator pass values', () => {
  expect(modelConfigSchema.safeParse({ passes: { validator: 'compact', gatekeeper: 'batch', canon: 'combined' } }).success).toBe(true);
  expect(modelConfigSchema.safeParse({ passes: { validator: 'invalid' } }).success).toBe(false);
});

describe('voice_caster role', () => {
  it('is a configurable bookkeeper-tier text role', () => {
    expect(MODEL_ROLES).toContain('voice_caster');
    expect(CONFIGURABLE_TEXT_ROLES).toContain('voice_caster');
    expect(MODEL_TIER_ROLES.bookkeeper).toContain('voice_caster');
  });
  it('resolves role, then bookkeeper tier, then legacy default', () => {
    expect(resolveModel('voice_caster', { voice_caster: 'role/model' }).model).toBe('role/model');
    expect(resolveModel('voice_caster', { tiers: { bookkeeper: 'tier/model' } }).model).toBe('tier/model');
    expect(resolveModel('voice_caster', {}).model).toBe(LEGACY_DEFAULT_MODELS.voice_caster);
  });
  it.each(['provider/model:free', 'claude-code/sonnet', 'ollama/llama3'])('accepts the %s route', (model) => {
    expect(modelConfigSchema.safeParse({ voice_caster: model }).success).toBe(true);
    expect(resolveModel('voice_caster', { voice_caster: model }).model).toBe(model);
  });
});


describe('model-call-reduction pass keys (0.1)', () => {
  it.each([
    ['validator_rules', ['model', 'code_assist']],
    ['retrieval', ['fts', 'vector', 'hybrid']],
    ['moderation', ['model', 'prefilter']],
    ['post_publish', ['separate', 'bookkeeper']],
  ] as const)('%s accepts its values, rejects others, and may be absent', (key, values) => {
    expect(modelConfigSchema.parse({ passes: {} })).toEqual({ passes: {} });
    for (const value of values) expect(modelConfigSchema.parse({ passes: { [key]: value } })).toEqual({ passes: { [key]: value } });
    expect(modelConfigSchema.safeParse({ passes: { [key]: 'nonsense' } }).success).toBe(false);
  });
  it('still rejects unknown pass keys', () => {
    expect(modelConfigSchema.safeParse({ passes: { retrieval: 'fts', unknown_pass: 'x' } }).success).toBe(false);
  });
  it('resolvers return today behaviour for an existing-shaped config and the set value otherwise', () => {
    for (const config of [undefined, null, {}, { passes: {} }, { passes: { gatekeeper: 'batch' as const } }]) {
      expect(resolveValidatorRules(config)).toBe('model');
      expect(resolveRetrieval(config)).toBe('vector');
      expect(resolveModeration(config)).toBe('model');
      expect(resolvePostPublish(config)).toBe('separate');
    }
    const set = { passes: { validator_rules: 'code_assist', retrieval: 'fts', moderation: 'prefilter', post_publish: 'bookkeeper' } as const };
    expect(resolveValidatorRules(set)).toBe('code_assist');
    expect(resolveRetrieval(set)).toBe('fts');
    expect(resolveModeration(set)).toBe('prefilter');
    expect(resolvePostPublish(set)).toBe('bookkeeper');
  });
});

describe('withNewStoryPassDefaults (0.2)', () => {
  it('sets only gatekeeper batch when absent', () => {
    expect(withNewStoryPassDefaults({})).toEqual({ passes: { gatekeeper: 'batch' } });
    expect(withNewStoryPassDefaults({ passes: { canon: 'combined' } })).toEqual({ passes: { canon: 'combined', gatekeeper: 'batch' } });
  });
  it('keeps an explicit gatekeeper value and never adds retrieval', () => {
    expect(withNewStoryPassDefaults({ passes: { gatekeeper: 'per_action' } })).toEqual({ passes: { gatekeeper: 'per_action' } });
    expect(withNewStoryPassDefaults({ passes: {} }).passes).not.toHaveProperty('retrieval');
  });
  it('does not mutate its input', () => {
    const input = { passes: { validator: 'compact' as const } };
    withNewStoryPassDefaults(input);
    expect(input).toEqual({ passes: { validator: 'compact' } });
  });
});
