## Context

`NarutoLarp/` is a played campaign, never run through StoryForge, structured
as:

- `OGFile.md` — 46 chapters of transcript. Each chapter: `# Chapter N — Title`,
  a Player Choices section, a Reality Check (OOC adjudication), narrative
  prose, a `STATUS` markdown table (`PC | Chakra | Condition | Location`),
  an Options list, sometimes image-gen prompts. A handful of chapters contain
  inline struck-through retcons or `⚠ PROVISIONAL`/`🔒 LOCKED` markers.
- `entities/characters/*.md` (9 files, `_TEMPLATE.md` defines the shape) —
  chakra pool + band thresholds, a jutsu table (`Jutsu | Class | Status |
  Notes`, status one of Theoretical/Developing/Mastered), relationships,
  a GM-private awakening condition.
- `entity-history.md` — an append-only `[Ch#] Entity — change (source line)`
  ledger, already structurally identical to StoryForge's `entity_history`
  semantics.
- `rules/{universe,progression,chakra-tracking,house-rules}.md` — the
  Naruto-specific instantiation of a generic progression system: five
  depletion bands on an abstract chakra pool, five technique cost tiers, and
  a three-rung capability ladder (Theoretical → Developing → Mastered) gated
  by narrative cause, never granted on request.
- `canon-exceptions.md` — ratified, numbered departures from Naruto canon
  (not the same concept as the `canon-exceptions` capability's
  `canon_exceptions` table — see proposal Non-goals).
- `chapters/state-at-0..7.md` and `chapters/index.md` — stale past chapter 7;
  **not used as an import source**, see D2.

StoryForge's target shape (already shipped, Phases 1–2):
`universe_versions.entity_schema`/`progression_model`/`progression_config`,
schemaless `entities.data` validated against the pinned schema,
append-only `entity_history` with strict-diff conflict detection (a diff's
`from` must match the entity's current value or it is rejected as stale), and
`chapters.prose`/`turn_number` (`image_prompts` exists on the table but this
import leaves it unset — see task 2.2's note: no `campaign-import` spec
scenario requires it, and every chapter's image-gen section, where present,
is left embedded in `prose` verbatim along with Player Choices/Reality
Check/Options rather than extracted into separate structured records for
no spec-mandated benefit).

## Goals / Non-Goals

**Goals**
- A `campaign-import` capability that, given a campaign folder matching this
  shape, produces a `universe_versions` row, seeded `entities`, a full
  `chapters` backfill, and a replayed `entity_history` ledger — all
  read-only against the source markdown, all owned by the invoking user.
- A dry-run report before any write: chapter count, entities found,
  unresolved provisional/retcon markers, and any STATUS-table parse
  failures, so 46 chapters don't get committed to history sight-unseen.
- Chronological replay: parse each chapter's STATUS table into diffs and
  apply them in publish order, exactly satisfying `entity-state`'s
  stale-diff rule rather than being exempted from it.

**Non-Goals**
- Bidirectional sync, a general markdown-format spec, resolving
  retcons/provisional markers automatically, importing GM-private future
  material, writing `canon_exceptions` rows, any dependency on
  `fully-local-deployment`. See proposal Non-goals for the full list and
  rationale.

## Decisions

### D1 — A Naruto `universe_version`, not per-story ad hoc config

`entities/characters/*.md` + `rules/*.md` become one `universe_versions` row:

| NarutoLarp concept | `entity_schema` primitive |
| --- | --- |
| Chakra pool + band thresholds | `resource` (current/max, with the five band thresholds carried in the resource's config rather than hardcoded — `entity-schema`'s validator dispatches on primitive type only, so band semantics live in data, not engine code) |
| Jutsu table (`Jutsu \| Class \| Status \| Notes`) | `capability_list`, one list per character entity |
| Relationships | `relationship_map` |
| Village/Rank/Age/Clan, appearance, personality | `string`/`text`/`enum` fields per `_TEMPLATE.md`'s sections |
| Awakening condition (GM-private) | **not imported** — see proposal Non-goals; StoryForge has no GM-private-only field today |

Built once as a Naruto universe, versioned per `universe-versioning`, so a
continued NarutoLarp story and any *new* Naruto story both pin the same
universe rather than each getting a bespoke schema. This is the direct
answer to the owner's stated goal of starting fresh LARPs in the same style,
not just resurrecting this one story.

**Alternative considered:** seed the Naruto schema directly into the
story's `entities`/`chapters` with no `universe_versions` row at all (treat
it as a one-off, Phase-1-style schemaless story). Rejected: it would satisfy
"continue this story" but not "start new LARPs with the same style/system,"
which is stated as an explicit second goal, and it discards
`universe-versioning`'s upgrade path for no benefit.

### D2 — Progression model mapping: `ability_unlock` needs a smaller lifecycle, so extend the dispatch table rather than force-fit

The `progression-models` capability's shipped `ability_unlock` model enforces
`proposed → developing → available → mastered | lost | sealed`. NarutoLarp's
house rule is a three-rung ladder: `Theoretical → Developing → Mastered`,
with advancement gated by an explicit narrative cause (training, forced by a
fight, near-death, discovery, bloodline-trigger) — never granted on request.

Force-fitting NarutoLarp's three rungs onto the five-rung model by aliasing
(`Theoretical` = `proposed`, skip `available`, `Mastered` = `mastered`) would
silently misrepresent the house rule: `ability_unlock`'s `developing →
available` transition has no NarutoLarp equivalent, and collapsing it loses
the "narrative cause required" gate NarutoLarp actually enforces at
`Theoretical → Developing`.

Instead, this change registers a new progression model,
`gated-capability-ladder`, in the same dispatch table — additive per
`progression-models`' own contract ("adding a model is additive; no existing
caller of `resolveProgressionModel` requires modification"). It enforces
`theoretical → developing → mastered | lost` and requires a
`progression_config`-declared cause tag on each transition (matching
NarutoLarp's five cause categories), rather than accepting any transition
unconditionally the way `none` does.

**Alternative considered:** reuse `ability_unlock` and simply never use its
`available` state. Rejected: `ability_unlock`'s spec defines the lifecycle
as exactly those five states with no `available`-skipping scenario covered,
so a capability sitting permanently between `developing` and `mastered`
with no `available` transition ever taken is untested behavior, not a
supported one. A new model is a smaller, spec-honest change than bending an
existing one silently.

### D3 — Chronological replay, not a bulk state dump

`entity-state`'s diff-application rule rejects a diff whose `from` doesn't
match the entity's current value. This change honors that rule rather than
special-casing import as an unchecked bulk load:

1. Seed each entity's baseline `data` from its `entities/characters/*.md`
   sheet, taken as chapter-0 starting state (the sheet's "Current State"
   section, cross-checked against `chapters/state-at-0.md` where it exists).
2. Walk `OGFile.md`'s 46 chapters in order. For each, parse its `STATUS`
   table into one diff per changed field per entity (`from` = the entity's
   state after the previous chapter's diffs, `to` = this chapter's table
   value).
3. Apply diffs chapter by chapter, in order, through the same
   diff-application path `entity-state` already specifies — so a
   parse mistake surfaces immediately as a stale-diff rejection instead of
   silently landing wrong, and the resulting `entity_history` ledger is
   real history, not a synthetic single bulk row.

**Why not trust `entity-history.md` or `chapters/state-at-N.md` directly:**
both are confirmed stale past chapter 7 (research finding: `state-at-N.md`
stops at chapter 7 of 46; `entity-history.md`'s own backfill lags similarly).
`OGFile.md`'s STATUS tables are the only source confirmed current through
chapter 46, so they are the parse target; `entity-history.md` is used only
as a cross-check/citation aid for chapters 1–7 where both exist.

**Alternative considered:** write one `entity_history` row per entity
summarizing net change from chapter 0 to chapter 46. Rejected: this
satisfies "continue the story" but destroys the per-chapter history the
engine's rollback/audit model depends on, and it cannot detect the
mid-campaign inconsistencies the source repo's own `audit/inconsistencies.md`
and `audit/dead-canon.md` already flag — a chronological replay surfaces
those as parse-time conflicts instead of hiding them in a single diff.

### D4 — Chapter parsing is a fixed-shape parser, not an AI-extraction call

Per constraint #6/#7 in this project's working notes, any AI role must
declare a role from the role table and parse structured output through Zod.
This importer makes **no AI model calls at all** — it is a deterministic
markdown parser (chapter-boundary regex on `# Chapter N — Title`, section
splitting on the known H2 headers, table parsing on the `STATUS` block's
fixed columns) with Zod validation on the *parsed* output before it's
written, not on a model response. This is a deliberate difference from
StoryForge's normal extraction path (`extractor` role,
`chapters.extraction_status`): NarutoLarp's STATUS tables are already
structured data authored by a human GM, not prose requiring inference, so
running them through an LLM extractor would add a failure mode
(hallucinated/misparsed values, one retry then a typed error) for no benefit
over a direct parser. If a chapter's STATUS table is malformed or missing,
the importer reports it in the dry-run output as unparseable rather than
guessing via a model call.

**Alternative considered:** route each chapter through the existing
`extractor` role to produce diffs, matching the live turn loop's own
extraction path exactly. Rejected for this one-time backfill: it would
introduce model cost and non-determinism into a mechanical parsing job with
a fixed, known input shape, and constraint #2 ("never block publication on
extraction") doesn't apply here since nothing is publishing live — there is
no "await the AI" step this needs to be async around.

### D5 — Retcons and provisional markers are surfaced, not resolved

Chapters with `~~struck-through~~` retcon markers or
`⚠ PROVISIONAL`/`🔒 LOCKED` inline callouts are parsed as: use the
non-struck-through / `🔒 LOCKED` text as canonical, flag the presence of a
retcon/provisional marker in the dry-run report by chapter number, and
proceed. The owner reviews the dry-run report and can re-run against a
manually cleaned copy of a flagged chapter if the automatic resolution
picked the wrong text. This is explicit in the proposal's Non-goals; it is
called out again here because it is the one parsing decision most likely to
produce a silently wrong import if skipped.

### D6 — Invocation surface: owner-only server action, not a public route

This capability reads arbitrary local markdown from disk and writes
directly into `entities`/`entity_history`/`chapters`/`universe_versions` on
behalf of the caller — it is invoked as an authenticated server action
(or an equivalent local script run by the owner), gated to the story
owner exactly as manual entity edits already are per `entity-state`'s
"performed by that entity's controller, or by a user holding role `owner`
or `gm`." No new RLS policy is needed: every write goes through the same
tables and the same `story_members`-gated policies already enforced today.
The dry-run report requires no write access at all and can run read-only
against the markdown folder before any table is touched.

## Risks / Trade-offs

- **Parser brittleness against 46 chapters of hand-written markdown that
  isn't perfectly uniform** (confirmed: "Options" vs "Options — End of
  Chapter N," occasional intro blocks before Player Choices). Mitigation:
  the dry-run report surfaces every chapter it couldn't confidently parse
  by number, so gaps are visible before any write rather than silently
  skipped or guessed.

- **`gated-capability-ladder` is a new progression model added to a
  dispatch table that currently has two entries.** Risk of under-testing a
  new model relative to `none`/`ability_unlock`'s existing coverage.
  Mitigation: task list includes the same structural-dispatch proof
  `progression-models` already requires (turn loop, entity write path, and
  context assembly run this model with no engine code naming it).

- **Combat chapters that pause mid-fight (`⏸ COMBAT PROMPT`) split a fight's
  resolution across two chapters.** Mitigation: this is not an error state
  for import — each chapter's STATUS table is parsed independently in
  sequence regardless of whether a fight resolves within one chapter or
  spans several; the diff-chain replay (D3) handles this identically to any
  other chapter boundary.

- **GM-private awakening conditions and scheduled-arc material
  (`GM.md`, `GMTestingOGFile.md`) have no destination in StoryForge's schema
  today.** Mitigation: explicitly not imported (proposal Non-goals); the
  owner continues reading that material directly from markdown until/unless
  a future change adds GM-private story content as a StoryForge concept.

## Migration Plan

Purely additive: one new `universe_versions` row, seeded `entities`, a
`chapters` backfill, and `entity_history` rows for one story. No schema
migration — every target table already exists.

1. Build the parser and dry-run report against a read-only copy of
   `NarutoLarp/`; iterate until the report shows zero unparseable chapters
   or every gap is an accepted, reported retcon/provisional case.
2. Build the Naruto `universe_versions` row and the
   `gated-capability-ladder` progression model.
3. Run the dry-run report for real, review it.
4. Run the writing pass: create the story pinned to the Naruto universe
   version, seed entities, replay all 46 chapters' diffs in order, backfill
   `chapters` rows.
5. Spot-check the resulting story against `OGFile.md`'s chapter 46 STATUS
   table and against `entity-history.md`'s chapters 1–7 as a cross-check.

**Rollback:** the import writes only new rows scoped to one new story and
one new universe/version; deleting that story (cascading its `entities`,
`entity_history`, `chapters`) and the universe version fully reverts it,
same as deleting any other story.

## Open Questions

- Whether `chapters/index.md`'s line-range map (accurate for chapters 1–7
  only) is worth using as a cross-check for the first 7 chapters' parse
  output, or skipped entirely in favor of parsing `OGFile.md` uniformly for
  all 46. Leaning toward the latter for parser simplicity; not locked here.
- Whether the dry-run report should be a CLI script output or a page in the
  app — a CLI script is simpler and matches this being a one-time,
  owner-run operation rather than a recurring product feature; left to
  tasks.md to decide alongside the actual parser implementation.
