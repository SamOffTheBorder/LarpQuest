'use server';

import { revalidatePath } from 'next/cache';

import {
  allFreeOpenRouterModelConfig,
  CONFIGURABLE_TEXT_ROLES,
  fastDefaultModelConfig,
  localModelConfig,
  RECOMMENDED_FREE_MODEL,
  type ConfigurableTextRole,
  MODEL_TIER_ROLES,
  MODEL_ROLES,
  isModelAllowedForRole,
  modelConfigSchema,
  knownModelModality,
  claudeSubscriptionModelConfig, CLAUDE_CODE_MODELS, CLAUDE_CODE_EFFORTS, isClaudeCodeModel, parseClaudeCodeModel, formatClaudeCodeModel, type ClaudeCodeEffort,
  type ModelTier,
  type ModelConfig,
} from '@/lib/ai/roles';
import { buildFastFreeModelConfig } from '@/lib/ai/performance-profiles';
import { listFreeModels } from '@/lib/ai/openrouter-models';
import { listLocalModels } from '@/lib/ai/ollama-models';
import { requireUser } from '@/lib/auth';
import { setChapterFormat, setTalkativeness } from '@/lib/engine/mode-switching';
import { getStory, updateStoryModelConfig, updateStoryTitle } from '@/lib/engine/stories';
import { setCombatPause, setResourceRegen } from '@/lib/engine/mode-switching';
import { getLiveTurn } from '@/lib/engine/turns';
import { setStoryResolution, setStoryDiceHiddenAudience } from '@/lib/engine/stories';
import { DiceServiceError } from '@/lib/engine/dice';

export type SettingsActionState = {
  status: 'idle' | 'success' | 'error';
  message?: string;
};

const initialIdle: SettingsActionState = { status: 'idle' };

/** Form field, pass key, default value, and whether the key is always stored (model-call-reduction 5.2). */
const NEW_PASS_FIELDS = [
  ['validatorRulesPass', 'validator_rules', 'model', false],
  ['retrievalPass', 'retrieval', 'vector', true],
  ['moderationPass', 'moderation', 'model', false],
  ['postPublishPass', 'post_publish', 'separate', false],
] as const;

async function applyProfile(storyId: string, userId: string, profile: ReturnType<typeof localModelConfig>, preserveMedia = false) {
  const story = await getStory(storyId, userId);
  // A turn can lock between this check and the later write; turn-loop work will make it atomic.
  const turn = await getLiveTurn(storyId, userId);
  if (turn && ['locked', 'generating', 'validating'].includes(turn.status)) {
    throw new Error('Model profiles cannot be changed during an active turn.');
  }
  const media = preserveMedia ? Object.fromEntries((['embedder', 'illustrator', 'videographer'] as const).filter((key) => story.modelConfig[key] !== undefined).map((key) => [key, story.modelConfig[key]])) : {};
  const artist = preserveMedia && story.modelConfig.tiers?.artist !== undefined ? { tiers: { artist: story.modelConfig.tiers.artist } } : {};
  await updateStoryModelConfig(storyId, userId, { ...profile, ...media, ...artist, ...(story.modelConfig.passes ? { passes: story.modelConfig.passes } : {}) });
}

export async function updateStoryTitleAction(
  storyId: string,
  _prevState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const user = await requireUser();
  const title = formData.get('title');
  if (typeof title !== 'string' || title.trim().length === 0) {
    return { status: 'error', message: 'Story name is required.' };
  }

  try {
    await updateStoryTitle(storyId, user.id, title);
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : 'Could not rename story.' };
  }

  revalidatePath(`/stories/${storyId}`);
  revalidatePath(`/stories/${storyId}/settings`);
  revalidatePath('/stories');
  return { status: 'success', message: 'Story name updated.' };
}

/**
 * Sets how fights are paced and whether tracked pools refill on their own.
 * Both are narrator-prompt knobs read fresh by `generateTurn`, so a change
 * takes effect from the next chapter and never touches published ones.
 */
export async function updateStoryPlayRulesAction(
  storyId: string,
  _prevState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const user = await requireUser();
  const combatPause = formData.get('combatPause');
  const resourceRegen = formData.get('resourceRegen');

  try {
    if (typeof combatPause === 'string' && combatPause.length > 0) {
      await setCombatPause(storyId, user.id, combatPause);
    }
    if (typeof resourceRegen === 'string' && resourceRegen.length > 0) {
      await setResourceRegen(storyId, user.id, resourceRegen);
    }
  } catch (error) {
    return {
      status: 'error',
      message: error instanceof Error ? error.message : 'Could not update play rules.',
    };
  }

  revalidatePath(`/stories/${storyId}`);
  revalidatePath(`/stories/${storyId}/settings`);
  return { status: 'success', message: 'Saved. It applies from the next chapter.' };
}

/**
 * Updates the per-role model overrides for every configurable text role.
 * Reads the story's current model_config first, then for each role sets the
 * trimmed value or deletes the entry when blank, so a role left on "Project
 * default" falls back to DEFAULT_MODELS. The whole map is re-validated through
 * `modelConfigSchema` inside `updateStoryModelConfig`.
 */
export async function updateModelOverridesAction(
  storyId: string,
  _prevState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const user = await requireUser();
  const removedRoles: string[] = [];

  try {
    const story = await getStory(storyId, user.id);

    const nextConfig = { ...story.modelConfig };
    const visibleRoles: readonly string[] = [...CONFIGURABLE_TEXT_ROLES, 'premise', 'illustrator'];
    for (const role of MODEL_ROLES) {
      const model = nextConfig[role];
      if (!visibleRoles.includes(role) && model && !isModelAllowedForRole(model, role)) {
        delete nextConfig[role];
        removedRoles.push(role);
      }
    }

    for (const role of [...CONFIGURABLE_TEXT_ROLES, 'premise', 'illustrator'] as const) {
      const value = formData.get(role);
      if (value === null) continue;
      if (role === 'illustrator' && typeof value === 'string' && value.trim() !== story.modelConfig.illustrator && knownModelModality(value.trim()) === 'text') {
        throw new Error('Model modality is incompatible with the artist role.');
      }
      if (typeof value === 'string' && value.trim().length > 0) {
        if (isClaudeCodeModel(value.trim())) parseClaudeCodeModel(value.trim());
        nextConfig[role] = value.trim();
      } else {
        delete nextConfig[role];
      }
    }

    const tiers = { ...nextConfig.tiers };
    for (const tier of Object.keys(MODEL_TIER_ROLES) as ModelTier[]) {
      const value = formData.get(`tier.${tier}`);
      if (typeof value === 'string') {
        if (isClaudeCodeModel(value.trim())) parseClaudeCodeModel(value.trim());
        if (value.trim()) tiers[tier] = value.trim();
        else delete tiers[tier];
      }
    }
    if (JSON.stringify(tiers) !== JSON.stringify(nextConfig.tiers ?? {})) {
      // A turn can lock between this check and the settings write.
      const turn = await getLiveTurn(storyId, user.id);
      if (turn && ['locked', 'generating', 'validating'].includes(turn.status)) {
        throw new Error('Model tiers cannot be changed during an active turn.');
      }
    }
    if (Object.keys(tiers).length) nextConfig.tiers = tiers;
    else delete nextConfig.tiers;
    const clear = formData.get('clearTierOverrides');
    if (typeof clear === 'string' && clear in MODEL_TIER_ROLES) {
      for (const role of MODEL_TIER_ROLES[clear as ModelTier]) delete nextConfig[role];
    }
    const gatekeeperPass = formData.get('gatekeeperPass');
    if (gatekeeperPass !== null) {
      const parsed = modelConfigSchema.shape.passes.parse({ gatekeeper: gatekeeperPass });
      // Only this switch's own key is set or cleared; other keys (canon) stay.
      // Clearing restores absence, and `passes` goes only when it would be empty.
      const passes = { ...nextConfig.passes };
      if (parsed?.gatekeeper === 'batch') passes.gatekeeper = 'batch';
      else delete passes.gatekeeper;
      if (Object.keys(passes).length > 0) nextConfig.passes = passes;
      else delete nextConfig.passes;
    }
    const validatorPass = formData.get('validatorPass');
    if (validatorPass !== null) {
      const parsed = modelConfigSchema.shape.passes.parse({ validator: validatorPass });
      const passes = { ...nextConfig.passes };
      if (parsed?.validator === 'compact') passes.validator = 'compact';
      else delete passes.validator;
      if (Object.keys(passes).length) nextConfig.passes = passes;
      else delete nextConfig.passes;
    }
    // model-call-reduction 5.2: each field sets or clears only its own key.
    // A value equal to the key's default deletes it, except `retrieval`, which
    // is always stored explicitly so a later change of default cannot move it.
    for (const [field, passKey, defaultValue, keepExplicit] of NEW_PASS_FIELDS) {
      const raw = formData.get(field);
      if (raw === null) continue;
      const parsed = modelConfigSchema.shape.passes.parse({ [passKey]: raw });
      const value = parsed?.[passKey];
      const passes: Record<string, string | undefined> = { ...nextConfig.passes };
      if (value !== undefined && (keepExplicit || value !== defaultValue)) passes[passKey] = value;
      else delete passes[passKey];
      if (Object.values(passes).some((v) => v !== undefined)) nextConfig.passes = passes as NonNullable<ModelConfig['passes']>;
      else delete nextConfig.passes;
    }
    modelConfigSchema.parse(nextConfig);

    await updateStoryModelConfig(storyId, user.id, nextConfig);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Something went wrong.';
    return { status: 'error', message };
  }

  revalidatePath(`/stories/${storyId}`);
  return removedRoles.length
    ? { status: 'success', message: `Saved. Removed refused hidden model overrides: ${removedRoles.join(', ')}.` }
    : initialIdle;
}

export async function applyClaudeSubscriptionProfileAction(storyId: string, _prevState: SettingsActionState, formData: FormData): Promise<SettingsActionState> {
  const user = await requireUser();
  try {
    const model = formData.get('model');
    const effort = formData.get('effort');
    if ((model !== null && typeof model !== 'string') || (effort !== null && typeof effort !== 'string') || (model && !CLAUDE_CODE_MODELS.some((item) => item.id === model)) || (effort && !(CLAUDE_CODE_EFFORTS as readonly string[]).includes(effort)) || (!model && effort)) throw new Error('Choose a Claude subscription model and effort.');
    let config;
    if (model === null || model === '') {
      config = claudeSubscriptionModelConfig();
    } else {
      const parsed = parseClaudeCodeModel(formatClaudeCodeModel({ model, ...(effort ? { effort: effort as ClaudeCodeEffort } : {}) }));
      config = claudeSubscriptionModelConfig({ model: parsed.model, ...(parsed.effort ? { effort: parsed.effort } : {}) });
    }
    await applyProfile(storyId, user.id, config, true);
    revalidatePath(`/stories/${storyId}`);
    return { status: 'success', message: 'Claude subscription settings applied.' };
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : 'Could not apply Claude subscription settings.' };
  }
}

/**
 * Move one affected text role to the cataloged OpenRouter free-model router.
 * The role is validated here because this action is also called directly by
 * the client-side generation error prompt, not only by the settings form.
 */
export async function applyRecommendedModelFallbackAction(
  storyId: string,
  role: string,
): Promise<SettingsActionState> {
  const user = await requireUser();

  if (!(CONFIGURABLE_TEXT_ROLES as readonly string[]).includes(role)) {
    return { status: 'error', message: 'That model role cannot use this fallback.' };
  }

  try {
    const story = await getStory(storyId, user.id);
    const nextConfig = { ...story.modelConfig };
    nextConfig[role as ConfigurableTextRole] = RECOMMENDED_FREE_MODEL;
    await updateStoryModelConfig(storyId, user.id, nextConfig);
    revalidatePath(`/stories/${storyId}`);
    return {
      status: 'success',
      message: `${role} now uses the recommended free fallback. Retry generation.`,
    };
  } catch (error) {
    return {
      status: 'error',
      message: error instanceof Error ? error.message : 'Could not apply the model fallback.',
    };
  }
}

/** Apply the low-latency/free routing profile without editing seven dropdowns. */
export async function applyPerformanceProfileAction(
  storyId: string,
  _prevState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const user = await requireUser();
  const profile = formData.get('profile');

  if (profile !== 'fast-free') {
    return { status: 'error', message: 'Choose a performance profile.' };
  }

  try {
    const [freeModels, localModels] = await Promise.all([listFreeModels(), listLocalModels()]);
    const config = buildFastFreeModelConfig(freeModels, localModels);
    await applyProfile(storyId, user.id, config);
    revalidatePath(`/stories/${storyId}`);
    return { status: 'success', message: 'Fast/free profile applied. Previous tier and role choices were replaced.' };
  } catch (error) {
    return {
      status: 'error',
      message: error instanceof Error ? error.message : 'Could not apply the performance profile.',
    };
  }
}

/** Apply OpenRouter's zero-priced router to every text role in one click. */
export async function applyAllFreeOpenRouterProfileAction(
  storyId: string,
  _prevState: SettingsActionState,
  _formData: FormData,
): Promise<SettingsActionState> {
  void _prevState; void _formData;
  const user = await requireUser();

  try {
    await applyProfile(storyId, user.id, allFreeOpenRouterModelConfig());
    revalidatePath(`/stories/${storyId}`);
    return {
      status: 'success',
      message: 'All-free profile applied. Previous tier and role choices were replaced.',
    };
  } catch (error) {
    return {
      status: 'error',
      message: error instanceof Error ? error.message : 'Could not apply the all-free OpenRouter preset.',
    };
  }
}

/** Apply the zero-provider-cost preset for every configurable text role. */
export async function applyLocalModelProfileAction(
  storyId: string,
  _prevState: SettingsActionState,
  _formData: FormData,
): Promise<SettingsActionState> {
  void _prevState; void _formData;
  const user = await requireUser();

  try {
    await applyProfile(storyId, user.id, localModelConfig());
    revalidatePath(`/stories/${storyId}`);
    return {
      status: 'success',
      message: 'Local profile applied. Previous tier and role choices were replaced.',
    };
  } catch (error) {
    return {
      status: 'error',
      message: error instanceof Error ? error.message : 'Could not apply the local model preset.',
    };
  }
}

/** Restore an existing story to the same fast hybrid defaults used for new stories. */
export async function resetModelDefaultsAction(
  storyId: string,
  _prevState: SettingsActionState,
  _formData: FormData,
): Promise<SettingsActionState> {
  void _prevState; void _formData;
  const user = await requireUser();

  try {
    await applyProfile(storyId, user.id, fastDefaultModelConfig());
    revalidatePath(`/stories/${storyId}`);
    return { status: 'success', message: 'Fast defaults applied. Previous tier and role choices were replaced.' };
  } catch (error) {
    return {
      status: 'error',
      message: error instanceof Error ? error.message : 'Could not reset model defaults.',
    };
  }
}

/** Owner/GM-only story-format update. Authorization is rechecked inside the
 * engine write, regardless of whether the caller could see the form. */
export async function updateChapterFormatAction(
  storyId: string,
  _prevState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const user = await requireUser();
  const chapterFormat = formData.get('chapterFormat');

  if (typeof chapterFormat !== 'string') {
    return { status: 'error', message: 'Choose a chapter format.' };
  }

  try {
    await setChapterFormat(storyId, user.id, chapterFormat);
  } catch (error) {
    return {
      status: 'error',
      message: error instanceof Error ? error.message : 'Something went wrong.',
    };
  }

  revalidatePath(`/stories/${storyId}`);
  return initialIdle;
}

export async function updateTalkativenessAction(
  storyId: string,
  _prevState: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const user = await requireUser();
  const raw = formData.get('talkativeness');
  const value = typeof raw === 'string' ? Number(raw) : NaN;
  if (!Number.isFinite(value)) return { status: 'error', message: 'Choose a talkativeness value.' };
  try {
    await setTalkativeness(storyId, user.id, value);
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : 'Could not save talkativeness.' };
  }
  revalidatePath(`/stories/${storyId}`);
  return { status: 'success', message: 'Talkativeness saved for future chapters.' };
}

/** Actor identity always comes from the verified session, never FormData. */
export async function updateStoryResolutionAction(
  storyId: string, _prevState: SettingsActionState, formData: FormData,
): Promise<SettingsActionState> {
  const user = await requireUser();
  try {
    const model = formData.get('resolutionModel');
    const raw = formData.get('resolutionConfig');
    if (typeof model !== 'string' || typeof raw !== 'string') return { status: 'error', message: 'Choose dice settings.' };
    if (model === '' && raw !== '') return { status: 'error', message: 'Choose dice settings.' };
    await setStoryResolution(storyId, user.id, model === '' ? null : model, model === '' ? null : JSON.parse(raw));
  } catch (error) {
    return { status: 'error', message: error instanceof DiceServiceError ? error.message : 'Could not save dice settings.' };
  }
  revalidatePath(`/stories/${storyId}`);
  revalidatePath(`/stories/${storyId}/settings`);
  return { status: 'success', message: 'Dice settings saved.' };
}
export async function updateStoryDiceAudienceAction(
  storyId: string, _prevState: SettingsActionState, formData: FormData,
): Promise<SettingsActionState> {
  const user = await requireUser();
  try {
    const audience = formData.get('hiddenAudience');
    if (typeof audience !== 'string') return { status: 'error', message: 'Choose a hidden-roll audience.' };
    await setStoryDiceHiddenAudience(storyId, user.id, audience);
  } catch (error) {
    return { status: 'error', message: error instanceof DiceServiceError ? error.message : 'Could not save hidden-roll audience.' };
  }
  revalidatePath(`/stories/${storyId}`);
  revalidatePath(`/stories/${storyId}/settings`);
  return { status: 'success', message: 'Audience saved for future rolls.' };
}
