/**
 * Process-wide serialiser for queue drains.
 *
 * Extraction of chapter N+1 must see the entity state written by chapter N, and
 * `apply_entity_update` overwrites a whole `data` document. Two drains running
 * in parallel in one Node process (the after-publish kick plus another kick or
 * the cron sweep) could therefore lose updates. Every drain goes through this
 * chain so they run strictly one after another.
 *
 * Chaining (rather than skipping when busy) is deliberate: a later caller
 * waits its turn and then drains whatever is queued, so no work is dropped and
 * the running drain does not need a "run again" flag. Callers that must not
 * block (the publish kick) simply do not await the returned promise.
 *
 * This covers one process only; a cross-process guard needs the database.
 */

// The chain lives on globalThis so a hot reload or a second module copy (for
// example a separate server-action bundle layer) shares one chain.
const KEY = Symbol.for('storyforge.worker.single-flight');

type Holder = { [KEY]?: { tail: Promise<unknown> } };

function state(): { tail: Promise<unknown> } {
  const g = globalThis as Holder;
  return (g[KEY] ??= { tail: Promise.resolve() });
}

export function runExclusive<T>(job: () => Promise<T>): Promise<T> {
  const s = state();
  const result = s.tail.then(() => job());
  s.tail = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}
