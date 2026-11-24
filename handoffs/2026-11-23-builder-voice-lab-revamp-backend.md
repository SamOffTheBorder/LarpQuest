# Handoff: Voice Lab revamp, server side (cast and casting route)

**From:** Manager  **To:** Builder (Claude Sonnet)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest (StoryForge)  **Task id:** `voice-lab-revamp` tasks 1.1 to 1.3, 2.1, 2.2  **Track:** W2 of three parallel tracks

## Approval
The owner approved the proposal and every recommended decision (D1 to D10, "all recommended", 2026-11-23). Relevant here: D2 (a per-story voiced-cast checklist, player characters preselected for new stories), D3 (a new `voice_caster` role resolved like every other role, defaulting to the story's own model route), D7 (OpenRouter casting runs under the existing caps, no extra prompt).

The owner also asked: "cant we use free models with voice picking?" Requirement: `voice_caster` must accept any text route the story can use, including an OpenRouter model whose id ends in `:free`, the Claude subscription bridge and local Ollama. Nothing in your code may assume the call is paid. Report in the done note how a free model's cost is recorded in `usage_log` today.

## Read first
- `CLAUDE.md` (the eight non-negotiable constraints; rules 3, 5, 6, 7 and 8 all apply here) and `apps/web/AGENTS.md`.
- `openspec/changes/voice-lab-revamp/proposal.md`, `design.md`, `specs/`, `tasks.md` sections 1 and 2.
- `apps/web/src/lib/ai/roles.ts`, the gateway and budget modules beside it, the existing snapshot route under `apps/web/src/app/api/stories/[storyId]/voice-lab/`, and a recent migration in `supabase/migrations/` for the house style (RLS through `story_members` in the same migration).

## What to do
Tasks 1.1, 1.2, 1.3, 2.1 and 2.2 of `openspec/changes/voice-lab-revamp/tasks.md`, as the design describes. Tick them in `tasks.md` when done.
- 1.1: write the migration file only. Do NOT apply it: no `supabase` command of any kind. The Manager applies it after review. Write the SQL so it is additive and safe on a database that already holds stories.
- 2.2: tests use a fake gateway. No real model call, paid or free.

## Scope (three builders share this working tree; stay in your files)
- **Yours:**
  - one new file in `supabase/migrations/`;
  - `apps/web/src/lib/ai/roles.ts` and its tests (add the role; do not restructure the file);
  - `apps/web/src/app/api/stories/[storyId]/voice-lab/**` (snapshot route, new `cast-voices` route);
  - new server-action and helper files for the cast (put them under `apps/web/src/lib/voice-lab/` or beside the routes; no UI components);
  - tests beside your files, and your done note.
- **Not yours (other tracks are editing these now):** `role-model-picker.tsx`, `model-settings.tsx`, `settings-actions.ts`, any `page.tsx` or `layout.tsx`, `voice-lab/workspace.tsx`, `src/components/**`, `experiments/**` (another job is working in the voice service). The sidecar change (task 2.3) and all UI (1.4, 3.x, 4.x) are later handoffs.
- **Never:** `package.json` or the lock file, `.env*` (do not read), existing migrations, the vaults, campaign folders, deletes, git commands that change anything, any database command (never `supabase db reset`), `npm run build`, starting, stopping or killing any process. The owner's dev server is running and hot-reloads your edits, so keep every saved state compilable.
- If adding the role to `roles.ts` forces a change in a file that is not yours (for example an exhaustive map elsewhere), make the smallest change that keeps typecheck green and list it prominently in the done note.
- Engine rule: no conditionals on genre, universe or media type.

## Acceptance checks
- [ ] From `apps/web`: `npx vitest run` on the tests you added or touched plus `src/lib/ai`, and `npm run typecheck`. Paste real output. If typecheck fails only in files outside your scope (another track mid-edit), report those lines and do not fix them.
- [ ] The migration enables RLS and gates every policy through `story_members`; removal writes a compensating `entity_history` row and never deletes history.
- [ ] Snapshot tests: empty cast, 3 of 36, archived member excluded.
- [ ] The casting route: auth, budget check, declared role, model resolved from `stories.model_config`, Zod parse with one retry then a typed error, a `usage_log` row on success and on failure after tokens were billed. One test per point.
- [ ] No model string is hardcoded at a call site.

## Return format
Write `handoffs/2026-11-23-done-voice-lab-revamp-backend.md`: what was done, files and lines, the full migration path, checks with real output, the free-model cost answer, what failed or was skipped, open questions.

## If blocked
Write what stopped you in the done note and stop.

## Gate
REVIEW GATE: a different model reviews this; the Manager applies the migration only after that review.
