import { describe, expect, it } from 'vitest';

import {
  CONFIGURABLE_TEXT_ROLES,
  DEFAULT_MODELS,
  MODEL_ROLES,
  MODEL_TIER_ROLES,
  LEGACY_DEFAULT_MODELS,
  mergeModelPreset,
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
};
const headFast: Record<string, string> = {
  researcher: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M',
  arc_planner: 'anthropic/claude-haiku-4.5', beat_checker: 'anthropic/claude-haiku-4.5',
  premise: 'openrouter/free', character_designer: 'openrouter/free', world_builder: 'openrouter/free', narrator: 'openrouter/free',
  validator: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M',
  extractor: 'ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M', summarizer: 'ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M',
  gatekeeper: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M', moderator: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M',
};
const headLocal: Record<string, string> = {
  researcher: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M', arc_planner: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M',
  beat_checker: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M', premise: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M',
  character_designer: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M', world_builder: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M',
  narrator: 'ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M', validator: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M',
  extractor: 'ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M', summarizer: 'ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M',
  gatekeeper: 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M', moderator: 'ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M',
};
const headAllFree: Record<string, string> = {
  researcher: 'openrouter/free', arc_planner: 'openrouter/free', beat_checker: 'openrouter/free', premise: 'openrouter/free',
  character_designer: 'openrouter/free', world_builder: 'openrouter/free', narrator: 'openrouter/free', validator: 'openrouter/free',
  extractor: 'openrouter/free', summarizer: 'openrouter/free', gatekeeper: 'openrouter/free', moderator: 'openrouter/free',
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
      [null, {}], [{ narrator: 'custom/narrator' }, { narrator: 'custom/narrator' }],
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
