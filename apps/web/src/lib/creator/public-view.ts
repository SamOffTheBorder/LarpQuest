import { z } from 'zod';

/**
 * The public poll view: the only shape an anonymous viewer or the overlay ever
 * sees. Built field by field from the snapshot function's result, so nothing
 * else in that row (ids, deadlines, sign-in mode, the creator, the winner, the
 * server time) can leak. This module deliberately imports nothing but zod: no
 * story, entity, chapter or rules loader.
 */

export const publicPollSchema = z
  .object({
    title: z.string(),
    options: z.array(z.object({ id: z.string(), text: z.string() }).strict()),
    tallies: z.array(z.object({ optionId: z.string(), count: z.number().int().min(0) }).strict()),
    status: z.enum(['open', 'closed']),
  })
  .strict();

export type PublicPoll = z.infer<typeof publicPollSchema>;

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/**
 * Build the public view from the result of read_creator_poll_snapshot, which is
 * `{ outcome: 'ok', poll: <row or null> }`. Returns null when there is no
 * public poll: no snapshot, a draft, a cancelled poll or anything malformed.
 */
export function buildPublicPoll(snapshot: unknown): PublicPoll | null {
  const result = asRecord(snapshot);
  if (result === null || result.outcome !== 'ok') return null;
  const poll = asRecord(result.poll);
  if (poll === null) return null;
  if (poll.status !== 'open' && poll.status !== 'closed') return null;
  if (typeof poll.title !== 'string' || !Array.isArray(poll.options) || !Array.isArray(poll.tallies)) return null;

  const options: { id: string; text: string }[] = [];
  for (const raw of poll.options) {
    const option = asRecord(raw);
    if (option === null || typeof option.id !== 'string' || typeof option.text !== 'string') return null;
    options.push({ id: option.id, text: option.text });
  }
  const tallies: { optionId: string; count: number }[] = [];
  for (const raw of poll.tallies) {
    const tally = asRecord(raw);
    if (tally === null || typeof tally.optionId !== 'string' || typeof tally.count !== 'number') return null;
    tallies.push({ optionId: tally.optionId, count: tally.count });
  }

  const parsed = publicPollSchema.safeParse({ title: poll.title, options, tallies, status: poll.status });
  return parsed.success ? parsed.data : null;
}
