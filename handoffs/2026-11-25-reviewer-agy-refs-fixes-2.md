# Reviewer handoff: agy reference fixes, round 2 (2026-11-25)

To: Reviewer (Claude Opus). The Builder was Claude Sonnet.
Done note at handoffs/2026-11-25-done-agy-refs-fixes-2-review.md

## Read first

- Previous review: `handoffs/2026-11-25-done-agy-refs-fixes-review.md`
- Brief: `handoffs/2026-11-25-builder-agy-refs-fixes-2.md`; Builder's done note: `handoffs/2026-11-25-done-agy-refs-fixes-2.md`
- Changed: `apps/web/scripts/agy-image-bridge.mjs`, `agy-image-bridge.d.mts`, `apps/web/src/lib/ai/agy-image-bridge.test.ts`

## Questions

1. Findings 2a, 2b, 3 and 5 from the previous review: fixed correctly? Real-path denies and the containing-job guard on both forms; no deny can contain the job folder; fail-closed kept with no job folder; logs free of user paths.
2. Denied-action logging: defensive, path-free, cannot throw or break a job?
3. The rewritten owner canary steps: safe (harmless files only, nothing sensitive read or sent), exact command correct for the bridge's request format, clear pass / fail / inconclusive judged from agy's run record? Is the command something the owner can paste into PowerShell as is?
4. 8.3 short names (`DOCUME~1`): worth handling now, or leave to the owner's 2c decision?
5. Do the new tests fail without their code?

## Rules

Read-only review: write only your done note. No git, build, database or supabase commands, no agy generations, no `.env*` reads, never open campaign folders, don't restart the bridge. Other Builders are editing the import script/entity page and dice files; failures there (for example `import-reference-images.test.ts`) are not this change; say so. Run `npm run typecheck` and `npm test` from `apps/web`; paste real tails.

## Return

Verdict (APPROVE or REQUEST CHANGES), ranked findings with file and line, each fix-now or owner-decision.
