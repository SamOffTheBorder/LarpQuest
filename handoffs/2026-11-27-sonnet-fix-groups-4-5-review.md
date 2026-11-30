# Handoff: Sonnet Builder, fix review findings for groups 4 and 5.1-5.2

Goal: fix the findings in `handoffs/2026-11-27-review-groups-4-5.md` (read it first, plus `handoffs/2026-11-27-done-speaker-npc-and-tags-groups-4-5.md`, the openspec change `openspec/changes/voice-lab-speaker-reliability/`, and root `CLAUDE.md` constraints 1-8).

Fix now (reviewer findings 1-5, and the cheap part of 6):
1. Retry of the speaker step must not re-run diff extraction. After claiming a job, if the chapter's `extraction_status` is already `complete`, skip `extractAndApply` and run only the speaker step. A failed speaker retry must never flip a complete chapter or job to failed from the diff path.
2. Stale tags after a prose edit: store a hash of the prose with the tags (inside the jsonb, no new column; keep null-safe and backward compatible with tags stored without a hash) and treat a mismatch as no tags; also clear/regenerate tags when processing a chapter whose hash differs. Do not change `edit_chapter_prose` SQL unless unavoidable (no db commands; migration files only, not applied).
3. GM-note leak: use `maskGmNotes` (`private-content-check/prepare.ts`) in `numberProseLines`, keep line positions, and drop tags on lines that were not sent in the prompt.
4. Move the speaker step call outside the worker's try block so a throw cannot mark a complete chapter failed; add a worker-level test that exercises it (not just a mocked no-op).
5. Check the re-queue write's error; on the last attempt record `last_error`. Fix the attempt-limit test so it reflects production states.
6. Cheap: list existing entity aliases in the prompt and match a unique first name to an existing entity. Do not add fuzzy matching.
Also: schema-validation failures (type not allowed, null owner) are permanent: do not retry them.

Scope: `apps/web/src/` and existing migration/test files for this change. Not in scope: `experiments/voice-lab/` (another builder), applying migrations, builds, git, network, real model calls, `.env*`, `HunterXHunterLarp/`, `NarutoLarp/`, vaults, `storyforge-import.json`.

Checks (PowerShell, from `apps/web`): `npx vitest run src/lib/engine src/lib/markdown src/inngest` and `npm run typecheck`. No `npm run build`.

Return: done note `handoffs/2026-11-27-done-fix-groups-4-5.md` with, per finding, the root cause and the fix, real check output, anything skipped. If blocked, stop and say why there.
