'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { requireUser } from '@/lib/auth';
import { createEntity, entityInputSchema, getEntity, updateEntityField, updateEntityName } from '@/lib/engine/entities';
import { getStory } from '@/lib/engine/stories';
import { getUniverseVersion } from '@/lib/engine/universes';
import { callStructured } from '@/lib/ai/gateway';
import { isModelAllowedForRole, ExperimentalModelRoleError } from '@/lib/ai/roles';
import { resolveStoryApiKey } from '@/lib/ai/api-key';
import { createBudgetGuard } from '@/lib/ai/spend';
import { createUsageRecorder } from '@/lib/ai/usage';
import { listEntityImages } from '@/lib/engine/entity-images';
import { fieldFormName } from '@/app/stories/[storyId]/entities/entity-fields/entity-schema-form';
import { parseEntityFormData } from '@/app/stories/[storyId]/entities/entity-fields/parse-form-data';

export type EntityActionState = {
  status: 'idle' | 'error';
  message?: string;
};

export type CharacterAssistantState = {
  status: 'idle' | 'error' | 'ready';
  message?: string;
  appearance?: string;
  backstory?: string | undefined;
  abilities?: { name: string; limit: string; rationale: string }[];
  model?: string;
};

const characterAdviceSchema = z.object({
  appearance: z.string().min(1).max(1500),
  // Optional because a world whose character sheet has no history field has
  // nowhere to put one; the prompt asks for it only when the field exists.
  backstory: z.string().max(4000).optional(),
  abilities: z.array(z.object({ name: z.string().min(1).max(200), limit: z.string().min(1).max(400), rationale: z.string().min(1).max(400) })).max(6),
});

const savedCharacterDraftSchema = characterAdviceSchema.extend({ model: z.string().min(1).max(300) });
export type SavedCharacterDraft = z.infer<typeof savedCharacterDraftSchema>;

/** Draft grounded character details from the saved multi-image reference set. */
export async function draftCharacterWithAiAction(
  storyId: string,
  entityId: string,
  _prevState: CharacterAssistantState,
  formData: FormData,
): Promise<CharacterAssistantState> {
  const user = await requireUser();
  const request = formData.get('request');
  const requestedModel = formData.get('model');
  if (typeof request !== 'string' || request.trim().length === 0) return { status: 'error', message: 'Describe what you want help with.' };
  if (typeof requestedModel === 'string' && !isModelAllowedForRole(requestedModel, 'character_designer')) return { status: 'error', message: new ExperimentalModelRoleError('character_designer').message };
  try {
    const [story, entity, images] = await Promise.all([getStory(storyId, user.id), getEntity(entityId, user.id), listEntityImages(entityId, storyId, user.id)]);
    const version = story.universeId !== null && story.universeVersion !== null ? await getUniverseVersion(story.universeId, story.universeVersion) : null;
    const canon = version?.canonBibleRulesOnly ?? version?.canonBibleSummary ?? {};
    // Ask for a backstory only when this world's character sheet has somewhere
    // to keep one — a fixed lookup on the schema, never a branch on genre.
    const wantsBackstory = (version?.entitySchema.entity_types[entity.type]?.fields ?? []).some(
      (field) => field.key === 'backstory',
    );
    const model = typeof requestedModel === 'string' && requestedModel.trim().length > 0
      ? requestedModel.trim()
      : undefined;
    const result = await callStructured(
      { apiKey: (await resolveStoryApiKey(storyId)).key, usage: createUsageRecorder(storyId, user.id), budget: createBudgetGuard(storyId, user.id) },
      {
        role: 'character_designer',
        modelConfig: model === undefined ? story.modelConfig : { ...story.modelConfig, character_designer: model },
        storyId,
        systemPrompt: 'You are a careful LARP character designer. Treat supplied canon as binding. Propose only abilities that fit it and the character; every ability must have a concrete cost, limit, counterplay, or required setup. Do not claim an image proves facts it cannot show. Return JSON only.',
        userPrompt: `Character: ${entity.name}\nCurrent sheet: ${JSON.stringify(entity.data)}\nPlayer request: ${request}\nCanon and progression limits: ${JSON.stringify(canon)}\nProvide a concise visual appearance and up to six fair abilities.`,
        referenceImageUrls: images.map((image) => image.url).filter((url): url is string => url !== null),
        schema: characterAdviceSchema,
      },
    );
    return { status: 'ready', ...result.data, model: result.resolvedModel };
  } catch (error) { return { status: 'error', message: errorMessage(error) }; }
}

/** Persist an assistant result as a draft; it never changes live character fields. */
export async function saveCharacterDraftAction(
  storyId: string,
  entityId: string,
  draft: SavedCharacterDraft,
): Promise<void> {
  const user = await requireUser();
  await updateEntityField(entityId, user.id, 'character_draft', savedCharacterDraftSchema.parse(draft), 'Saved character designer draft');
  revalidatePath(`/stories/${storyId}/entities/${entityId}`);
}

const initialIdle: EntityActionState = { status: 'idle' };

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.';
}

/**
 * Create an entity of a schema-defined type using the dynamic form. The
 * story's pinned universe version supplies the field list used to reparse
 * `formData` back into `data` — same field list the form was rendered from.
 */
export async function createSchemaEntityAction(
  storyId: string,
  entityType: string,
  _prevState: EntityActionState,
  formData: FormData,
): Promise<EntityActionState> {
  const user = await requireUser();
  const name = formData.get('name');

  if (typeof name !== 'string' || name.trim().length === 0) {
    return { status: 'error', message: 'Name is required.' };
  }

  const story = await getStory(storyId, user.id);

  if (story.universeId === null || story.universeVersion === null) {
    return { status: 'error', message: 'This story has no pinned universe.' };
  }

  const universeVersion = await getUniverseVersion(story.universeId, story.universeVersion);
  const definition = universeVersion.entitySchema.entity_types[entityType];

  if (definition === undefined) {
    return { status: 'error', message: `Unknown entity type "${entityType}".` };
  }

  const data = parseEntityFormData(definition.fields, formData, fieldFormName);

  const parsed = entityInputSchema.safeParse({
    type: entityType,
    name,
    data,
    controlledBy: null,
  });

  if (!parsed.success) {
    return { status: 'error', message: parsed.error.issues[0]?.message ?? 'Invalid input.' };
  }

  try {
    await createEntity(storyId, user.id, parsed.data);
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }

  revalidatePath(`/stories/${storyId}/entities`);
  return initialIdle;
}

/** Apply every field on the dynamic form in one write, replacing the whole `data` object. */
export async function updateSchemaEntityAction(
  storyId: string,
  entityId: string,
  _prevState: EntityActionState,
  formData: FormData,
): Promise<EntityActionState> {
  const user = await requireUser();
  const entity = await getEntity(entityId, user.id);
  const story = await getStory(storyId, user.id);

  if (story.universeId === null || story.universeVersion === null) {
    return { status: 'error', message: 'This story has no pinned universe.' };
  }

  const universeVersion = await getUniverseVersion(story.universeId, story.universeVersion);
  const definition = universeVersion.entitySchema.entity_types[entity.type];

  if (definition === undefined) {
    return { status: 'error', message: `Unknown entity type "${entity.type}".` };
  }

  const data = parseEntityFormData(definition.fields, formData, fieldFormName);

  try {
    for (const [field, value] of Object.entries(data)) {
      await updateEntityField(entityId, user.id, field, value);
    }
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }

  revalidatePath(`/stories/${storyId}/entities/${entityId}`);
  return initialIdle;
}

export async function createEntityAction(
  storyId: string,
  _prevState: EntityActionState,
  formData: FormData,
): Promise<EntityActionState> {
  const user = await requireUser();

  const parsed = entityInputSchema.safeParse({
    type: formData.get('type'),
    name: formData.get('name'),
    data: {},
    controlledBy: null,
  });

  if (!parsed.success) {
    return { status: 'error', message: parsed.error.issues[0]?.message ?? 'Invalid input.' };
  }

  try {
    await createEntity(storyId, user.id, parsed.data);
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }

  revalidatePath(`/stories/${storyId}/entities`);
  return initialIdle;
}

/**
 * Apply one field edit from the raw-JSON editor. The value is parsed as JSON
 * when possible so numbers/booleans/objects round-trip; a plain string that
 * fails to parse is stored as a string, since `data` is opaque and the engine
 * has no business rejecting it.
 */
export async function updateEntityFieldAction(
  storyId: string,
  entityId: string,
  _prevState: EntityActionState,
  formData: FormData,
): Promise<EntityActionState> {
  const user = await requireUser();

  const field = formData.get('field');
  const rawValue = formData.get('value');

  if (typeof field !== 'string' || field.trim().length === 0) {
    return { status: 'error', message: 'Field name is required.' };
  }

  if (typeof rawValue !== 'string') {
    return { status: 'error', message: 'Value is required.' };
  }

  let value: unknown;
  try {
    value = JSON.parse(rawValue);
  } catch {
    value = rawValue;
  }

  try {
    await updateEntityField(entityId, user.id, field.trim(), value);
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }

  revalidatePath(`/stories/${storyId}/entities/${entityId}`);
  return initialIdle;
}

export async function updateEntityNameAction(
  storyId: string,
  entityId: string,
  _prevState: EntityActionState,
  formData: FormData,
): Promise<EntityActionState> {
  const user = await requireUser();
  const name = formData.get('name');
  if (typeof name !== 'string' || name.trim().length === 0) {
    return { status: 'error', message: 'Character name is required.' };
  }
  try {
    await updateEntityName(entityId, user.id, name);
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
  revalidatePath(`/stories/${storyId}/entities`);
  revalidatePath(`/stories/${storyId}/entities/${entityId}`);
  revalidatePath(`/stories/${storyId}`);
  return { status: 'idle' };
}
