import { describe, expect, it } from 'vitest';
import { CLAUDE_CODE_EFFORTS } from '@/lib/ai/roles';
import { composeRoleModelValue, parseRoleModelValue } from './role-model-value';

describe('role model picker values', () => {
  it.each(['', ...CLAUDE_CODE_EFFORTS] as const)('composes and restores a listed model with effort %s', (effort) => {
    const value = `claude-code/opus${effort ? `@${effort}` : ''}`;
    const choice = { mode: 'claude-code/opus', effort, custom: '', useCustom: false };
    expect(composeRoleModelValue(choice)).toBe(value);
    expect(parseRoleModelValue(value, ['claude-code/opus'])).toEqual(choice);
  });
  it('composes a writer tier through the same stored value', () => {
    const fields = { 'tier.writer': composeRoleModelValue({ mode: 'claude-code/opus', effort: 'high', custom: '', useCustom: false }) };
    expect(fields['tier.writer']).toBe('claude-code/opus@high');
  });
  it.each(['claude-code/full-model-id', 'claude-code/full-model-id@high', 'claude-code/sonnet@turbo'])('preserves custom or malformed value %s', (value) => {
    const choice = parseRoleModelValue(value, ['claude-code/opus']);
    expect(choice.useCustom).toBe(true);
    expect(choice.custom).toBe(value);
    expect(composeRoleModelValue(choice)).toBe(value);
  });
  it.each(['openrouter/free', 'ollama/local', ''])('does not append effort to %s', (mode) => {
    expect(composeRoleModelValue({ mode, effort: 'high', custom: '', useCustom: false })).toBe(mode);
  });
});
