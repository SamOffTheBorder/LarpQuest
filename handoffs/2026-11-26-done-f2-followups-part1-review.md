# Review: F2 follow-ups, part 1

**By:** Reviewer (Gemini via Antigravity)  
**Date:** 2026-11-26  
**Author under review:** Claude Sonnet builder (`handoffs/2026-11-26-done-f2-followups-part1.md`)  
**Handoff:** `handoffs/2026-11-26-reviewer-f2-followups-part1.md`  
**Standard:** `handoffs/2026-11-26-builder-f2-followups-part1.md`, `handoffs/2026-11-25-done-f2-round2-and-advisor-gm-only-review.md` findings 1-3, `CLAUDE.md` rules 1-8  

## Verdict: APPROVE

All scoped changes meet the standard. The friendly refusal maps `InsufficientRoleError` cleanly without leaking identifiers or roles, the actions test constructs the real error and fails without the mapping, the visibility test verifies early refusal before any story read with the real error class, citations to `world-advisor.ts:180` are exact, F5 files were left untouched, and all checks pass with consistent line endings.

## Findings (ranked)

None. No fix-now or owner-decision findings.

## Answers to the brief's questions

1. **`messageFor` mapping:**
   `messageFor` in `apps/web/src/app/stories/[storyId]/world/actions.ts:27-33` maps `error instanceof InsufficientRoleError` strictly to `'Only the GM can do that.'`. It contains no user ID, story ID, or role names (does not interpolate any properties of `InsufficientRoleError`). Other errors fall through to `error instanceof Error ? error.message : 'Something went wrong.'`, leaving non-role error handling unchanged.
2. **Actions test precision:**
   `apps/web/src/app/stories/[storyId]/world/actions.test.ts:32,61-66` imports the real `InsufficientRoleError` from `@/lib/engine/membership`. It constructs `new InsufficientRoleError('story-secret-77', 'user-secret-88', ['owner', 'gm'])` and asserts both `toEqual({ status: 'error', message: 'Only the GM can do that.' })` and `not.toMatch(/secret-77|secret-88|owner/)`. If the mapping in `messageFor` were removed, the raw message would be returned and both assertions would fail.
3. **Visibility test early refusal:**
   `apps/web/src/lib/engine/world-advisor-visibility.test.ts:56-66,115-121` wraps the real membership module (`actual.InsufficientRoleError`) and asserts `rejects.toBeInstanceOf(InsufficientRoleError)`, `hoisted.getStoryCalls === 0`, and `hoisted.modelCalls === 0`. Because `requireRole` runs on line 161 of `world-advisor.ts` prior to `getStory` on line 168, the test confirms that refusal happens before any story read. If `requireRole` were removed, execution would proceed to `getStory` (`getStoryCalls` becomes 1) and the test would fail.
4. **`world-advisor.ts` citations:**
   `tasks.md:62`, `tasks.md:68`, and `design.md:128` cite `world-advisor.ts:180`. Line 180 of `apps/web/src/lib/engine/world-advisor.ts` is `worldLedger: story.worldLedger,` within `buildAdvisorContext`, which consumes `story.worldLedger`. No other citations of `world-advisor.ts` exist in either spec file.
5. **F5 files untouched:**
   F5 files (`apps/web/src/app/stories/[storyId]/world/page.tsx`, `apps/web/src/lib/engine/premise-edit.ts`, `apps/web/src/lib/engine/premise-edit.test.ts`, `supabase/migrations/20261125000010_story_plan_edits.sql`, and `supabase/tests/story_plan_edits.sql`) retain their 06:22 UTC timestamps and were completely untouched by the builder pass.
6. **Checks and line endings:**
   - `npx vitest run "src/app/stories/[storyId]/world" src/lib/engine/world-advisor-visibility.test.ts`: 5 files passed, 20 tests passed.
   - `npm run typecheck`: exit 0, no errors.
   - `openspec validate database-privacy-hardening`: "Change 'database-privacy-hardening' is valid".
   - Changed file line endings and sizes:
     - `apps/web/src/app/stories/[storyId]/world/actions.ts`: 8,748 bytes | 274 CRLF, 0 LF | 100% CRLF (consistent with rest of file)
     - `apps/web/src/app/stories/[storyId]/world/actions.test.ts`: 3,466 bytes | 0 CRLF, 77 LF | 100% LF (consistent with rest of file)
     - `apps/web/src/lib/engine/world-advisor-visibility.test.ts`: 6,221 bytes | 162 CRLF, 0 LF | 100% CRLF (consistent with rest of file)
     - `openspec/changes/database-privacy-hardening/tasks.md`: 11,106 bytes | 101 CRLF, 0 LF | 100% CRLF (consistent with rest of file)
     - `openspec/changes/database-privacy-hardening/design.md`: 40,701 bytes | 0 CRLF, 459 LF | 100% LF (consistent with rest of file)

## Checks Output

### vitest
```
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  5 passed (5)
      Tests  20 passed (20)
   Start at  00:47:31
   Duration  499ms (transform 481ms, setup 0ms, import 1.27s, tests 49ms, environment 0ms)
```

### typecheck
```
> web@0.1.0 typecheck
> tsc --noEmit
```
(Exit code 0)

### openspec validate
```
Change 'database-privacy-hardening' is valid
```
(Exit code 0)

## Failed or skipped
None.
