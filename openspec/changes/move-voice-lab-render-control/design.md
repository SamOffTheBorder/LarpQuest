## Context

The story page currently composes each chapter's render control after its prose. The existing component already owns visibility, click handling, and status; only its position in the chapter markup needs to change.

## Goals / Non-Goals

**Goals:**

- Place the existing manual render action before the chapter prose.
- Preserve its behavior and visual treatment.

**Non-Goals:**

- Modifying render requests, mode settings, permissions, or chapter data.

## Decisions

- Move the existing `VoiceLabRenderButton` JSX from the chapter footer to the content area directly above the prose. This reuses all existing client behavior instead of duplicating a button.

## Risks / Trade-offs

- [A layout change affects chapter spacing] → Retain the existing component and apply only the needed surrounding margin.
