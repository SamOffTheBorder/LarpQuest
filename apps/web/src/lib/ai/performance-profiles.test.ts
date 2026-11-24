import { describe, expect, it } from 'vitest';

import {
  allFreeOpenRouterModelConfig,
  claudeSubscriptionModelConfig,
  CONFIGURABLE_TEXT_ROLES,
  EXPERIMENTAL_MODELS,
  fastDefaultModelConfig,
  localModelConfig,
  type ModelConfig,
} from './roles';
import { buildFastFreeModelConfig, describeFastFreeModelConfig } from './performance-profiles';

describe('fast/free performance profile', () => {
  it('uses a hosted free model for narration and local models for data/checking roles', () => {
    const config = buildFastFreeModelConfig(
      [{ id: 'qwen/qwen-3-32b:free', name: 'Qwen 3' }],
      [
        { id: 'ollama/qwen3:8b', name: 'Qwen 3' },
        { id: 'ollama/dolphin3:8b', name: 'Dolphin 3' },
      ],
    );

    expect(config.narrator).toBe('qwen/qwen-3-32b:free');
    expect(config.arc_planner).toBe('ollama/dolphin3:8b');
    expect(config.beat_checker).toBe('ollama/dolphin3:8b');
    expect(config.extractor).toBe('ollama/qwen3:8b');
    expect(config.summarizer).toBe('ollama/qwen3:8b');
    expect(config.validator).toBe('ollama/dolphin3:8b');
    expect(config.gatekeeper).toBe('ollama/dolphin3:8b');
  });

  it('falls back to one hosted free model when Ollama is unavailable', () => {
    const config = buildFastFreeModelConfig(
      [{ id: 'google/gemini-2.0-flash-exp:free', name: 'Gemini Flash' }],
      [],
    );

    expect(Object.values(config).every((model) => model === 'google/gemini-2.0-flash-exp:free')).toBe(true);
    expect(describeFastFreeModelConfig(config)).toContain('All text roles');
  });
});


it('treats an experimental-only catalog as empty', () => {
  const id = EXPERIMENTAL_MODELS[0].id;
  expect(buildFastFreeModelConfig([{ id, name: 'experimental' }], [])).toEqual(buildFastFreeModelConfig([], []));
  expect(buildFastFreeModelConfig([{ id: `${id}:free`, name: 'experimental' }], [])).toEqual(buildFastFreeModelConfig([], []));
});

describe('every all-free / all-local profile sets every configurable text role', () => {
  // Derived from the role table: a role added to CONFIGURABLE_TEXT_ROLES fails
  // here until each profile sets it, so it cannot silently fall back to a paid
  // legacy default. 'premise' is configured alongside the text roles.
  const textRoles = [...CONFIGURABLE_TEXT_ROLES, 'premise'] as const;
  const free = [{ id: 'qwen/qwen-3-32b:free', name: 'Qwen' }];
  const local = [{ id: 'ollama/qwen3:8b', name: 'Qwen' }, { id: 'ollama/dolphin3:8b', name: 'Dolphin' }];
  const profiles: [string, ModelConfig][] = [
    ['fast-free (hosted only)', buildFastFreeModelConfig(free, [])],
    ['fast-free (hosted + local)', buildFastFreeModelConfig(free, local)],
    ['fast-free (empty catalogs)', buildFastFreeModelConfig([], [])],
    ['all-free OpenRouter', allFreeOpenRouterModelConfig()],
    ['local', localModelConfig()],
    ['fast default', fastDefaultModelConfig()],
    ['claude subscription', claudeSubscriptionModelConfig()],
  ];
  it.each(profiles)('%s', (_name, config) => {
    expect(textRoles.filter((role) => !config[role])).toEqual([]);
  });
});
