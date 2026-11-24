# Done note: dice roll system, Phase B verification (task 3.6)

**By:** Manager (Claude)  **Date:** 2026-11-22, 8:29 PM  **Change:** `openspec/changes/dice-roll-system`, tasks 2.1 to 2.8 and 3.1 to 3.5

## Result
Partly done. Every automated check named in task 3.6 was run by the Manager on the current tree and passed. The inspection of a manual roll, the hidden marker and the reduced-motion flow in a real browser with a local fixture story was **not done by anyone**, so task 3.6 stays unticked.

## What Phase B is
Stories and universe versions carry a dice model and its settings; three audit tables (rolls, overrides, public events) written only through three security definer functions; server services for free rolls, configured GM checks and overrides; the turn panel controls and roll log; the dice settings page; rolls in story and account exports; a read-only roll log under each chapter. Existing stories stay on the `none` model.

## Review status of each part
Each part was built by one model and approved by a different one. Review notes are in `handoffs/` with the same date.

| Part | Tasks | Verdict | Review note |
|---|---|---|---|
| Schema, security, recording functions (migration `…020`), binding check without a submission (`…021`) | 2.1 to 2.5 | APPROVE after three rounds | `2026-11-22-done-dice-phase-b1-schema-review.md`, `2026-11-22-done-dice-binding-without-submission-review.md`, closed in `history/done-notes-log.md` |
| Universe versions carry dice settings (`…022`) | 2.6 (with follow-ups) | APPROVE | `…-done-dice-phase-b2b-universe-config-review.md`, `…-done-dice-followups-and-poll-test-review.md` |
| Services and settings writes | 2.7, 2.8 | APPROVE | `…-done-dice-phase-b2a-services-review.md` |
| Turn panel actions, controls, roll log | 3.1, 3.2 | APPROVE on re-review 1 | `…-done-dice-phase-b3a-turn-panel-review.md` |
| Settings page | 3.4 | APPROVE | `…-done-dice-phase-b3b-settings-page-review.md` |
| Exports | 3.5 | APPROVE on re-review 1 | `…-done-dice-phase-b3c-exports-review.md` |
| Chapter roll log | 3.3 | APPROVE | `…-done-dice-phase-b3d-chapter-roll-log-review.md` |
| Added tests for the two UI reviews' named gaps | follow-up | built; review interrupted by the Codex usage limit at 8:26 PM, to be redone | `…-done-dice-ui-test-gaps.md` |

## Checks run by the Manager for this record
All on the working tree as it stood between 8:26 and 8:29 PM (uncommitted, branch `docs/interview-showcase`). At that moment the tree also held work outside this phase: the compact validator (in review), a partly applied second round of the gateway usage fix, and the fix for two unrecorded model calls (both builders cut off by the usage limit, tree compiling and green).

| Check | Result | Output |
|---|---|---|
| `npm run typecheck` (from `apps/web`), 8:26 PM | pass, exit 0 | `tsc --noEmit`, no diagnostics |
| `npm test` (from `apps/web`), 8:27 PM | pass, exit 0 | `Test Files 162 passed (162)`, `Tests 2038 passed (2038)` |
| `npm run build` (from `apps/web`), 8:27 PM | pass, `build exit=0` | Next.js 16.4.6, `Compiled successfully in 2.5s`; routes include `/stories/[storyId]`, `/stories/[storyId]/settings`, `/settings/account/export` |
| All 18 files in `supabase/tests/`, each piped to `psql -v ON_ERROR_STOP=1` in the local container, 8:27 PM | pass, every file exit 0 | includes `dice_resolution.sql`, `dice_universe_config.sql`, `story_members_write_grants.sql`, `rls_coverage.sql`, `delete_chapter.sql` |
| Row counts before and after the SQL run (users, universes, universe versions, private versions, stories, members, dice rolls, usage rows) | identical | `7|13|28|11|4|4|0|41` before and after: no test left rows behind |
| Each SQL test wraps itself in `begin;` and `rollback;` | 17 of 18 | `rls_coverage.sql` has neither and contains no statement that writes (checked by search) |
| `npx supabase db advisors --local`, 8:28 PM | pass | `No issues found` |
| `npx supabase migration list --local` | at `20261123000023` | dice migrations `…020`, `…021`, `…022` and the membership hardening `…023` all applied |
| `npx --no-install openspec validate dice-roll-system` | pass (builder runs at 8:16 and 8:21 PM, not rerun by the Manager) | `Change 'dice-roll-system' is valid` |

## Not done, not proven
- **No browser check of any dice screen** (task 3.6's manual inspection): free roll, GM check visible and hidden, the hidden marker as a player, override with a public reason, reload recovery of an unanswered request, blocked storage, the settings form (model switch, defaults, invalid JSON keeping the text), the chapter log placement, reduced motion, screen-reader announcements. Listed for the owner in the vault note "Decisions Needed", section "Things only I can do".
- No two-session race was run against a real database (two GMs overriding the same roll; a roll committed while the turn locks). The SQL tests cover the locking rules inside one session.
- The hosted database has none of these migrations. Nothing is committed or deployed.
- Mounted-component behaviour (effects, refresh, remount) has no test: vitest runs in `node` and no DOM test library is installed (a new dependency needs the owner's approval).
- Test gaps named by the chapter log review and left open: no fixture with rows from another story for the grouped read, no fixture with two chapters that both have rolls, the page test's chapter log holds only a hidden roll, no test past 100 turn ids or a paged audit chain.

## Known limits accepted by the Manager (each recorded in the done-notes log)
- A GM check reads the character sheet at the moment of the roll, and a GM may run up to 20 unattached checks per turn: owner decision 14 in the vault.
- The dice audience setting is saved by read, merge and write (not atomic); a single database function is planned with the Phase C migration.
- Exports are ordered page-by-page reads, not a snapshot.
- Five byte-order marks in new test files and one docs page (harmless to the build; to be stripped in a mechanical pass once no review is open on those files): `chapter-dice-page.test.ts`, `creator-panel-data.test.ts`, `creator-render.test.ts`, `cf-safety.test.ts`, `validator-call.test.ts`, `docs/docs/architecture/cloudflare-deployment.md`.

## Next
- Owner or a browser-capable agent: the manual inspection above, after which 3.6 can be ticked.
- Phase C (tasks 4.1 to 4.9): a planning job was dispatched and cut off by the usage limit; it restarts before any Phase C build.
