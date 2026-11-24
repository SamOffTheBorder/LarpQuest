REVIEW GATE: the owner approves this proposal, and decisions D1, D2, D3, D7 and D9 in `handoffs/2026-11-23-done-ui-redesign-voice-lab-revamp-plan.md`, before any implementation handoff is written.

## 1. Cast

- [x] 1.1 Migration: `voice_cast` table with RLS through `story_members` in the same migration. Run `rls_coverage.sql` and the advisors. (file written 2026-11-23, NOT applied; rls_coverage and advisors still to run after review)
- [x] 1.2 Server actions to add and remove cast members, writing `entity_history` (with a compensating row on removal); tests.
- [x] 1.3 Snapshot route filters to the cast; tests (empty cast, 3 of 36, archived member excluded).
- [ ] 1.4 Cast view in StoryForge (checklist and "Add player characters" preselect); keep the roster-empty refresh mechanism.

## 2. Casting route (rules 6, 7, 8)

- [x] 2.1 `roles.ts`: add `voice_caster` (bookkeeper tier, all text routes); tests for resolution order.
- [x] 2.2 `POST /api/stories/[storyId]/voice-lab/cast-voices`: auth, budget check, gateway call, Zod schema with one retry, usage_log; tests with a fake gateway (no paid calls in tests).
- [ ] 2.3 Sidecar: an endpoint to list voices and to accept an assignment mapping; the Auto voice button in embedded mode calls StoryForge instead of Ollama.
- [ ] 2.4 Manager or owner: one real casting call on a free or local route, output recorded. A paid OpenRouter run only with owner approval.

## 3. Settings and render mode

- [ ] 3.1 Casting picker in ModelSettings and on the Voice Lab page, one server action; tests.
- [ ] 3.2 Per-story render mode storage and UI; render button and auto-render read it; migrate away from localStorage (read the old value once as the initial suggestion); tests.

## 4. Flow and status

- [ ] 4.1 Sidecar UI: four tabs, character picker inside Voice, next-step button per tab, ChapterPlayer kept mounted.
- [ ] 4.2 StoryForge Voice Lab page: status strip with four steps and one action each; replace the LLM badge with the route name; remove the emoji and fix the mojibake.
- [ ] 4.3 Docs: update the Voice Lab section of `docs/docs/architecture/local-deployment.md`; `npm run build` in `docs` stays clean.

## 5. Verification

- [ ] 5.1 From `apps/web`: `npm test`, `npm run typecheck`, `npm run build`.
- [ ] 5.2 Voice Lab web typecheck or build if defined; sidecar pytest for the touched endpoints.
- [ ] 5.3 Owner walk: new story, pick cast, give voices, render, play.
