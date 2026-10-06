import { describe, expect, it } from 'vitest';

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
