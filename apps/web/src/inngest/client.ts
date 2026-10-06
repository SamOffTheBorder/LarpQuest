import { Inngest } from 'inngest';

/**
 * The Inngest client.
 *
 * Introduced in Phase 3 for the research pipeline's multi-step orchestration
 * (design.md decision 2) — Phase 1's extraction_queue claim/update pattern is
 * kept as-is for its one-shot retryable job; it is not migrated to Inngest.
 *
 * In local dev, `npm run dev:inngest` runs the Inngest Dev Server via
 * `npx inngest-cli`, and `isDev` below points this client at it. Production
 * requires INNGEST_EVENT_KEY / INNGEST_SIGNING_KEY.
 *
 * `isDev` is explicit rather than inferred. Inngest v4's `mode` getter
 * resolves `options.isDev` -> the `INNGEST_DEV` env var -> an explicit dev
 * URL -> and otherwise **defaults to `"cloud"`**; it does not consult
 * `NODE_ENV` at all. Left unset, `next dev` therefore ran in cloud mode and
 * `inngest.send()` failed with "We couldn't find an event key" before any
 * research job was queued — the draft row existed, its eight stage jobs sat
 * at `queued`, and nothing ever picked them up.
 *
 * Setting `INNGEST_DEV` in the local env file would work too, but this keeps
 * the local stack working from a clean checkout with no extra env setup,
 * which is what `storyforge-local.bat` assumes.
 *
 * Event payloads are typed at each call site (see
 * `ResearchDraftRequestedEvent` in `functions/run-research-pipeline.ts`)
 * rather than through the client's generic — this SDK version resolves event
 * types per-trigger via `eventType()`, not via a client-level schema map.
 */
export const inngest = new Inngest({
  id: 'storyforge',
  isDev: process.env.NODE_ENV !== 'production',
});
