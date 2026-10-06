import { describe, expect, it } from 'vitest';

import {
  CONFIGURABLE_TEXT_ROLES,
  DEFAULT_MODELS,
  MODEL_ROLES,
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

describe('model role resolution', () => {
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
