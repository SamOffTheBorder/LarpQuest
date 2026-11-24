---
sidebar_position: 13
title: Campaign Import
---

# Campaign Import

There are two import paths, and the folder decides which one runs.

- **Settings-file path.** Used when the campaign folder contains
  `storyforge-import.json`, or when `--config <path>` is passed. The file
  describes where the campaign's pieces live and which of them players may
  read. See [Import driven by a settings file](#import-driven-by-a-settings-file).
- **Original path.** Used when the folder has no settings file. This is the
  parser described next. A plan built from a settings file is never handed to
  this importer.

## Original path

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

## Import driven by a settings file

:::note Status
This path is built, has been through two privacy reviews (neither found a
leak in real campaign data; both asked for code fixes, which are being
applied), and has been run once against a real local database: one campaign with 83 entities, 1 chapter and
27 archive sources, using the `claude` preset. After the run, a player who is
not a GM read no private canon rows, and no private line appeared verbatim in
any table players can read. It has not been run against a hosted database.
:::

The settings file is strict and versioned: unknown keys are rejected. The
examples below use a made-up campaign called `Lanternfall`, laid out as
`Lanternfall/storyforge-import.json` next to its notes.

### Audience split

Every source file is assigned to exactly one audience, with this precedence:
excluded, then whole-file private, then marked private blocks, then public.
Public text becomes the story's canon and archive that players can read. Private
text is stored verbatim, with its source path, section and position, in the
universe's private canon, which only GMs can read. Nothing private is copied
into public canon, and the dry run reports only counts of private documents and
omitted private assets, not their contents.

### Reference entities from headings

Headings in reference files become entities. The declared entity type in the
settings file is authoritative, and headings listed as collective become
factions. Each entity carries a provenance tag: `[C]` canon, `[C?]` canon
that needs confirming, or `[O]` original to the campaign.

### Character sheets

Each character sheet maps level-two sections to entity fields through a fixed
table, so a sheet becomes a character entity with named fields rather than one
block of prose.

### Played chapters

Chapters that were already played are inserted directly. There is no replay,
no diff and no `publish_chapter` call, so imported chapters carry no extracted
state. The history of those chapters is what was written, not what the engine
would have derived.

### Dry run

The dry run is read-only. For a settings-file plan it prints the preflight
and a manifest of counts, such as chapters, character sheets, entities, public
sources, private documents and omitted private assets. Add `--manifest-json
<file>` to also write the manifest as JSON. The flag is rejected for a plan
without a settings file.

```text
npx tsx --require ./scripts/server-only-shim.cjs scripts/dry-run-import.ts Lanternfall --manifest-json manifest.json
```

### Write command

```text
npx tsx --require ./scripts/server-only-shim.cjs scripts/run-import.ts <owner-user-id> Lanternfall [existing-story-id] [--config <path>] [--allow-remote] [--model-preset local|hosted|claude] [--claude-model <name>] [--claude-effort <level>]
```

- `--model-preset` picks the story's model configuration. `--claude-model` and
  `--claude-effort` are accepted only with `--model-preset claude`, which uses
  the [Claude subscription route](/architecture/local-deployment).
- Model flags are rejected when an existing story id is supplied, because the
  story keeps its configuration.
- The importer refuses a target that is not local unless `--allow-remote` is
  passed, and it checks that the target is eligible before writing.
- Error output is sanitised so that campaign text is not echoed back.
- The final counts line includes `usage_log=unknown` and ends with the note
  that imported chapters carry no extracted state.
