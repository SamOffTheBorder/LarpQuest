'use server';

import { revalidatePath } from 'next/cache';

import {
  CONFIGURABLE_TEXT_ROLES,
  fastDefaultModelConfig,
  RECOMMENDED_FREE_MODEL,
  type ConfigurableTextRole,
} from '@/lib/ai/roles';
import { buildFastFreeModelConfig, describeFastFreeModelConfig } from '@/lib/ai/performance-profiles';
import { listFreeModels } from '@/lib/ai/openrouter-models';
import { listLocalModels } from '@/lib/ai/ollama-models';
import { requireUser } from '@/lib/auth';
import { setChapterFormat, setTalkativeness } from '@/lib/engine/mode-switching';
import { getStory, updateStoryModelConfig } from '@/lib/engine/stories';

export type SettingsActionState = {
  status: 'idle' | 'success' | 'error';
  message?: string;
};

const initialIdle: SettingsActionState = { status: 'idle' };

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

  try {
    const story = await getStory(storyId, user.id);

    const nextConfig = { ...story.modelConfig };

    for (const role of CONFIGURABLE_TEXT_ROLES) {
      const value = formData.get(role);
      if (typeof value === 'string' && value.trim().length > 0) {
        nextConfig[role] = value.trim();
      } else {
        delete nextConfig[role];
      }
    }

    await updateStoryModelConfig(storyId, user.id, nextConfig);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Something went wrong.';
    return { status: 'error', message };
  }

  revalidatePath(`/stories/${storyId}`);
  return initialIdle;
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
    await updateStoryModelConfig(storyId, user.id, config);
    revalidatePath(`/stories/${storyId}`);
    return { status: 'success', message: describeFastFreeModelConfig(config) };
  } catch (error) {
    return {
      status: 'error',
      message: error instanceof Error ? error.message : 'Could not apply the performance profile.',
    };
  }
}

/** Restore an existing story to the same fast hybrid defaults used for new stories. */
export async function resetModelDefaultsAction(
  storyId: string,
  _prevState: SettingsActionState,
  _formData: FormData,
): Promise<SettingsActionState> {
  const user = await requireUser();

  try {
    await updateStoryModelConfig(storyId, user.id, fastDefaultModelConfig());
    revalidatePath(`/stories/${storyId}`);
    return { status: 'success', message: 'StoryForge fast defaults restored.' };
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
