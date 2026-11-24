import { formatClaudeCodeModel, isClaudeCodeModel, parseClaudeCodeModel, type ClaudeCodeEffort } from '@/lib/ai/roles';

export type RoleModelValue = { mode: string; effort: ClaudeCodeEffort | ''; custom: string; useCustom: boolean };

export function composeRoleModelValue(choice: RoleModelValue): string {
  if (choice.useCustom) return choice.custom;
  if (!isClaudeCodeModel(choice.mode)) return choice.mode;
  return formatClaudeCodeModel({ model: parseClaudeCodeModel(choice.mode).model, ...(choice.effort ? { effort: choice.effort } : {}) });
}

export function parseRoleModelValue(value: string | undefined, presetModels: readonly string[]): RoleModelValue {
  if (!value) return { mode: '', effort: '', custom: '', useCustom: false };
  if (isClaudeCodeModel(value)) {
    try {
      const parsed = parseClaudeCodeModel(value);
      const mode = formatClaudeCodeModel({ model: parsed.model });
      if (presetModels.includes(mode)) return { mode, effort: parsed.effort ?? '', custom: '', useCustom: false };
    } catch { /* Preserve malformed stored values for correction. */ }
  } else if (presetModels.includes(value)) {
    return { mode: value, effort: '', custom: '', useCustom: false };
  }
  return { mode: '', effort: '', custom: value, useCustom: true };
}
