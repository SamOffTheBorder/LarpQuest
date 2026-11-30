# Reviewer handoff: agy bridge reference images (2026-11-25)

To: Reviewer (Claude Opus). The Builder was Claude Sonnet.
Done note at handoffs/2026-11-25-done-agy-reference-images-review.md

## Read first

- Brief: `handoffs/2026-11-25-builder-agy-reference-images.md`; Builder's done note: `handoffs/2026-11-25-done-agy-reference-images.md`
- Changed: `apps/web/scripts/agy-image-bridge.mjs`, `agy-image-bridge.d.mts`, `apps/web/src/lib/ai/agy-image-bridge.test.ts`

## Questions

1. Security, most important: when references are present the Builder lifts the deny rule on `read_file(*)` for agy. Can agy then read files outside the job temp folder (the repo, `.env*` files, the user profile, the campaign folders)? Is the permission scoped to the job folder, and if the agy CLI cannot scope it, what is the safest option (for example a narrower allow pattern, a separate working folder with nothing else reachable, or dropping the feature)? Check the agy CLI help and policy format read-only; never run a generation. Mark the final call owner-decision if it is a judgment call.
2. Files: safe fixed names, written only inside the job folder, always removed (success, failure, timeout), and never returned as the result image.
3. No images means the request and policy are exactly as before.
4. The gateway sends no character labels per image. Is there a small, safe way to pass them (note it; do not build it)?
5. Do the new tests fail without their code?

## Rules

Read-only review: write only your done note. No git, build, database or supabase commands, no real model calls or generations, no `.env*` reads, never open campaign folders, don't restart the bridge. Other Builders are editing reference-image files and chapter illustration; if a test fails there, say so. Run `npm run typecheck` and `npm test` from `apps/web`; paste real tails.

## Return

Verdict (APPROVE or REQUEST CHANGES), ranked findings with file and line, each fix-now or owner-decision.
