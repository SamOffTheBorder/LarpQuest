# Done: premise editor follow-ups R1-R3 (2026-11-25)

Builder: Claude Sonnet subagent. Brief: `handoffs/2026-11-25-builder-premise-fixes-2.md`. Needs review by Claude Opus.

## What was done

- **R1:** `PremiseEditor` sends each section's prefill value as hidden field `original.<name>`. `setPremiseAction` passes them as a new optional 4th argument to `setPremiseSections`. When originals are given, a section is "changed" only if submitted differs from the original; an untouched section keeps whatever is stored now (another writer's change is not reverted). For a changed section, if the stored value differs from the original, it throws `PremiseEditConflictError` (same message). The `updated_at` check is kept; the page-load `updated_at` is not used. Without originals, behaviour is as before.
- **R2:** on error, the action returns `values` (the submitted text) in `PremiseEditActionState`; the editor uses them as the boxes' `defaultValue` (key changes with the error message so React remounts them).
- **R3:** `TurnPanelStory` is now `Pick<Story, 'status' | 'currentTurn'> & { worldLedger?: never; turnConfig?: never }`, so a full `Story` variable fails type-checking. Correction to the earlier done note: the claim that `Pick` alone made a full `Story` fail to type-check was wrong (excess-property checks apply only to object literals). The source-text test remains as a second guard.

## Files changed

- `apps/web/src/lib/engine/premise-edit.ts`, `premise-edit.test.ts`
- `apps/web/src/app/stories/[storyId]/world/actions.ts`, `action-state.ts`, `premise-editor.tsx`
- `apps/web/src/app/stories/[storyId]/turn-panel-story.ts`

## Tests added (premise-edit)

- Stale original on a changed section gives a conflict and writes nothing.
- Matching originals save normally.
- An untouched section with a stale original keeps the other writer's value while another section saves.

## Checks (PowerShell, `apps/web`)

```
npx vitest run premise-edit premise-sections premise-visibility public-premise turn-panel-story
 Test Files  5 passed (5)
      Tests  21 passed (21)
npm run typecheck
 tsc --noEmit  (no errors)
```

## Skipped / notes

- No build, database, git, model calls. R2 and the hidden fields are client/form behaviour and are not covered by a component test; only the engine logic is unit-tested.
- Owner items F2 and F5 unchanged.
