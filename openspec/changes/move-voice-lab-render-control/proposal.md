## Why

The Manual "Render with Voice Lab" control currently appears after the chapter body, where it is easy to overlook. Placing it at the top makes rendering available before a GM reads or navigates through a long chapter.

This is a user-interface polish change in Part 8 of the build plan.

## What Changes

- Render the existing manual Voice Lab action above each published chapter's prose.
- Preserve all existing render-mode, permission, and request behavior.

## Non-goals

- Changing the Voice Lab rendering service, generated audio, or render modes.
- Adding controls for non-GM members or automatic mode.

## Capabilities

### New Capabilities

- `voice-lab-render-control-placement`: Defines the manual Voice Lab control's position in published chapter content.

### Modified Capabilities

None.

## Impact

- `apps/web/src/app/stories/[storyId]/page.tsx`
- Chapter presentation only; no API, persistence, or dependency changes.
