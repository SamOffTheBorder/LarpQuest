'use server';

import { revalidatePath } from 'next/cache';

import { isModelAllowedForRole, ExperimentalModelRoleError } from '@/lib/ai/roles';
import { proposeSchemaEdit, type SchemaProposal } from '@/lib/ai/schema-editor-call';
import { resolveStoryApiKey } from '@/lib/ai/api-key';
import { createBudgetGuard } from '@/lib/ai/spend';
import { createUsageRecorder } from '@/lib/ai/usage';
import { requireUser } from '@/lib/auth';
import {
  applySchemaEdits,
  publishSchemaEdit,
  schemaEditOperationSchema,
  SchemaEditError,
  schemaEditWarnings,
  type SchemaEditOperation,
  type SchemaEditWarning,
} from '@/lib/engine/schema-editing';
import { getStory, upgradeStoryUniverseVersion } from '@/lib/engine/stories';
import { getUniverseVersion } from '@/lib/engine/universes';

/**
 * Server actions for the world schema editor.
 *
 * Two entry points, both owner-gated: `proposeSchemaEditAction` asks the
 * `world_builder` role to turn plain language into operations (proposing
 * only — it writes nothing), and `applySchemaEditAction` publishes a new
 * universe version and moves this story onto it.
 *
 * The auto-upgrade in `applySchemaEditAction` is what makes a versioned edit
 * feel like an in-place one: the GM edits their world and their story simply
 * has the new field. The earlier version is still on disk and still pinned by
 * any other story, so the edit is reversible in a way a true in-place write
 * would not be.
 */

export type SchemaEditorState =
  | { status: 'idle' }
  | { status: 'error'; message: string }
  | {
      status: 'proposed';
      reasoning: string;
      operations: SchemaEditOperation[];
      warnings: SchemaEditWarning[];
      model: string;
    }
  | { status: 'applied'; version: number; upgraded: boolean; message: string };

function errorMessage(error: unknown): string {
  if (error instanceof SchemaEditError) return error.message;
  return error instanceof Error ? error.message : 'Something went wrong.';
}

/** Story must be owned by the caller and pinned to a universe to edit it. */
async function requireEditableStory(storyId: string, userId: string) {
  const story = await getStory(storyId, userId);

  if (story.universeId === null || story.universeVersion === null) {
    throw new SchemaEditError('This story has no world pinned to it, so there are no sheets to edit.');
  }

  return { story, universeId: story.universeId, universeVersion: story.universeVersion };
}

/**
 * Ask the model for a proposed edit. Nothing is written — the GM reviews the
 * returned operations and then calls `applySchemaEditAction`.
 */
export async function proposeSchemaEditAction(
  storyId: string,
  _prevState: SchemaEditorState,
  formData: FormData,
): Promise<SchemaEditorState> {
  const user = await requireUser();
  const request = formData.get('request');
  const requestedModel = formData.get('model');

  if (typeof request !== 'string' || request.trim().length === 0) {
    return { status: 'error', message: 'Describe the change you want to make.' };
  }

  if (typeof requestedModel === 'string' && !isModelAllowedForRole(requestedModel, 'world_builder')) {
    return { status: 'error', message: new ExperimentalModelRoleError('world_builder').message };
  }

  try {
    const { story, universeId, universeVersion } = await requireEditableStory(storyId, user.id);
    const version = await getUniverseVersion(universeId, universeVersion);

    const model =
      typeof requestedModel === 'string' && requestedModel.trim().length > 0
        ? requestedModel.trim()
        : undefined;

    const { proposal, resolvedModel } = await proposeSchemaEdit(
      {
        apiKey: (await resolveStoryApiKey(storyId)).key,
        usage: createUsageRecorder(storyId, user.id),
        budget: createBudgetGuard(storyId, user.id),
      },
      {
        request: request.trim(),
        entitySchema: version.entitySchema,
        modelConfig: story.modelConfig,
        storyId,
        ...(model === undefined ? {} : { model }),
      },
    );

    return proposalToState(proposal, version.entitySchema, resolvedModel);
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
}

/** Validate a proposal against the live schema before showing it. A proposal
 * that cannot apply is reported as an error rather than offered for review. */
function proposalToState(
  proposal: SchemaProposal,
  entitySchema: Parameters<typeof applySchemaEdits>[0],
  model: string,
): SchemaEditorState {
  if (proposal.operations.length === 0) {
    return { status: 'error', message: proposal.reasoning };
  }

  try {
    applySchemaEdits(entitySchema, proposal.operations);
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }

  return {
    status: 'proposed',
    reasoning: proposal.reasoning,
    operations: proposal.operations,
    warnings: schemaEditWarnings(proposal.operations, entitySchema),
    model,
  };
}

/**
 * Publish the edit as a new universe version and, unless the GM opted out,
 * move this story onto it.
 */
export async function applySchemaEditAction(
  storyId: string,
  operations: unknown,
  upgradeStory: boolean,
): Promise<SchemaEditorState> {
  const user = await requireUser();

  try {
    const parsed = schemaEditOperationSchema.array().min(1).parse(operations);
    const { universeId, universeVersion } = await requireEditableStory(storyId, user.id);

    const published = await publishSchemaEdit(universeId, user.id, universeVersion, parsed);

    if (upgradeStory) {
      await upgradeStoryUniverseVersion(storyId, user.id, published.version);
    }

    revalidatePath(`/stories/${storyId}/world`);
    revalidatePath(`/stories/${storyId}/entities`);

    return {
      status: 'applied',
      version: published.version,
      upgraded: upgradeStory,
      message: upgradeStory
        ? 'Saved. Your characters have the new fields now.'
        : `Saved as version ${published.version}. This story is still on version ${universeVersion}.`,
    };
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
}
