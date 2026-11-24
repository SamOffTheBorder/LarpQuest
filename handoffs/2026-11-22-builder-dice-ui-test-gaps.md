# Handoff: close the named test gaps of the dice turn panel and dice settings page (tests only)

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** follow-up to `dice-roll-system` tasks 3.1, 3.2 and 3.4 (accepted); no task tick

## Goal
Two independent reviews approved the dice turn panel and the dice settings page and each named regressions that no test would catch. Add those tests. No production code changes: if a test cannot be written without one, say so and stop on that item.

## Read first
- `handoffs/2026-11-22-done-dice-phase-b3b-settings-page-review.md`, the table "Which tests catch the requested regressions"
- `handoffs/2026-11-22-done-dice-phase-b3a-turn-panel-review.md`, answer 3, answer 9 and the "Re-review 1" section
- Under `apps/web/src/app/stories/[storyId]`: `dice-settings.tsx`, `dice-settings-data.ts`, `dice-settings.test.ts`, `dice-settings-page.test.ts`, `settings/page.tsx`; `dice-actions.ts`, `dice-actions.test.ts`; `dice-panel-data.ts`, `dice-panel-data.test.ts`

## What to add
1. **Settings page passes the engine's audience list.** A page-level test where the mocked form renders the audience list it receives, asserting it equals the list exported by the engine module (as mocked) in order. Must fail if the page hard-codes or filters the list.
2. **Pinned story shows no editable configuration.** Extend the pinned-model test: no model control and no configuration textarea or input is rendered for the resolution settings, while the audience control is still present.
3. **Rate limit comes first and a refusal is a pre-service refusal.** In `dice-actions.test.ts`, for each of the three roll actions and the reconcile action: the rate limiter is called before the membership read and before any dice service (assert call order); when the limiter refuses, the action returns the pre-service refusal status, and neither the membership read nor a dice service is called.
4. **Turn panel loader permission matrix.** One table-driven test in `dice-panel-data.test.ts` over every member role (owner, GM, player, spectator, no role) and every turn status the loader can receive (open, locked, generating, validating, failed, published): expected `canFree`, `canCheck`, `canOverride`, and that entity, submission, check, difficulty and outcome lists are empty whenever the matching permission is false. Take the role and status names from the types or tuples the code exports where they exist; where they are plain strings in the loader, the test may spell them. Include a case with an empty check catalog (no configured check offered to a GM).

A real browser environment is not installed (vitest runs in `node`; tests render with `react-dom/server`). Do not add jsdom, a testing library or any dependency: the mounted-form behaviours the reviews mention (effects, refresh, remount) stay untested and you say so.

## Scope
- **Do:** the four test files named above; the done note.
- **Do not touch:** any non-test file; `package.json`; `.env.local`, `.env.development.local`.
- Checks: from `apps/web`, `npm test -- --configLoader native --pool threads` (plain `npm test` fails in the sandbox with `spawn EPERM`) and `npm run typecheck`. No database commands, no registry access, no build, no dev server, no git branch or commit steps. Other builders are editing `dice.ts`, `chapters.ts`, the story page, `validator*.ts`, `roles.ts`, `settings-actions.ts` and `model-settings.tsx`: a failure located only there is theirs; rerun once, then report it.

## Acceptance checks
- [ ] For each of the four items, show once that the matching deliberate break in production code fails the new test (make the break, run the one test file, paste the failing summary, restore the file byte for byte and confirm with a hash or diff). The breaks: hard-code the audience list in the page; render a configuration textarea when pinned; move the rate-limit call after the membership read in one action; let a player run a configured check in the loader.
- [ ] Full suite green and typecheck clean (paste totals).

## Return format
Write `handoffs/2026-11-22-done-dice-ui-test-gaps.md` from `~/.agents/templates/done-note.md`: the tests added with file and line, the four break results, what stays untested and why.

## If blocked
Stop on that item and write the question in the done note; finish the others.

## Gate
None.
