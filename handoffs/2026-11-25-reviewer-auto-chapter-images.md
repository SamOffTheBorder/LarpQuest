# Reviewer handoff: automatic chapter images (2026-11-25)

To: Reviewer (Claude Opus). The Builder was Claude Sonnet.
Done note at handoffs/2026-11-25-done-auto-chapter-images-review.md

## Read first

- Brief: `handoffs/2026-11-25-builder-auto-chapter-images.md`; Builder's done note: `handoffs/2026-11-25-done-auto-chapter-images.md`
- Changed: `apps/web/src/lib/engine/chapter-illustration.ts` (+test), `turns.ts` (`scheduleAutoIllustration`), `apps/web/src/app/stories/[storyId]/chapter-images.tsx`, `chapter-card.tsx`, `auto-images.ts` (+test), both story pages

## Questions

1. Rule 2: can anything here delay, block or undo publication (awaits on the publish path, thrown errors, `after()` misuse outside a request)?
2. Is `after()` from `next/server` used correctly for Next 16 in a server action/route (check `node_modules/next/dist/docs/`)? Is the detached fallback safe (unhandled rejections)?
3. Double-call guard: correct across sequential, concurrent and the manual button at the same time? The in-process set only covers one process; is the DB check enough?
4. Privacy: prompts still come only from public, GM-stripped prose; hidden chapters skipped.
5. Flag off means zero model calls and zero rows. Usage rows written (rule 8).
6. UI: the "being generated" notice only for owner/GM, `Date.now()` during render acceptable?
7. Do the new tests fail without their code? Is the untested `scheduleAutoIllustration` a risk worth a test?

## Rules

Read-only review: write only your done note. No git, build, database or supabase commands, no real model calls, no `.env*` reads, never open campaign folders. Other Builders are editing reference-image files, the agy bridge, `voice-lab/workspace.tsx` and `settings/usage/page.tsx`; if a test fails there, say so and judge this change on its own diff. Run `npm run typecheck` and `npm test` from `apps/web`; paste real tails.

## Return

Verdict (APPROVE or REQUEST CHANGES), ranked findings with file and line, each fix-now or owner-decision.
