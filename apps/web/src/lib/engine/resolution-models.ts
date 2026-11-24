import { z } from 'zod';
import { parseDiceNotation, rollDice, type RandomSource } from './dice-notation';
import type { EntitySchema } from './schema';

export const RESOLUTION_MODELS = ['none', 'single_die', 'dice_pool'] as const;
export type ResolutionModelName = (typeof RESOLUTION_MODELS)[number];
export const DIFFICULTIES = ['easy', 'standard', 'hard', 'extreme'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export const OUTCOMES = ['critical_failure', 'failure', 'partial', 'success', 'critical_success'] as const;
export type Outcome = (typeof OUTCOMES)[number];
export class ResolutionConfigurationError extends Error {
  constructor(message: string) { super(message); this.name = 'ResolutionConfigurationError'; }
}

const bindingSchema = z.object({ entityType: z.string().min(1), fieldKey: z.string().min(1), component: z.enum(['current', 'max']).optional(), scale: z.number().min(-100).max(100), offset: z.number().min(-100).max(100) }).strict();
const checksSchema = z.record(z.string().regex(/^[a-z][a-z0-9_]{0,63}$/), bindingSchema).refine(v => Object.keys(v).length >= 1 && Object.keys(v).length <= 32);
const tiersSchema = (max: number) => z.object({ easy: z.number().int().min(1).max(max), standard: z.number().int().min(1).max(max), hard: z.number().int().min(1).max(max), extreme: z.number().int().min(1).max(max) }).strict().refine(t => t.easy <= t.standard && t.standard <= t.hard && t.hard <= t.extreme);
export const noneConfigSchema = z.object({}).strict();
export const singleDieConfigSchema = z.object({ sides: z.number().int().min(2).max(1000).default(20), tiers: tiersSchema(1000).default({ easy: 8, standard: 12, hard: 16, extreme: 20 }), partialMargin: z.number().int().min(0).max(10).default(2), naturalCriticals: z.boolean().default(true), checks: checksSchema }).strict();
export const dicePoolConfigSchema = z.object({ sides: z.number().int().min(2).max(1000).default(6), baseDice: z.number().int().min(1).max(100).default(1), hitFace: z.number().int().min(2).max(1000).default(5), tiers: tiersSchema(100).default({ easy: 1, standard: 2, hard: 3, extreme: 4 }), criticalSurplus: z.number().int().min(1).max(100).default(2), checks: checksSchema }).strict().refine(c => c.hitFace <= c.sides);
// Editor metadata is derived from the same schemas used by the factories.
export const NO_RESOLUTION_MODEL: ResolutionModelName = 'none';
export const RESOLUTION_CONFIG_SCHEMAS = {
  none: noneConfigSchema,
  single_die: singleDieConfigSchema,
  dice_pool: dicePoolConfigSchema,
} satisfies Record<ResolutionModelName, z.ZodType>;
export type FieldBinding = z.infer<typeof bindingSchema>;
export interface FieldSnapshot extends FieldBinding { rawValue: number; contribution: number }
export function resolveField(binding: FieldBinding, schema: EntitySchema, entityType: string, values: Record<string, unknown>): FieldSnapshot {
  const parsed = bindingSchema.safeParse(binding);
  if (!parsed.success || entityType !== binding.entityType) throw new ResolutionConfigurationError('Invalid binding or mismatched entity type');
  const definition = Object.hasOwn(schema.entity_types, entityType) ? schema.entity_types[entityType] : undefined;
  if (!definition) throw new ResolutionConfigurationError('Unknown entity type');
  const field = definition.fields.find(f => f.key === binding.fieldKey);
  if (!field) throw new ResolutionConfigurationError('Missing field');
  let value = Object.hasOwn(values, binding.fieldKey) ? values[binding.fieldKey] : undefined;
  if (field.type === 'resource' && binding.component !== undefined && typeof value === 'object' && value !== null && Object.hasOwn(value, binding.component)) value = (value as Record<string, unknown>)[binding.component];
  else if (field.type !== 'number' || binding.component !== undefined) throw new ResolutionConfigurationError('Invalid field primitive or component');
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new ResolutionConfigurationError('Missing or nonnumeric field value');
  const contribution = Math.floor(value * binding.scale + binding.offset);
  if (!Number.isFinite(contribution) || contribution < -100 || contribution > 100) throw new ResolutionConfigurationError('Contribution out of bounds');
  return { entityType: binding.entityType, fieldKey: binding.fieldKey, ...(binding.component === undefined ? {} : { component: binding.component }), scale: binding.scale, offset: binding.offset, rawValue: value, contribution };
}

export interface ResolutionRoll { model: ResolutionModelName; checkKey: string; modifiers: FieldSnapshot[]; notation: string; faces: number[]; dieSum: number; constant: number; total: number; successCount: number | null; difficulty: Difficulty; target: number; outcome: Outcome; field: FieldSnapshot }
export interface ResolutionModel {
  name: ResolutionModelName;
  configSchema: z.ZodType;
  readonly config: Readonly<Record<string, unknown>>;
  automaticChecksEnabled: boolean;
  requiresExchangeInput: boolean;
  checks: Readonly<Record<string, FieldBinding>>;
  resolveField(checkKey: string, schema: EntitySchema, entityType: string, values: Record<string, unknown>): FieldSnapshot;
  grade(faces: readonly number[], total: number, difficulty: Difficulty): Outcome | null;
  /** Optional, randomness-free: false when a roll from this resolved field would be refused for size limits. */
  withinRollLimits?(snapshot: FieldSnapshot): boolean;
  roll(checkKey: string, schema: EntitySchema, entityType: string, values: Record<string, unknown>, difficulty: Difficulty, random: RandomSource): ResolutionRoll | null;
}
type EnabledConfig = z.infer<typeof singleDieConfigSchema> | z.infer<typeof dicePoolConfigSchema>;
function bindingFor(config: EnabledConfig, key: string, schema: EntitySchema, type: string, values: Record<string, unknown>): FieldSnapshot {
  if (!Object.hasOwn(config.checks, key)) throw new ResolutionConfigurationError('Unknown check');
  return resolveField(config.checks[key]!, schema, type, values);
}
function targetFor(tiers: Record<Difficulty, number>, tier: Difficulty): number {
  if (!Object.hasOwn(tiers, tier)) throw new ResolutionConfigurationError('Unknown difficulty');
  return tiers[tier];
}
export function gradeSingleDie(face: number, total: number, target: number, sides: number, partialMargin: number, naturalCriticals: boolean): Outcome {
  if (naturalCriticals && face === 1) return 'critical_failure';
  if (naturalCriticals && face === sides) return 'critical_success';
  if (total >= target) return 'success';
  if (total >= target - partialMargin) return 'partial';
  return 'failure';
}
export function gradeDicePool(faces: readonly number[], hitFace: number, required: number, criticalSurplus: number): Outcome {
  const hits = faces.filter(face => face >= hitFace).length;
  if (hits === 0 && faces.every(face => face === 1)) return 'critical_failure';
  if (hits >= required + criticalSurplus) return 'critical_success';
  if (hits >= required) return 'success';
  if (hits === required - 1) return 'partial';
  return 'failure';
}
const POOL_MAX = 100;
function poolCountWithinLimits(count: number): boolean { return count >= 1 && count <= POOL_MAX; }
function parseConfig<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new ResolutionConfigurationError(result.error.message);
  return result.data;
}
export const resolutionFactories = {
  none(input) {
    const config = parseConfig(noneConfigSchema, input);
    return { name: 'none', configSchema: noneConfigSchema, config, automaticChecksEnabled: false, requiresExchangeInput: false, checks: {}, resolveField() { throw new ResolutionConfigurationError('No checks configured'); }, grade() { return null; }, roll() { return null; } };
  },
  single_die(input) {
    const config = parseConfig(singleDieConfigSchema, input);
    const field = (key: string, schema: EntitySchema, type: string, values: Record<string, unknown>) => bindingFor(config, key, schema, type, values);
    return { name: 'single_die', configSchema: singleDieConfigSchema, config, automaticChecksEnabled: true, requiresExchangeInput: true, checks: config.checks, resolveField: field,
      grade(faces, total, difficulty) { if (faces.length !== 1 || !Number.isInteger(faces[0]) || faces[0]! < 1 || faces[0]! > config.sides) throw new ResolutionConfigurationError('Invalid faces'); return gradeSingleDie(faces[0]!, total, targetFor(config.tiers, difficulty), config.sides, config.partialMargin, config.naturalCriticals); },
      roll(key, schema, type, values, difficulty, random) {
        const snapshot = field(key, schema, type, values); const target = targetFor(config.tiers, difficulty);
        const raw = rollDice(`1d${config.sides}`, random); const total = raw.dieSum + snapshot.contribution;
        return { model: 'single_die', checkKey: key, modifiers: [snapshot], notation: raw.notation, faces: raw.faces, dieSum: raw.dieSum, constant: 0, total, successCount: null, difficulty, target, outcome: gradeSingleDie(raw.faces[0]!, total, target, config.sides, config.partialMargin, config.naturalCriticals), field: snapshot };
      } };
  },
  dice_pool(input) {
    const config = parseConfig(dicePoolConfigSchema, input);
    const field = (key: string, schema: EntitySchema, type: string, values: Record<string, unknown>) => bindingFor(config, key, schema, type, values);
    return { name: 'dice_pool', configSchema: dicePoolConfigSchema, config, automaticChecksEnabled: true, requiresExchangeInput: true, checks: config.checks, resolveField: field,
      withinRollLimits(snapshot) { return poolCountWithinLimits(config.baseDice + snapshot.contribution); },
      grade(faces, _total, difficulty) { if (faces.length < 1 || faces.length > 100 || faces.some(face => !Number.isInteger(face) || face < 1 || face > config.sides)) throw new ResolutionConfigurationError('Invalid faces'); return gradeDicePool(faces, config.hitFace, targetFor(config.tiers, difficulty), config.criticalSurplus); },
      roll(key, schema, type, values, difficulty, random) {
        const snapshot = field(key, schema, type, values); const target = targetFor(config.tiers, difficulty); const count = config.baseDice + snapshot.contribution;
        if (!poolCountWithinLimits(count)) throw new ResolutionConfigurationError('Pool size out of bounds');
        const notation = parseDiceNotation(`${count}d${config.sides}`).canonical;
        const raw = rollDice(notation, random); const successCount = raw.faces.filter(face => face >= config.hitFace).length;
        return { model: 'dice_pool', checkKey: key, modifiers: [snapshot], notation, faces: raw.faces, dieSum: raw.dieSum, constant: 0, total: raw.dieSum, successCount, difficulty, target, outcome: gradeDicePool(raw.faces, config.hitFace, target, config.criticalSurplus), field: snapshot };
      } };
  },
} satisfies Record<ResolutionModelName, (input: unknown) => ResolutionModel>;
export function registeredResolutionModels(): readonly ResolutionModelName[] { return RESOLUTION_MODELS; }
export function resolveResolutionModel(name: string, config: unknown): ResolutionModel {
  if (!Object.hasOwn(resolutionFactories, name)) throw new ResolutionConfigurationError(`Unknown resolution model: ${name}`);
  return resolutionFactories[name as ResolutionModelName](config);
}
