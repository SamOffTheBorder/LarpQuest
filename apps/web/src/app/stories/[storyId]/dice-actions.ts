'use server';

import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { holdsRole } from '@/lib/engine/membership';
import { DICE_OFF_MESSAGE } from '@/lib/engine/dice-enabled';
import { getStoryDiceEnabled } from '@/lib/engine/dice-switch';
import { configuredDiceCheck, DiceServiceError, freeDiceRoll, overrideDiceRoll, getOwnDiceRollByRequest } from '@/lib/engine/dice';
import { DIFFICULTIES, OUTCOMES } from '@/lib/engine/resolution-models';
import { assertWithinRateLimit, RateLimitExceededError } from '@/lib/rate-limit';

const uuid = z.string().uuid();
const text = (max: number) => z.string().trim().refine(v => Array.from(v).length >= 1 && Array.from(v).length <= max && !v.includes('\0'));
const optionalId = z.union([uuid, z.literal('')]).transform(v => v || null);
const base = { storyId: uuid, turnId: uuid, requestId: uuid, entityId: optionalId };
const free = z.object({ ...base, notation: z.string().min(1).max(32) });
const check = z.object({ ...base, entityId: uuid, checkKey: z.string().min(1).max(64), difficulty: z.enum(DIFFICULTIES), objective: text(200), submissionId: optionalId, hidden: z.enum(['yes', 'no']) });
const override = z.object({ storyId: uuid, rollId: uuid, expectedHead: optionalId, replacement: z.enum(OUTCOMES), reason: text(500) });
const messages = { forbidden: 'You may not perform this dice action.', not_found: 'Dice record or story not found.', conflict: 'The dice request conflicts with the current state.', invalid: 'Invalid dice request.', limit: 'The roll limit for this turn has been reached.', unavailable: 'Dice service is unavailable. Retry with the same request ID.' } as const;
type Result = { status: 'ok'; rollId: string } | { status: 'refused' | 'pre_refused' | 'unknown' | 'conflict'; message: string };

async function run(form: FormData, kind: 'free' | 'check' | 'override'): Promise<Result> {
  const user = await requireUser();
  const storyId = form.get('storyId');
  try {
    if (typeof storyId !== 'string' || !uuid.safeParse(storyId).success) return { status: 'pre_refused', message: messages.invalid };
    await assertWithinRateLimit('dice_request', `${user.id}:${storyId}`);
    const allowed = kind === 'free' ? ['owner', 'gm', 'player'] as const : ['owner', 'gm'] as const;
    if (!await holdsRole(storyId, user.id, allowed)) return { status: 'pre_refused', message: messages.forbidden };
    if (!await getStoryDiceEnabled(storyId)) return { status: 'pre_refused', message: `${DICE_OFF_MESSAGE}.` };
    if (kind === 'free') {
      const p = free.safeParse({ storyId, turnId: form.get('turnId'), requestId: form.get('requestId'), entityId: form.get('entityId') ?? '', notation: form.get('notation') });
      if (!p.success) return { status: 'pre_refused', message: messages.invalid };
      const { turnId, requestId, entityId, notation } = p.data;
      const receipt = await freeDiceRoll(storyId, user.id, { turnId, requestId, entityId, notation });
      return { status: 'ok', rollId: receipt.id };
    }
    if (kind === 'check') {
      const p = check.safeParse({ storyId, turnId: form.get('turnId'), requestId: form.get('requestId'), entityId: form.get('entityId'), checkKey: form.get('checkKey'), difficulty: form.get('difficulty'), objective: form.get('objective'), submissionId: form.get('submissionId') ?? '', hidden: form.get('hidden') });
      if (!p.success) return { status: 'pre_refused', message: messages.invalid };
      const { turnId, requestId, entityId, checkKey, difficulty, objective, submissionId, hidden } = p.data;
      const receipt = await configuredDiceCheck(storyId, user.id, { turnId, requestId, entityId, checkKey, difficulty, objective, submissionId, hidden: hidden === 'yes' });
      return { status: 'ok', rollId: receipt.id };
    }
    const p = override.safeParse({ storyId, rollId: form.get('rollId'), expectedHead: form.get('expectedHead') ?? '', replacement: form.get('replacement'), reason: form.get('reason') });
    if (!p.success) return { status: 'pre_refused', message: messages.invalid };
    const { rollId, expectedHead, replacement, reason } = p.data;
    const receipt = await overrideDiceRoll(storyId, user.id, { rollId, expectedHead, outcome: replacement, reason });
    return { status: 'ok', rollId: receipt.id };
  } catch (error) {
    if (error instanceof RateLimitExceededError) return { status: 'pre_refused', message: 'Too many dice requests. Try again shortly.' };
    if (error instanceof DiceServiceError) {
      if (kind === 'override' && error.code === 'conflict') return { status: 'conflict', message: 'The roll changed. The log has been reloaded.' };
      return { status: error.code === 'unavailable' ? 'unknown' : 'refused', message: messages[error.code] };
    }
    return { status: 'unknown', message: 'Dice service is unavailable. Retry with the same request ID.' };
  }
}
export async function freeRollAction(form: FormData): Promise<Result> { return run(form, 'free'); }
export async function configuredCheckAction(form: FormData): Promise<Result> { return run(form, 'check'); }
export async function overrideRollAction(form: FormData): Promise<Result> { return run(form, 'override'); }
export async function reconcileRollAction(storyId: string, requestId: string): Promise<{ status: 'found' | 'missing' | 'unknown' }> {
  const user = await requireUser();
  try {
    if (!uuid.safeParse(storyId).success || !uuid.safeParse(requestId).success) return { status: 'unknown' };
    await assertWithinRateLimit('dice_request', `${user.id}:${storyId}`);
    if (!await getStoryDiceEnabled(storyId)) return { status: 'unknown' };
    const receipt = await getOwnDiceRollByRequest(storyId, user.id, requestId);
    return { status: receipt ? 'found' : 'missing' };
  } catch { return { status: 'unknown' }; }
}
