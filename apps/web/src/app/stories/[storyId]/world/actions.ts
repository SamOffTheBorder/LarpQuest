'use server';

import { revalidatePath } from 'next/cache';

import { requireUser } from '@/lib/auth';
import { InsufficientRoleError } from '@/lib/engine/membership';
import { setPremiseSections } from '@/lib/engine/premise-edit';
import { applyWorldAdvisorEdit, askWorldAdvisor } from '@/lib/engine/world-advisor';
import {
  applyGmCanonEdit,
  clearArcPlanDraft,
  draftArcPlan,
  fireBeat,
  reviseArcPlan,
  setArcPlan,
  voidBeat,
} from '@/lib/engine/world-authoring';

import type {
  ArcPlanActionState,
  ArcPlanDraftActionState,
  CanonEditActionState,
  PremiseEditActionState,
  WorldAdvisorActionState,
} from '@/app/stories/[storyId]/world/action-state';

function messageFor(error: unknown): string {
  // The real error text carries user, story and role names; never surface it.
  if (error instanceof InsufficientRoleError) {
    return 'Only the GM can do that.';
  }
  return error instanceof Error ? error.message : 'Something went wrong.';
}

/** Parse a form value as JSON, falling back to the raw string when it is not
 * valid JSON — matching how the advisor's `value` is `z.unknown()`. */
function parseLedgerValue(raw: string): unknown {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return '';
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    return raw;
  }
}

export async function askWorldAdvisorAction(
  storyId: string,
  _previous: WorldAdvisorActionState,
  formData: FormData,
): Promise<WorldAdvisorActionState> {
  const user = await requireUser();
  const question = formData.get('question');
  if (typeof question !== 'string') {
    return { status: 'error', message: 'Ask a question about the world.' };
  }

  try {
    const request = await askWorldAdvisor(storyId, user.id, question);
    revalidatePath(`/stories/${storyId}/world`);
    return { status: 'success', request };
  } catch (error) {
    return { status: 'error', message: messageFor(error) };
  }
}

export async function applyWorldAdvisorEditAction(
  storyId: string,
  requestId: string,
): Promise<WorldAdvisorActionState> {
  const user = await requireUser();

  try {
    const request = await applyWorldAdvisorEdit(storyId, user.id, requestId);
    revalidatePath(`/stories/${storyId}`);
    revalidatePath(`/stories/${storyId}/world`);
    return { status: 'success', request };
  } catch (error) {
    return { status: 'error', message: messageFor(error) };
  }
}

export async function applyGmCanonEditAction(
  storyId: string,
  _previous: CanonEditActionState,
  formData: FormData,
): Promise<CanonEditActionState> {
  const user = await requireUser();

  const op = formData.get('op');
  const key = formData.get('key');
  const note = formData.get('note');
  if (typeof op !== 'string' || typeof key !== 'string' || typeof note !== 'string') {
    return { status: 'error', message: 'Provide an operation, a key, and a note.' };
  }

  const operation =
    op === 'remove'
      ? { op: 'remove' as const, key }
      : {
          op: 'set' as const,
          key,
          value: parseLedgerValue(typeof formData.get('value') === 'string' ? String(formData.get('value')) : ''),
        };

  try {
    const request = await applyGmCanonEdit(storyId, user.id, [operation], note);
    revalidatePath(`/stories/${storyId}`);
    revalidatePath(`/stories/${storyId}/world`);
    revalidatePath(`/stories/${storyId}/rules`);
    return { status: 'success', request };
  } catch (error) {
    return { status: 'error', message: messageFor(error) };
  }
}

export async function setArcPlanAction(
  storyId: string,
  _previous: ArcPlanActionState,
  formData: FormData,
): Promise<ArcPlanActionState> {
  const user = await requireUser();

  const payload = formData.get('plan');
  if (typeof payload !== 'string') {
    return { status: 'error', message: 'The arc plan payload is missing.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return { status: 'error', message: 'The arc plan could not be read.' };
  }

  try {
    const plan = await setArcPlan(storyId, user.id, parsed);
    revalidatePath(`/stories/${storyId}/world`);
    return { status: 'success', plan };
  } catch (error) {
    return { status: 'error', message: messageFor(error) };
  }
}

/**
 * Generate a candidate arc plan with the model. Returns it for the GM to review
 * in the editor — nothing is persisted here (no `revalidatePath`).
 */
export async function draftArcPlanAction(
  storyId: string,
  _previous: ArcPlanDraftActionState,
  formData: FormData,
): Promise<ArcPlanDraftActionState> {
  const user = await requireUser();
  const seedRaw = formData.get('seed');
  const seed = typeof seedRaw === 'string' ? seedRaw : undefined;

  try {
    const plan = await draftArcPlan(storyId, user.id, seed);
    return { status: 'success', plan };
  } catch (error) {
    return { status: 'error', message: messageFor(error) };
  }
}

/**
 * Revise the existing arc plan with the model per a free-text instruction.
 * Returns the revised candidate for review — not persisted here.
 */
export async function reviseArcPlanAction(
  storyId: string,
  _previous: ArcPlanDraftActionState,
  formData: FormData,
): Promise<ArcPlanDraftActionState> {
  const user = await requireUser();
  const instruction = formData.get('instruction');
  if (typeof instruction !== 'string' || instruction.trim().length === 0) {
    return { status: 'error', message: 'Describe the change you want.' };
  }

  try {
    const plan = await reviseArcPlan(storyId, user.id, instruction);
    return { status: 'success', plan };
  } catch (error) {
    return { status: 'error', message: messageFor(error) };
  }
}

/** Confirm a beat the post-publish check armed as actually fired. Owner/GM. */
export async function fireBeatAction(
  storyId: string,
  arcName: string,
  beatIndex: number,
  locked: boolean,
): Promise<ArcPlanActionState> {
  const user = await requireUser();
  try {
    const plan = await fireBeat(storyId, user.id, { arcName, beatIndex }, { locked });
    revalidatePath(`/stories/${storyId}/world`);
    return { status: 'success', plan };
  } catch (error) {
    return { status: 'error', message: messageFor(error) };
  }
}

/** Supersede a beat (the trigger no longer applies / the plan changed). Owner/GM. */
export async function voidBeatAction(
  storyId: string,
  arcName: string,
  beatIndex: number,
  reason: string,
): Promise<ArcPlanActionState> {
  const user = await requireUser();
  try {
    const plan = await voidBeat(
      storyId,
      user.id,
      { arcName, beatIndex },
      reason.trim().length > 0 ? reason.trim() : 'Superseded by the GM.',
    );
    revalidatePath(`/stories/${storyId}/world`);
    return { status: 'success', plan };
  } catch (error) {
    return { status: 'error', message: messageFor(error) };
  }
}

/** Dismiss the unconfirmed starter arc-plan draft without saving it. Owner/GM. */
export async function dismissArcPlanDraftAction(storyId: string): Promise<ArcPlanActionState> {
  const user = await requireUser();
  try {
    await clearArcPlanDraft(storyId, user.id);
    revalidatePath(`/stories/${storyId}/world`);
    return { status: 'success' };
  } catch (error) {
    return { status: 'error', message: messageFor(error) };
  }
}

function formText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

/** GM/owner only (checked in the engine): edit the premise prose sections. */
export async function setPremiseAction(
  storyId: string,
  _previous: PremiseEditActionState,
  formData: FormData,
): Promise<PremiseEditActionState> {
  const user = await requireUser();
  const values = {
    tldr: formText(formData, 'tldr'),
    setting: formText(formData, 'setting'),
    openingSituation: formText(formData, 'openingSituation'),
    toneGuidance: formText(formData, 'toneGuidance'),
  };
  const originals = {
    tldr: formText(formData, 'original.tldr'),
    setting: formText(formData, 'original.setting'),
    openingSituation: formText(formData, 'original.openingSituation'),
    toneGuidance: formText(formData, 'original.toneGuidance'),
  };
  try {
    await setPremiseSections(storyId, user.id, values, originals);
    revalidatePath(`/stories/${storyId}`);
    revalidatePath(`/stories/${storyId}/world`);
    return { status: 'success' };
  } catch (error) {
    return { status: 'error', message: messageFor(error), values };
  }
}
