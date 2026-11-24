# Done note: dice Phase B3c exports

**By:** Builder (Codex, GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-dice-phase-b3c-exports.md`

## Result
Done under the Manager's amended least-privileged story export decision; independent review remains pending.

## What was done
- `apps/web/src/lib/engine/dice.ts`: added server-only `listDiceRollsForStoryExport`, using the existing `projectRoll` boundary with spectator privileges and batched per-turn reads. Added `listDiceDataForAccountExport`: filters rolls by requester, checks current membership per story, projects current members using `projectStored`, returns only supplied notation or check key/objective plus story/time for former members, and returns overrides created by the account user. The former-member input-only exception follows the Manager amendment.
- `apps/web/src/lib/engine/export.ts`: appended roll text to each matching chapter in Markdown, PDF and EPUB, with a disclosure line; no section when no rolls. Reused the pure `rollView` and `rollText` helpers. Markdown now uses the already-read chapters, avoiding duplicate reads.
- `apps/web/src/lib/engine/account-export.ts`: added the account's dice data. Tests in the corresponding three `.test.ts` files exercise projection parity, own versus other rolls, hidden and left-story handling, override inclusion, rendered receipts and unchanged no-roll Markdown. Checked task 3.5 in `openspec/changes/dice-roll-system/tasks.md`.
- Story downloads remain available to any member: `export.ts` `listExportJobs` and `getExportDownloadUrl` check story membership, not requester identity. The export uses the least privileged projection for every requester as directed. Account download is owner-only: `apps/web/src/app/settings/account/export/route.ts:11-14` calls `requireUser()` and passes that authenticated user's ID.
- Existing account submissions include former stories: `account-export.ts` queries submissions by user ID separately from memberships. Former-story rolls therefore return only the inputs described above.
- Existing story export reads only story title and chapter turn number, ID and prose, filtering rolled-back, hidden and archived chapters (`export.ts`, `readExportableChapters`). It does not select GM-only flags, private canon or rules; hidden chapters are filtered even for GMs. This inspection cannot establish whether prose itself contains information entered privately by a user.
- With 50 chapters each containing at least one visible roll, a requested export performs 155 database operations: membership check, job insert, story and chapter reads, three batched dice reads per chapter, and job update. All-hidden turns omit the override query; empty turns need only the roll query. No per-roll query is used for story exports.
- Realtime unchanged, per the Manager's recorded local-database finding. No download/list authorization was changed.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Story visibility and requester parity | pass | Owner and player Markdown export bytes match; test checks visible receipt, override reason, hidden marker and whole-string absence of planted faces, total, target, grade and objective. The separate dice test compares story-export projections with spectator projections for plain, overridden, hidden and hidden-overridden rolls. |
| No-roll output | pass | Exact Markdown string asserted unchanged when no rolls exist. |
| Account data | pass | Dice service test covers own and another member's rolls, hidden marker, former-story input-only data and own GM override; account test verifies inclusion of service output. |
| Hidden branch mutation | pass | Temporarily replaced the hidden projection condition with `if (false)`; story export test failed, exposing faces 987, total 986, target 985 and secret grade. Output: `Test Files 1 failed (1); Tests 1 failed | 8 passed (9)`; exit 1. Original file restored byte-for-byte: `Restored: True`; final full suite passed. |
| Full suite | pass | `npm test -- --configLoader native --pool threads`: `Test Files 152 passed (152)`; `Tests 1918 passed (1918)`; exit 0. |
| Typecheck | pass | `npm run typecheck`: `tsc --noEmit`, exit 0. |
| OpenSpec | pass | `npx --no-install openspec validate dice-roll-system`: `Change 'dice-roll-system' is valid`, exit 0 after task tick. |
| Database/build/manual UI | skipped | Explicitly outside this handoff; no database commands, build or dev server were run. |

## Failed or skipped
Initial focused test command was accidentally run from the repository root: npm exited 254 with `ENOENT ... LarpQuest\package.json`; rerun from `apps/web` passed. An initial mutation attempt hit Python's Windows encoding error and restored the file; the next attempt ran the mutation but its output decoder failed, also restoring the file. The final mutation run produced the expected failure and confirmed restoration. Database, build and UI checks were skipped as instructed. No independent review is claimed.

## Questions for the owner
- None blocking. Independent review should examine the former-member input-only exception and the account export's membership/projection boundary.

## Review
**Reviewer:** Pending a different agent/model.

## Next
Manager: dispatch independent review of the implementation and acceptance evidence; do not promote without the project's required approval.

## Round 2

**Result:** Implemented the review fixes and coverage follow-up; independent re-review is pending.

- `apps/web/src/lib/engine/dice.ts`: account roll history, memberships and authored overrides now read 100-row pages through a short final page, ordered by creation/join time and unique ID (story ID breaks membership ties). Actor filters and existing projection are preserved. Story export rolls, events and visible overrides also page with stable time/ID ordering, with roll IDs batched in groups of 100. The database limits a single actor to 20 rolls per turn, but no bounded story-member count was found in the membership schema, so a turn can exceed the 1,000-row API cap; overrides/events may also exceed it. This supersedes Round 1's fixed 155-operation estimate for large turns. For 50 ordinary chapters with fewer than 100 rolls and audits each, the previous 155 database operations gain two reads for member names (one member page and one profile batch).
- `apps/web/src/components/dice-roll-view.ts`: added an optional time formatter to `rollText`; its identity default preserves page behavior. Story exports supply an ISO UTC formatter. Member names are loaded once per export in paged batches and use the same username-or-role mapping as the panel; unavailable/deleted identities fall back to `Member`, never a raw ID.
- `apps/web/src/lib/engine/export.ts` and `export.test.ts`: real timestamp and actor fixtures check absolute UTC text, public audit, visible/all-members rolls, hidden and hidden-overridden markers, requester parity and whole-output absence of planted secrets. PDF checks the text passed to PDFKit's `text` method, preserving the real writer; this avoids decoding compressed PDF streams. EPUB checks generated chapter XHTML via the existing JSZip dependency. The chapter mock now honors `is` filters and checks rolled-back, hidden and archived chapters contribute no dice content.
- `apps/web/src/lib/engine/dice.test.ts`: a capped fake response of 100 rows checks 201 rolls, memberships and authored overrides across three pages in stable order and exactly once; a second test covers paged story rolls, events and overrides.

| Round 2 check | Result | Actual output |
|---|---|---|
| Pagination regression before fix | expected fail | `npm test -- --configLoader native --pool threads src/lib/engine/dice.test.ts -t "pages account rolls"`: `Tests 1 failed | 53 skipped (54)`; only IDs 000–099 returned instead of 000–200; exit 1. |
| Hidden-branch mutation | expected fail | Replaced the hidden projection condition temporarily with `if (false)`; `export.test.ts` reported `Tests 3 failed | 9 passed (12)`: Markdown, PDF and EPUB content tests all failed. The output showed hidden faces and totals. Exit 1; original file restored byte-for-byte (`Restored: True`). |
| Final full suite | pass | `npm test -- --configLoader native --pool threads`: `Test Files 156 passed (156)`, `Tests 1945 passed (1945)`, exit 0. |
| Typecheck | pass | `npm run typecheck`: `tsc --noEmit`, exit 0. |
| OpenSpec | pass | `npx --no-install openspec validate dice-roll-system`: `Change 'dice-roll-system' is valid`, exit 0. |
| Database, build, dev server, live UI | skipped | Prohibited by handoff. |

Pagination uses ordered offset ranges; concurrent insertion/deletion during an export can shift pages, so these reads are not a transactionally consistent snapshot. The account path still uses the existing per-roll projection reads, as required by the scope; very large histories can issue many queries. No owner questions are blocking. Manager should request independent re-review before acceptance.
