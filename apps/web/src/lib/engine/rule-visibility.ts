import { z } from 'zod';
import { ruleSchema, type Rule, type Flag } from './rules/types';

export const PRIVATE_FLAG_DESCRIPTION = 'A GM-only rule flagged this chapter.';
export const privateUniverseSchema = z.object({
  validation_rules: z.array(ruleSchema.transform((rule) => ({ ...rule, visibility: 'gm' as const }))).default([]),
  canon_documents: z.record(z.string(), z.unknown()).default({}),
  canon_bible_summary: z.record(z.string(), z.unknown()).nullable().default(null),
  canon_bible_rules_only: z.record(z.string(), z.unknown()).nullable().default(null),
});
export type PrivateUniverse = z.infer<typeof privateUniverseSchema>;

export function splitValidationRules(raw: Record<string, unknown>[]) {
  const members: Record<string, unknown>[] = [];
  const gm: Rule[] = [];
  for (const rule of raw) {
    // Fail closed for an invalid private rule rather than silently making it public.
    if (rule.visibility === 'gm') gm.push(ruleSchema.parse(rule));
    else members.push(rule);
  }
  return { members, gm };
}

export function buildRulesReference(
  publicRules: Record<string, unknown>[],
  publicCanon: Record<string, unknown> | null,
  privateContent: PrivateUniverse | null,
  canSeePrivate: boolean,
) {
  const rules = publicRules.flatMap((raw) => {
    const parsed = ruleSchema.safeParse(raw);
    return parsed.success && (canSeePrivate || parsed.data.visibility !== 'gm') ? [parsed.data] : [];
  });
  if (canSeePrivate && privateContent) rules.push(...privateContent.validation_rules);
  const privateCanon = privateContent?.canon_bible_rules_only ?? privateContent?.canon_documents;
  return {
    rules,
    canon: canSeePrivate && privateCanon && Object.keys(privateCanon).length
      ? { ...(publicCanon ?? {}), gm_only: privateCanon } : publicCanon,
  };
}

export function splitPrivateFlags(flags: Flag[]) {
  const privateFlags: { index: number; flag: Flag }[] = [];
  const memberFlags = flags.map((flag, index): Flag => {
    if (flag.visibility !== 'gm') return flag;
    privateFlags.push({ index, flag });
    return { ruleId: flag.ruleId, severity: flag.severity, visibility: 'gm', description: PRIVATE_FLAG_DESCRIPTION };
  });
  return { memberFlags, privateFlags };
}

export interface DisplayFlag {
  ruleId: string;
  severity: 'block' | 'warn' | 'log';
  description: string;
  entityId: string | null;
  capabilityId: string | null;
  gmOnly?: boolean;
}
const storedFlagSchema = z.object({ index: z.number().int().nonnegative(), flag: z.object({
  ruleId: z.string(), severity: z.enum(['block', 'warn', 'log']), description: z.string(),
  visibility: z.literal('gm'), entityId: z.string().optional(), capabilityId: z.string().optional(),
}) });

export function buildConsistencyFlags(memberValue: unknown, privateValue: unknown, canSeePrivate: boolean): DisplayFlag[] {
  const details = canSeePrivate ? z.array(storedFlagSchema).parse(privateValue ?? []) : [];
  return (Array.isArray(memberValue) ? memberValue : []).flatMap((entry, index) => {
    if (typeof entry !== 'object' || entry === null) return [];
    const detail = details.find((stored) => stored.index === index)?.flag;
    const gmOnly = entry.gm_only === true;
    // Reassert redaction even if an unsafe value accidentally reaches this builder.
    return [{
      ruleId: String(entry.rule_id ?? ''),
      severity: (entry.severity as DisplayFlag['severity'] | undefined) ?? 'log',
      description: gmOnly ? detail?.description ?? PRIVATE_FLAG_DESCRIPTION : String(entry.description ?? ''),
      entityId: gmOnly ? detail?.entityId ?? null : typeof entry.entity_id === 'string' ? entry.entity_id : null,
      capabilityId: gmOnly ? detail?.capabilityId ?? null : typeof entry.capability_id === 'string' ? entry.capability_id : null,
      ...(gmOnly ? { gmOnly: true } : {}),
    }];
  });
}
