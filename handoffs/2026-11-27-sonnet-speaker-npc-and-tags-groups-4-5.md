# Handoff: Sonnet Builder, voice-lab-speaker-reliability groups 4 and 5.1-5.2

Goal: implement tasks 4.1, 5.1, 5.2 of `openspec/changes/voice-lab-speaker-reliability/` (read proposal, design, specs/speaker-npc-extraction/spec.md, specs/chapter-speaker-tags/spec.md, tasks.md first). Also read `CLAUDE.md` at the repo root: its 8 constraints apply (no genre/universe conditionals, never block publication on extraction, entity_history row per state change, RLS in the creating migration, role-declared model calls, Zod-parse AI output with one retry, usage_log rows). Next.js 16 notes apply.

Decision made (task 5.1): store tags in a new nullable `speaker_tags jsonb` column on `chapters`. Write the migration file only (new timestamped file in `supabase/migrations/`, after the latest one); do NOT apply it (no `supabase db reset`, no db commands). The table already has RLS, so confirm no new policy is needed and say so in the done note. Tags must stay null-safe: old chapters have none.

Read first: `apps/web/src/lib/engine/chapters.ts`, the post-publish extraction code (grep for `extraction_queue` and extraction handlers in `apps/web/src/lib/`), `entities.ts` (`createEntity`), the chapter generation prompt and output Zod schema, `apps/web/src/lib/ai/roles.ts`.

Scope: `apps/web/src/` and one new migration file. Not in scope: `experiments/voice-lab/` (another builder is editing it), Voice Lab reading tags (task 5.3, later), applying migrations, builds, git, network, real model calls, `.env*`, `HunterXHunterLarp/`, `NarutoLarp/`, vaults, `storyforge-import.json`.

Task 4.1: post-publish speaker handler. From the published chapter, find named speakers with no matching entity name or alias in the story; create an NPC through `createEntity` (history row written, `controlledBy` null); failure queues a retry via the existing extraction queue and never touches publication. Register through the existing dispatch/handler pattern, no genre conditionals.

Task 5.2: Zod schema for `{ line_index, speaker }[]`, prompt addition asking for tags, parse with one retry (error appended) then a typed error; a tag failure must not block publication (chapter publishes with null tags). Store on the chapter. Keep prompt growth small and note the added token estimate in the done note.

Checks (PowerShell, from `apps/web`): `npx vitest run <your test files>` and `npm run typecheck`. Do not run `npm run build`. Add tests for each spec scenario. Tick 4.1, 5.1, 5.2 in tasks.md.

Acceptance: spec scenarios covered by passing tests; typecheck clean.

Return: done note `handoffs/2026-11-27-done-speaker-npc-and-tags-groups-4-5.md` (changes, files, real check output, failures or skips, questions). If blocked, stop and say why there.
