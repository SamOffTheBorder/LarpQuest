# Handoff: creator mode part 3, re-review 1

**From:** Manager  **To:** Reviewer (the author of review 1)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `creator-mode-and-viewer-polls` tasks 3.1, 3.3, 3.4, re-review 1

## Goal
Decide whether round 2 closes F1 to F13 of your review, and whether it introduced anything new. Same standard as review 1.

## Read first
- `handoffs/2026-11-22-builder-creator-polls-part3-round2.md`: fourteen binding Manager decisions. They settle the items you marked owner-decision (F4 fix now, hide and freeze without cancelling; F7 lock only when something must change; F9 revoked resolves as unknown; F10 cookie bound to browser and expiry, per-creator cookie name) and decide the plugin naming.
- The "Round 2" section of `handoffs/2026-11-22-done-creator-polls-part3-services.md`
- `supabase/migrations/20261123000019_creator_poll_service_fixes.sql`, the rewritten `supabase/tests/creator_poll_services.sql`
- `apps/web/src/lib/creator/polls.ts`, `audience.ts`, `registry.ts`, their tests; `apps/web/src/lib/env.ts`, `env.test.ts`; the changed entries in `database.types.ts`; the new row in `docs/docs/architecture/cloudflare-deployment.md`

## State
**Migration `20261123000019` is NOT applied** (an unreviewed later migration, `20261123000020`, sits beside it and the two would be applied together). The database still has the round 1 functions. Every SQL run must load the migration inside the rolled-back transaction: `(echo "begin;"; cat supabase/migrations/20261123000019_creator_poll_service_fixes.sql; cat <tests or probes>; echo "rollback;") | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres -q`. Do not load `20261123000020` and do not touch dice files: another reviewer is on them.

## Manager evidence
In one rolled-back transaction: migration 019, then `creator_poll_services.sql` (`all checks passed`), `creator_viewer_polls.sql`, `creator_settings.sql`, `rls_coverage.sql` and eleven older SQL tests: exit 0; the three creator tables empty afterwards; the database still shows the old signatures. Builder reports 129 files / 1614 tests, typecheck clean, spec valid.

**Not done by the builder:** the acceptance item "each fix has a test that fails without it" was not demonstrated for F1, F2, F3, F5 and F8. Please do those mutation checks yourself (scratch copies only) and name any fix whose removal no test notices.

## Questions
1. Each of F1 to F13: closed, partly closed or open, with the evidence. For F1, feed the real SQL output of every function to the TypeScript schemas again.
2. F2: is there any remaining function, SQL or TypeScript, that acts on a poll by poll id alone, including confirmation and the snapshot with an explicit poll id from another story or creator?
3. F3: can a vote on a sign-in poll be recorded with a browser digest, or a vote on an anonymous poll be double-counted by one person voting once signed out and once signed in? State what is intended versus a defect.
4. F4 and F7 together: the snapshot now reads without a lock first. Is there a window where a snapshot shows an open poll past its deadline, a tally that later changes, or a cancelled poll's text? Does "hidden and frozen" hold for vote, snapshot and confirm?
5. F10: the new cookie format, its expiry check, the per-creator name (collision chance of 8 hex characters and what a collision would cause), and whether anything correct in round 1 regressed (no fallback secret, constant-time comparison, MAC input ambiguity with the added fields).
6. Dropped and recreated functions: no old overload left, grants and `search_path` on each, and nothing in migrations `…014` to `…018` or their tests still calling an old signature.
7. Anything new that round 2 introduced.

## Scope
Same as review 1: read; app tests and typecheck from `apps/web`; SQL only in transactions that roll back; scratch copies for mutations; write only under `handoffs/` and the scratch directory. No source edits, no `supabase db reset`, `migration up`, `db push`, no build, no network, no commit, no reading of `.env.local` or `.env.development.local`. Other jobs are editing `universes.ts`, `roles.ts` and settings code right now: a failure in those files is not part of this review, report it and move on.

## Return format
Append a "Re-review 1" section to `handoffs/2026-11-22-done-creator-polls-part3-services-review.md`: status per finding, new findings ranked with `file:line` and fix-now or owner-decision, real output, ran versus read, and a one-line verdict: APPROVE or CHANGES NEEDED. Repeat it in your final message.

## Gate
None.
