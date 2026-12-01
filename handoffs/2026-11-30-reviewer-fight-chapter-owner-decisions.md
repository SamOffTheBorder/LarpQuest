# Handoff: review fight-chapter owner-decisions build

**From:** Manager (Claude Opus)  **To:** Reviewer (Codex, Sol)  **Date:** 2026-11-30

## Goal
Independent review of tasks 8.1 to 8.6 (author: Codex Terra) and one Manager edit to UI help text (author: Claude Opus). You wrote none of it.

## Read first
- Builder handoff (the exact wording that was required): `handoffs/2026-11-30-builder-fight-chapter-owner-decisions.md`
- Builder done note: `handoffs/2026-11-30-done-fight-chapter-owner-decisions.md`
- `openspec/changes/fight-chapter-structure/design.md` D2, D3, D8, D11, D12; `specs/fight-chapters/spec.md`; `specs/chapter-format/spec.md`
- The changes, as uncommitted working-tree edits (compare against `HEAD`, commit `8c216bc`):
  - `apps/web/src/lib/engine/turn-modes.ts`
  - `apps/web/src/lib/engine/turn-modes.test.ts`
  - `apps/web/src/lib/engine/combat-pause-and-regen.test.ts`
  - `docs/docs/architecture/turn-modes.md`
  - `apps/web/src/app/stories/[storyId]/play-rules.tsx` line 40 (Manager edit: `opening_call` help text now says 1 to 5 stops)

## Work in
- **The working tree on branch `work/storyforge-2026-11-23`.** Read-only review: do not edit any file except your done note. No git commands; to see the diff, read the files and compare with the handoff's required wording (or run `git diff` if your sandbox allows reading; never write to `.git`).

## Questions to answer
1. Does every wording change match the handoff's text exactly? Is the tracked regen text byte-identical to `HEAD`?
2. Do both regen levels use `ownTableValue`, so `constructor`, `__proto__` and unknown values give no line in both variants? Does `registeredResourceRegenValues()` still return exactly `none, slow, standard, fast`, and do its callers (validators) behave as before?
3. Is the tracked/untracked choice made by the same `resourceLabel?.trim()` presence test as the exertion line, with no genre, universe or media conditional anywhere?
4. Do the untracked lines contain no `%`, `maximum` or `pool`?
5. Does `opening_call` now have no first-chapter minimum line, while `before_first_blow` keeps its text and minimum line?
6. Are the tests meaningful (exact-string where the handoff asked), and were the changed old assertions changed for the right reason rather than weakened?
7. Docs page: accurate, MDX-safe (braces in code spans), no `/docs/` link prefix?
8. Anything else that is a bug or a spec mismatch.

## Checks you may run
From `apps/web`: `npm test -- --configLoader native --pool threads --maxWorkers 4` and `npm run typecheck`. Do not run builds.

## Return
Done note at handoffs/2026-11-30-done-review-fight-chapter-owner-decisions.md: verdict APPROVE or CHANGES NEEDED, ranked findings with file and line, each marked fix-now or owner-decision, and the checks you ran with real output.

## When blocked
Write the blocker in the done note and stop.
