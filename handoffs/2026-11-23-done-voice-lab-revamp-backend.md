# Done: Voice Lab revamp, server side (tasks 1.1, 1.2, 1.3, 2.1, 2.2)

Builder: Claude Sonnet. Handoff: `handoffs/2026-11-23-builder-voice-lab-revamp-backend.md`. Needs review by a different model before the Manager applies the migration.

## What was done
- 1.1 Migration written, NOT applied (no supabase or database command was run): `supabase/migrations/20261123000030_voice_cast.sql`. Table `voice_cast` (PK story_id+entity_id, FKs cascade). RLS on, select policy gated through a narrow security-definer helper `can_read_voice_cast` that checks `story_members`; no insert/update/delete policies, so writes go only through two service-role RPCs, `add_voice_cast_member` and `remove_voice_cast_member`. Both check owner or gm, check the entity belongs to the story, and append `entity_history`; removal appends a compensating row (`is_reversal`, `reverses`) and never deletes history. Additive only.
- 1.2 Server actions `addToVoiceCastAction` and `removeFromVoiceCastAction` in `apps/web/src/lib/voice-lab/cast-actions.ts`; logic in `cast.ts` (Zod uuid list, de-dupe) and `cast-repo.ts` (service-role, untyped structural cast because generated DB types lack `voice_cast` and the RPCs).
- 1.3 Snapshot route `apps/web/src/app/api/stories/[storyId]/voice-lab/snapshot/route.ts` now returns only cast characters (active, type character) via `buildSnapshotCharacters`.
- 2.1 `voice_caster` added to `apps/web/src/lib/ai/roles.ts`: `MODEL_ROLES`, bookkeeper tier, `CONFIGURABLE_TEXT_ROLES`, legacy default, fast preset, role identity. No route restriction, so `:free` ids, `claude-code/` and `ollama/` all resolve.
- 2.2 `POST /api/stories/[storyId]/voice-lab/cast-voices` (`route.ts` thin wiring; logic in `cast-voices-handler.ts` and `cast-voices.ts`). Auth (401 signed out, 404 not owner/gm), budget check via gateway, declared role `voice_caster`, model from `stories.model_config`, Zod parse (rejects unknown or duplicate entity ids and unknown voice ids) with the gateway's one retry then 502 `invalid_model_output`, `usage_log` rows through the gateway recorder on success and billed failure. Prompt is fenced as untrusted. Empty cast returns 200 with no model call.
- Tests: `cast.test.ts`, `cast-voices.test.ts` (fake fetch, recording usage, no network, no real model), and additions to `roles.test.ts` and `deployment-preflight.test.ts`. Tasks ticked in `openspec/changes/voice-lab-revamp/tasks.md`.

## Edits OUTSIDE my scope (forced by exhaustive Record types; one line each)
- `apps/web/src/app/stories/[storyId]/model-settings.tsx`: `voice_caster: 'Voice caster'` in `ROLE_LABELS`.
- `apps/web/src/app/stories/new/premise-model-grid.tsx`: same line in its `ROLE_LABELS`.
- (In `src/lib/ai`, tests only) `deployment-preflight.test.ts`: added `voice_caster` to `allLocalConfig`, since it lists every text role.

## Checks (from apps/web)
- `npx vitest run src/lib/voice-lab src/lib/ai`: Test Files 22 passed (22), Tests 464 passed (464).
- `npm run typecheck`: `tsc --noEmit`, no errors.
- Not run: `npm run build`, rls_coverage.sql, advisors (forbidden or need the applied migration).
- Earlier mid-work failures: an unescaped apostrophe in roles.ts briefly broke the file (fixed with Edit); the owner's hot-reloading dev server may have shown a transient error.

## Free-model cost in usage_log today
`normalizeUsage` in the gateway reads `usage.cost` from the response (number or string) and falls back to 0. Ollama and the Claude bridge always record `costUsd: 0`. An OpenRouter `:free` model reports cost 0 or none, so `usage_log.cost_usd` is 0 with real token counts. Budget caps (default $25 per story, $50 per user) compare recorded spend, so free calls never trip them. Free saturation surfaces as `ProviderRateLimitError` (mapped to 429), unavailable ids as `ModelUnavailableError` (409). Nothing in the new code assumes a paid call; a test confirms cost 0 is recorded.

## Open questions
1. The voice list is supplied in the request body (`voices`) because the sidecar `/voices` endpoint (task 2.3) is not mine. Should the route fetch it server-side later?
2. Existing stories get an empty cast, so their snapshot is empty. D2 says preselect player characters for new stories only; should the migration or a later task backfill?
3. Generated Supabase types are not regenerated after the migration is applied; `cast-repo.ts` can then drop its untyped cast.
4. A `voice_caster` picker in the settings UI belongs to the UI track.
5. Task 1.1 also asks to run `rls_coverage.sql` and advisors after applying; left for the Manager.
