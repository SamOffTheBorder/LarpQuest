# Verification

## Automated coverage

The local test suite covers the re-import and replay invariants without
creating duplicate rows in a developer's persistent Supabase database:

- `src/lib/import/campaign-folder.test.ts` reads the campaign's Markdown rule
  tree best-effort, including the missing-directory case.
- `src/lib/import/universe-builder.test.ts` verifies that supplied rule files
  produce a populated canon-bible input and the five focused, warning-only
  NarutoLarp validation rules.
- `src/lib/import/campaign-importer.test.ts` exercises a complete import with
  the AI compression call stubbed. It verifies non-null summary and rules-only
  canon variants, non-empty validation rules, a pinned universe version, and
  `turn_config.chapter_format = 'campaign'`.
- `src/lib/engine/context.test.ts`, `turns.test.ts`, and
  `turn-modes.test.ts` cover the replay side: named character/action pairs,
  participant and resource resolution, and a narrator prompt that requires the
  player-choice echo, Reality Check, per-PC sections, `## STATUS`, what moved,
  open threads, `## Options`, and the campaign length target in every mode.

## Disposable local-database replay

This is the manual check to use when a live local model-quality sample is
wanted. Run it against a fresh or disposable local Supabase database; the
import CLI creates a new story and intentionally refuses to import over a story
that already contains chapters.

1. From `apps/web`, run:

   ```powershell
   npx tsx scripts/run-import.ts <local-owner-user-id> ..\..\NarutoLarp
   ```

2. Using the story and universe IDs printed by the command, verify:

   ```sql
   select turn_config, universe_id, universe_version
   from stories
   where id = '<story-id>';

   select canon_bible_summary, canon_bible_rules_only, validation_rules
   from universe_versions
   where universe_id = '<universe-id>' and version = 1;
   ```

   Expected: `turn_config.chapter_format` is `campaign`; both canon variants
   are non-null; `validation_rules` contains the five `campaign.house.*` and
   `campaign.progression.*` warning rules.

3. Submit the same choices that produced the old chapter 47 and generate the
   next turn. Inspect the turn's baseline/debug prompt and confirm it includes
   `## Player Choices This Turn` in assembled context plus the campaign prompt
   requirements for the Reality Check, each participating PC, `## STATUS`,
   `**What moved:**`, `**Open threads:**`, and `## Options`.

4. Inspect the generated prose for those sections and for a substantial chapter
   body. This last check measures model compliance, not engine correctness: the
   prompt establishes the required shape, but a small local narrator model may
   still omit sections or produce weak prose.

The persistent-database run was deliberately not performed as part of this
change verification because it would create another imported NarutoLarp story.
The deterministic import and prompt path are covered by the tests above; use
this procedure when a disposable database and the intended narrator model are
available.
