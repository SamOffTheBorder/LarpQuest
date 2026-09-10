import { z } from 'zod';

const operationKey = z.string().trim().min(1).max(120).regex(/^[^\u0000-\u001f]+$/);

export const worldLedgerOperationSchema = z
  .object({
    op: z.enum(['set', 'remove']),
    key: operationKey,
    value: z.unknown().optional(),
  })
  .superRefine((operation, context) => {
    if (operation.op === 'set' && operation.value === undefined) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: 'A set operation requires a value.', path: ['value'] });
    }
    if (operation.op === 'remove' && operation.value !== undefined) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: 'A remove operation cannot include a value.', path: ['value'] });
    }
  });

export const worldAdvisorPatchSchema = z.array(worldLedgerOperationSchema).max(10).default([]);

export const worldAdvisorResponseSchema = z
  .object({
    answer: z.string().trim().min(1).max(20_000),
    grounding: z.enum(['grounded', 'mixed', 'unknown']),
    proposedPatch: worldAdvisorPatchSchema,
  })
  .superRefine((response, context) => {
    const keys = new Set<string>();
    for (const operation of response.proposedPatch) {
      if (keys.has(operation.key)) {
        context.addIssue({ code: z.ZodIssueCode.custom, message: `Duplicate ledger key: ${operation.key}`, path: ['proposedPatch'] });
      }
      keys.add(operation.key);
    }
  });

export type WorldAdvisorResponse = z.infer<typeof worldAdvisorResponseSchema>;

/** Apply a validated top-level patch without mutating the caller's ledger. */
export function applyWorldLedgerOperations(
  ledger: Record<string, unknown>,
  operations: z.infer<typeof worldLedgerOperationSchema>[],
): Record<string, unknown> {
  const parsed = worldAdvisorPatchSchema.parse(operations);
  const next = { ...ledger };
  const keys = new Set<string>();
  for (const operation of parsed) {
    if (keys.has(operation.key)) {
      throw new Error(`Duplicate ledger key: ${operation.key}`);
    }
    keys.add(operation.key);
    if (operation.op === 'set') {
      next[operation.key] = operation.value;
    } else {
      delete next[operation.key];
    }
  }
  return next;
}
