## Why

`NarutoLarp/` is a fully-played, 46-chapter campaign run by hand against
Claude directly — never through StoryForge. It already carries almost every
concept StoryForge's engine expects (entities with stats and capabilities,
an append-only history ledger, a progression model, ratified departures from
canon) as hand-maintained markdown instead of database rows. The owner wants
to keep playing it, now through StoryForge, without re-authoring 46 chapters
of prose or re-deriving nine characters' state by hand. The same need will
recur for any future campaign authored the same way (`BlackCloverLarp/` is
named in this repo as a sibling built on the same
`UNIVERSAL_STORY_GM_PROMPT.md` template), so this is a reusable capability,
not a one-off script against this one folder.

**Build-plan phase:** Phase 8 (Polish). It introduces no new engine
capability — every table and schema concept this writes into (`entities`,
`entity_history`, `chapters`, `universe_versions`) is already shipped from
Phases 1–2. This is a data-migration surface on top of the existing engine,
exactly as `account-data-export`/`story-export` are export-direction
migration surfaces on top of it.

## What Changes

- **A new `campaign-import` capability**: a bounded parser and writer that
  reads a markdown campaign folder matching the `UNIVERSAL_STORY_GM_PROMPT.md`
  template shape (chapter transcript, entity sheets, an append-only history
  ledger, ratified canon departures, universe/progression rules) and produces
  a runnable StoryForge story — a `universe_version` with the campaign's
  `entity_schema`/`progression_config`, seeded `entities` rows, a full
  `chapters` backfill in publish order, and a reconstructed `entity_history`
  ledger, all owned by the importing user.

- **A Naruto `universe_version`** built from `NarutoLarp/rules/*.md`, encoding
  chakra pools as the `resource` primitive, jutsu tables as `capability_list`
  with per-item status (Theoretical/Developing/Mastered), and the
  house-rule progression model (narrative-cause-gated advancement, GM-private
  awakening triggers) as this universe's `progression_config` — so a
  continued NarutoLarp story and any *new* Naruto-setting story both run on
  the same versioned universe, not a bespoke one-off config.

- **A chapter-by-chapter backfill of `OGFile.md`'s 46 chapters** into
  `chapters` rows, parsing each chapter's STATUS table into `entity_history`
  diffs rather than trusting `chapters/state-at-0..7.md` (stale past chapter
  7) or the `chapters/index.md` line-range table (stale past chapter 7 as
  well — both are superseded by parsing `OGFile.md` directly).

- **A dry-run/report mode**: before writing anything, the importer reports
  what it parsed — chapter count, entities found, unresolved markers (see
  Non-goals) — so the owner can review before 46 chapters get written as
  StoryForge history.

## Capabilities

### New Capabilities
- `campaign-import`: parses a `UNIVERSAL_STORY_GM_PROMPT.md`-shaped markdown
  campaign folder into a `universe_version`, seeded `entities`,
  a `chapters` backfill, and a reconstructed `entity_history` ledger, with a
  dry-run report before any write.

### Modified Capabilities
- `progression-models`: adds a new `gated-capability-ladder` model to the
  existing dispatch table (alongside `none` and `ability_unlock`), enforcing
  NarutoLarp's three-rung `theoretical → developing → mastered | lost`
  capability lifecycle with a required narrative-cause tag per transition.
  This is additive to the dispatch table per that capability's own contract
  ("adding a model is additive; no existing caller ... requires
  modification") — `none` and `ability_unlock` are unchanged.

`universe-versioning`, `entity-schema`, `entity-state`, and
`story-lifecycle` are used exactly as already specified — this writes data
conforming to their existing contracts, it does not change what those
contracts require.

## Impact

- New code under `apps/web/src/lib/import/` (parser + writer), invoked as an
  authenticated, owner-only server action or CLI script — not a public HTTP
  endpoint, since this reads arbitrary local markdown and writes directly
  into `entities`/`entity_history`/`chapters`/`universe_versions` on behalf
  of the caller.
- No schema migration: every target table already exists.
- `NarutoLarp/` itself is untouched — this is read-only against the markdown
  folder. See Non-goals on Obsidian/sync direction.

## Non-goals

- **No bidirectional sync.** This is one-way, markdown → StoryForge, run
  once (or re-run wholesale, not incrementally merged) per campaign.
  `NarutoLarp/`'s files remain the human-facing authoring/browsing layer —
  optionally opened directly as an Obsidian vault for graph view, backlinks,
  and Dataview queries — independent of whatever state StoryForge holds after
  import. No Obsidian plugin, REST bridge, or file-watcher work is in scope.

- **No general-purpose markdown-campaign format specification.** This
  capability parses the one template `UNIVERSAL_STORY_GM_PROMPT.md` already
  establishes (chapter transcript + entity sheets + history ledger + canon
  departures + universe/progression rules) and matches the section
  conventions `NarutoLarp/` actually uses. It is not a schema-agnostic
  markdown-to-database framework; a campaign authored in a meaningfully
  different shape may need parser changes, not just new input.

- **No automatic resolution of retconned or provisional text.** Chapters
  containing struck-through retcons or `⚠ PROVISIONAL`/`🔒 LOCKED` markers are
  flagged in the dry-run report for the owner to resolve (confirm which text
  is canonical) rather than the importer guessing.

- **No import of `GM.md`'s or `GMTestingOGFile.md`'s GM-private
  scheduled-arc material** (future plot beats, awakening trigger conditions
  not yet fired). Only played, locked chapters and their resulting state are
  imported. GM-private future material stays in markdown, read by the owner
  directly, until StoryForge has a place to hold GM-private-only story
  content — which this change does not add.

- **No changes to `canon_exceptions`.** NarutoLarp's `canon-exceptions.md`
  (ratified universe-level departures from Naruto canon) is not the same
  concept as the `canon-exceptions` capability's `canon_exceptions` table
  (a per-entity/capability rule-flag override record created from a
  validator/Gatekeeper override action). This import folds
  `canon-exceptions.md`'s content into the Naruto universe version's
  `progression_config`/schema notes instead of writing `canon_exceptions`
  rows — there is no prior flag or verdict for those rows to override.

- **No local-model dependency.** This change is independent of
  `fully-local-deployment`; the import writes rows directly and does not
  call any AI role. It works the same whether the resulting story's
  `model_config` is local or hosted.
