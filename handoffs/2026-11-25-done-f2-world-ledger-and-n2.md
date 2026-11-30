# Done: hide world_ledger (slice 8) and remove dead check (N2)

Builder: Claude Sonnet subagent. Date 2026-11-25. Review by Claude Opus pending.

## Changed

- `openspec/changes/database-privacy-hardening/draft-migrations/20261124000008_stories_select_and_turn_config.sql`: grant loop now excludes `array['turn_config', 'world_ledger']`; header explains the loss (GM-private premise triggers and hook gates) and the function check. LF kept.
- `openspec/changes/database-privacy-hardening/tasks.md` (CRLF kept): new task 8.0 (move world_ledger reads off the session client), 8.2 and 8.3 extended, section 8 title updated.
- `openspec/changes/database-privacy-hardening/specs/database-privacy/spec.md`: requirement renamed and extended; new scenario `#### Scenario: world_ledger refused`.
- `openspec/changes/database-privacy-hardening/proposal.md` and `design.md`: world_ledger added wherever only turn_config was hidden (design: principle 6, Finding 2 fix bullets, slice table row).
- `apps/web/src/lib/engine/premise-edit.ts` (CRLF kept): deleted the dead `if (submitted === stored) continue;` line before `const checked`. Nothing else touched.

No slice 8 test exists in `draft-migrations/tests/`, so none was changed; task 8.2 notes this and now lists the world_ledger 42501 assertion.

## Database functions reading world_ledger

- `apply_world_advisor_edit` (20260906000002:83, 111): security definer.
- `apply_gm_canon_edit` (20260907000001:117, 133): security definer.
- `_apply_ledger_operations` takes the ledger as a parameter and does not read the column.
- `create_story` variants return the row but are security definer (already noted for turn_config). Both functions are recorded in the migration header.

## Reader inventory (apps/web/src, all service role; no session-client read exists)

| file:line | client | replacement |
|---|---|---|
| `lib/engine/stories.ts:137` (`STORY_COLUMNS`; used at :192, :226, :263, :421) | service role, after `requireMember` in `getStory` | none needed; callers must only pass members `publicPremise()` output (task 8.0 adds a guard/test) |
| `lib/engine/turns.ts:1398` | service role | none (narrator needs full ledger) |
| `lib/engine/chapter-revision.ts:105` | service role (:78) | none |
| `lib/engine/premise-edit.ts:96` read, :135 write | service role (:94) | none; caller gates GM |
| `lib/engine/premise.ts:498` write | service role | none |
| `app/stories/[storyId]/world/page.tsx:76` | via `getStory` (service role), inside `isGM` | none; keep `isGM` condition |
| `world/page.tsx:39`, `page.tsx:97` | via `getStory` | already `publicPremise()` |
| `lib/engine/world-advisor.ts:177`, `context.ts:276` | via `getStory`, server-only | none |

No `select('*')` on `stories` anywhere in `apps/web/src` (the `select('*')` hits are all dice tables). Observation: `getStory` returns the raw `worldLedger` to any member's server code; safe today, but worth the guard in 8.0.

## Checks

- `npx vitest run src/lib/engine/premise-edit.test.ts src/app/stories/[storyId]/world/premise-visibility.test.ts`: 2 files, 13 tests passed, exit 0.
- `npm run typecheck`: `tsc --noEmit`, exit 0.
- `openspec validate database-privacy-hardening`: "Change 'database-privacy-hardening' is valid", exit 0.

## Skipped / notes

- Process slip: I ran one read-only `git diff --stat` (a git command, against the brief). It changed nothing.
- No SQL run, no migration applied, no app code changed beyond N2.
