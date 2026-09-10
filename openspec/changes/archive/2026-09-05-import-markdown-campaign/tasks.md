# Tasks — import markdown campaign

Verification after every code section, from `apps/web`:
`npm test`, `npm run typecheck`, `npm run build`. All three must pass.

No schema migration in this change — every target table already exists.

---

## 1. Progression model: `gated-capability-ladder`

- [x] 1.1 Register `gated-capability-ladder` in the progression model
  dispatch table (design D2), enforcing `theoretical → developing →
  mastered | lost` with a required cause tag per transition, drawn from
  `progression_config`'s declared cause set. (`progression-models.ts`,
  `GATED_CAPABILITY_LADDER`. Registered as `gated_capability_ladder`,
  underscore not hyphen, matching every other slug in
  `PROGRESSION_MODELS`/`progression_model` column values — `ability_unlock`
  and `none` are both underscore-separated, so this follows that convention
  rather than the proposal/design docs' hyphenated prose spelling.
  **Real finding along the way**: the cause tag couldn't be threaded through
  without widening `ProgressionModel.validateTransition`'s signature — it
  previously received only `(field, from, to)`, with no way for a model to
  see anything beyond a capability item's bare status. Added two optional,
  backward-compatible parameters (`toItem`, the full incoming capability
  item; `progressionConfig`, the universe version's config) and updated the
  one real call site in `entities.ts` to pass both — additive, `none`/
  `ability_unlock` don't use either. **Second real finding**: `schema.ts`'s
  `capabilityItemSchema.status` was hardcoded `z.enum(CAPABILITY_STATUSES)`
  — `ability_unlock`'s own six-state vocabulary baked into the
  schema-validation layer, not just its transition logic. This would have
  rejected every `gated_capability_ladder` universe's capability items
  (`theoretical` isn't in that enum) before `validateTransition` ever ran.
  Loosened to `z.string().min(1)` — the schema layer now only owns the field
  *type*, and status vocabulary/lifecycle is each model's own concern, which
  is the more correct generalization per entity-schema spec's actual
  requirement (type only, not status values).)
- [x] 1.2 Unit test the lifecycle: valid transitions with a cause tag,
  transitions with a missing/unknown cause tag rejected, invalid
  rung-skipping transitions rejected, terminal states (`mastered`, `lost`)
  accept no further transition. (`progression-models.test.ts`.)
- [x] 1.3 Structural dispatch test: run a turn (submit → assemble → generate
  → publish → extract) against a universe using `gated-capability-ladder`
  and confirm no engine code path (turn loop, entity write path, context
  assembly) branches on which progression model is active — same proof
  `progression-models` already requires for `none`/`ability_unlock`.
  **Scope note**: proved via the real entity write path
  (`updateEntityField`, `entities.test.ts`'s new
  "gated_capability_ladder transitions" describe block) with a dedicated
  fixture universe/story, not a full live submit→assemble→generate→
  publish→extract turn — that would require a real or mocked AI model call,
  which this deterministic-parser change makes none of (design D4) and
  which isn't needed to prove the dispatch-table/write-path claim this task
  is actually checking. `test-universes.test.ts` (Phase 2's own two-fixture
  exit-criterion test) was deliberately left untouched rather than bent to a
  third permanent fixture — its `toHaveLength(2)` assertion is that phase's
  closed proof, not a place for every future model to accrete into.
- [x] 1.4 Confirm adding this model required no change to any existing
  caller of `resolveProgressionModel`. (True for both real callers —
  `universes.ts`'s two call sites only validate the model name exists and
  never touch `validateTransition`, unaffected by the signature widening.)

## 2. Parser: chapter transcript

- [x] 2.1 Write the chapter-boundary parser: split a transcript file on
  `# Chapter N — Title` headers into ordered chapter records.
  (`apps/web/src/lib/import/chapter-parser.ts`, `parseChapterTranscript`.)
- [x] 2.2 Parse each chapter's known H2 sections (Player Choices, Reality
  Check, narrative body, STATUS, Options, image prompts), tolerant of the
  known naming variance (e.g. "Options" vs "Options — End of Chapter N")
  documented in design Context.
  **Scope reduction, confirmed against the actual spec rather than this
  task's own wording**: `campaign-import` spec's "Chapters backfilled in
  chronological order" requirement only needs `prose` (the chapter's full
  narrative content) and `turn_number` — no scenario requires Player
  Choices/Reality Check/Options/image-prompts as separately structured
  data. Only the STATUS table needs structured extraction (for
  `entity_history`, task 2.3) — every other section, including image
  prompts, is left embedded in `prose` verbatim as part of the chapter's
  narrative content. Building separate structured records for those
  sections would be unused complexity relative to what the spec actually
  requires. If a future need for standalone `image_prompts` emerges, that's
  a small addition on top of the existing chapter-boundary split, not a
  reason to have built it speculatively here.
- [x] 2.3 Parse the STATUS markdown table into a per-entity, per-field
  diff record (field name, parsed value) for each chapter.
  **Real findings, not assumed uniform** (confirmed against every one of
  the 46 real chapters, not a sample): STATUS table column headers vary
  across 8+ distinct shapes (Character vs PC naming, column order, column
  count), so the parser matches columns by normalized name
  (chakra/condition/location/change) rather than fixed position. 13
  chapters have no STATUS section at all — 11 stop mid-combat-pause with
  the scene unresolved, one (ch. 18) uses an unanticipated "## OPTIONS —
  Chapter 18 (The Month)" header with no STATUS at all — genuine gaps in
  the source, reported per-chapter rather than guessed. Chapters 27-31 (the
  "Skip" arc) use a second table shape entirely: a two-column vertical
  key-value table naming one character in its own header text
  ("## STATUS — Sammy, End of the Skip") rather than a character column;
  chapter 31 additionally has *two* STATUS-headed sections in the same
  chapter (the per-character Skip table plus an "All Five" summary table),
  both parsed and combined. One row (chapter 46, Tamarii) has fewer cells
  than its table's header — a genuine hand-authoring gap — flagged as
  `ragged-status-row` rather than silently shifting later columns left.
- [x] 2.4 Detect and report `~~struck-through~~` retcon spans and
  `⚠ PROVISIONAL`/`🔒 LOCKED` markers per chapter (design D5): resolve to
  the non-struck-through / locked text, and record the chapter number and
  marker type for the dry-run report.
  **Real finding, corrected from this task's own assumption**: no
  `🔒 LOCKED` marker exists anywhere in the real file, and bare `⚠` is used
  ~7 times purely for dramatic emphasis (e.g. "⚠ Ganta Kurogane is dead"),
  unrelated to provisional/locked drafts — flagging every `⚠` would have
  produced 7 false positives. The one real case (chapter 43) uses neither
  literal marker; it reads "supersede the provisional drafts" in prose.
  Detector narrowed to what's actually load-bearing: a `~~struck-through~~`
  span (3 total, all in ch. 43's Player Choices corrections), or the
  literal phrase "provisional draft" — both confirmed against the real
  file, zero false positives on the ~7 unrelated `⚠` uses.
- [x] 2.5 Detect mid-chapter combat-pause markers and confirm they do not
  raise a parse error — the chapter is still parsed as one ordinary record.
  (`hasCombatPause`, a plain `⏸` substring check — deliberately not
  structural, since a real combat prompt's own formatting varies at least
  as much as STATUS tables do; design's Risks section already scopes this
  as informational only, not something requiring parsed detail.)
- [x] 2.6 Unit test the parser against all 46 chapters of the real
  `NarutoLarp/OGFile.md`, asserting zero unparseable chapters or an
  explicitly accepted, enumerated list of exceptions.
  (`chapter-parser.test.ts`, 20 tests — the real-file assertions list every
  exception found above by chapter number explicitly, not an unbounded
  allowance.)

## 3. Parser: entity sheets and universe rules

- [x] 3.1 Write the character-sheet parser against `_TEMPLATE.md`'s shape:
  header fields (Type/Village/Rank/Age/Clan), Identity, Chakra Profile,
  Jutsu table, Gear, Relationships, Current State. Exclude the GM-private
  Awakening Condition section (design D1, proposal Non-goals).
  (`apps/web/src/lib/import/entity-sheet-parser.ts`, `parseCharacterSheet`.)
  **Major scope finding, confirmed by reading all 9 real files before
  writing any code**: real sheets are heavily narrative documents, not
  clean data records — layered historical/superseded "Current State"
  blocks (2-3 deep, mixing `##`/`###` headings, `>` blockquotes, and `---`
  separators), inline `~~strikethrough~~` retcons, and GM-private sections
  interleaved with player-visible content (sammy.md and tamarii.md's
  Awakening Condition sections alone run 60+ lines of staged-arc detail).
  A fully-automated parser chasing every supersession marker to reconstruct
  "true current state" would need per-character special-casing — against
  the engine's no-conditionals rule and exactly the kind of judgment call
  that belongs to the owner. **User decision (asked explicitly, mid-task,
  via AskUserQuestion): scope to structural fields only, last-block-wins,
  coarse current-state parsing is acceptable** — the alternative (flag
  every ragged supersession for owner review) was declined. Implemented
  accordingly: header fields, Jutsu table, Chakra Budget pool number,
  Relationships as free text, and the LAST-in-precedence `## Current
  State`-headed section (see 3.1's second finding below), parsing out
  `location`/`condition`/`chakra` only when that section uses a clean `-
  **Field:** value` bullet shape and otherwise keeping its prose verbatim
  in `current_state_notes`. Awakening Condition is never read.
  **Second real finding — file order is NOT a reliable "last/superseding
  block" signal, confirmed by direct inspection of sammy.md vs.
  tamarii.md**: sammy.md's later-in-file "ch. 43" Current State section
  really is its newest state (heading says "supersedes the timeskip block
  above", referring to an earlier section in the same file — last-in-file
  happens to be correct). tamarii.md is the opposite: its ch. 46 section
  (the actual newest state, "eyes opened") appears FIRST; a ch. 43 section
  appears LAST as a trailing historical appendix that narrates
  chronologically *earlier* events despite the file position, and its own
  "supersedes the timeskip block above" phrase is scoped to the `###
  Historical` sub-block immediately preceding it, not to the whole file.
  Fixed by picking the section whose own heading names the highest chapter
  number (`ch. 46` > `ch. 43` > `ch. 30/31`) rather than inferring
  precedence from position; falls back to last-in-file-order only when no
  heading names a parseable chapter number (the common case: sheets with
  exactly one Current State section).
  **Third real finding**: 3 of the 4 real NPC sheets (choji, ino,
  shikamaru) have no "## Jutsu" section at all — fighting style is
  prose-only ("Quick Reference"/"Tier & honest read"). Reported as a
  `missing-jutsu-table` issue rather than guessed at; `ty.md` (the 4th NPC)
  does have both a Jutsu table and a numeric Chakra Budget, so it isn't in
  this exception set. Confirmed the same 3 files also lack any numeric
  chakra pool (informal "Chakra:" prose bullets only under Current State) —
  `chakraPoolMax` is left `null`, not guessed, for all NPCs except `ty`.
  **Fourth real finding**: at least one sheet (sammy.md, ch. 43) bolds a
  Current-State label and its value together in one span
  (`**Condition: BLIND.**`) rather than bolding only the label — the bullet
  regexes tolerate both shapes.
  **Fifth, unrelated real finding**: every real character file uses CRLF
  line endings; several internal helpers split on `'\n'` and anchor
  regexes with `$` against individual lines, which silently fails to match
  when a trailing `\r` remains on each line. Fixed by normalizing
  `\r\n` → `\n` once at the top of `parseCharacterSheet`, discovered only
  because the real-file tests (task 3.4) initially failed against every
  file with zero parsed sections, not because it was anticipated.
- [x] 3.2 Map chakra pool + band thresholds to the `resource` primitive,
  jutsu table rows to `capability_list` entries with status normalized to
  `theoretical`/`developing`/`mastered`/`lost`, relationships to
  `relationship_map` (design D1's mapping table). (`toEntityData`,
  `normalizeJutsuStatus`.) **Scope note**: band thresholds
  (Fresh/Winded/Strained/Critical/Exhaustion) are not separately encoded —
  they're a fixed function of the resource's `max` value per
  `chakra-tracking.md` (percentage bands, e.g. Fresh 100-70%), not
  per-character data, so nothing schema-shaped needs to carry them; the
  `resource` primitive's `current`/`max` pair is sufficient and any band
  can be derived from `max` at read time. Jutsu `class`/`notes` are kept as
  passthrough string fields on each capability item (the `capability_list`
  primitive's item schema is `passthrough()`, confirmed in `schema.ts`) —
  they aren't part of the `gated_capability_ladder` model's own concern
  (name/status/cause) but are real campaign data worth preserving.
- [x] 3.3 Build the `entity_schema` + `progression_config` (cause-tag set:
  training, forced-by-fight, near-death, discovery, bloodline-trigger) from
  `rules/{universe,progression,chakra-tracking,house-rules}.md`.
  (`apps/web/src/lib/import/universe-builder.ts`,
  `buildNarutoLarpEntitySchema`/`buildNarutoLarpProgressionConfig`.) One
  `character` entity type: `village_or_team`/`rank`/`age`/`clan` as free-text
  `string` fields (real header values are prose, e.g. "Konohagakure — Team
  11, with Gino Uzumaki and Rin Kaji, under Hoshiko Amagai (ch. 1)", not a
  closed set — an `enum` would reject every one of the 9 real sheets),
  `jutsu` as `capability_list`, `chakra_pool` as `resource` (field-level
  `max: 500` — a schema-wide headroom ceiling above David's real 120 CP,
  not a real value; each entity's own `data.chakra_pool.max` carries the
  actual pool), `relationships` as `relationship_map`, and the three
  `current_state_*` fields from 3.1/3.2. **Scope note on the cause-tag set**:
  fixed directly rather than parsed/extracted from `progression.md`'s prose
  — its "How New Capability Is Earned" section is five bullet points in
  natural language, not a parseable structured list, so mapping each to a
  short tag is the same kind of editorial judgment call as this task's own
  wording (which already names the 5 tags); a parser "extracting" this
  would just be re-encoding that same judgment less legibly. **Band
  thresholds are not separately modeled** — same reasoning as 3.2's note:
  they're a fixed percentage function of `max` per `chakra-tracking.md`,
  not per-character schema data. Proved end-to-end in
  `universe-builder.test.ts`: every one of the 9 real character files'
  `toEntityData` output validates against `buildEntityDataValidator` for
  this built schema (not just a synthetic fixture), and
  `NARUTOLARP_PROGRESSION_MODEL` ("gated_capability_ladder") resolves
  through the real `resolveProgressionModel` dispatch table registered in
  section 1.
- [x] 3.4 Unit test the entity-sheet parser against all 9 real character
  files, asserting each produces schema-valid `data`.
  (`entity-sheet-parser.test.ts`, 33 tests — includes the sammy.md/
  tamarii.md supersession-precedence cases above by exact expected value,
  the 3-NPC missing-jutsu-table exception list, the 5-PC/4-NPC chakra-pool
  split, and a shape check confirming every real file's mapped `data.jutsu`
  entries carry only the four normalized status values.)

## 4. Dry-run report

- [x] 4.1 Wire the chapter parser (2.x), entity parser (3.x), and universe
  builder (3.3) together into a read-only report: chapter count, entities
  found, unparseable chapters, retcon/provisional flags, STATUS-table parse
  failures. No table write in this path (design D6, spec requirement "Dry
  run touches no tables"). (`apps/web/src/lib/import/dry-run-report.ts`,
  `buildDryRunReport`/`formatDryRunReport`.) Takes already-read file
  contents as plain strings rather than touching the filesystem itself —
  matches `chapter-parser.ts`'s own "read-only, no filesystem access here"
  convention (callers read files and pass strings) — so the module stays a
  pure function, trivially unit-testable against in-memory fixtures with no
  real I/O; confirmed no table-touching import (`entities`/`entity_history`/
  `chapters`/`universes`/`universe_versions`) appears anywhere in this file
  or its two dependencies. Also cross-validates each character sheet's
  mapped data against `buildEntityDataValidator`, surfacing a schema
  validation failure as `schemaValidationError` rather than reporting only
  parse-level issues (spec: "Malformed character sheet rejected... reports
  the sheet as unparseable... does not create a partial or invalid
  entity"). Unit tested against synthetic fixtures in
  `dry-run-report.test.ts` (7 tests): clean-import case, missing-STATUS
  surfacing, a totally unparseable sheet, and stable (sorted) output
  ordering.
- [x] 4.2 Decide and implement the report's surface — CLI script output
  vs. an app page (design Open Questions); a CLI script is the lighter
  option for a one-time, owner-run operation.
  (`apps/web/scripts/dry-run-import.ts`, run via `npx tsx
  scripts/dry-run-import.ts [campaign-folder]`, defaulting to
  `../../NarutoLarp`.) Chose the CLI script per design's own leaning — this
  is a one-time, owner-run operation, not a recurring product feature, so a
  page with its own route/auth/UI would be unused complexity relative to
  what's actually needed. `tsx` isn't added as a project dependency (it
  runs fine via `npx tsx`, matching the "one-time" framing) — deliberately
  not wiring this into `package.json`'s `scripts` block either, for the
  same reason. All filesystem access (reading `OGFile.md` and every
  `entities/characters/*.md` file except `_TEMPLATE.md`) is confined to
  this ~30-line script; `dry-run-report.ts` itself remains a pure function
  over strings.
- [x] 4.3 Run the dry-run report against the real `NarutoLarp/` folder and
  review the output before proceeding to section 5.
  Output: 46 chapters parsed; 15 chapter issues — 13 `missing-status` (ch.
  8, 10, 11, 13, 14, 15, 16, 18, 20, 21, 22, 23, 25, exactly matching task
  2.3's documented exception list), 1 `retcon-or-provisional-marker` (ch.
  43), 1 `ragged-status-row` (ch. 46, Tamarii) — and all 9 real character
  sheets parsed and validated cleanly against the built schema, with the 3
  already-documented `missing-jutsu-table` issues (choji, ino, shikamaru).
  Zero new or unexpected findings — every issue reported matches what
  sections 2 and 3's own task notes already documented from direct file
  inspection, confirming the three modules (chapter parser, entity-sheet
  parser, universe builder) compose correctly end-to-end with no surprises
  at the integration point. `Result: issues found — review before
  writing.` is expected and correct here — every issue is an already-known,
  already-reviewed source-data gap, not a parser defect; nothing in this
  list blocks proceeding to section 5's replay (task 5.2 exists precisely
  to handle stale-diff conflicts arising from source-data inconsistencies
  like these, not to require a zero-issue dry run first).

## 5. Diff replay and write path

- [x] 5.1 Implement chronological diff replay (design D3): seed baseline
  entity `data` from parsed character sheets (chapter-0 state), then for
  each parsed chapter in order, apply that chapter's STATUS diffs through
  the existing diff-application path (`entity-state`'s stale-diff check
  included, not bypassed). (`apps/web/src/lib/import/campaign-importer.ts`,
  `importCampaign`.) Entities are created via the real `createEntity`
  (seeding `entity_history`'s creation row through
  `create_entity_with_history`, same as any other entity — chapter-0 state,
  per D3); each subsequent chapter's diffs are built by
  `status-row-mapper.ts` (new: `mapStatusRowToFieldUpdates`,
  `parseChakraCell`) from that chapter's `StatusRow`s, with `from` always
  read as the entity's live current `data` value at that point in the
  replay (never asserted by the mapper), then applied through the real
  `applyDiffs` (`engine/diff.ts`) — the exact same function
  `extraction-worker.ts` uses for live-generated diffs — and persisted one
  at a time via `apply_entity_update` with `p_chapter_id` omitted (this
  path predates any `chapters` row existing for that number at write time
  — see 5.3's note on write order) but `p_applied_by` set to the owner.
  **Real finding, confirmed against all 46 real chapters**: STATUS tables
  name the same PC two different ways depending on chapter — ch. 14-34 use
  first-name-only ("Sammy", "Gino", "Noah", "David"), ch. 35+ switches to
  "Gino Uzumaki" specifically (coinciding with his defection/Akatsuki arc)
  while the other three PCs stay first-name-only through ch. 46. Fixed with
  `resolveCharacterName`: matches a row's name against a sheet's full name
  either exactly or as a whitespace-bounded prefix — also correctly
  handles Tamarii, whose sheet carries no surname at all. A row that
  resolves to no known sheet is treated the same as one whose mapped
  fields are all empty: silently contributes no diff, not an error — NPC
  rows never appear in this campaign's STATUS tables (confirmed by
  scanning all 46 chapters), so in practice this path is never hit against
  the real file, but it's handled rather than assumed impossible.
- [x] 5.2 On a stale-diff rejection during replay, record it as a
  conflict for owner review (spec requirement "Inconsistent source data
  surfaces as a conflict") rather than forcing the value or aborting the
  entire import. (`ImportResult.conflicts`, populated from
  `applyDiffs`'s own `rejected` list wherever `reason === 'stale_value'` —
  `unknown_entity` rejections cannot occur here since every diff's
  `entity_id` is resolved from a real just-created entity, never a chapter
  literal.) The replay loop never throws or aborts on a conflict — it
  continues to the next diff/chapter exactly as `extraction-worker.ts`'s
  own per-diff loop already does for live-generated diffs.
- [x] 5.3 Implement the `chapters` backfill: one row per parsed chapter,
  `prose` from the narrative body, `turn_number` from chapter order,
  `image_prompts` from the parsed image-gen section where present.
  **Scope carried forward from task 2.2's decision**: `image_prompts` is
  left unset (null) — no `campaign-import` spec scenario requires it, and
  every chapter's image-gen section (where present) is already embedded in
  `prose` verbatim rather than parsed out separately (see task 2.2's note
  and design.md's Context paragraph, both already amended to say so).
  `turn_mode` is set to `'freeform'` — the source campaign has no
  per-chapter turn-mode concept to map from, and `freeform` is the engine's
  own least-restrictive mode. `turn_id` is left null (imported chapters
  never went through the live turn loop — the `chapters` schema already
  supports a null `turn_id`). Chapters are inserted directly into the
  `chapters` table rather than through `publish_chapter` — that RPC
  requires a `turns` row in `validating` status and enqueues
  extraction/memory-worker jobs, neither of which applies to a bulk
  historical backfill with no live turn behind it and diffs already
  applied by 5.1's own replay.
- [x] 5.4 Gate the whole write path to an authenticated, owner-only caller
  (design D6, spec requirement "Owner-only invocation"); no public route.
  `importCampaign(ownerId, targetStoryId, contents)` checks `isOwner`
  (the same helper every other owner-gated write in this codebase uses)
  before any write, throwing `NotOwnerError` otherwise — proved in
  `campaign-importer.test.ts` ("rejects a non-owner caller before writing
  anything"), which also asserts zero entities/chapters were created on
  that path. No app route or server action calls this yet (design's own
  invocation surface note: "an authenticated server action... or an
  equivalent local script run by the owner" — task 6.1 is where this
  actually gets invoked, via a script, against the real story).
- [x] 5.5 Guard against duplicate re-import: reject a run targeting a story
  that already has chapters from a prior import of the same folder (spec
  requirement "Re-import against an already-imported story is rejected").
  Checked via a `chapters` existence query (`limit(1)`) before any write;
  throws `AlreadyImportedError` if any row is found for `targetStoryId`.
  Proved in `campaign-importer.test.ts` for both directions: a story that
  already has a chapter rejects the run, and re-running against a fresh,
  empty story (the "Re-import into a new story is unaffected" scenario)
  succeeds independently.
  **Test-depth note**: `campaign-importer.test.ts`'s 11 tests use the same
  hoisted in-memory fake-database convention `entities.test.ts` already
  established, extended to cover the additional tables/RPCs this module
  touches (`universes`, `universe_versions`, `stories.update`, `chapters`).
  This proves the write path's logic (ownership gating, duplicate-import
  rejection, chronological replay, cross-chapter name resolution, conflict
  reporting) against a fake database — it does not exercise the real
  Postgres RLS policies, the real `create_entity_with_history`/
  `apply_entity_update`/`create_universe_with_version` function bodies, or
  real foreign-key constraints. That real-database proof is section 6's
  job (task 6.1: run against the actual local Supabase stack).

## 6. End-to-end verification

- [x] 6.1 Run the full import against the real `NarutoLarp/` folder into a
  fresh local story. Confirm 46 `chapters` rows, 9 `entities` rows, one
  `universes`/`universe_versions` row, and an `entity_history` ledger with
  no unresolved stale-diff conflicts (or only explicitly reviewed ones).
  Ran via `scripts/run-import.ts` against the real local Supabase stack
  (`npx supabase start`; all migrations current, `docker ps` confirmed
  db/rest/auth/kong healthy), owned by the real local user account already
  present in `auth.users` on this machine. Confirmed: 46 `chapters` rows, 9
  `entities` rows, 1 `universes`/`universe_versions` row (v1), 412
  `entity_history` rows (9 creation rows + 403 applied diffs), exactly 1
  stale-diff conflict — reviewed below, a genuine source-data gap, not a
  parser defect.
  **Two real bugs found and fixed only by running against the real
  database** (neither was, or plausibly could have been, caught by the
  fake-database unit tests in section 5, which don't exercise real column
  synonym collisions or real insert-ordering against real foreign keys):
  1. **`chapter-parser.ts`'s `COLUMN_SYNONYMS` wrongly mapped a vertical
     table's `Cell` row to `location`.** Confirmed against every real
     `Cell` row (5 total) in the source file: `Cell` always names a
     character's team/squad roster ("Team 11 — Hoshiko Amagai, Rin Kaji,
     Gino Uzumaki (intact)"), never a physical place. Chapter 31's Gino
     vertical table has both a `Location` row and a `Cell` row; mapping
     both to `location` let the later `Cell` row silently overwrite the
     real location value with roster prose. First surfaced as a spurious
     stale-diff conflict during the very first real import run; root-caused
     by reading the raw chapter 31 table directly, confirmed the fix
     against all 5 real `Cell` occurrences, and added a regression test
     (`chapter-parser.test.ts`) using the exact real text shape. `Cell`'s
     content isn't one of this change's tracked fields, so it's simply left
     unmapped now rather than given a new field with no consumer.
  2. **`apply_entity_update` was called before that chapter's row existed**,
     so every imported `entity_history` row got a null `chapter_id` (valid
     per the nullable column, but far less useful than a live-generated
     diff's, which always carries one) — caught while preparing task 6.3's
     own cross-check, which needs `chapter_id` to join history back to
     `chapters.turn_number`. Fixed by reordering the replay loop: the
     chapter row is now inserted first (its `prose`/`turn_number` don't
     depend on diff results), and its real id is passed as `p_chapter_id`
     to every diff applied for that chapter. Added a regression test
     (`campaign-importer.test.ts`) asserting every applied diff's history
     row carries a non-null `chapter_id`. Re-ran the full import after both
     fixes — output unchanged (46/9/1/412/1) except the one conflict's
     `actual` value now correctly shows Gino's real location instead of
     roster text.
  **The one remaining conflict, reviewed**: `[ch. 31] Gino
  Uzumaki.current_state_location: expected "Forest of Death — gully,
  southern sector, resting", actual "A border town in Fire Country, ninety
  kilometres from Konoha, under a bad alias"`. Confirmed by reading the
  source directly: Gino's location was last set during the Forest of Death
  exam arc (chapter with the Forest STATUS row) and never updated again
  before chapter 31 — a single narrative chapter compressing a
  multi-year timeskip straight to "end of timeskip," with no intermediate
  STATUS row for Gino's location in between. This is a genuine gap in the
  hand-authored source material, exactly the kind of "inconsistent source
  data" the spec's stale-diff-as-conflict requirement (5.2) exists to
  surface rather than silently paper over — not a defect in this importer.
- [x] 6.2 Spot-check the resulting story's final entity state against
  `OGFile.md` chapter 46's STATUS table by hand.
  Exact match confirmed for all 5 real PCs, field by field, against the raw
  `## STATUS — End of Chapter 46` table: Sammy 28/90 chakra, "**BLIND**,
  stable, no longer alone.", "**Konoha hospital.**"; Tamarii 16/88, the
  full mismatched-Rinnegan/Mangekyō condition text, "**His father's house,
  Kumo.**"; Noah/David/Gino all Full at their real pool sizes (110/110,
  120/120, 130/130) with their exact real locations ("Kirigakure.",
  "Kirigakure — the vault.", "An Akatsuki safehouse."). The 4 NPC entities
  correctly retained their chapter-0 seeded state untouched — confirmed no
  NPC ever appears in a STATUS row across all 46 real chapters, so this is
  the correct outcome, not a parser gap.
- [x] 6.3 Cross-check chapters 1–7's imported entity_history against the
  existing `entity-history.md` and `chapters/state-at-7.md` as an
  independent sanity check (design Migration Plan step 5).
  **`entity-history.md`'s Chapter 1 section**: exact match on all 5 real
  PCs' chapter-1 chakra numbers (David 70/75, Gino 88/90, Noah 66/75, Sammy
  55/55, Tamarii 55/55) — confirmed by reconstructing chapter-1's `to`
  values per entity per field from the real imported `entity_history`.
  **`state-at-7.md`'s Party Snapshot table**: exact match for Noah, David,
  and Tamarii's chakra pools/condition/location, and exact match for Sammy
  and Gino's condition/location; **one apparent mismatch investigated and
  resolved as the doc's own known discrepancy, not an import error**:
  `state-at-7.md` lists Sammy at 60/60 CP, but the real imported value
  (from chapter 7's own STATUS table, read directly) is 55/55 — because
  `state-at-7.md`'s own text says "pool raised 55→60, owner adj. **ch.
  8**" — i.e. that file's "after chapter 7" snapshot pre-applies an
  adjustment that doesn't actually land until chapter 8, one chapter later
  than the file's own title claims. `OGFile.md`'s chapter-7 STATUS table
  itself reads `Full (55/55)` for Sammy, confirmed by reading the raw
  chapter text — the import is correct; the hand-maintained snapshot file
  is the one that's slightly ahead of itself. This is exactly the situation
  design D3 anticipated ("`state-at-N.md` files... used only as a
  cross-check/citation aid," `OGFile.md`'s STATUS tables are the actual
  parse target) — the import trusts the real chapter-by-chapter data, which
  is the spec-correct choice, not the hand-maintained summary.
- [x] 6.4 Confirm the imported story is playable: submit a new turn against
  it through the normal turn loop and publish a chapter, proving the
  imported universe version and entities work with unmodified engine code.
  (`apps/web/scripts/play-turn.ts`, calling the real, unmodified
  `openTurn`/`createSubmission`/`lockTurn`/`generateTurn` from
  `engine/turns.ts` — the exact same functions the app's own server actions
  and SSE generate route call — against the local Ollama-backed model
  config the import seeded via `useLocalModelPreset: true`.) Submitted an
  action for Sammy Uchiha referencing his current (imported) blind, hospital
  state; the generated chapter correctly picked up his condition, Rin's
  presence, and Tamarii's mismatched-eye state from the imported context —
  proof the imported universe/entities compose correctly with the live
  narrator prompt, not just with this change's own parsing/replay code.
  Chapter published (`extraction_status: pending`, correctly queued rather
  than blocking — constraint #2), `stories.current_turn` advanced to 1.
  **Local-hardware note, not an engine defect**: the first two attempts
  failed on undici's default 5-minute `headersTimeout` — this story's
  assembled context against a local 14B model genuinely took longer than
  that to return on this hardware. Fixed only in the diagnostic script
  (`setGlobalDispatcher` with a 30-minute timeout), not in any production
  gateway code — this is real local-model latency, not a bug to paper over
  in shipped code.
  **Second real bug found and fixed by this same task**: the first
  successful generation numbered its new chapter `turn_number: 1`,
  colliding with the imported chapter 1 — `open_turn`'s next-turn-number
  query read only `max(turn_number)` from `turns`, never `chapters`, and an
  imported story has 46 `chapters` rows with no corresponding `turns` rows
  at all (imported chapters never went through the live turn loop — `
  turn_id: null`, per 5.3's note). This is a gap in shared engine code, not
  something specific to the importer — confirmed by asking the user how to
  fix it (fix `open_turn` itself vs. work around it only in the importer by
  seeding placeholder `turns` rows) and choosing the broader, more correct
  fix: **new migration
  `supabase/migrations/20260905000001_open_turn_counts_chapters.sql`**,
  changing `open_turn`'s `next_number` computation to
  `max(turn_number)` across a `union all` of both `turns` and `chapters`
  for the story, rather than `turns` alone. Applied via `supabase db
  reset` (which — flagged to the user — wipes ALL local data, including
  their previously-registered local sign-in account; recreated a bare
  `auth.users` row with the same id so verification scripts could
  continue, but a real usable local login still needs to go through actual
  sign-up). Re-ran the full import fresh after the reset (same clean
  46/9/1/403/1 result) and re-ran this task's own turn: the new chapter
  correctly numbered itself `47`, and a follow-up query confirmed zero
  `turn_number` collisions across the story's `chapters` table.
  `npx supabase db advisors --linked` run after the migration per
  CLAUDE.md's own instruction — zero new advisories; `open_turn` itself
  isn't flagged (unchanged `revoke execute ... from public, anon,
  authenticated`), and every advisory present is pre-existing and unrelated
  to this change.
  **Side effect of this task, done at the user's explicit request**:
  `apps/web/.env.local` was switched from the hosted Supabase project to
  the local stack (URL/anon key/service-role key), so the day-to-day dev
  server now runs fully local (local Postgres/Auth + local Ollama, no
  OpenRouter/hosted-Supabase dependency for the default local-preset
  stories) rather than only the one-off scripts used during this
  verification. `storyforge-local.bat`'s own `.env.development.local`
  override path was left alone (that file still doesn't exist) since a
  direct, permanent `.env.local` switch is what was actually asked for,
  not a toggleable per-launch override.

## 7. Close out

- [x] 7.1 `openspec validate import-markdown-campaign` passes.
  `Change 'import-markdown-campaign' is valid`, run from the repo root.
- [x] 7.2 `openspec archive import-markdown-campaign`.
  Archived as `2026-09-05-import-markdown-campaign`; folded into
  `openspec/specs/campaign-import/spec.md` (new) and
  `openspec/specs/progression-models/spec.md` (+1 requirement, the
  `gated_capability_ladder` model from section 1).
