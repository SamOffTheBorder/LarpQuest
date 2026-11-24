import 'server-only';

import type { ModelConfig } from '@/lib/ai/roles';
import { createBudgetGuard } from '@/lib/ai/spend';
import { createUsageRecorder } from '@/lib/ai/usage';
import { runValidatorCall, ValidatorOutputError } from '@/lib/ai/validator-call';
import { applicableRules, evaluateRules } from '@/lib/engine/rule-engine';
import type { CanonException, Flag, Rule, RuleEntity } from '@/lib/engine/rules/types';
import type { Json } from '@/lib/supabase/database.types';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { toJson } from '@/lib/supabase/json';
import { compactEntityData } from '@/lib/engine/context';
import type { EntitySchema, FieldType } from '@/lib/engine/schema';

/**
 * The validator loop (validator-loop capability).
 *
 * Orchestrates one validation pass on a chapter draft: fetch the story's
 * applicable rules and canon exceptions, run the `validator`-role model call,
 * classify the resulting flags' highest severity, and report what the turn
 * should do next. This module never touches `turns.status` itself — the
 * caller (turns.ts's generateTurn) owns every transition, same as it already
 * owns `generating`/`failed`; `runValidation` only tells it which one to take.
 */

const MAX_BLOCK_RETRIES = 2;

export type ValidationOutcome =
  | { action: 'publish'; flags: Flag[] }
  | { action: 'retry'; flags: Flag[]; blockingRuleIds: string[] }
  | { action: 'fail'; flags: Flag[]; blockingRuleIds: string[] };

export interface RunValidationArgs {
  storyId: string;
  chapterDraft: string;
  canonText?: string | null;
  privateCanonText?: string | null;
  attemptCount: number;
  progressionModel: string;
  researchRules: Rule[];
  entities: RuleEntity[];
  /** The universe's entity schema, used only to find capability item ids in this call's entities. */
  entitySchema?: EntitySchema | null;
  canonExceptions: CanonException[];
  modelConfig: ModelConfig | null | undefined;
  userId: string | null;
}

/** The field type of capability lists; the literal lives only inside the Zod schema in `schema.ts` (not exported there), checked by `FieldType`. */
const CAPABILITY_LIST_TYPE: FieldType = 'capability_list';

/**
 * Capability item ids present in the given entities' data (as serialised into
 * the prompt, after `compactEntityData`), found through the entity schema's
 * own field types. Malformed or unknown shapes are skipped.
 */
export function capabilityIdsFromEntities(entities: RuleEntity[], entitySchema: EntitySchema | null | undefined): string[] {
  const ids = new Set<string>();
  for (const entity of entities) {
    const fields = entitySchema?.entity_types[entity.type]?.fields ?? [];
    const data = compactEntityData(entity);
    for (const field of fields) {
      if (field.type !== CAPABILITY_LIST_TYPE) continue;
      const items = data[field.key];
      if (!Array.isArray(items)) continue;
      for (const item of items) {
        const id = (item as { id?: unknown } | null)?.id;
        if (typeof id === 'string' && id !== '') ids.add(id);
      }
    }
  }
  return [...ids];
}

function highestSeverity(flags: Flag[]): 'block' | 'warn' | 'log' | null {
  if (flags.some((flag) => flag.severity === 'block')) return 'block';
  if (flags.some((flag) => flag.severity === 'warn')) return 'warn';
  if (flags.some((flag) => flag.severity === 'log')) return 'log';
  return null;
}

/**
 * Run one validation pass. `attemptCount` is the turn's attempt_count going
 * into this pass (already incremented for the draft just generated) — a
 * block verdict retries while `attemptCount <= MAX_BLOCK_RETRIES`, and fails
 * the turn once that cap is reached, per validator-loop spec's "Retry
 * exhaustion escalates."
 */
export async function runValidation(args: RunValidationArgs): Promise<ValidationOutcome> {
  const rules = applicableRules(args.researchRules, args.progressionModel);

  const memberRules = rules.filter((rule) => rule.visibility !== 'gm');
  const privateRules = rules.filter((rule) => rule.visibility === 'gm');
  // This standard check consumes canon; entity-only and submission checks stay public.
  const privateBatch = privateRules.length || args.privateCanonText
    ? [...privateRules, ...memberRules.filter(rule => rule.id === 'standard.canon_contradiction')] : [];
  const combinedCanon = [args.canonText, args.privateCanonText].filter(Boolean).join('\n\n') || null;
  const entitiesText = JSON.stringify(args.entities.map((entity) => ({ ...entity, data: compactEntityData(entity) })));
  const run = (batch: Rule[], canonText: string | null | undefined) => runValidatorCall({
    chapterDraft: args.chapterDraft,
    ...(canonText ? { canonText } : {}),
    rules: batch,
    entitiesText,
    entityIds: args.entities.map((entity) => entity.id),
    capabilityIds: capabilityIdsFromEntities(args.entities, args.entitySchema),
    modelConfig: args.modelConfig,
    storyId: args.storyId,
    usage: createUsageRecorder(args.storyId, args.userId),
    budget: createBudgetGuard(args.storyId, args.userId),
  });
  // Never let private context produce an explanation stored under a public rule ID.
  const [memberViolations, privateViolations] = await Promise.all([
    run(memberRules, args.canonText),
    privateBatch.length ? run(privateBatch, combinedCanon) : Promise.resolve([]),
  ]);
  const flags = [
    ...evaluateRules({ rules: memberRules, violations: memberViolations, canonExceptions: args.canonExceptions }),
    ...evaluateRules({ rules: privateBatch, violations: privateViolations, canonExceptions: args.canonExceptions }).map(flag => ({ ...flag, visibility: 'gm' as const })),
  ];
  const severity = highestSeverity(flags);

  if (severity !== 'block') {
    return { action: 'publish', flags };
  }

  const blockingRuleIds = [...new Set(flags.filter((flag) => flag.severity === 'block').map((flag) => flag.ruleId))];

  if (args.attemptCount <= MAX_BLOCK_RETRIES) {
    return { action: 'retry', flags, blockingRuleIds };
  }

  return { action: 'fail', flags, blockingRuleIds };
}

export { ValidatorOutputError };

/** Fetch the story's canon exceptions for suppression checks. */
export async function loadCanonExceptions(storyId: string): Promise<CanonException[]> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('canon_exceptions')
    .select('rule_id, entity_id, capability_id')
    .eq('story_id', storyId);

  if (error !== null) {
    throw new Error(`Failed to read canon exceptions: ${error.message}`);
  }

  return data.map((row) => ({
    ruleId: row.rule_id,
    entityId: row.entity_id,
    capabilityId: row.capability_id,
  }));
}

/** Build the violation-appended prompt addendum for a block-triggered retry. */
export function buildBlockRetryAddendum(flags: Flag[]): string {
  const blocking = flags.filter((flag) => flag.severity === 'block');
  const lines = blocking.map((flag) => `- [${flag.ruleId}] ${flag.description}`);

  return [
    'Your previous chapter draft violated the following rules and was rejected.',
    'Write a new version that resolves every violation below while still',
    "addressing the players' submissions:",
    '',
    ...lines,
  ].join('\n');
}

export function toValidationReportJson(flags: Flag[]): Json {
  return toJson(
    flags.map((flag) => ({
      rule_id: flag.ruleId,
      ...(flag.visibility === 'gm' ? { gm_only: true } : {}),
      severity: flag.severity,
      description: flag.description,
      entity_id: flag.entityId ?? null,
      capability_id: flag.capabilityId ?? null,
    })),
  );
}
