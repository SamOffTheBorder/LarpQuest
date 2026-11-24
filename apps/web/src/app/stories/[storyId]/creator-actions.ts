'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { requireUser } from '@/lib/auth';
import {
  cancelPoll,
  closePoll,
  confirmPoll,
  createPollDraft,
  OPTIONS_MAX,
  startPoll,
} from '@/lib/creator/polls';
import { saveCreatorApprovals, saveOwnPluginSettings } from '@/lib/creator/settings';
import { holdsRole } from '@/lib/engine/membership';
import { getCreatorEnabled } from '@/lib/engine/profiles';

import { idShape, optionIdShape, parseForm } from './creator-form';
import { callRevokeLink, callRotateLink } from './creator-link-calls';
import {
  cancelMessage,
  closeMessage,
  confirmMessage,
  draftMessage,
  errorMessage,
  INVALID_REQUEST,
  revokeMessage,
  rotateMessage,
  startMessage,
} from './creator-messages';
import { approvalsSchema, approvedFromForm, ownSettingsSchema, pluginsFromForm } from './creator-settings-form';

/**
 * Server actions for the signed-in creator's story screens. Every action takes
 * the acting user from requireUser() and passes that id to the service as the
 * actor. No user id, creator id or role is read from the form. Story, poll,
 * entity, turn and member ids from the form are checked for shape here and
 * for existence and permission by the services.
 *
 * Each action is a plain (formData) function, not a useActionState reducer, so
 * a previous result (which can hold a one-time link) is never posted back.
 */

export type CreatorActionResult = { status: 'ok' | 'error'; message: string; pollId?: string };

export type LinkActionResult =
  | { status: 'created'; kind: 'viewer' | 'overlay'; path: string; message: string }
  | { status: 'ok' | 'error'; message: string };

const invalid = (): { status: 'error'; message: string } => ({ status: 'error', message: INVALID_REQUEST });

async function panelAvailable(storyId: string, userId: string): Promise<boolean> {
  try {
    return await getCreatorEnabled(userId) && await holdsRole(storyId, userId, ['owner', 'gm', 'player']);
  } catch {
    return false;
  }
}

const unavailable = () => ({ status: 'error' as const, message: 'Creator tools are not available.' });

function refresh(storyId: string): void {
  revalidatePath(`/stories/${storyId}`);
}

// ---- plugin settings and approvals ----

export async function saveOwnSettingsAction(formData: FormData): Promise<CreatorActionResult> {
  const user = await requireUser();
  const parsed = parseForm(formData, ownSettingsSchema);
  if (parsed === null) return invalid();
  if (!(await panelAvailable(parsed.storyId as string, user.id))) return unavailable();
  const form = parsed as Record<string, unknown>;

  try {
    await saveOwnPluginSettings(form.storyId as string, user.id, pluginsFromForm(form));
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
  refresh(form.storyId as string);
  return { status: 'ok', message: 'Your creator settings are saved. An owner or GM still has to approve them.' };
}

export async function saveApprovalsAction(formData: FormData): Promise<CreatorActionResult> {
  const user = await requireUser();
  const parsed = parseForm(formData, approvalsSchema);
  if (parsed === null) return invalid();
  if (!(await panelAvailable(parsed.storyId as string, user.id))) return unavailable();
  const form = parsed as Record<string, unknown>;

  try {
    await saveCreatorApprovals(form.storyId as string, user.id, form.memberId as string, approvedFromForm(form));
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
  refresh(form.storyId as string);
  return { status: 'ok', message: 'Approvals saved.' };
}

// ---- links ----

const linkSchema = z.strictObject({ storyId: idShape, kind: z.enum(['viewer', 'overlay']) });

export async function rotateLinkAction(formData: FormData): Promise<LinkActionResult> {
  const user = await requireUser();
  const parsed = parseForm(formData, linkSchema);
  if (parsed === null) return invalid();
  if (!(await panelAvailable(parsed.storyId as string, user.id))) return unavailable();

  try {
    const result = await callRotateLink(parsed.storyId, user.id, parsed.kind);
    if (!result.ok) return { status: 'error', message: rotateMessage(result.outcome) };
    return {
      status: 'created',
      kind: parsed.kind,
      path: result.path,
      message: 'New link created. Copy it now: it cannot be shown again.',
    };
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
}

export async function revokeLinkAction(formData: FormData): Promise<LinkActionResult> {
  const user = await requireUser();
  const parsed = parseForm(formData, linkSchema);
  if (parsed === null) return invalid();

  try {
    const result = await callRevokeLink(parsed.storyId, user.id, parsed.kind);
    const ok = result.outcome === 'success' || result.outcome === 'repeat';
    return { status: ok ? 'ok' : 'error', message: revokeMessage(result) };
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
}

// ---- polls ----

const durationShape = z.string().regex(/^\d{1,4}$/);

const createAndStartSchema = z.strictObject({
  storyId: idShape,
  turnId: idShape,
  entityId: idShape,
  title: z.string().max(1000),
  option: z.array(z.string().max(1000)).max(OPTIONS_MAX),
  durationSeconds: durationShape.optional(),
});

/** Save a draft and open it. If opening fails the draft stays, and the message says so. */
export async function createAndStartPollAction(formData: FormData): Promise<CreatorActionResult> {
  const user = await requireUser();
  const parsed = parseForm(formData, createAndStartSchema, ['option']);
  if (parsed === null) return invalid();
  if (!(await panelAvailable(parsed.storyId as string, user.id))) return unavailable();

  // Blank option boxes are unused slots, not options.
  const options = parsed.option.map((text) => text.trim()).filter((text) => text !== '');

  let pollId: string;
  try {
    const draft = await createPollDraft(parsed.storyId, user.id, {
      turnId: parsed.turnId,
      entityId: parsed.entityId,
      title: parsed.title,
      options,
    });
    if (draft.outcome !== 'success' || !('poll' in draft) || draft.poll === null) {
      return { status: 'error', message: draftMessage(draft) };
    }
    pollId = draft.poll.id;
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }

  try {
    const started = await startPoll(parsed.storyId, user.id, pollId, {
      ...(parsed.durationSeconds === undefined ? {} : { durationSeconds: Number(parsed.durationSeconds) }),
    });
    if (started.outcome !== 'success') {
      refresh(parsed.storyId);
      return {
        status: 'error',
        pollId,
        message: `The poll was saved as a draft but could not be started. ${startMessage(started)}`,
      };
    }
  } catch (error) {
    refresh(parsed.storyId);
    return {
      status: 'error',
      pollId,
      message: `The poll was saved as a draft but could not be started. ${errorMessage(error)}`,
    };
  }

  refresh(parsed.storyId);
  return { status: 'ok', pollId, message: startMessage({ outcome: 'success' }) };
}

const startSchema = z.strictObject({ storyId: idShape, pollId: idShape, durationSeconds: durationShape.optional() });

/** Open a draft that was saved earlier. */
export async function startPollAction(formData: FormData): Promise<CreatorActionResult> {
  const user = await requireUser();
  const parsed = parseForm(formData, startSchema);
  if (parsed === null) return invalid();
  if (!(await panelAvailable(parsed.storyId as string, user.id))) return unavailable();

  try {
    const result = await startPoll(parsed.storyId, user.id, parsed.pollId, {
      ...(parsed.durationSeconds === undefined ? {} : { durationSeconds: Number(parsed.durationSeconds) }),
    });
    refresh(parsed.storyId);
    return { status: result.outcome === 'success' ? 'ok' : 'error', message: startMessage(result) };
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
}

const pollRefSchema = z.strictObject({ storyId: idShape, pollId: idShape });

export async function closePollAction(formData: FormData): Promise<CreatorActionResult> {
  const user = await requireUser();
  const parsed = parseForm(formData, pollRefSchema);
  if (parsed === null) return invalid();
  if (!(await panelAvailable(parsed.storyId as string, user.id))) return unavailable();

  try {
    const result = await closePoll(parsed.storyId, user.id, parsed.pollId);
    refresh(parsed.storyId);
    return { status: (result.outcome === 'success' || result.outcome === 'repeat') ? 'ok' : 'error', message: closeMessage(result) };
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
}

export async function cancelPollAction(formData: FormData): Promise<CreatorActionResult> {
  const user = await requireUser();
  const parsed = parseForm(formData, pollRefSchema);
  if (parsed === null) return invalid();

  try {
    const result = await cancelPoll(parsed.storyId, user.id, parsed.pollId);
    refresh(parsed.storyId);
    return { status: result.outcome === 'success' ? 'ok' : 'error', message: cancelMessage(result) };
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
}

const confirmSchema = z.strictObject({
  storyId: idShape,
  pollId: idShape,
  optionId: optionIdShape.optional(),
  content: z.string().max(1000).optional(),
});

/** Confirm a closed poll as the character's action. Final: the service refuses a second confirmation. */
export async function confirmPollAction(formData: FormData): Promise<CreatorActionResult> {
  const user = await requireUser();
  const parsed = parseForm(formData, confirmSchema);
  if (parsed === null) return invalid();
  if (!(await panelAvailable(parsed.storyId as string, user.id))) return unavailable();

  try {
    const result = await confirmPoll(parsed.storyId, user.id, parsed.pollId, {
      ...(parsed.optionId === undefined ? {} : { optionId: parsed.optionId }),
      ...(parsed.content === undefined || parsed.content.trim() === '' ? {} : { content: parsed.content }),
    });
    refresh(parsed.storyId);
    return { status: result.outcome === 'success' ? 'ok' : 'error', message: confirmMessage(result) };
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
}
