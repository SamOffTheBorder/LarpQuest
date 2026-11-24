# Done note: dice Phase B part 3b settings page

**By:** Builder (Codex, GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-dice-phase-b3b-settings-page.md`

## Result
Partly done: the settings page is implemented and its focused tests pass, but the full suite fails on an export test outside this task's scope.

## What was done
- Added `apps/web/src/app/stories/[storyId]/dice-settings.tsx` and `dice-settings-data.ts`: registry-derived model choices, JSON schema guidance and default-filled configuration; server action messages remain alongside the field and controlled text is retained on error. The sole Off option submits empty model and config. Required objects without defaults begin empty and must be filled in. Zod's JSON Schema describes representable constraints; additional refinements are enforced by the existing server validation.
- The existing owner/GM-only server page reads `getStoryDiceSettings`, supplies the audience choices, and remounts the form from each fresh server render. Both actions refresh the route on success. The displayed model is the effective value: an unset model and the stored no-resolution model both display Off, per the Manager's answer. Pinned model and configuration are displayed read-only; the audience remains editable and the prospective-only note is shown.
- Added additive runtime exports `NO_RESOLUTION_MODEL` and `RESOLUTION_CONFIG_SCHEMAS` in `resolution-models.ts`. Added `DICE_HIDDEN_AUDIENCES` and `diceHiddenAudienceSchema` in `stories.ts`, and reused the identical enum schema for its existing validation. No existing resolution behavior was changed.
- Added `dice-settings.test.ts`, `dice-settings-page.test.ts`, and an audience schema/list test in `stories.test.ts`; ticked task 3.4 in `openspec/changes/dice-roll-system/tasks.md`.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Static renders, role authorization and fields | Pass | Focused run: `Test Files 2 passed (2)` / `Tests 8 passed (8)`. Includes owner and GM, player and spectator denied by the existing page gate, pinned settings, Off, populated config, and action field names. |
| Prefill and off choice | Pass | Focused tests compare generated metadata and defaults with registry schemas, and verify empty model/config for Off. |
| No model-specific literals in new component/helper | Pass | `rg -n 'single_die|dice_pool|gm_only|all_members|critical_failure|critical_success|\beasy\b|\bstandard\b|\bhard\b|\bextreme\b' 'apps/web/src/app/stories/[storyId]/dice-settings.tsx' 'apps/web/src/app/stories/[storyId]/dice-settings-data.ts'` returned no matches. |
| Fresh read after save | Pass, data flow | Static page test calls the server page twice with changed mocked effective settings and observes the second values; both action success effects call `router.refresh()`, and the server-render key remounts controlled inputs from the fresh read. Browser interaction remains untested. |
| Full suite | Fail, outside scope | First: `Test Files 1 failed | 154 passed (155)` / `Tests 1 failed | 1934 passed (1935)`. Required rerun: `Test Files 1 failed | 155 passed (156)` / `Tests 1 failed | 1937 passed (1938)`. Both failed only `src/lib/engine/export.test.ts:171`, expected `1d20. Faces: 4. Total: 4. Target: 12. Original grade: failure`, received `1d20. now. Faces: 4. Total: 4. Target: 12. Original grade: failure`. Export files are another builder's scope. Suite totals changed while other work was landing. |
| `npm run typecheck` | Pass | `tsc --noEmit`, exit 0. |
| `npx --no-install openspec validate dice-roll-system` | Pass | `Change 'dice-roll-system' is valid`, exit 0. |

## Failed or skipped
The full suite failed twice as described above. The first focused attempt failed before collecting tests because importing `stories.ts` directly required missing `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_ANON_KEY`; the audience test was moved to the existing mocked stories suite, and the later focused run passed. No browser/dev-server check, build, database commands, registry access, or git operations were run, per the handoff. A browser look should verify switching models and editing JSON, preserving invalid input and showing server errors, repeated saves and refresh, the pinned display, and audience changes.

## Questions for the owner
- None.

## Review
**Reviewer:** Pending a different agent.

## Next
Manager: route the export test failure to the export builder and send this implementation for independent review, including browser verification when permitted.
