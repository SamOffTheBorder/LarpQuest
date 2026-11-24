import { z } from 'zod';
import { DIFFICULTIES, type Difficulty } from '@/lib/engine/resolution-models';

/**
 * The Gatekeeper's structured verdict (build plan Part 5.4, gatekeeper
 * capability). `imposed_limits`/`suggested_alternative`/`narrative_cost` are
 * all optional — only `allow_with_limits` typically populates
 * `imposed_limits`, and a plain `allow` may have neither of the others.
 */
export const gatekeeperVerdictSchema = z.object({
  verdict: z.enum(['allow', 'allow_with_limits', 'reject']),
  reasoning: z.string().min(1),
  imposed_limits: z.array(z.string().min(1)).optional(),
  suggested_alternative: z.string().min(1).optional(),
  narrative_cost: z.string().min(1).optional(),
});

export type GatekeeperVerdict = z.infer<typeof gatekeeperVerdictSchema>;

export interface GatekeeperCheckRequest { key: string; tier: Difficulty }

/** Shape of the three optional check fields as parsed. */
export interface GatekeeperCheckFields {
  uncertain?: boolean | null | undefined;
  check_key?: string | null | undefined;
  difficulty_tier?: Difficulty | null | undefined;
}

/**
 * Adds the three optional check fields and the tuple rule to an object shape.
 * Shared by the per-action and batch contracts. `usable` is the action's own list.
 */
export function checkFieldShape(usable: readonly string[]) {
  return {
    uncertain: z.boolean().nullable().optional(),
    check_key: (usable.length > 0 ? z.enum(usable as [string, ...string[]]) : z.null()).nullable().optional(),
    difficulty_tier: z.enum(DIFFICULTIES).nullable().optional(),
  };
}

/** Tuple rule: uncertain true needs both key and tier; otherwise neither may be present. */
export function addCheckTupleIssues(value: GatekeeperCheckFields, ctx: z.RefinementCtx, path: (string | number)[] = []): void {
  const hasKey = value.check_key != null;
  const hasTier = value.difficulty_tier != null;
  if (value.uncertain === true) {
    if (!hasKey) ctx.addIssue({ code: 'custom', path: [...path, 'check_key'], message: 'check_key is required when uncertain is true.' });
    if (!hasTier) ctx.addIssue({ code: 'custom', path: [...path, 'difficulty_tier'], message: 'difficulty_tier is required when uncertain is true.' });
  } else {
    if (hasKey) ctx.addIssue({ code: 'custom', path: [...path, 'check_key'], message: 'check_key is only allowed when uncertain is true.' });
    if (hasTier) ctx.addIssue({ code: 'custom', path: [...path, 'difficulty_tier'], message: 'difficulty_tier is only allowed when uncertain is true.' });
  }
}

/** Normalised check request of a parsed verdict; a reject never yields a check. */
export function gatekeeperCheckRequest(parsed: { verdict: string } & GatekeeperCheckFields): GatekeeperCheckRequest | null {
  if (parsed.verdict === 'reject') return null;
  if (parsed.uncertain !== true || parsed.check_key == null || parsed.difficulty_tier == null) return null;
  return { key: parsed.check_key, tier: parsed.difficulty_tier };
}

/** Per-action verdict contract carrying the optional check request for this action's usable checks. */
export function gatekeeperVerdictSchemaWithChecks(usable: readonly string[]) {
  return gatekeeperVerdictSchema
    .extend(checkFieldShape(usable))
    .superRefine((value, ctx) => addCheckTupleIssues(value, ctx));
}
