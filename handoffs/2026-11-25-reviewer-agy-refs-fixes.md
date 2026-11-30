# Reviewer handoff: agy reference-image fixes F1-F3 (2026-11-25)

To: Reviewer (Claude Opus). The Builder was Claude Sonnet (two jobs).
Done note at handoffs/2026-11-25-done-agy-refs-fixes-review.md

## Read first

- The original review: `handoffs/2026-11-25-done-agy-reference-images-review.md`
- Briefs and done notes: `2026-11-25-builder-agy-refs-fixes.md` / `2026-11-25-done-agy-refs-fixes.md` (F2, F3) and `2026-11-25-builder-agy-refs-read-scope.md` / `2026-11-25-done-agy-refs-read-scope.md` (F1, owner chose option 1)
- Changed: `apps/web/scripts/agy-image-bridge.mjs`, `agy-image-bridge.d.mts`, `apps/web/src/lib/ai/agy-image-bridge.test.ts`

## Questions

1. F1: with references, is the policy exactly a job-folder allow plus the named denies, with `read_file(*)` gone only then? Do the path strings match agy's rule format (check agy help/docs read-only)? Any sensitive place that should be denied and isn't (the repo, `.env*`, the vault, campaign folders under the repo, credentials folders)? Does the containing-deny guard behave right, and is fail-closed kept when no job folder exists? Is the warning free of user paths?
2. Are the owner canary steps in the F1 done note sound and safe (a harmless file, clear pass/fail)?
3. F2: reference copies skipped by hash in both the job folder and the brain folder; only-reference case gives the no-image error; fixture change in the "safe names" test justified?
4. F3: the no-images test now asserts literals.
5. Do the new tests fail without their code?

## Rules

Read-only review: write only your done note. No git, build, database or supabase commands, no agy generations, no `.env*` reads, never open campaign folders, don't restart the bridge. Another Builder is editing image prompts, chapter illustration, chapter images and settings; failures there (the F1 Builder saw 8 in `chapter-illustration.test.ts`, `chapter-images-data.test.ts`, `illustration-actions.test.ts`) are not this change; say so. Run `npm run typecheck` and `npm test` from `apps/web`; paste real tails.

## Return

Verdict (APPROVE or REQUEST CHANGES), ranked findings with file and line, each fix-now or owner-decision.
