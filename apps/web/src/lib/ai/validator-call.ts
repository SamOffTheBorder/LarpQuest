import 'server-only';

import { z } from 'zod';

import { callStructured, StructuredOutputError, type BudgetGuard, type UsageRecorder } from '@/lib/ai/gateway';
import type { ModelConfig } from '@/lib/ai/roles';
import { untrustedSections, withUntrustedPreamble } from '@/lib/ai/untrusted';
import type { Rule } from '@/lib/engine/rules/types';
import { resolveStoryApiKey } from '@/lib/ai/api-key';

/**
 * The `validator`-role model call (validator-loop capability).
 *
 * A rule's `check` is natural language (build plan Part 5.1) — evaluating it
 * against a chapter draft is exactly what a model call is for. This module
 * evaluates a whole rule batch in one call rather than one call per rule: the
 * validator only needs to run once per generation attempt, and every rule
 * shares the same chapter draft and entity context.
 *
 * `callStructured` already provides the retry-once-with-error-appended and
 * usage-logging behavior every AI structured output requires (CLAUDE.md
 * rule 7/8) — this module supplies the role, schema, and prompt, and reuses
 * that behavior rather than re-implementing it.
 */

/**
 * `entity_id`/`capability_id` accept `null` as well as `undefined`: many
 * models (confirmed with a local Ollama model during fully-local-deployment
 * verification) emit an explicit JSON `null` for "not applicable" rather
 * than omitting the key, which is idiomatic JSON but not what `.optional()`
 * alone accepts. `.nullish()` normalizes both to `undefined` so every
 * downstream consumer keeps treating "no id" as absence, not a `null` to
 * special-case. `description` tolerates an empty string the same way, since
 * "no description" and "" are the same information for a rule the model
 * judged not violated.
 */
const violationSchema = z.object({
  rule_id: z.string().min(1),
  violated: z.boolean(),
  description: z.string(),
  entity_id: z.string().nullish(),
  capability_id: z.string().nullish(),
});

export const validatorResponseSchema = z.object({
  violations: z.array(violationSchema),
});

export type ValidatorViolation = z.infer<typeof violationSchema>;

export class ValidatorOutputError extends Error {
  constructor(cause: unknown) {
    super('Validator model call failed to produce parseable output after retry.', { cause });
    this.name = 'ValidatorOutputError';
  }
}

export const VALIDATOR_SYSTEM_PROMPT = withUntrustedPreamble(
  [
    'You are validating a generated chapter draft against a list of rules for',
    'this fictional universe. For every rule, determine whether the chapter',
    'draft violates it. Respond with one entry per rule in `violations`, each',
    'with `rule_id` matching the rule given, `violated` (true/false), a short',
    '`description` of the violation when true (or why it does not apply when',
    'false), and — only when the violation is attributable to one specific',
    'entity or capability — `entity_id`/`capability_id` matching an id given in',
    'context.',
    '',
    'Only report a rule as violated when the chapter draft actually contains',
    'the violation. Do not invent violations to be thorough.',
    '',
    'Respond with JSON only, matching the required schema exactly.',
  ].join('\n'),
);

export function buildValidatorPrompt(args: {
  chapterDraft: string;
  rules: Rule[];
  entitiesText: string;
  canonText?: string | null;
}): string {
  const rulesText = args.rules
    .map((rule) => `- id: ${rule.id}\n  severity: ${rule.severity}\n  check: ${rule.check}`)
    .join('\n');

  // The draft and the entity ledger are model output derived from player
  // submissions; the rules are the platform's own scaffolding, so only the
  // former two are fenced.
  return untrustedSections([
    { heading: 'Chapter draft', untrusted: args.chapterDraft },
    { heading: 'Entities', untrusted: args.entitiesText },
    ...(args.canonText ? [{ heading: 'Canon', untrusted: args.canonText }] : []),
    { heading: 'Rules to check', trusted: rulesText },
  ]);
}

export const COMPACT_REASON_SENTENCES = {
  no_violation: 'No violation was found.',
  contradiction: 'The chapter contradicts an established fact or rule.',
  unsupported_change: 'The chapter contains an unsupported change.',
  tone_drift: 'The chapter departs from the required tone.',
  binding_outcome: 'The chapter contradicts a binding outcome.',
  secret_disclosure: 'The chapter discloses a secret.',
  other: 'The chapter violates the rule.',
} as const;

export function buildCompactValidatorSchema(batchRuleIds: string[], entityIds: string[], capabilityIds: string[]) {
  // One answer per unique rule id: a batch may repeat an id (research rule reusing a standard id, private batch's added canon rule).
  const ruleIds = [...new Set(batchRuleIds)];
  const id = (ids: string[]) => ids.length ? z.enum(ids).nullable() : z.null();
  return z.object({
    violations: z.array(z.object({
      rule_id: z.enum(ruleIds),
      violated: z.boolean(),
      reason_code: z.enum(Object.keys(COMPACT_REASON_SENTENCES) as [keyof typeof COMPACT_REASON_SENTENCES, ...(keyof typeof COMPACT_REASON_SENTENCES)[]]),
      entity_id: id(entityIds),
      capability_id: id(capabilityIds),
      detail: z.string().max(600).optional(),
    }).strict()).length(ruleIds.length),
  }).strict().superRefine((value, ctx) => {
    const seen = new Set<string>();
    value.violations.forEach((entry, index) => {
      if (seen.has(entry.rule_id)) ctx.addIssue({ code: 'custom', path: ['violations', index, 'rule_id'], message: 'Duplicate rule id' });
      seen.add(entry.rule_id);
      if (entry.violated === (entry.reason_code === 'no_violation')) {
        ctx.addIssue({ code: 'custom', path: ['violations', index, 'reason_code'], message: 'Reason contradicts verdict' });
      }
    });
    if (ruleIds.some((ruleId) => !seen.has(ruleId))) ctx.addIssue({ code: 'custom', path: ['violations'], message: 'Missing rule id' });
  });
}

const COMPACT_SYSTEM_PROMPT = withUntrustedPreamble([
  'Validate the chapter against every rule. Return one entry per rule.',
  'Use only the supplied IDs and reason codes. Use no_violation exactly when violated is false.',
  'Use null for an inapplicable entity or capability. Optional detail must be at most 600 characters.',
  'Only report actual violations; do not invent them. Respond with JSON matching the schema.',
].join('\n'));

function buildCompactValidatorPrompt(args: RunValidatorCallArgs): string {
  return untrustedSections([
    { heading: 'Chapter draft', untrusted: args.chapterDraft },
    { heading: 'Entities', untrusted: args.entitiesText },
    ...(args.canonText ? [{ heading: 'Canon', untrusted: args.canonText }] : []),
    { heading: 'Rules to check', trusted: args.rules.map((rule) => `- id: ${rule.id}\n  check: ${rule.check}`).join('\n') },
  ]);
}

const validatorContracts = {
  standard: {
    systemPrompt: VALIDATOR_SYSTEM_PROMPT,
    prompt: buildValidatorPrompt,
    schema: (_args: RunValidatorCallArgs) => validatorResponseSchema,
    map: (data: z.infer<typeof validatorResponseSchema>): ValidatorViolation[] => data.violations.filter((entry) => entry.violated),
  },
  compact: {
    systemPrompt: COMPACT_SYSTEM_PROMPT,
    prompt: buildCompactValidatorPrompt,
    schema: (args: RunValidatorCallArgs) => buildCompactValidatorSchema(args.rules.map((rule) => rule.id), args.entityIds ?? [], args.capabilityIds ?? []),
    map: (data: z.infer<ReturnType<typeof buildCompactValidatorSchema>>): ValidatorViolation[] => data.violations.filter((entry) => entry.violated).map((entry) => ({
      rule_id: entry.rule_id, violated: entry.violated,
      description: COMPACT_REASON_SENTENCES[entry.reason_code] + (entry.detail ? ` ${entry.detail}` : ''),
      entity_id: entry.entity_id ?? undefined, capability_id: entry.capability_id ?? undefined,
    })),
  },
};

export interface RunValidatorCallArgs {
  chapterDraft: string;
  rules: Rule[];
  entitiesText: string;
  entityIds?: string[];
  capabilityIds?: string[];
  canonText?: string | null;
  modelConfig: ModelConfig | null | undefined;
  storyId: string;
  usage: UsageRecorder;
  budget: BudgetGuard;
}

/**
 * Evaluate a batch of rules against a chapter draft. Returns only the rules
 * the model reported as violated — callers (rule-engine.ts) attach severity
 * and run suppression from there.
 */
export async function runValidatorCall(args: RunValidatorCallArgs): Promise<ValidatorViolation[]> {
  if (args.rules.length === 0) {
    return [];
  }

  try {
    const contract = validatorContracts[args.modelConfig?.passes?.validator ?? 'standard'];
    const { data } = await callStructured<unknown>(
      { apiKey: (await resolveStoryApiKey(args.storyId)).key, usage: args.usage, budget: args.budget },
      {
        role: 'validator',
        modelConfig: args.modelConfig,
        systemPrompt: contract.systemPrompt,
        userPrompt: contract.prompt(args),
        schema: contract.schema(args),
        storyId: args.storyId,
      },
    );

    return contract.map(data as never);
  } catch (error) {
    if (error instanceof StructuredOutputError) {
      throw new ValidatorOutputError(error);
    }

    throw error;
  }
}
