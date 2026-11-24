# Done note: import owner decisions

**By:** Codex A Builder (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-import-owner-decisions.md`

## Result
Phase 1 done: severity and structural aggregate work is implemented and checked. The earlier blocked investigation below is retained as history, superseded by the Manager's two-phase instruction; visibility continues in the separate Phase 2 handoff.

## What was done
- Confirmed the working branch is `docs/interview-showcase`; preserved the existing dirty working tree and parallel work.
- Read the shared/project rules, handoff, prior import fix/review notes, and inspected universe persistence, marketplace cloning, importer rule/canon assembly, and the Rules page.
- Located the explicit stop condition in the handoff at line 29: “If closing that path needs a migration or a design decision, stop and report it as a question; do not add a migration in this round.” Its blocked instructions at line 60 also require stopping.
- Recorded the blocker here, updated this job's status in `handoffs/STATUS.md`, and appended the done-note log. No application, spec, campaign, or migration files were changed by this run.

### Root cause and evidence

Rule visibility would live inside JSON on `universe_versions`, alongside compressed canon. Existing row-level read authorization permits an entire version row to every story member and to readers of a public universe. It does not redact JSON fields by viewer role. Adding server-side page filters cannot protect direct authenticated database reads. Moving private text to another JSON key in the same readable row cannot close that path either.

The clone RPC copies both compressed canon variants and all validation rules into a new user's universe and returns the complete new version row. Its authenticated database entry point also bypasses any filtering added only to the application wrapper. Once copied, the new owner can inspect those fields. A policy on whether a new owner should inherit the original GM secrets has not been specified.

| Reader/path inspected | Evidence | Current treatment / required decision |
|---|---|---|
| Direct universe-version reads by story members or public-universe readers | `supabase/migrations/20260824000002_fix_create_story_overload_and_marketplace_rls.sql:80` (public predicate at 86, membership predicate at 88) | Full row is readable; role-aware private storage or a protected database projection is needed. This policy supersedes the original marketplace read policy. |
| Authenticated database `clone_universe` RPC | `supabase/migrations/20260823000002_universe_marketplace.sql:107` (canon), 109 (rules), 116 (return), 121 (grant) | Copies and returns all canon/rules. Requires approved clone semantics and database enforcement. |
| Marketplace application clone wrapper | `apps/web/src/lib/engine/marketplace.ts:66` | Calls the same RPC at line 69; returns only IDs to its application caller, but that does not restrict the direct RPC's return or copied storage. |
| Rules page | `apps/web/src/app/stories/[storyId]/rules/page.tsx:58` | Currently renders the compressed canon and parses all rules at line 59. A later implementation must filter on the server, in addition to closing database paths. |
| Canon compression/model context | `apps/web/src/lib/engine/universes.ts:129` | Compresses the full canon into shared summary/rules-only fields; preserving full model context while providing safe member canon needs an approved private/public representation. |

This is a blocker inventory, not the requested complete reader audit. Consistency, exports, shares, search, API, other universe/detail readers and indirect model-output paths have not been exhaustively traced. No confidentiality closure is claimed.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Working branch | pass, exit 0 | `git branch --show-current` -> `docs/interview-showcase`. |
| Database-path source inspection | blocker found, exit 0 | `rg` confirmed current version SELECT policy at lines 80/86/88, clone copies at 107-109, full return at 116, authenticated grant at 121. No database calls were made. |
| `openspec validate campaign-import-polish` | skipped | Explicit stop condition reached before spec changes. |
| `npm test -- --configLoader native --pool threads` | skipped | Explicit stop condition reached before implementation; no test result claimed. |
| `npm run typecheck` | skipped | Explicit stop condition reached before implementation. |
| New privacy/import/aggregate tests | skipped | No implementation or test files written. |
| Saved owner-decisions dry run | skipped | Importer unchanged; no `2026-11-22-import-owner-decisions-dryrun.log` generated. |
| `npm run build` | skipped as instructed | Handoff forbids this command. |

## Failed or skipped
- All implementation, spec/task additions, docs edits and acceptance commands are skipped because the handoff explicitly requires a stop at this database/design boundary. New tasks are not checked off.
- An exploratory `rg` used wildcard path arguments unsupported by the Windows invocation and printed `The filename, directory name, or volume label syntax is incorrect. (os error 123)`; the directory search still returned relevant migration matches. A later brace-expanded path caused PowerShell `Missing argument in parameter list` (exit 1); rerunning with explicit paths succeeded (exit 0). These were inspection command failures, not application check failures.
- No graphify graph exists (`Test-Path graphify-out/graph.json` -> `False`); no graph was generated for this bounded inspection.
- No build, database writes/queries, real import, paid calls, deletion, commit, or deployment was performed.

## Questions for the owner
- May the Manager scope a follow-up migration to enforce private rule/canon access at the database boundary, including member/public reads and clone RPC output? Recommendation: keep private source/rule content behind role-aware access and expose only member-safe content through public reads and copies; preserve full model context through trusted server access.
- When another user clones a public universe, should the clone omit the original GM-only content, or may that user inherit it as the new GM? The current clone copies and returns everything. Please settle this before implementing clone behavior; page filtering alone cannot enforce either choice.

The three approved import decisions are not reopened. Severity and aggregate work remain authorized but unimplemented because the packet's stop instruction applies when this blocker is found.

## Review
**Reviewer:** Pending a different agent; Builder has not reviewed or approved its own code.
- No implementation submitted for review.

## Next
Manager should resolve the clone/privacy boundary and issue a scoped handoff permitting the required database changes (or an approved alternative storage design), then resume this packet and run all acceptance checks. Do not promote this run as completed privacy work.

## Phase 1: owner decisions implemented

Manager authorized resumption with section B minus visibility; Phase 2 replaces section A. The earlier questions are answered and no longer pending.

### Changes and root causes
- `universe-builder.ts`: ordinary sections now warn, numbered exceptions still block. Previously every source used a fixed blocking severity.
- `dry-run-report.ts`: stores severity and prints block/warn/log counts. Shared entity parsing supplies skipped aggregate reasons to both import and report.
- `entity-block-parser.ts`: drops three-part slash names and and-others/etc. suffixes, counted labels defining comma rosters, and headings with same-type rosters. Explicit named/role headings remain; faction headings with character rosters remain, including in character-oriented sources. Previously discovery treated collection labels as identities.
- Updated importer/builder tests, added aggregate fixtures and real-source assertions, updated campaign-import/rule-engine delta specs, design, group 5 tasks, and validation-gatekeeping architecture docs.

### Acceptance checks
| Check | Result | Real output / evidence |
|---|---|---|
| `npx openspec validate campaign-import-polish` | pass, exit 0 | `Change 'campaign-import-polish' is valid` before implementation and after completion. |
| Native loader/thread pool tests, apps/web | pass, exit 0 | `Test Files 113 passed (113)`; `Tests 1109 passed (1109)`. `handoffs/logs/2026-11-22-import-owner-decisions-tests.log`. |
| `npm run typecheck`, apps/web | pass, exit 0 | `tsc --noEmit`, no diagnostics; `handoffs/logs/2026-11-22-import-owner-decisions-typecheck.log`. |
| Read-only dry run | completed, exit 1 for source issues | 118 non-character entities, 42 rules: block 12, warn 30, log 0. 15 existing chapter issues and three missing-Jutsu sheet warnings. `handoffs/logs/2026-11-22-import-owner-decisions-dryrun.log`. |
| Required build omission | skipped as instructed | No build or database/model calls. |

Dry-run command from apps/web: `node --require ../../handoffs/logs/import-polish-sandbox-user-info.cjs --require ./scripts/server-only-shim.cjs --require ../../handoffs/logs/import-polish-typescript-loader.cjs scripts/dry-run-import.ts`.

Eight aggregate skip records: Konoha's Major Clans; Five Great Shinobi Villages; Minor Villages and Countries; Land of Snow / Land of Iron / Land of Birds / Land of Tea / Land of Bears and others; Konoha Leadership; Jonin Sensei & Instructors (source uses an accented o); Allied-Village Figures; Original NPCs (this campaign). Each reason appears in the saved skipped section. Some were previously skipped references rather than persisted entities; actual entity count falls from 120 to 118.

### Failures corrected / skipped
An initial npm invocation from the repository root failed ENOENT because package.json is under apps/web. A subsequent edit command ran from the wrong directory and failed FileNotFoundError; rerun from root succeeded. Initial tests exposed an overly broad roster check removing a named location with landmark rows, and ASCII pipe conversion corrupted new em-dash fixture separators; narrowed roster handling and ASCII fixture separators corrected both. Final tests pass. The dry-run source issues remain unchanged; no campaign files edited. No Phase 1 privacy work is claimed. No build or migration application. Independent review remains pending.

### Owner questions and next
None for Phase 1. Manager should obtain independent review; Builder continues Phase 2 in `gm-only-rule-visibility` and records it in its own done note.
