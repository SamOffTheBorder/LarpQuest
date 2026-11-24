'use client';

import { RoleModelPicker } from './role-model-picker';
import { MODEL_TIER_ROLES, countTierOverrides, previewModel, type ModelConfig, type ModelTier } from '@/lib/ai/roles';
import type { FreeModel } from '@/lib/ai/openrouter-models';
import type { LocalModel } from '@/lib/ai/ollama-models';

export function TierModelPicker({ tier, name, config, explicit, freeModels, localModels, creation = false, onValueChange }: {
  tier: ModelTier; name: string; config: ModelConfig; freeModels: FreeModel[]; localModels: LocalModel[];
  explicit: ModelConfig;
  creation?: boolean;
  onValueChange?: (value: string) => void;
}) {
  const roles = MODEL_TIER_ROLES[tier];
  const count = countTierOverrides(tier, explicit);
  return <div className="flex flex-col gap-1">
    <RoleModelPicker role={name} hideExperimental={creation} label={tier} current={config.tiers?.[tier]}
      effectiveModel={previewModel(roles[0], creation ? config : { ...config, [roles[0]]: undefined }).model}
      freeModels={tier === 'artist' ? [] : freeModels} localModels={tier === 'artist' ? [] : localModels} onValueChange={onValueChange} />
    <p className="text-xs text-muted-foreground">{count} explicit role override{count === 1 ? '' : 's'} take precedence.</p>
  </div>;
}
