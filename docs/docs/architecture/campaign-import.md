---
sidebar_position: 13
title: Campaign Import
---

# Campaign Import

Campaign import seeds character-sheet entities and then makes a deterministic
entity pass over `entities/npcs/*.md`, `entities/factions.md`, and
`entities/locations.md`. NPC sources map to `character`; the faction and
location files map to their corresponding engine entity types through a
source-path dispatch table.

The parser recognizes named role headings and roster tables. It keeps prose in
the entity description, while rejecting reference/category sections,
placeholder rows, unnamed or multiple groups, and rows that point to a full
character sheet. Names are normalized with whitespace-bounded matching, so a
STATUS row naming `Rin` resolves to `Rin Kaji`, while a character-sheet
cross-reference is not duplicated.

The dry-run command is read-only and prints extracted entities and skipped
blocks before any write:

```text
npx tsx --require ./scripts/server-only-shim.cjs scripts/dry-run-import.ts <campaign-folder>
```

For a story imported before this pass existed, run the additive backfill with
the owner and story IDs. It creates only missing entities and appends history
only for newly resolvable STATUS rows. Existing chapters, entities, and
history rows are left untouched; a second run is a no-op. If the pinned
universe lacks faction or location types, publish a new immutable universe
version through the normal universe-versioning flow and rerun the script.

```text
npx tsx --require ./scripts/server-only-shim.cjs scripts/backfill-npc-entities.ts <owner-user-id> <story-id> <campaign-folder>
```
