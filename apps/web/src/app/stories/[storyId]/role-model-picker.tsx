'use client';

import { useState } from 'react';

import { Input } from '@/components/ui/input';
import type { FreeModel } from '@/lib/ai/openrouter-models';
import type { LocalModel } from '@/lib/ai/ollama-models';
import { isLikelyUncensoredModel, labelModel } from '@/lib/ai/model-labels';
import { isOllamaModel, RECOMMENDED_FREE_MODEL } from '@/lib/ai/roles';

const DEFAULT = '';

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
}: {
  role: string;
  label: string;
  current: string | undefined;
  /** The concrete model used when the selector is left on Project default. */
  effectiveModel: string;
  freeModels: FreeModel[];
  localModels: LocalModel[];
}) {
  const presetModels = [...freeModels, ...localModels];
  const currentIsPreset = current !== undefined && presetModels.some((m) => m.id === current);
  const startMode = current === undefined || current === '' || !currentIsPreset ? DEFAULT : current;

  const [mode, setMode] = useState<string>(startMode);
  const [customValue, setCustomValue] = useState(currentIsPreset || !current ? '' : current);
  const [useCustom, setUseCustom] = useState(!currentIsPreset && Boolean(current));

  // The value actually submitted for this role.
  const submitted = useCustom ? customValue : mode;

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
        }}
        className="model-select h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground shadow-sm"
      >
        <option value={DEFAULT}>Project default</option>
        {localModels.length > 0 && (
          <optgroup label="Local (Ollama)">
            {localModels.map((m) => (
              <option key={m.id} value={m.id}>
                {labelModel(m.name, m.id)}
              </option>
            ))}
          </optgroup>
        )}
        {freeModels.length > 0 && (
          <optgroup label="Free OpenRouter models">
            {freeModels.map((m) => (
              <option key={m.id} value={m.id}>
                {labelModel(m.name, m.id)}
              </option>
            ))}
          </optgroup>
        )}
      </select>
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
              onChange={(e) => setCustomValue(e.target.value)}
              placeholder="e.g. ollama/your-model:tag"
            />
            <button
              type="button"
              onClick={() => {
                setUseCustom(false);
                setCustomValue('');
              }}
              className="self-start text-xs text-muted-foreground underline"
            >
              Use a recommended model instead
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setUseCustom(true)}
            className="mt-2 text-xs text-muted-foreground underline"
          >
            Use a custom model id
          </button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Using:{' '}
        <code className="break-all">{effectiveModel}</code>{' '}
        <span className="font-medium">
          {isOllamaModel(effectiveModel)
            ? '(Local Ollama; runs only on this computer)'
            : isLikelyUncensoredModel(effectiveModel)
              ? '(Likely uncensored; mature content still depends on the model)'
            : effectiveModel === RECOMMENDED_FREE_MODEL
              ? '(Recommended free OpenRouter router)'
              : effectiveModel.endsWith(':free')
              ? '(Free OpenRouter)'
              : '(OpenRouter)'}
        </span>
      </p>
    </div>
  );
}
