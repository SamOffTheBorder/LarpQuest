## Context

`storyforge-voice-lab.bat` is a delegation-only convenience launcher. An unescaped parenthesis in an `if (...)` block makes `cmd.exe` end that block while parsing and reports `and was unexpected at this time.` before it reaches either `start` command.

## Goals / Non-Goals

**Goals:**

- Keep the launcher double-clickable and start both existing delegated launchers when both files are present.
- Preserve its all-or-nothing missing-launcher check.

**Non-Goals:**

- Altering StoryForge or Voice Lab startup, processes, URLs, or data.

## Decisions

- Escape the literal parentheses in the message within the compound batch block. This is the smallest change that preserves the existing control flow. Rewriting the message without parentheses was considered, but escaping makes the batch parsing requirement explicit.
- Test through `cmd.exe /c call` and verify the command exits successfully. Testing the outer launcher is sufficient because it exercises parsing and delegation without changing either child script.

## Risks / Trade-offs

- [Child prerequisites are unavailable] → The combined launcher can still correctly start its child windows; each child continues to present its own prerequisite error.
- [Future special characters in block-local messages] → Escape batch metacharacters when placing them inside parenthesized blocks.
