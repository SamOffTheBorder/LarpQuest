import { z } from 'zod';
import { addCheckTupleIssues, checkFieldShape } from './gatekeeper-schema';

/** Exact coverage of the server-selected batch; no model-selected action ids. */
export function gatekeeperBatchSchema(ids: readonly string[]) {
  if (ids.length < 1 || ids.length > 8 || new Set(ids).size !== ids.length) {
    throw new Error('A Gatekeeper batch requires 1 to 8 unique submission ids.');
  }
  const text = z.string().min(1).max(600);
  return z.object({
    actions: z.array(z.object({
      submission_id: z.enum(ids as [string, ...string[]]),
      verdict: z.enum(['allow', 'allow_with_limits', 'reject']),
      reasoning: text,
      imposed_limits: z.array(text).max(8).optional(),
      suggested_alternative: text.optional(),
      narrative_cost: text.optional(),
    }).strict()).length(ids.length),
  }).strict().superRefine(({ actions }, ctx) => {
    if (new Set(actions.map((action) => action.submission_id)).size !== ids.length) {
      ctx.addIssue({ code: 'custom', path: ['actions'], message: 'Each submission must occur exactly once.' });
    }
  });
}

/**
 * Batch contract whose actions may carry the optional check request. Each
 * submission id maps to its own list of usable checks; an action is validated
 * only against its own list. Coverage and length bounds match the plain schema.
 */
export function gatekeeperBatchSchemaWithChecks(usableById: Readonly<Record<string, readonly string[]>>) {
  const ids = Object.keys(usableById);
  if (ids.length < 1 || ids.length > 8) {
    throw new Error('A Gatekeeper batch requires 1 to 8 unique submission ids.');
  }
  const text = z.string().min(1).max(600);
  const verdict = z.enum(['allow', 'allow_with_limits', 'reject']);
  const base = {
    reasoning: text,
    imposed_limits: z.array(text).max(8).optional(),
    suggested_alternative: text.optional(),
    narrative_cost: text.optional(),
  };
  const variants = ids.map((id) => z.object({
    submission_id: z.literal(id),
    verdict,
    ...base,
    ...checkFieldShape(usableById[id] ?? []),
  }).strict().superRefine((value, ctx) => addCheckTupleIssues(value, ctx)));
  const action = z.discriminatedUnion('submission_id', variants as unknown as [typeof variants[number], ...typeof variants]);
  return z.object({ actions: z.array(action).length(ids.length) }).strict().superRefine(({ actions }, ctx) => {
    if (new Set(actions.map((a) => a.submission_id)).size !== ids.length) {
      ctx.addIssue({ code: 'custom', path: ['actions'], message: 'Each submission must occur exactly once.' });
    }
  });
}
