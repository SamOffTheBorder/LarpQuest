# Reviewer handoff: reference-image fixes, round 4 (2026-11-25)

To: Reviewer (Claude Opus). The Builder was Claude Sonnet.
Done note at handoffs/2026-11-25-done-reference-images-fixes-4-review.md

## Read first

Round 3 review `handoffs/2026-11-25-done-reference-images-fixes-3-review.md`; brief `handoffs/2026-11-25-builder-reference-images-fixes-4.md`; done note `handoffs/2026-11-25-done-reference-images-fixes-4.md`. Probes in `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\` (`probe2.mjs`, `probe3.mjs`, `fixidea.mjs`). Changed: `apps/web/scripts/import-reference-images.mjs`, `apps/web/src/lib/engine/import-reference-images.test.ts`.

## Questions

1. Run probe2 and probe3 against the new script: all safe?
2. Try once more to leak an image on/after the first "secret" line, focusing on the new letters-only test (ways to hide the word from it, or ways it could crash or hang).
3. Over-skip: does it now skip notes that are clearly fine at an unreasonable rate? (A few false skips are acceptable.)
4. Tests real?

## Rules

Read-only: write only your done note (scratchpad probes with made-up strings allowed). No git, build, database or supabase commands, never run the import against a real folder or database, no `.env*` reads, never open campaign folders. Run `npm run typecheck` and `npx vitest run import-reference-images` from `apps/web` (use PowerShell; Bash vitest has an env issue); paste real tails.

## Return

Verdict (APPROVE or REQUEST CHANGES), ranked findings with file and line, each fix-now or owner-decision.
