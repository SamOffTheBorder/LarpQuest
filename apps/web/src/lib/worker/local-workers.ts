/**
 * Whether the in-process queue triggers (the after-publish extraction kick and
 * the 5-minute Inngest queue sweep) may run. They exist for local play, where
 * no cron calls the /api/worker routes; the hosted site keeps using its crons.
 *
 * Rule: `STORYFORGE_LOCAL_WORKERS=1` forces them on; otherwise they run only
 * when not on Vercel (`VERCEL` unset) and not a production build
 * (`NODE_ENV !== 'production'`).
 */
export function localWorkersEnabled(): boolean {
  if (process.env.STORYFORGE_LOCAL_WORKERS === '1') return true;
  return !process.env.VERCEL && process.env.NODE_ENV !== 'production';
}
