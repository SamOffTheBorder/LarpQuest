'use client';

import { useState } from 'react';

import { Input } from '@/components/ui/input';
import type { FreeModel } from '@/lib/ai/openrouter-models';
import type { LocalModel } from '@/lib/ai/ollama-models';
import { isLikelyUncensoredModel, labelModel } from '@/lib/ai/model-labels';
import { filterExperimentalModelOptions, experimentalModelsForPicker, MODEL_ROLES, MODEL_TIER_ROLES, previewModel, type ModelRole, type ModelTier, knownModelModality, RECOMMENDED_FREE_MODEL } from '@/lib/ai/roles';
import { AGY_IMAGE_MODELS } from '@/lib/ai/roles';
import { CLAUDE_CODE_MODELS, CLAUDE_CODE_EFFORTS, isClaudeCodeModel, parseClaudeCodeModel, formatClaudeCodeModel, type ClaudeCodeEffort } from '@/lib/ai/roles';
import { modelCostKind, type ModelCostKind } from '@/lib/ai/model-cost-kind';
import { composeRoleModelValue, parseRoleModelValue } from './role-model-value';

const DEFAULT = '';

const COST_TAG_CLASS: Record<ModelCostKind, string> = {
  free: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  paid: 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  subscription: 'border-sky-500/50 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  local: 'border-violet-500/50 bg-violet-500/10 text-violet-700 dark:text-violet-300',
  unknown: 'border-border bg-muted text-muted-foreground',
};

/**
 * One role's model selection: pick a project default (blank), a free
 * OpenRouter model, a model installed on the local Ollama server, or
 * "Custom…" to type any model id. Submits the chosen id (or empty for
 * default) under `name={role}`.
 */
export function RoleModelPicker({
  role,
  label,
  current,
  effectiveModel,
  freeModels,
  localModels,
  onValueChange,
  hideExperimental = false,
}: {
  role: string;
  hideExperimental?: boolean;
  label: string;
  current: string | undefined;
  /** The concrete model used when the selector is left on Project default. */
  effectiveModel: string;
  freeModels: FreeModel[];
  localModels: LocalModel[];
  onValueChange?: ((value: string) => void) | undefined;
}) {
  const experimental = hideExperimental ? [] : experimentalModelsForPicker(role);
  const ordinaryFreeModels = filterExperimentalModelOptions(freeModels);
  const ordinaryLocalModels = filterExperimentalModelOptions(localModels);
  const presetModels = [...ordinaryFreeModels, ...ordinaryLocalModels, ...experimental];
  const field = role.startsWith('model.') ? role.slice(6) : role;
  const allowClaude = !['illustrator', 'embedder', 'videographer', 'tier.artist'].includes(field);
  const allowAgy = field === 'illustrator';
  const initial = parseRoleModelValue(current, [...presetModels.map((m) => m.id), ...(allowAgy ? AGY_IMAGE_MODELS.map((m) => m.id) : []), ...(allowClaude ? CLAUDE_CODE_MODELS.map((m) => formatClaudeCodeModel({ model: m.id })) : [])]);
  const [mode, setMode] = useState<string>(initial.mode);
  const [customValue, setCustomValue] = useState(initial.custom);
  const [useCustom, setUseCustom] = useState(initial.useCustom);
  const [effort, setEffort] = useState<ClaudeCodeEffort | ''>(initial.effort);

  // The value actually submitted for this role.
  const submitted = composeRoleModelValue({ mode, effort, custom: customValue, useCustom });
  const displayedModel = submitted || effectiveModel;
  const cost = modelCostKind(displayedModel, freeModels.map((m) => m.id));
  let customError: string | undefined;
  if (useCustom && isClaudeCodeModel(customValue)) { try { parseClaudeCodeModel(customValue); } catch (error) { customError = error instanceof Error ? error.message : undefined; } }
  const previewRole = field.startsWith('tier.') ? MODEL_TIER_ROLES[field.slice(5) as ModelTier]?.[0] : (MODEL_ROLES as readonly string[]).includes(field) ? field as ModelRole : undefined;
  // A per-role picker inherits from its tier when it belongs to one; tier and creation pickers inherit from the project default.
  const inheritsFromTier = !field.startsWith('tier.') && Object.values(MODEL_TIER_ROLES).some((roles) => (roles as readonly string[]).includes(field));
  const preview = previewRole ? previewModel(previewRole, { [previewRole]: displayedModel }) : undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`${role}-select`} className="text-sm font-medium capitalize">
        {label}
      </label>
      <input type="hidden" name={role} value={submitted} />
      <select
        id={`${role}-select`}
        value={mode}
        onChange={(e) => {
          setMode(e.target.value);
          setUseCustom(false);
          onValueChange?.(composeRoleModelValue({ mode: e.target.value, effort, custom: customValue, useCustom: false }));
        }}
        className="model-select h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground shadow-sm"
      >
        <option value={DEFAULT}>{inheritsFromTier ? 'Tier default' : 'Project default'}</option>
        {allowClaude && <optgroup label="Claude subscription (this computer)">{CLAUDE_CODE_MODELS.map((m) => <option key={m.id} value={formatClaudeCodeModel({ model: m.id })}>{m.label}</option>)}</optgroup>}
        {allowAgy && <optgroup label="Antigravity (this computer)">{AGY_IMAGE_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</optgroup>}
        {experimental.map((m) => <option key={m.id} value={m.id}>{m.label} ? {m.unresolved.join(' ')}</option>)}
        {ordinaryLocalModels.length > 0 && (
          <optgroup label="Local (Ollama)">
            {ordinaryLocalModels.map((m) => (
              <option key={m.id} value={m.id}>
                {labelModel(m.name, m.id)}
              </option>
            ))}
          </optgroup>
        )}
        {ordinaryFreeModels.length > 0 && (
          <optgroup label="Free OpenRouter models">
            {ordinaryFreeModels.map((m) => (
              <option key={m.id} value={m.id}>
                {labelModel(m.name, m.id)}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      {!useCustom && isClaudeCodeModel(mode) && <label className="text-sm">Effort <select aria-label={`${label} effort`} value={effort} onChange={(e) => { const next = e.target.value as ClaudeCodeEffort | ''; setEffort(next); onValueChange?.(composeRoleModelValue({ mode, effort: next, custom: customValue, useCustom: false })); }} className="model-select ml-2 rounded-md border p-1"><option value="">Default</option>{CLAUDE_CODE_EFFORTS.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>}
      {customError && <p role="alert" className="text-xs text-destructive">{customError}</p>}
      {experimental.filter((m) => m.id === displayedModel).map((m) => (
        <p key={m.id} className="text-xs text-muted-foreground">{m.label}: {m.unresolved.join(' ')}</p>
      ))}
      <div className="rounded-md border border-border/70 bg-muted/20 p-2">
        <p className="text-xs font-medium">Custom model</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          For a specific provider model or an installed Ollama model not listed above. Custom hosted
          models may charge your OpenRouter account. In mature mode, use a custom model only when
          you know its provider policy supports the content you want.
        </p>
        {useCustom ? (
          <div className="mt-2 flex flex-col gap-2">
            <Input
              aria-label={`${label} custom model id`}
              value={customValue}
              onChange={(e) => { setCustomValue(e.target.value); onValueChange?.(e.target.value); }}
              placeholder="e.g. ollama/your-model:tag"
            />
            <button
              type="button"
              onClick={() => {
                setUseCustom(false);
                setCustomValue('');
                onValueChange?.(composeRoleModelValue({ mode, effort, custom: '', useCustom: false }));
              }}
              className="self-start text-xs text-muted-foreground underline"
            >
              Use a recommended model instead
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => { setUseCustom(true); onValueChange?.(customValue); }}
            className="mt-2 text-xs text-muted-foreground underline"
          >
            Use a custom model id
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground" data-testid={`${role}-effective`}>
        <span>{submitted ? 'Using:' : 'Resolves to:'}</span>
        <code className="break-all">{displayedModel}</code>
        <span>via {cost.routeLabel}</span>
        <span
          title={cost.detail}
          className={`rounded-full border px-2 py-0.5 font-medium ${COST_TAG_CLASS[cost.kind]}`}
        >
          {cost.tag}
        </span>
        {!submitted && <span>{inheritsFromTier ? '(inherited from tier default, else project default)' : '(inherited from project default)'}</span>}
      </div>
      {(isLikelyUncensoredModel(displayedModel) || displayedModel === RECOMMENDED_FREE_MODEL) && (
        <p className="text-xs text-muted-foreground">
          {isLikelyUncensoredModel(displayedModel)
            ? 'Likely uncensored; mature content still depends on the model.'
            : 'Recommended free OpenRouter router.'}
        </p>
      )}
      {preview?.refused && <p role="alert" className="text-xs text-destructive">{preview.message}</p>}
      {knownModelModality(displayedModel) === 'unverified' && (
        <p className="text-xs text-muted-foreground">Model modality unverified.</p>
      )}
    </div>
  );
}
