# Handoff: Sonnet Builder, fix re-review findings R1, R2, R4 (groups 4-5)

Goal: fix the findings in `handoffs/2026-11-27-rereview-groups-4-5.md` (read it first, plus `handoffs/2026-11-27-done-fix-groups-4-5.md` and root `CLAUDE.md` constraints 1-8).

Fix now:
1. R1 (`speaker-extraction.ts` ~318-321): add `.eq('status','complete')` (or the correct guard from the review) to the re-queue update so a stale worker cannot overwrite a newer worker's `claimed`. Add a test that fails without it. Also apply the same guard idea to R5's tags write only if trivial; otherwise leave it and say so.
2. R2: update the migration comments (`supabase/migrations/20261127000001_chapter_speaker_tags.sql`, comments only, file is not applied) and `openspec/changes/voice-lab-speaker-reliability/design.md` to describe the stored shape `{prose_sha256, tags}` and the hash rule (SHA-256 of raw prose UTF-8; Voice Lab splits with `re.split(r'\r?\n')`; readers accept both the hashed and old bare-array shape).
3. R4 (`private-content-check/prepare.ts` ~45): make `maskGmNotes` match a GM note only at a paragraph start (or equivalent) so an identical earlier sentence is not masked instead of the note. Add a test for that case; existing tests must still pass.
4. R6 (cheap): mark `GmNoteMaskError` permanent (not retried). Add a CRLF prose test for the numbering/mask path if simple.

Not in scope: R3 (owner decision), `experiments/voice-lab/`, applying migrations, builds, git, db commands, network, real model calls, `.env*`, `HunterXHunterLarp/`, `NarutoLarp/`, vaults, `storyforge-import.json`.

Checks (PowerShell, from `apps/web`): `npx vitest run src/lib/engine src/inngest src/lib/markdown src/lib/private-content-check` and `npm run typecheck`. No `npm run build`.

Return: done note `handoffs/2026-11-27-done-fix-r1-r2-r4.md` with, per finding, root cause, fix, real check output, anything skipped. If blocked, stop and say why there.
