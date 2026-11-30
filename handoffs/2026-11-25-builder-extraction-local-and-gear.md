# Builder handoff: run extraction locally + keep gear/possessions current (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-extraction-local-and-gear.md

## Why

Owner report: Vanitas's sheet in the HxH story still shows his chapter 1 gear after 6 chapters. Root cause (Manager, read-only DB check): chapters 2-6 are `extraction_status = pending` with `extraction_queue` rows `queued`, `attempt_count 0`. `/api/worker/extract` (and `/memory`, `/deadlines`) are only called by `apps/web/vercel.json` and `.github/workflows/workers.yml`; nothing calls them during local play (`storyforge-play.bat`). Secondary: the extractor prompt gives no guidance for keeping list-like fields (gear, possessions, conditions) current or for using a chapter's status table.

## Read first

- `CLAUDE.md` (rules 1, 2, 3, 6, 7, 8), `STORYFORGE_BUILD_PLAN.md` sections on extraction and memory
- `apps/web/src/lib/engine/turns.ts` lines 55-75 and 975-1005 (the existing `after()` auto-illustrate kick: copy that pattern)
- `apps/web/src/lib/engine/extraction-worker.ts`, `memory-worker.ts`, `extractor.ts`, `diff.ts`
- `apps/web/src/app/api/worker/{extract,memory,deadlines}/route.ts`
- `apps/web/src/inngest/client.ts`, `src/inngest/functions/*`, `src/app/api/inngest/route.ts`

## Scope

1. **Kick after publish.** After a successful publish in `turns.ts`, schedule with `after()` a drain of the extraction queue and then the memory queue for that story (reuse `drainQueue`/`runOneExtraction` and the memory equivalent). It must never block, delay or reverse publication, and must swallow and log its own errors (a failed run leaves the job queued for retry, as today).
2. **Local sweep.** Add an Inngest cron function (e.g. every 5 minutes) that drains the extraction, memory and deadline queues the same way the worker routes do, registered in `src/app/api/inngest/route.ts`, so chapters missed by a crash or a closed browser are picked up while `storyforge-play.bat` runs Inngest dev. Do not change the existing worker routes' behaviour or auth.
3. **Extractor prompt (generic, no genre/universe/media wording or conditionals).** In `extractor.ts` add rules:
   - Prefer the entity's existing field names (e.g. if it already has a field for carried items, update that field, do not invent a parallel one).
   - For list-like fields (items carried, possessions, conditions, injuries, relationships), `to` is the full updated value: keep what is unchanged, add what was gained, remove what was lost, given away or broken.
   - A chapter's status/summary table or recap is valid evidence for state changes.
4. Tests colocated (`*.test.ts`): the `after()` kick is scheduled only on successful publish and its failure does not affect the publish result; the cron function drains all three queues; the prompt contains the new rules and no genre wording.

Not in scope: running extraction on the real HxH story (Manager asks the owner), schema or migration changes, the voice-lab app, `storyforge-play.bat`.

## Rules

No build, database, supabase, git (including stash) commands, no real model or agy calls, no restarting the owner's processes, no `.env*` reads, never open `HunterXHunterLarp/` or other campaign folders. No new npm dependencies. Run `npm run typecheck` and `npm test` from `apps/web`; paste real tails.

## Acceptance

All four scope items done; typecheck and full test suite pass; done note lists files changed, real check output, and anything skipped.

## If blocked

Stop and write the question in the done note; do not guess on design.
