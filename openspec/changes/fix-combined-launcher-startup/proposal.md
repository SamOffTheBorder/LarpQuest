## Why

The combined `storyforge-voice-lab.bat` launcher stops during command parsing, so double-clicking it starts neither local application. The launcher needs to be reliable as the single convenience entry point for running StoryForge and Voice Lab together.

This is a local-deployment polish fix in Part 8 of the build plan.

## What Changes

- Correct the batch-file syntax that prevents the combined launcher from parsing and delegating to its two child launchers.
- Verify that the launcher exits successfully after it starts both delegated consoles.

## Non-goals

- Changing either application's standalone startup procedure, data storage, or service ownership.
- Synchronizing StoryForge and Voice Lab data beyond the existing rendering integration.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `local-deployment`: The optional combined launcher must successfully start both local tools when both delegated launchers are present.

## Impact

- `storyforge-voice-lab.bat`
- Local Windows startup behavior only; no APIs, data, or dependencies change.
