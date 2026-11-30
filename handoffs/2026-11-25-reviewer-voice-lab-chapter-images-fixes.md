# Reviewer handoff: Voice Lab chapter images fixes (2026-11-25)

To: Reviewer (Claude Opus). The Builder was Claude Sonnet.
Done note at handoffs/2026-11-25-done-voice-lab-chapter-images-fixes-review.md

## Read first

- The brief: `handoffs/2026-11-25-builder-voice-lab-chapter-images-fixes.md`
- The Builder's done note: `handoffs/2026-11-25-done-voice-lab-chapter-images-fixes.md`
- The first review, whose findings these fixes answer: `handoffs/2026-11-25-done-voice-lab-chapter-images-review.md`

## Questions to answer

1. Does each of the brief's 8 items fix its finding? Check the code, not the note.
2. Batch gap of 180 s: does it keep legacy chapters whole, and how bad is the merge when a Regenerate starts within 180 s of the last batch? Owner decision or fix-now?
3. Is skipping the placeholder row by its constant prompt robust, and does it hide anything owner/GM should see?
4. Stale queued rows (15 min, read-time only): does polling really stop, and can a slow but live render be wrongly shown as failed?
5. Focus trap: does sending focus to the Close button on every Tab trap focus correctly, or does it break moving between the viewer's controls? Same question for the key blocking (every key without a modifier is stopped): does Escape still close, and are the arrow keys still handled?
6. Polling: 4 s while queued, 30 s idle, refresh on focus or visibility. Check for leaked timers or listeners on unmount, and for duplicate fetches.
7. Visibility and privacy are unchanged: the route is owner/GM only, and non-managers never get queued or failed rows.
8. Tests: does each one fail without its fix? List what has no test (the React parts) for the owner's manual walk.

## Rules

- Read-only review: write only your done note.
- No build, database or supabase commands, no real model calls, no `.env*` reads. Never open campaign folders.
- A Sonnet Builder is editing `character-refs.ts`, `character-refs-loader.ts` and their tests at the same time. If a test fails there, say so and judge this change on its own diff.
- Run `npm run typecheck` and `npm test` from `apps/web`, and `npx tsc --noEmit -p tsconfig.app.json` from `experiments/voice-lab/web`. Paste the real tails.

## Return

Verdict (APPROVE or REQUEST CHANGES), ranked findings with file and line, each marked fix-now or owner-decision, and a short manual walk checklist for the owner.
