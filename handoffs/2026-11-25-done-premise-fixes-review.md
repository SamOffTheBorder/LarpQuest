# Review: premise fixes (2026-11-25)

Reviewer: Claude Opus 5.5 (subagent). Author: Claude Sonnet. Brief: `handoffs/2026-11-25-reviewer-premise-fixes.md`.
First review: `handoffs/2026-11-25-done-premise-and-plan-visibility-review.md`. Done note: `handoffs/2026-11-25-done-premise-fixes.md`.

## Verdict: APPROVE

F1, F3, F4 and F6 are fixed as the first review asked, and the tests pass. Nothing below blocks the change. R1 is a real but narrow gap in the concurrency protection; R2 and R3 are small follow-ups. F2 and F5 remain owner decisions and are not counted.

## Checks run

PowerShell, from `apps/web`:

```
npx vitest run premise-edit premise-sections turn-panel-story public-premise premise-visibility
 Test Files  5 passed (5)
      Tests  18 passed (18)
   Duration  422ms
```

No build, database, git or model calls.

## Findings (ranked)

### R1. LOW-MEDIUM, fix-now (follow-up, not blocking): the `updated_at` guard covers only the save's own read-write window, not the time the form is open

- `apps/web/src/lib/engine/premise-edit.ts:81-109` reads the ledger and `updated_at` at save time and decides "changed" by comparing the submitted text with the value stored at save time (line 101).
- Scenario: the GM opens the World page (prefill = old `setting`). While the form is open, a World Advisor apply or GM canon edit sets the top-level `premise` key (ledger ops are top-level `key` set/remove, `world-advisor-schema.ts:5-10`, `_apply_ledger_operations` in `20260907000001_gm_canon_edit.sql`). The GM then saves an edit to `tldr` only. The stale `setting` from the form now differs from the stored value, so it counts as "changed" and is written back, silently reverting the other writer's change. The `updated_at` check passes because nothing changed between the save's read and its write.
- Scope: only the four prose sections are at risk. Cast, hooks, title and other ledger keys come from the fresh read and are kept.
- This is the same lost update F3 described, just in the more realistic window (minutes, not milliseconds). Likelihood stays low (owner/GM-only writers).
- **Fix:** send the prefill values back as hidden fields (`original.tldr`, ...). Treat a section as changed only when submitted differs from its original. For a changed section, if the stored value also differs from the original, throw `PremiseEditConflictError`. Do not use the page-load `updated_at` as the version instead: every turn publish bumps `stories.updated_at`, so a GM editing during play would get false conflicts.

### R2. LOW, fix-now: on a conflict or validation error, the GM's typed text is lost

- `apps/web/src/app/stories/[storyId]/world/premise-editor.tsx:46-50` uses uncontrolled textareas with `defaultValue` under `<form action={action}>`. React 19 resets uncontrolled form fields after a form action finishes, on error as well as on success. On the error path there is no revalidation, so the boxes snap back to the stale prefill and the GM's edit is gone. The conflict message ("reload and try again") then asks them to retype everything.
- This was already true for the length-cap error. The new conflict path makes it more likely to matter.
- **Fix:** return the submitted values in the error state and use them as `defaultValue` (with a `key` that changes per error), or make the textareas controlled.

### R3. LOW, fix-now (nit): the done note's type-safety claim is wrong; the source-text test is the real guard

- The done note says "a full `Story` no longer type-checks" against `TurnPanelStory = Pick<Story, 'status' | 'currentTurn'>` (`turn-panel-story.ts:8`). It does type-check: TypeScript's excess-property check applies only to object literals, so `story={story}` with a full `Story` variable compiles.
- What prevents a regression today is the test that reads the `page.tsx` source (`turn-panel-story.test.ts:30-34`). That works but breaks on a rename or reformat.
- **Fix (optional):** add `worldLedger?: never; turnConfig?: never` (or `& Partial<Record<Exclude<keyof Story, 'status' | 'currentTurn'>, never>>`) to `TurnPanelStory` so the compiler rejects a full `Story`.

## Answers to the brief's questions

### 1. F1: can any client component still receive `worldLedger`, `turnConfig` or other GM-private story fields?

No. I checked every `'use client'` file under `app/stories/[storyId]` (63 files) against the server pages and layout that render them:

- `TurnPanel` (`page.tsx:146-148`) now gets `turnPanelStory(story)` = `{ status, currentTurn }` only.
- `layout.tsx`: client children get `storyId`, `sections`, `storyTitle` only.
- `world/page.tsx`:
  - `PremiseCard` is a server component and gets the allowlisted `PublicPremise`.
  - `ArcPlanView` (client, shown to all) gets `getArcPlan`, which strips private arcs and unfired beats for non-GM callers on the server (`world-authoring.ts:236-240`).
  - `WorldAdvisorPanel` (client, shown to all) gets `listWorldAdvisorRequests`, which returns `[]` to non-GM callers (`world-advisor.ts:95-97`). The `before_ledger`/`after_ledger` fields therefore reach GMs only.
  - `PremiseEditor`, `ArmedBeatsPanel`, `ArcPlanEditor`, `SchemaEditor` and the `arcPlanDraft` value are all inside the `isGM &&` branch.
- `page.tsx` and `chapters/page.tsx`: `DeploymentPreflightBadge` (model config) is behind `isGM`; `imageNote` is `undefined` for non-GM; `ChapterCard` is a server component given `illustrationEnabled`.
- `settings/page.tsx` (`ModelSettings` with `modelConfig`, play rules, dice) runs `requireRole(['owner','gm'])` first.
- No client component imports or receives `worldLedger`, `turn_config` or `world_ledger`. The only `.ts` reader of `turn_config` in this folder is `illustration-actions.ts`, a server action.

`DiceControls` and `CreatorPanel` data come from their own role-aware loaders, not from `Story` fields. I did not audit those loaders' contents, because they are outside this change.

### 2. F3: is the optimistic `updated_at` check sound?

Yes, for the window it covers (see R1 for the window it does not).

- **Trigger:** `stories_touch_updated_at` is `before update ... for each row` and sets `new.updated_at = now()` (`20260812000001_stories_and_members.sql:109-121`; the function was re-created with a pinned search_path in `20260813000001_harden_helper_functions.sql:17-23`, still bumping). Every `stories` update bumps it, including the two RPC writers and turn publishes.
- **Round trip:** PostgREST returns `timestamptz` as ISO 8601 with full microseconds and an offset (for example `...T10:00:00.123456+00:00`). postgrest-js sends `.eq('updated_at', value)` as `updated_at=eq.<value>` through `URLSearchParams`, which percent-encodes `+` as `%2B`. Postgres casts the text back to the same microsecond `timestamptz`. The match is exact, so normal saves do not conflict. The code passes the string through unchanged and never builds a JS `Date` from it, which would truncate to milliseconds.
- **Concurrent RPC:** the advisor and canon-edit RPCs hold `for update`. The editor's `UPDATE` waits on that lock, then under READ COMMITTED re-checks its `WHERE` against the new row version. The new `updated_at` does not match, so 0 rows are updated and a conflict is raised. Correct.
- **Zero rows vs RLS:** `createServiceRoleClient()` bypasses RLS, so 0 rows means the row changed or was deleted, never a policy filter. A deleted story would show the conflict message, which is acceptable.
- **Test:** the mock asserts the guard value passed and the conflict path (typed error, exact message, nothing written). It cannot prove the database behaviour, as the done note says.

### 3. F4: are untouched sections preserved exactly? Is validation of changed sections still enforced?

Yes to both.

- **Preserved:** `premise-edit.ts:98-101` skips a section whose normalized submitted text equals its normalized stored text. The `{ ...existing }` copy keeps the original value byte for byte, including over-cap strings and non-string values.
- **Non-string stored values:** a stored non-string normalizes to `''`. The prefill (`premise-sections.ts:24`) also shows `''`. An untouched empty box is therefore skipped and the value is not deleted. Tested.
- **Over-cap sections:** an over-cap stored string is prefilled in full. If untouched it is skipped. `maxLength` does not truncate a `defaultValue`, so the full text is submitted and matches.
- **Validation:** a changed section still goes through `section.safeParse` with `max(8_000)`, and a failure rejects the whole save before any write. Tested.
- **Prefill:** the editor is prefilled from `rawPremiseSections` only inside the GM branch (`world/page.tsx:74-77`).

### 4. F6: are the keys correct?

Yes. `premise-card.tsx:56` uses `` `${index}-${member.name}` ``, which is unique per render even with duplicate names. The list is static, so index-based keys are safe.

## Owner items (unchanged)

- **F2:** add `world_ledger` to the excluded columns in slice 8's draft migration.
- **F5:** decide whether premise edits get a before/after audit row.

## Follow-up: R1-R3

Done note: `handoffs/2026-11-25-done-premise-fixes-2.md`. Same rules: no build, database, git or model calls.

```
npx vitest run premise-edit premise-sections turn-panel-story public-premise premise-visibility
 Test Files  5 passed (5)
      Tests  21 passed (21)
```

### Verdict: APPROVE

R1, R2 and R3 are fixed correctly. The items below are minor. None of them blocks.

### Checks against the coordinator's questions

**R1 conflict logic (`lib/engine/premise-edit.ts:111-131`). Correct.**

- **Changed vs original:** a section counts as changed only when the submitted text differs from the hidden original (line 118).
- **Conflict:** for a changed section, a stored value that differs from the original throws `PremiseEditConflictError` before any write (line 119). Because the conflict throws inside the loop, no partial write is possible.
- **Untouched sections:** these hit `continue` and keep the `{ ...existing }` value from the save-time read. Another writer's change is kept byte for byte, including over-cap and non-string values.
- **`updated_at` guard:** still in place for the read-write window (line 137).

**Hidden originals cannot be abused. Correct.**

- **Non-GM callers:** `requireRole` runs before the originals are even parsed (line 77), so a non-GM gets nowhere.
- **Forged originals from a GM:** these can do two things only:
  - Make a section look untouched, so it is skipped and not written.
  - Defeat the conflict check, which is the same as the old blind write. A GM can already do that.
- **Validation:** every section that is written still goes through `section.safeParse` (max 8,000). A forged original can only cause a skip, never an unvalidated write.
- **Shape:** originals are Zod-parsed to four strings. A bad shape gives a typed error.

**Normalisation is consistent.**

- The original, the stored value and the submitted value all go through the same `normalize` (CRLF/CR to LF, then trim).
- Form submission converts hidden-input and textarea newlines to CRLF alike.
- A stored non-string becomes `''` on both sides: `rawPremiseSections` prefills `''`, and the stored value normalizes to `''`.

**R2: no GM-private data is echoed. Correct.**

- `setPremiseAction` (`world/actions.ts:249-268`) returns `values`, which is only the submitter's own form text, built from `formData`. It goes back only to that caller's action state.
- No ledger, cast, hook or stored value is put into the state.
- Error messages are the typed `PremiseEditError` texts or `requireRole`'s generic message. Database errors are wrapped (line 139).

**R3: the compiler now rejects a full `Story`. Correct.**

- `TurnPanelStory` adds `worldLedger?: never; turnConfig?: never` (`turn-panel-story.ts:8-11`), so passing a full `Story` variable no longer compiles: `Story.worldLedger` is a record and cannot be assigned to `undefined`.
- The source-text test still stands as a second guard.

### Minor findings

- **N1. LOW, owner-decision (UX): after a conflict, the GM cannot save without reloading, and reloading loses their text.**
  - The hidden originals stay at the stale prefill, because nothing revalidates on error (`premise-editor.tsx:50`). Pressing Save again conflicts again.
  - The text survives on screen (R2), so the GM can copy it out before reloading.
  - One option: on a conflict, return the current stored sections as new originals, and show them beside the GM's text. A second Save would then deliberately overwrite. Whether that is wanted is a product call.
- **N2. NIT, fix-now (optional): dead check at `premise-edit.ts:123`.**
  - On the originals path, a section reaching line 123 has `stored === shown` and `submitted !== shown`, so `submitted === stored` is always false there.
  - On the no-originals path, line 120 already handled it.
  - Harmless, but it reads as if it matters. Remove it.
- **N3. NIT, no action needed: a client from an older deploy, without the hidden fields, conflicts on every non-empty section.**
  - `formText` turns the missing originals into `''`, so `setPremiseAction` always passes an originals object, and every non-empty stored section conflicts.
  - This affects only an open tab during a deploy, and fails safe (no write). A reload fixes it.
- **Test gap:** as the done note says, the hidden fields and the R2 remount are not covered by a component test. I checked them by reading the code:
  - On success, the page is revalidated: `values` updates, the textareas' key returns to the idle key and the form reset picks up the new defaults.
  - On error, the defaults come from `state.values`.
