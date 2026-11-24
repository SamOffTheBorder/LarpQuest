'use client';

import { useState } from 'react';

import { RoleModelPicker } from '@/app/stories/[storyId]/role-model-picker';
import { TierModelPicker } from '@/app/stories/[storyId]/tier-model-picker';
import { FreeModelRoleGuide } from '@/components/free-model-role-guide';
import type { FreeModel } from '@/lib/ai/openrouter-models';
import type { LocalModel } from '@/lib/ai/ollama-models';
import {
  CLAUDE_CODE_MODELS, CLAUDE_CODE_EFFORTS, resolveCreationPreset,
  type ClaudeCodeEffort,
  type SubscriptionChoice,
  allFreeOpenRouterModelConfig,
  fastDefaultModelConfig,
  localModelConfig,
  RECOMMENDED_FREE_MODEL,
  MODEL_TIER_ROLES,
  type ModelTier,
  type ModelConfig,
  resolveInheritedModel,
} from '@/lib/ai/roles';
import { CREATION_MODEL_ROLES } from '@/lib/engine/premise-schema';

/**
 * The full per-role model grid, on the story-creation screen — the same
 * surface a story's Model Settings offers, but before the story exists.
 *
 * Every role starts from a base preset (fast hosted hybrid, or all-local
 * Ollama). Each picker overrides one role on top of that base; left on
 * "Project default" it inherits the base preset's model for that role. The
 * grid submits each override under `model.<role>`, and the base under
 * `useLocalModelPreset` — the server merges them (`premiseModelConfig`).
 *
 * The `premise` role's pick takes effect immediately (it writes the premise);
 * every other role's pick is carried onto the created story's `model_config`
 * so the story runs turn 1 on the models the GM chose here.
 */
export function PremiseModelGrid({
  freeModels,
  localModels,
  preset,
  onPresetChange,
}: {
  freeModels: FreeModel[];
  localModels: LocalModel[];
  preset: { modelPreset: 'local' | 'hosted' | 'claude'; subscriptionChoice?: SubscriptionChoice };
  onPresetChange: (preset: { modelPreset: 'local' | 'hosted' | 'claude'; subscriptionChoice?: SubscriptionChoice }) => void;
}) {
  const useLocal = preset.modelPreset === 'local';
  const useClaude = preset.modelPreset === 'claude';
  const claudeModel = preset.subscriptionChoice?.model ?? '';
  const claudeEffort = preset.subscriptionChoice?.effort ?? '';
  const [useAllFreeOpenRouter, setUseAllFreeOpenRouter] = useState(false);
  const [tiers, setTiers] = useState<NonNullable<ModelConfig['tiers']>>({});
  const [explicit, setExplicit] = useState<ModelConfig>({});
  const base = useClaude ? resolveCreationPreset('claude', { ...(claudeModel ? { model: claudeModel as (typeof CLAUDE_CODE_MODELS)[number]['id'] } : {}), ...(claudeEffort ? { effort: claudeEffort as ClaudeCodeEffort } : {}) })! : useAllFreeOpenRouter
    ? allFreeOpenRouterModelConfig()
    : useLocal
      ? localModelConfig()
      : fastDefaultModelConfig();

  return (
    <div className="flex flex-col gap-3">
      <label className="flex items-start gap-2 text-sm">
        <input
          name="useLocalModelPreset"
          type="checkbox"
          className="mt-0.5"
          checked={useLocal}
          onChange={(e) => {
            onPresetChange({ modelPreset: e.target.checked ? 'local' : 'hosted' });
            if (e.target.checked) setUseAllFreeOpenRouter(false);
          }}
        />
        <span>
          <span className="font-medium">Recommended free preset: use local models (Ollama)</span>
          <span className="block text-xs text-muted-foreground">
            On = every text role runs on this computer and uses no OpenRouter credit. Turn it off
            only if you want the hosted/hybrid configuration.
          </span>
        </span>
      </label>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="subscriptionPreset" checked={useClaude} onChange={(e) => { onPresetChange({ modelPreset: e.target.checked ? 'claude' : 'hosted', ...(e.target.checked ? { subscriptionChoice: {} } : {}) }); if (e.target.checked) setUseAllFreeOpenRouter(false); }} />
        Claude subscription (this computer)
      </label>
      {useClaude && <div className="flex flex-col gap-2 text-sm">
        <label>Model <select name="subscriptionModel" value={claudeModel} onChange={(e) => onPresetChange({ modelPreset: 'claude', subscriptionChoice: { ...preset.subscriptionChoice, model: (e.target.value || undefined) as SubscriptionChoice['model'] } })}><option value="">Recommended mix</option>{CLAUDE_CODE_MODELS.map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}</select></label>
        <label>Effort <select name="subscriptionEffort" value={claudeEffort} onChange={(e) => onPresetChange({ modelPreset: 'claude', subscriptionChoice: { ...preset.subscriptionChoice, effort: (e.target.value || undefined) as SubscriptionChoice['effort'] } })}><option value="">Default</option>{CLAUDE_CODE_EFFORTS.map((effort) => <option key={effort} value={effort}>{effort}</option>)}</select></label>
        <p>The Claude Code program must be installed and signed in on this computer, and StoryForge started with the launcher.</p>
      </div>}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            onPresetChange({ modelPreset: 'hosted' });
            setUseAllFreeOpenRouter(true);
          }}
          className="rounded-md border border-input px-3 py-2 text-sm font-medium hover:bg-accent"
        >
          Use all free OpenRouter models
        </button>
        {useAllFreeOpenRouter && (
          <>
            <span className="text-xs text-muted-foreground">
              Every text role is set to <code>{RECOMMENDED_FREE_MODEL}</code>.
            </span>
            <button
              type="button"
              onClick={() => setUseAllFreeOpenRouter(false)}
              className="text-xs text-muted-foreground underline"
            >
              Customize roles
            </button>
          </>
        )}
      </div>

      {useAllFreeOpenRouter && CREATION_MODEL_ROLES.map((role) => (
        <input key={role} type="hidden" name={`preset.${role}`} value={RECOMMENDED_FREE_MODEL} />
      ))}
      <div className="grid gap-3 sm:grid-cols-2">
        {(Object.keys(MODEL_TIER_ROLES) as ModelTier[]).map((tier) => (
          <TierModelPicker key={tier} tier={tier} name={`tier.${tier}`} config={{ ...base, tiers }} explicit={explicit} freeModels={freeModels} localModels={localModels} creation
            onValueChange={(value) => setTiers((previous) => ({ ...previous, [tier]: value || undefined }))} />
        ))}
      </div>
      <details>
        <summary>Advanced role overrides</summary>
        <div className="grid gap-3 sm:grid-cols-2">
          {CREATION_MODEL_ROLES.map((role) => (
            <RoleModelPicker
              key={role}
              role={`model.${role}`}
              label={ROLE_LABELS[role]}
              current={undefined}
              effectiveModel={resolveInheritedModel(role, { tiers }, base)}
              freeModels={freeModels}
              localModels={localModels}
              onValueChange={(value) => setExplicit((previous) => ({ ...previous, [role]: value || undefined }))}
            />
          ))}
        </div>
      </details>

      <p className="text-xs text-muted-foreground">
        The <span className="font-medium">premise</span> role writes your premise now; the rest are
        saved to the new story and used from its first turn. Pick a free OpenRouter model, a local
        Ollama model, or <span className="font-medium">Custom…</span> for any model id (e.g.{' '}
        <code>anthropic/claude-sonnet-4.5</code>). Premise generation bills your account, using your
        own OpenRouter key if you have one saved.
      </p>
      <FreeModelRoleGuide freeModels={freeModels} />
    </div>
  );
}

const ROLE_LABELS: Record<(typeof CREATION_MODEL_ROLES)[number], string> = {
  premise: 'Premise (writes your premise now)',
  character_designer: 'Character designer',
  world_builder: 'World builder',
  researcher: 'Researcher',
  arc_planner: 'Arc planner',
  beat_checker: 'Beat checker',
  narrator: 'Narrator',
  validator: 'Validator',
  extractor: 'Extractor',
  summarizer: 'Summarizer',
  gatekeeper: 'Gatekeeper',
  moderator: 'Moderator',
  voice_caster: 'Voice caster',
};
