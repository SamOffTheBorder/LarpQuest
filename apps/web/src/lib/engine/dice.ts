import 'server-only';

import { createHash } from 'node:crypto';
import { z } from 'zod';
import { parseDiceNotation, rollDice, DiceNotationError } from './dice-notation';
import { secureRandomSource } from './dice-random.server';
import { resolveResolutionModel, ResolutionConfigurationError, DIFFICULTIES, OUTCOMES } from './resolution-models';
import { entitySchemaSchema, type EntitySchema, type Field } from './schema';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { toJson } from '@/lib/supabase/json';
import type { Database } from '@/lib/supabase/database.types';

type Roll = Database['public']['Tables']['dice_rolls']['Row'];
type Override = Database['public']['Tables']['dice_roll_overrides']['Row'];
type Event = Database['public']['Tables']['dice_roll_events']['Row'];
type Client = ReturnType<typeof createServiceRoleClient>;
const messages = {
  forbidden: 'You may not perform this dice action.',
  not_found: 'Dice record or story not found.',
  conflict: 'The dice request conflicts with the current state. Reload and retry.',
  invalid: 'Invalid dice request or resolution configuration.',
  limit: 'The roll limit for this turn has been reached.',
  unavailable: 'Dice service is unavailable. Retry with the same request ID.',
} as const;
export class DiceServiceError extends Error {
  constructor(readonly code: keyof typeof messages) { super(messages[code]); this.name = 'DiceServiceError'; }
}
export function diceServiceError(error: unknown): DiceServiceError {
  if (error instanceof DiceServiceError) return error;
  if (error instanceof z.ZodError || error instanceof DiceNotationError || error instanceof ResolutionConfigurationError) return new DiceServiceError('invalid');
  const codes = { DR403: 'forbidden', DR404: 'not_found', DR409: 'conflict', DR422: 'invalid', DR429: 'limit' } as const;
  const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
  return new DiceServiceError(Object.hasOwn(codes, code) ? codes[code as keyof typeof codes] : 'unavailable');
}
async function safely<T>(work: () => Promise<T>): Promise<T> {
  try { return await work(); } catch (error) { throw diceServiceError(error); }
}
function checked<T>(result: { data: T; error: unknown }): T {
  if (result.error) throw diceServiceError(result.error);
  return result.data;
}
const uuid = z.string().uuid().transform(value => value.toLowerCase());
const trimmedText = (max: number) => z.string().trim().refine(value => {
  const length = Array.from(value).length; // PostgreSQL length(text) counts Unicode code points.
  return length >= 1 && length <= max && !value.includes('\0');
});
const baseRequest = z.object({ turnId: uuid, requestId: uuid, entityId: uuid.nullable().default(null) });
const freeRequest = baseRequest.extend({ notation: z.string() }).strict();
const checkRequest = baseRequest.extend({
  entityId: uuid, checkKey: z.string().regex(/^[a-z][a-z0-9_]{0,63}$/),
  difficulty: z.enum(DIFFICULTIES), objective: trimmedText(200),
  submissionId: uuid.nullable().default(null), hidden: z.boolean().default(false),
}).strict();
export type FreeRollRequest = z.input<typeof freeRequest>;
export type ConfiguredCheckRequest = z.input<typeof checkRequest>;

async function viewerRole(db: Client, storyId: string, actorId: string): Promise<string> {
  const member = checked(await db.from('story_members').select('role').eq('story_id', storyId).eq('user_id', actorId).maybeSingle());
  if (!member) throw new DiceServiceError('not_found');
  return member.role;
}
const privileged = (role: string) => role === 'owner' || role === 'gm';
function publicEvent(event: Event) {
  return { id: event.id, rollId: event.roll_id, overrideId: event.override_id, kind: event.event_kind,
    actorId: event.actor_id, publicReason: event.public_reason, createdAt: event.created_at };
}
/** The only boundary that turns stored rolls into client-visible objects. */
function projectRoll(roll: Roll, role: string, overrides: Override[], events: Event[]) {
  const publicEvents = events.filter(event => event.roll_id === roll.id).map(publicEvent);
  if (roll.hidden && roll.hidden_audience !== 'all_members' && !privileged(role)) {
    return { kind: 'hidden' as const, id: roll.id, createdAt: roll.created_at, events: publicEvents };
  }
  const chain = overrides.filter(override => override.roll_id === roll.id);
  const head = chain.find(override => !chain.some(next => next.prior_override_id === override.id));
  return { kind: 'receipt' as const, id: roll.id, storyId: roll.story_id, turnId: roll.turn_id, turnNumber: roll.turn_number,
    entityId: roll.entity_id, submissionId: roll.submission_id, checkKey: roll.check_key, objective: roll.objective,
    notation: roll.notation, faces: roll.faces, dieSum: roll.die_sum, constant: roll.constant,
    modifiers: roll.modifiers, modifierTotal: roll.modifier_total, total: roll.total, successCount: roll.success_count,
    difficulty: roll.difficulty, target: roll.target, outcome: roll.outcome,
    effectiveOutcome: head?.replacement_outcome ?? roll.outcome, overrideHead: head?.id ?? null,
    resolutionModel: roll.resolution_model, resolutionConfig: roll.resolution_config,
    requestedBy: roll.requested_by, requestedVia: roll.requested_via, binding: roll.binding,
    hidden: roll.hidden, hiddenAudience: roll.hidden_audience, createdAt: roll.created_at,
    overrides: chain.map(override => ({ id: override.id, priorOverrideId: override.prior_override_id,
      outcome: override.replacement_outcome, createdBy: override.created_by, publicReason: override.public_reason, createdAt: override.created_at })),
    events: publicEvents };
}
export type DiceReceipt = ReturnType<typeof projectRoll>;
async function projectStored(db: Client, roll: Roll, actorId: string): Promise<DiceReceipt> {
  const role = await viewerRole(db, roll.story_id, actorId);
  const events = checked(await db.from('dice_roll_events').select('*').eq('story_id', roll.story_id).eq('roll_id', roll.id).order('created_at'));
  const overrides = roll.hidden && roll.hidden_audience !== 'all_members' && !privileged(role) ? []
    : checked(await db.from('dice_roll_overrides').select('*').eq('story_id', roll.story_id).eq('roll_id', roll.id).order('created_at'));
  return projectRoll(roll, role, overrides ?? [], events ?? []);
}
export async function getDiceRoll(storyId: string, actorId: string, rollId: string): Promise<DiceReceipt> {
  return safely(async () => {
    rollId = uuid.parse(rollId);
    const db = createServiceRoleClient();
    await viewerRole(db, storyId, actorId);
    const roll = checked(await db.from('dice_rolls').select('*').eq('story_id', storyId).eq('id', rollId).maybeSingle());
    if (!roll) throw new DiceServiceError('not_found');
    return projectStored(db, roll, actorId);
  });
}
/** Reconcile only the caller's actor-scoped request key. */
export async function getOwnDiceRollByRequest(storyId: string, actorId: string, requestId: string): Promise<DiceReceipt | null> {
  return safely(async () => {
    requestId = uuid.parse(requestId);
    const db = createServiceRoleClient();
    await viewerRole(db, storyId, actorId);
    const roll = checked(await db.from('dice_rolls').select('*').eq('story_id', storyId).eq('request_key', `${actorId}:${requestId}`).eq('requested_by', actorId).maybeSingle());
    return roll ? projectStored(db, roll, actorId) : null;
  });
}
export async function listDiceRolls(storyId: string, actorId: string, turnId?: string): Promise<DiceReceipt[]> {
  return safely(async () => {
    if (turnId !== undefined) turnId = uuid.parse(turnId);
    const db = createServiceRoleClient();
    const role = await viewerRole(db, storyId, actorId);
    let query = db.from('dice_rolls').select('*').eq('story_id', storyId);
    if (turnId !== undefined) query = query.eq('turn_id', turnId);
    const rolls = checked(await query.order('created_at').order('id')) ?? [];
    if (!rolls.length) return [];
    const ids = rolls.map(roll => roll.id);
    const events = checked(await db.from('dice_roll_events').select('*').eq('story_id', storyId).in('roll_id', ids).order('created_at'));
    const visibleIds = rolls.filter(roll => !roll.hidden || roll.hidden_audience === 'all_members' || privileged(role)).map(roll => roll.id);
    const overrides = visibleIds.length ? checked(await db.from('dice_roll_overrides').select('*').eq('story_id', storyId).in('roll_id', visibleIds).order('created_at')) : [];
    return rolls.map(roll => projectRoll(roll, role, overrides ?? [], events ?? []));
  });
}

const EXPORT_PAGE_SIZE = 100;
async function exportPages<T>(read: (first: number, last: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = [];
  for (let first = 0; ; first += EXPORT_PAGE_SIZE) {
    const page = checked(await read(first, first + EXPORT_PAGE_SIZE - 1)) ?? [];
    rows.push(...page);
    if (page.length < EXPORT_PAGE_SIZE) return rows;
  }
}

/** Read the caller's projected rolls for the displayed chapter turns. */
export async function listDiceRollsByTurn(storyId: string, actorId: string, turnIds: string[]): Promise<Map<string, DiceReceipt[]>> {
  return safely(async () => {
    const db = createServiceRoleClient();
    const role = await viewerRole(db, storyId, actorId);
    const ids = [...new Set(turnIds.map(id => uuid.parse(id)))];
    const grouped = new Map<string, DiceReceipt[]>();
    for (let i = 0; i < ids.length; i += EXPORT_PAGE_SIZE) {
      const rolls = await exportPages((first, last) => db.from('dice_rolls').select('*').eq('story_id', storyId).in('turn_id', ids.slice(i, i + EXPORT_PAGE_SIZE)).order('created_at').order('id').range(first, last));
      for (let j = 0; j < rolls.length; j += EXPORT_PAGE_SIZE) {
        const batch = rolls.slice(j, j + EXPORT_PAGE_SIZE);
        const events = await exportPages((first, last) => db.from('dice_roll_events').select('*').eq('story_id', storyId).in('roll_id', batch.map(r => r.id)).order('created_at').order('id').range(first, last));
        const visibleIds = batch.filter(r => projectRoll(r, role, [], []).kind === 'receipt').map(r => r.id);
        const overrides = visibleIds.length ? await exportPages((first, last) => db.from('dice_roll_overrides').select('*').eq('story_id', storyId).in('roll_id', visibleIds).order('created_at').order('id').range(first, last)) : [];
        for (const roll of batch) {
          if (roll.turn_id === null) continue;
          const entries = grouped.get(roll.turn_id) ?? [];
          entries.push(projectRoll(roll, role, overrides, events));
          grouped.set(roll.turn_id, entries);
        }
      }
    }
    return grouped;
  });
}

/** Story exports are downloadable by all members, so always use the least privileged projection. */
export async function listDiceRollsForStoryExport(storyId: string, turnId: string): Promise<DiceReceipt[]> {
  return safely(async () => {
    turnId = uuid.parse(turnId);
    const db = createServiceRoleClient();
    const rolls = await exportPages((first, last) => db.from('dice_rolls').select('*').eq('story_id', storyId).eq('turn_id', turnId).order('created_at').order('id').range(first, last));
    if (!rolls.length) return [];
    const events: Event[] = [];
    const overrides: Override[] = [];
    for (let i = 0; i < rolls.length; i += EXPORT_PAGE_SIZE) {
      const batch = rolls.slice(i, i + EXPORT_PAGE_SIZE);
      events.push(...await exportPages((first, last) => db.from('dice_roll_events').select('*').eq('story_id', storyId).in('roll_id', batch.map(r => r.id)).order('created_at').order('id').range(first, last)));
      const visibleIds = batch.filter(r => !r.hidden || r.hidden_audience === 'all_members').map(r => r.id);
      if (visibleIds.length) overrides.push(...await exportPages((first, last) => db.from('dice_roll_overrides').select('*').eq('story_id', storyId).in('roll_id', visibleIds).order('created_at').order('id').range(first, last)));
    }
    return rolls.map(roll => projectRoll(roll, 'spectator', overrides, events));
  });
}

/** Account-owned roll data, including supplied inputs after membership ends. */
export async function listDiceDataForAccountExport(actorId: string) {
  return safely(async () => {
    const db = createServiceRoleClient();
    const rolls = await exportPages((first, last) => db.from('dice_rolls').select('*').eq('requested_by', actorId).order('created_at').order('id').range(first, last));
    const memberships = await exportPages((first, last) => db.from('story_members').select('story_id, role').eq('user_id', actorId).order('joined_at').order('story_id').range(first, last));
    const roles = new Map(memberships.map(m => [m.story_id, m.role]));
    const projected = await Promise.all(rolls.map(async roll => {
      const role = roles.get(roll.story_id);
      if (!role) return { storyId: roll.story_id, createdAt: roll.created_at,
        ...(roll.check_key === null ? { notation: roll.notation } : { checkKey: roll.check_key, objective: roll.objective }) };
      return projectStored(db, roll, actorId);
    }));
    const overrides = await exportPages((first, last) => db.from('dice_roll_overrides').select('roll_id, created_at, replacement_outcome, public_reason').eq('created_by', actorId).order('created_at').order('id').range(first, last));
    return { rolls: projected, overrides: overrides.map(o => ({ rollId: o.roll_id, createdAt: o.created_at, outcome: o.replacement_outcome, reason: o.public_reason })) };
  });
}

// Kept private so the universe-service job can replace this exact-version read later.
async function effectiveSettings(db: Client, storyId: string) {
  const story = checked(await db.from('stories').select('universe_id, universe_version, resolution_model, resolution_config').eq('id', storyId).maybeSingle());
  if (!story) throw new DiceServiceError('not_found');
  if (story.universe_id !== null) {
    const version = checked(await db.from('universe_versions').select('resolution_model, resolution_config, entity_schema')
      .eq('universe_id', story.universe_id).eq('version', story.universe_version!).maybeSingle());
    if (!version) throw new DiceServiceError('not_found');
    return { model: resolveResolutionModel(version.resolution_model ?? 'none', version.resolution_config ?? {}), schema: entitySchemaSchema.parse(version.entity_schema), readOnly: true };
  }
  return { model: resolveResolutionModel(story.resolution_model ?? 'none', story.resolution_config ?? {}), schema: null, readOnly: false };
}
export async function getDiceResolutionSettings(storyId: string, actorId: string) {
  return safely(async () => {
    const db = createServiceRoleClient();
    await viewerRole(db, storyId, actorId);
    const { model, readOnly } = await effectiveSettings(db, storyId);
    return { model: model.name, config: model.config, readOnly };
  });
}
// Standalone entities have opaque data and no universe schema. Infer only the two
// numeric primitives the registry supports, from server-loaded values.
function standaloneSchema(type: string, data: Record<string, unknown>): EntitySchema {
  return { entity_types: { [type]: { label: type, fields: Object.entries(data).flatMap<Field>(([key, value]) => {
    if (typeof value === 'number') return [{ key, type: 'number' as const }];
    if (value && typeof value === 'object' && 'current' in value && 'max' in value && typeof value.current === 'number' && typeof value.max === 'number') {
      return [{ key, type: 'resource' as const, max: value.max }];
    }
    return [];
  }) } } };
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(', ')}]`;
  if (value !== null && typeof value === 'object') return `{${Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, item]) => `${JSON.stringify(key)}: ${canonical(item)}`).join(', ')}}`;
  return JSON.stringify(value);
}
async function prepare(db: Client, storyId: string, actorId: string, request: { turnId: string; requestId: string; entityId: string | null; submissionId?: string | null }, input: unknown, configured: boolean) {
  const role = await viewerRole(db, storyId, actorId);
  if (role === 'spectator' || (configured && !privileged(role))) throw new DiceServiceError('forbidden');
  const requestKey = `${actorId}:${request.requestId}`;
  const inputHash = createHash('sha256').update(canonical({ storyId, kind: configured ? 'check' : 'free', input })).digest('hex');
  const prior = checked(await db.from('dice_rolls').select('*').eq('story_id', storyId).eq('request_key', requestKey).maybeSingle());
  if (prior) {
    if (prior.requested_by !== actorId || prior.turn_id !== request.turnId || prior.input_hash !== inputHash) throw new DiceServiceError('conflict');
    if (!privileged(role) && (prior.check_key !== null || prior.hidden || prior.binding || prior.submission_id !== null)) throw new DiceServiceError('forbidden');
    return { prior, requestKey, inputHash, entity: null };
  }
  const turn = checked(await db.from('turns').select('status').eq('story_id', storyId).eq('id', request.turnId).maybeSingle());
  if (!turn) throw new DiceServiceError('not_found');
  if (turn.status !== 'open') throw new DiceServiceError('conflict');
  const limit = await db.from('dice_rolls').select('id', { count: 'exact', head: true }).eq('story_id', storyId).eq('turn_id', request.turnId).eq('requested_by', actorId).in('requested_via', ['gm', 'free']);
  checked(limit);
  if (limit.count === null) throw new DiceServiceError('unavailable');
  if (limit.count >= 20) throw new DiceServiceError('limit');
  const entity = request.entityId === null ? null : checked(await db.from('entities').select('id, type, data, controlled_by').eq('story_id', storyId).eq('id', request.entityId).maybeSingle());
  if (request.entityId !== null && !entity) throw new DiceServiceError('invalid');
  if (entity && !privileged(role) && entity.controlled_by !== actorId) throw new DiceServiceError('forbidden');
  if (request.submissionId) {
    const submission = checked(await db.from('submissions').select('entity_id').eq('story_id', storyId).eq('turn_id', request.turnId).eq('id', request.submissionId).maybeSingle());
    if (!submission || submission.entity_id !== request.entityId) throw new DiceServiceError('invalid');
    const binding = checked(await db.from('dice_rolls').select('id').eq('story_id', storyId).eq('submission_id', request.submissionId).eq('binding', true).maybeSingle());
    if (binding) throw new DiceServiceError('conflict');
  }
  return { prior: null, requestKey, inputHash, entity };
}
/** actorId must come from requireUser(), never request data. No random source is accepted. */
export async function freeDiceRoll(storyId: string, actorId: string, input: FreeRollRequest): Promise<DiceReceipt> {
  return safely(async () => {
    const request = freeRequest.parse(input);
    const notation = parseDiceNotation(request.notation);
    const db = createServiceRoleClient();
    const prepared = await prepare(db, storyId, actorId, request, { ...request, notation: notation.canonical }, false);
    if (prepared.prior) return projectStored(db, prepared.prior, actorId);
    const rolled = rollDice(notation.canonical, secureRandomSource);
    const saved = checked(await db.rpc('record_dice_roll', {
      p_story_id: storyId, p_actor_id: actorId, p_turn_id: request.turnId, p_request_key: prepared.requestKey, p_input_hash: prepared.inputHash,
      p_dice_count: notation.count, p_dice_sides: notation.sides, p_constant: rolled.constant, p_faces: rolled.faces,
      p_die_sum: rolled.dieSum, p_modifier_total: 0, p_total: rolled.total, p_modifiers: [],
      p_entity_id: request.entityId, p_submission_id: null, p_check_key: null, p_objective: null,
      p_difficulty: null, p_target: null, p_outcome: null, p_success_count: null, p_binding: false, p_hidden: false,
      p_resolution_model: null, p_resolution_config: null,
    }));
    if (!saved) throw new DiceServiceError('unavailable');
    return projectStored(db, saved, actorId);
  });
}
export async function configuredDiceCheck(storyId: string, actorId: string, input: ConfiguredCheckRequest): Promise<DiceReceipt> {
  return safely(async () => {
    const request = checkRequest.parse(input);
    const db = createServiceRoleClient();
    const prepared = await prepare(db, storyId, actorId, request, request, true);
    if (prepared.prior) return projectStored(db, prepared.prior, actorId);
    const { model, schema } = await effectiveSettings(db, storyId);
    if (!Object.hasOwn(model.checks, request.checkKey) || !prepared.entity) throw new DiceServiceError('invalid');
    const data = z.record(z.string(), z.unknown()).parse(prepared.entity.data);
    const entitySchema = schema ?? standaloneSchema(prepared.entity.type, data);
    // Dry preparation runs all registry bounds before cryptographic randomness,
    // including pool size and the database's modifier JSON byte limit.
    const preview = model.roll(request.checkKey, entitySchema, prepared.entity.type, data, request.difficulty, { nextInt: min => min });
    if (!preview || Buffer.byteLength(canonical(preview.modifiers)) > 8192) throw new DiceServiceError('invalid');
    const rolled = model.roll(request.checkKey, entitySchema, prepared.entity.type, data, request.difficulty, secureRandomSource);
    if (!rolled) throw new DiceServiceError('invalid');
    const notation = parseDiceNotation(rolled.notation);
    const saved = checked(await db.rpc('record_dice_roll', {
      p_story_id: storyId, p_actor_id: actorId, p_turn_id: request.turnId, p_request_key: prepared.requestKey, p_input_hash: prepared.inputHash,
      p_dice_count: notation.count, p_dice_sides: notation.sides, p_constant: rolled.constant, p_faces: rolled.faces,
      p_die_sum: rolled.dieSum, p_modifier_total: rolled.total - rolled.dieSum - rolled.constant, p_total: rolled.total, p_modifiers: toJson(rolled.modifiers),
      p_entity_id: request.entityId, p_submission_id: request.submissionId, p_check_key: request.checkKey, p_objective: request.objective,
      p_difficulty: rolled.difficulty, p_target: rolled.target, p_outcome: rolled.outcome, p_success_count: rolled.successCount, p_binding: true, p_hidden: request.hidden,
      p_resolution_model: model.name, p_resolution_config: toJson(model.config),
    }));
    if (!saved) throw new DiceServiceError('unavailable');
    return projectStored(db, saved, actorId);
  });
}
const overrideRequest = z.object({ rollId: uuid, expectedHead: uuid.nullable(), outcome: z.enum(OUTCOMES), reason: trimmedText(500) }).strict();
export type DiceOverrideRequest = z.input<typeof overrideRequest>;
export async function overrideDiceRoll(storyId: string, actorId: string, input: DiceOverrideRequest): Promise<DiceReceipt> {
  return safely(async () => {
    const request = overrideRequest.parse(input);
    const db = createServiceRoleClient();
    if (!privileged(await viewerRole(db, storyId, actorId))) throw new DiceServiceError('forbidden');
    checked(await db.rpc('record_dice_override', { p_story_id: storyId, p_actor_id: actorId, p_roll_id: request.rollId,
      p_expected_head: request.expectedHead, p_replacement_outcome: request.outcome, p_reason: request.reason }));
    return getDiceRoll(storyId, actorId, request.rollId);
  });
}
