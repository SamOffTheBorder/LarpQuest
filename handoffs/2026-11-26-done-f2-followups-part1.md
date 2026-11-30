# Done: F2 follow-ups, part 1

## Changes
- `apps/web/src/app/stories/[storyId]/world/actions.ts`: import `InsufficientRoleError`; `messageFor` returns "Only the GM can do that." for it (no ids or roles). Other errors unchanged. (8748 bytes)
- `world/actions.test.ts` (:61 test): throws the real `InsufficientRoleError` with invented ids, asserts the friendly message and that no id or role name appears. Real class imported via `await import('@/lib/engine/membership')`. (3466 bytes)
- `apps/web/src/lib/engine/world-advisor-visibility.test.ts`: membership mock now wraps the real module and `requireRole` throws the real `InsufficientRoleError`; the player test uses `rejects.toBeInstanceOf(InsufficientRoleError)`. (6221 bytes)
- Citations `world-advisor.ts:177` to `:180` (the `worldLedger: story.worldLedger` line): `tasks.md` :62 and :68 (11106 bytes), `design.md` :128 (40701 bytes). No other `world-advisor.ts` citations exist in those files.

## Checks
- vitest (world dir + visibility test): 5 files passed, 20 tests passed.
- `npm run typecheck`: exit 0, no errors.
- `openspec validate database-privacy-hardening`: "Change 'database-privacy-hardening' is valid".

## Skipped
Nothing. F5 files untouched. No build, DB, git, network, or model calls.
