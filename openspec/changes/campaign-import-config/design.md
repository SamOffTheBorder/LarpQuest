## Context

Binding brief: `handoffs/2026-11-23-reviewer-campaign-import-config-spec.md`. The accepted readiness note supplies source traces, not additional unresolved choices. Manager decisions replace its proposed block rules and prepared-copy workflow.

Current importer creates a fixed Naruto version (`apps/web/src/lib/import/campaign-importer.ts:240–249`), reads every Markdown/image recursively (`campaign-folder.ts:43–100`), parses raw entity sources (`campaign-importer.ts:279–300`) and independently filters source archives (`public-archive.ts:4–11`). Archive and entity/history SELECT are member-wide. Private-universe documents already exist and are entitled through the exact story pin; use that persistence rather than add a privacy column or put secrets into opaque entity JSON. Build-plan Part 0 and CLAUDE.md constraints remain binding.

All behavior below is proposed, not implemented by this change author. No migration, new package, application UI, model call, database access or campaign-file write occurs during spec authoring.

## Goals / Non-Goals

**Goals:** configure the original campaign folder; retain unconfigured Naruto parsing/output; share read-only preflight; safely partition every sink; preserve private Markdown; import an intentionally empty campaign into a virgin story; produce a reviewable entity/source manifest and actual write counts.

**Non-goals:** raw private-document screen, hidden tracked entities, structured clocks, `canon_exceptions` table changes, arbitrary character-sheet parsing, new progression/dice models, semantic spoiler certification of generated prose, source cleanup/backfill, hosted execution or generation. Manager authorizes later operations separately. Existing append-only history and publication-before-extraction rules are unchanged.

## Decisions

### 1. Configuration is a strict, versioned data contract

Use a new `campaign-import-config.ts` module with exported Zod schema/types. Explicit `--config <path>` resolves relative to invocation cwd and must exist; otherwise detect exactly `<campaign>/storyforge-import.json`. A malformed/unknown-key/unsupported-version config fails before any write/model call, never falls back silently. An absent implicit file selects legacy strategy. The campaign directory argument is mandatory only as currently required by the scripts; preserve their positional defaults. Both scripts accept the same config flag in any position after the script name. Unknown/duplicate/conflicting flags, missing values and surplus positional arguments fail safely. Only the write script accepts `--allow-remote`.

Settled field names and shape (JSON contains data only, no functions, prompts as executable policy or model IDs):

```text
version: 1
universe:
  name: nonempty string
  entitySchema: existing entitySchemaSchema
  progressionModel: registered slug
  progressionConfig: JSON object
  resolutionModel: registered slug
  resolutionConfig: validated by that registered model
allowEmptyTranscript: boolean = false
sources:
  exclude: path-pattern[] = []
  private: path-pattern[] = []
  publicArchive: path-pattern[] = []
  privateLabels: string[] = []
  extraPublicRules: [{ path: relative path, id: stable nonempty unique source id }]
  entitySources: [{ path: campaign-relative exact path,
                    type: character | faction | location,
                    collectiveHeadings: string[] = [] }]
ruleSeverity: { stable-section-id: warn | log | block }
storyDefaults:
  title: nonempty string
  chapterFormat: registered format
  combatPause: registered value
  resourceRegen: registered value
```

All top-level sections except explicitly defaulted source arrays/map and allowEmptyTranscript are required in a configured import; `ruleSeverity` defaults to `{}`. Nested unknown keys fail too. Validate model/setting names via existing registries and field schema rather than duplicating a catalog. Progression config remains the registered model's existing config contract (gated ladder requires nonempty unique string causeTags for this configuration). Reject JSON-nonfinite/unsafe values and duplicate entity-source paths/extra-source IDs; missing selected external sources are errors. Reject unknown severity keys after rule IDs are derived. Do not change existing rule ID generation for the four campaign files.

Path-pattern syntax is deliberately small: portable relative exact paths and directory subtree patterns ending `/**`, which cover all approved decisions. No dependency or expansive glob language is needed. Reject absolute paths, backslashes normalized ambiguously, `..`, drive/UNC paths and malformed wildcard syntax for in-folder selectors. Normalize separators once and use case-consistent portable identities; reject case-colliding source paths on Windows. Directories are matched by path components, not string prefix (`threads/**` never matches `threads-other/`). Wildcard selectors may match nothing; report that fact without failing for future `_retired/` paths. Sources are read from their original location, never a prepared campaign copy.

External public rules are a separate explicit allowlist: resolve `path` from the campaign root (including approved `../gm-rules/...`), realpath-check that result stays within the campaign parent directory, and read only the named Markdown file. Symlinks/reparse paths escaping the allowed parent fail. Do not recurse or follow Markdown links outside the selected set. Archive external rules under stable logical identity `extra-rules/<id>.md`, never unsafe `../` source_path; retain the approved original relative path in public provenance. These sources also undergo marker partitioning; “public” does not override private blocks. External-source selection never weakens exclusion precedence.

**Alternative rejected:** selecting behavior by the folder name/universe name. Dispatch is by config presence/format and declared type/path data only. Legacy functions can retain their fixed existing Naruto mapping without introducing any universe-name conditional.

### 2. One preflight and immutable plan, no second filesystem read

Add `campaign-preflight.ts` and `campaign-cli.ts`. Both scripts load configuration and selected source bytes once, then call the same deterministic preflight. Plan contains mode/config identity, selected inputs, public/private partition, parsed chapters/sheets/entities, merged names/types/provenance, rules and final universe input, per-sink intended records, source/asset counts and safe diagnostics. Freeze or treat the plan as readonly. The write path consumes this exact plan, not reparsed raw files. Include source/config digests in the offline report so Manager can compare the manifest with a later run; no automatic approval database or new gate service.

Configured precedence is: **exclude every sink** → **whole-file private** → **marked private blocks/labels** → remaining public. `publicArchive` bypasses only the conservative basename/cross-reference archive omission; it never bypasses any of those privacy decisions. Whole-file private wins even if a document is also publicArchive. Exclusion wins over private (e.g. all obsidian is excluded even though `_retired/` is listed private defensively).

The configured pipeline is:

```text
load selected bytes + config + explicitly named external rules
→ validate and partition once
→ parse only public transcript/sheets/reference sources
→ build public rules/canon/entities/history payloads/archives/assets
→ preserve private Markdown records with provenance
→ derive IDs, apply severity map, validate all payloads against configured schema
→ report complete sink plan and diagnostics
→ write-only: locality + owner/target eligibility → create/pin/write
```

Before CLI-created story creation, pure preflight must pass and locality must pass. Before compressing or creating a universe for an existing target, owner and target checks must pass. Query target eligibility again immediately before first pin/writes; the existing first-pin RPC remains authoritative for pin provenance. See decision 6 for the no-migration concurrency limit.

Dry-run performs no network, model, storage or database operation. It cannot prove ownership, target eligibility or actual row counts; label those as write-time checks. It reports selected/excluded sources and assets, public sources and safe fragment counts, **private document paths only**, public entity manifest (names/types/provenance), rule IDs/audiences/severities, zero chapters or parse errors, intended rows by table and logical private-document count. No private headings, text, names from private sources, ability snippets, config secrets or model prompts appear in report/errors. Private fragment IDs are opaque/ordinal, not secret-heading slugs; raw section headings remain only in private storage. Generic parse diagnostics must be sanitized when they originate in private material.

**Legacy compatibility boundary:** when no implicit/explicit config exists, retain current Naruto schema/name/progression, source selection, private filtering/omission, rule mapping, parser results and dry-run exit for empty transcripts. This does not promise legacy privacy fixes retroactively. Two deliberate operational hardenings apply to all write invocations: locality guard and virgin-target refusal. Document these exceptions to “exactly as today”; preserving unsafe remote writes or a nonempty target is incompatible with binding decisions 8/9. Legacy fixture outputs stay pinned; no configured heading mode is selected accidentally.

### 3. Partition Markdown structurally, preserve the complementary side

Implement `campaign-audience.ts`; keep existing `private-content.ts` legacy exports stable. Reuse Marked tokens and existing filter tests but do not make the legacy filter silently change outputs. Configured partition returns both public Markdown and private records with `{sourcePath, section, ordinal, markdown}`. For wholly private files preserve the entire original Markdown as a private document, without parsing any of it into public records.

Configured private syntax includes existing case-insensitive GM-private marker; private headings at any depth own their descendants to the next heading at equal/shallower depth; a file-leading GM-private banner makes the whole selected Markdown file private; private list items own their continuation/private descendants; bold labels own their associated block until the next peer label/heading; inline marked private tails retain the safe public prefix; paragraphs/blockquote contents follow the existing public-vs-private contrast semantics. `privateLabels` adds exact case-insensitive label matches after Markdown decoration/trailing colon normalization, e.g. “Next, if nobody interferes”. Never infer privacy from `[C]`/`[O]` provenance tags.

For tables, inspect header and each data row separately: a private data row is removed alone and preserved privately, with public header/separator/other rows retained. A private table header makes the whole table private because public columns would be uninterpretable. Handle inline/fenced code deliberately: fenced examples do not become entities or chapter boundaries; do not turn a GM-private heading typed inside a public code example into a real document boundary, but fail closed or partition an explicit private marker in literal content before persisting it publicly. Test and document the chosen literal-block treatment. Do not strip a whole progression ladder for one marked cell/row.

Private source metadata belongs only to the private store; public descriptions/provenance can reference only public headings and safe source identity. Public archives use the already-partitioned public map; do not independently run a second lossy parser and discard private records. Member-approved cross-reference documents such as STATE and canon-exceptions remain public after partition even when they mention GM.md. Links are not permission grants. Do not copy a referenced private document or attach a private linked image merely because a public source mentions it.

**Images:** source exclusion/private path selectors apply to actual asset paths before reading/uploading where possible. Public selected images retain existing asset/storage handling. Excluded images go nowhere. Whole-file private images are **omitted**, reported by path only, never placed in `story-import-assets` or its ledger and never embedded in public canon/archive payloads. A private Markdown fragment does not automatically authorize a linked file: each asset must independently pass selection/audience. There is no supported GM-only image store within this scope. `campaign-supplemental.ts:67–91` plus `supabase/migrations/20260906000003_campaign_import_sources.sql:45–65` show member-wide asset reads; preserving private image bytes there would be unsafe. Nearest safe alternative under “no migration”: omission with a diagnostic; originals stay on disk. GM reference **documents** are Markdown, so this does not block the approved HxH sources.

### 4. Persist private documents through existing universe creation

Build public `canonBible` from all selected public rule and reference documents needed for the campaign, including external universal rules and sanitized public entity source text. Build `privateCanonBible` with deterministic `source_documents` records from decision 3, retaining exact original paths and section headings privately. Continue to apply existing canon-exception rule audience/severity policy; a configured public archive copy does not make its validator checks member-visible. Explicit GM-private fragments remain private regardless of source audience.

Call existing createUniverse once with configured schema/name/progression/resolution, public rules and both canon inputs, story modelConfig, budget guard and usage recorder. No new AI call site: summarizer handles public/private compression independently, Zod parses results, each attempt writes usage. Current code may return null compressed output after StructuredOutputError (`engine/universes.ts:215–243`); importer must detect missing required compressed forms after creation and report incomplete import rather than claim complete canon. Transport/timeout/auth/budget errors propagate through the existing path, no provider switch, silent paid fallback or automatic retry of a partially written target. Raw private documents remain intact even if compression is absent/partial. A compression failure can leave created records; stop and report actual counts/phase, never delete.

Reuse `universe_version_private` and atomic audience save/first-pin RPCs. Existing RLS restricts raw private rows to universe owner or entitled owner/GM at exact story pin and current source ownership; service reads use existing protected helpers. No new table/column/RLS or client reader. Public universe version, entity data, creation-history diffs, archive rows and asset metadata must contain only public partition. Private NPC names/data never appear as entities/history. A future reveal must be a separately authorized public entity creation, not a source-import backfill in this change. Raw private reading in UI is deferred; owner/GM database entitlement exists but no new screen is promised.

### 5. Format-driven headings and safe provenance

For configured `entitySources`, the declared source type is authoritative. Recognize numbered H2 entries carrying `[C]`, `[C?]` or `[O]` (including backtick decoration), and tagged H3 people. Existing supported bold definitions/rosters and unnumbered named headings remain recognized where unambiguous. Strip leading sequence designator and final provenance tag from display name; preserve them, the public original heading and sourcePath in entity data. The smallest schema-compatible representation is an appended provenance stanza in public `description`; do not add an undeclared object field that existing strict schema validation rejects. Dry-run exposes the same safe provenance. Private labels/subheadings are partitioned first.

`collectiveHeadings` declares exact cleaned headings in NPC sources as faction entries. All other tagged NPC headings use character type, including names beginning “The”; locations always remain locations and factions remain factions. No campaign-name list in TypeScript and no plural-name guess to distinguish an individual from a collective. Pair/group headings are retained under their authored names unless existing structural split syntax proves separate named records; English “and” alone is not a reliable person splitter. Keep reference/category headings such as “The fixer”, faction internal reference sections, walks-on rosters and how-to notes from becoming entities without entity evidence. Retain existing alias/aggregate rules and report every merge/drop/ambiguous collective. Manager reviews the full manifest before running import; no guessed total canon-character count is baked into tests.

Configured source dispatch and extra provenance formatting happen inside entity parser/its return data; importer consumes the planned entity data generically. Job 1 must expose parser options and plan payload hooks so job 3 needs no CLI/write-path edit. Legacy parser mode remains unchanged without config.

### 6. Empty transcript, target safety and script defaults

Configured allowEmptyTranscript accepts a valid pre-session transcript with no real chapters and reports exactly “0 chapters”, successful exit. It is not equivalent to ignoring all chapter errors: non-fenced chapter-looking malformed headings (wrong dash, level, missing title/invalid numbering) remain errors. Fenced or inline format examples are not candidate chapters. No fabricated chapter, current_turn change, turn or replay diff is produced for empty input.

Write importer checks ownership, `universe_id`, durable `universe_first_pinned_at` and absence of any chapter, entity or turn. Reject currently pinned, previously pinned-and-cleared, populated or nonzero-current-turn targets before model calls/universe creation. A new story created by the script is eligible only after the same check. Preserve the existing first-pin entitlement RPC. Configuration storyDefaults apply via createStory/setChapterFormat/setCombatPause/setResourceRegen **only to a CLI-created story**; a supplied target's title/settings/model_config remain intact. Import still pins its new universe. Thus in configured mode do not unconditionally set chapterFormat on a supplied target; legacy unconfigured behavior stays pinned by fixtures.

Read actual Supabase URL resolved for service writes; accept literal localhost, 127.0.0.0/8, ::1 (including URL bracket handling) with HTTP(S), reject lookalikes, credentials/userinfo tricks and non-loopback hosts unless --allow-remote. Parse URL instead of substring matching; no DNS/network call. Check before story creation. --allow-remote bypasses locality only, never owner/target/privacy/preflight approval. Print safe host/locality decision, no tokens/URL credentials. Existing CLI user UUID is operator-supplied; this change does not make it a public authenticated endpoint.

**No-migration concurrency boundary:** preflight emptiness checks plus current pin RPC cannot atomically lock out a simultaneous entity/turn creator: RPC checks lifetime pin/chapters, not all new constraints (`campaign-importer.ts:425–433`; migrations `20261122000005_first_universe_pin.sql`, `20261122000006_universe_first_pinned_at.sql`). Under the binding no-migration scope, use a staging target accessible only to its owner, no active turn, no concurrent import/writer; recheck before pin, then refuse on drift. Do not claim race-proof database enforcement. If Manager requires that stronger guarantee, it needs a later authorized transactional RPC migration; it is not silently included here.

### 7. Counts and failure reporting

Success prints story ID/universe ID and actual deltas for stories, story_members, universes, universe_versions, universe_version_private, entities, entity_history, chapters, story_import_sources, story_import_assets, storage objects and usage_log (including failed billed attempts). Also print logical rule/private-document counts distinctly from table rows. An existing target produces zero story/membership creations. Zero chapters still produces one entity creation history per entity and no replay history. Capture write outcomes and scoped before/after counts with existing APIs; global counts alone are unreliable with other jobs. Do not print payloads, private entity IDs/names or credentials in counts/errors. On failure report phase, known IDs and confirmed partial writes; if a count query itself fails, mark count unknown, never zero or success. No global transaction/deletion rollback is promised.

### 8. HxH configuration to be authored by builder 3

File: `HunterXHunterLarp/storyforge-import.json`; no prepared directory. Values:

- Universe/title: “Hunter x Hunter LARP”; chapterFormat campaign; combatPause before_first_blow; resourceRegen none. Every schema field optional. Location/faction each have optional description and current_state_notes text.
- Progression gated_capability_ladder, causeTags training/real-use/discovery/vow/breakthrough; resolution none/config `{}`; allowEmptyTranscript true.
- Exclude `obsidian/**`, `tools/**`, `visuals/_smoke-test/**`; private `GM.md`, `threads/**`, `entities/npcs/original.md`, `obsidian/_retired/**`; privateLabels `["Next, if nobody interferes"]` in addition to built-in GM-private.
- publicArchive: `canon-exceptions.md`, `STATE.md`, `rules/**`; remaining ordinary safe files retain normal archive inclusion. Exclusion/private always win.
- extraPublicRules: path `../gm-rules/UNIVERSAL_GM_RULES_v2.md`, id `universal-gm-rules-v2`. No traversal beyond this explicitly named file. This adoption is Manager-decided; do not reopen v1/v2 choice.
- entitySources: locations.md→location, factions.md→faction, npcs/canon.md→character (full paths under entities/). Canon collectiveHeadings: “The Spiders (rank and file)”; “The Ten Dons and the Shadow Beasts”; “The surviving Ants: Meleoron, Ikalgo, Colt, Welfin and others”; “The Zodiacs as a body”; “The Kakin princes”. These are configuration data, reviewed against source; original.md stays private and has no entity plan.
- ruleSeverity log for exactly `campaign-source-house-rules-md-tags-used-in-every-world-file`, `campaign-source-house-rules-md-images`, `campaign-source-house-rules-md-check-in`, `campaign-source-universe-md-confidence-report`. Other **45 campaign-file** H2 sections warn, zero block. External v2 adds its own warn sections, so the complete rule total exceeds 49; report subtotals. Ratified numbered canon exceptions retain existing block/GM policy, zero entries now. Do not parse the fenced X-001 example as ratified.

Character fields derived from accepted readiness section 3, all optional (set required false or omit it):

| Primitive | Field keys / limits |
|---|---|
| text | description, quick_reference, identity, ties, money_debts, contacts, category_discovery, aura_appearance, capacity_notes, hatsu_worksheets, skills_without_nen, gear, goals_next_steps, sheet_history, recovery_notes |
| string | hunts, reputation, origin, licence, speciality, current_state_location, current_state_condition |
| number | age; stars min 0/max 3; capacity_used and capacity_available min 0 |
| enum | nen_status: ordinary, nodes_opened, principles_learned, hatsu; nen_category: unknown, Enhancement, Transmutation, Emission, Conjuration, Manipulation, Specialization; aura_band: Fresh, Working, Strained, Spent |
| capability_list | techniques, hatsu (lowercase theoretical/developing/mastered/lost; public cause metadata) |
| relationship_map | relationships |

Labels must be readable sheet labels. No numeric aura resource or private weakness field. Worksheet text retains all ability conditions/prices/range/capacity/known weaknesses; hidden weaknesses stay private documents. No PC sheet is imported; players later use existing forms and GM assigns controllers. No change to app character UI or generalized sheet parser.

### 9. Character sheets and played chapters (added by the Manager 2026-11-23, about 1:22 AM)

Decision 8 assumed no sheets and no chapters. Between 1:01 and 1:14 AM on 2026-11-23 the owner's other session settled session zero in the campaign folder, wrote chapter 1 and four player character sheets. The import must carry them, so two things change. Decision 8's last line ("No PC sheet is imported", "No ... generalized sheet parser") and the non-goal "arbitrary character-sheet parsing" are replaced by this decision for configured campaigns only.

- **Sheets.** New optional `sources.characterSheets`: `{ directory, exclude[], type, preambleField?, sections[{ heading, field }] }`. A new pure module maps each level-two section's public Markdown, verbatim, to a text or string field named in the configuration. This is a section-to-field map, not a parser of the sheet's inner lines: structured fields (age, licence, stars, capability lists) stay empty and are filled in the app. Unmapped sections are reported, never stored. The legacy Naruto sheet parser is not used for configured campaigns.
- **HxH values.** Directory `entities/characters`, exclude `_TEMPLATE.md`, type `character`, preamble to `description`. Mappings: Quick Reference to `quick_reference`; Identity to `identity`; Ties to `ties`; Hunter Standing to `hunter_standing`; Nen Profile to `nen_profile`; Hatsu to `hatsu_worksheets`; Skills Without Nen to `skills_without_nen`; Gear to `gear`; Goals and Next Steps to `goals_next_steps`; Relationships to `relationship_notes`; Secret to `table_secret`; Sheet History to `sheet_history`. Four optional text fields are added to the character type for this: `hunter_standing`, `nen_profile`, `relationship_notes`, `table_secret`. The sheets' Secret sections are player-readable by the folder's own ruling R-005 (a GM-only secret is written nowhere in the folder), so they are public like the rest of the sheet.
- **Chapters.** Configured chapters are inserted as published prose in order and the story's current turn is set to the last one. No status-row replay (that mapper belongs to the legacy campaign), no extraction, no memory or embedding work. Known limit, reported to the owner: the app holds no extracted state or memory summary for imported chapters; the narrator sees them as recent prose and through the archived `STATE.md`.
- **Snapshot.** The campaign folder is live. An import is a snapshot of the folder at one chapter; importing again later means a new story (a used target is never reused).

## Risks / Trade-offs

- Privacy regression across a neglected sink → shared partition payload tests and secret canaries spanning public JSON, data, history arguments, source/image writes, report and compression inputs. No real model required.
- Future omitted selectors or malformed config → strict validation, auditable manifest, no unsafe fallback. Existing unconfigured imports are explicitly legacy, not certified private.
- Private image preservation impossible in member-readable bucket → omit with path diagnostic, keep on disk; no new private image store.
- External source path escape → explicit allowlist, realpath boundary, no link-following; selectors never reach external files implicitly.
- Lossy compression/large private material → retain raw source and provenance, check actual outputs, report incomplete state; defer raw-doc screen, make no claim of exact narrator recall or automated clocks.
- Three 90-minute jobs are estimates → freeze interfaces and region ownership below; return any overrun or missing engine capability to Manager, never expand scope or weaken privacy to meet time.

## Migration Plan

No schema migration. Three sequential builder jobs in tasks.md; each returns evidence and independent review before Manager proceeds. Work only on isolated branch/copy, no live-place changes. Job 1 freezes configuration and preflight seams; job 2 integrates partition/persistence; job 3 provides parser and campaign data plus offline manifest. Intermediate branches are not approved for campaign import. Manager approves full manifest and post-review local execution separately.

If implementation fails, retain source files and unpromoted work; no deletes. If a later import partially fails, archive/retire the target using existing story lifecycle, retain orphan universe/version audit records and retry only into a new eligible story. Archiving does not revoke existing readers or remove a historical leak; do not import unsafe private payloads in the first place.

## Open Questions

No owner policy choice is required for spec completion. Two explicit scope limits need Manager acknowledgement, not an invented implementation: private images cannot be preserved in existing member storage; no-migration eligibility checks require single-writer staging and are not race-proof. Four-log/45-warn counts refer only to original campaign sections, not extra universal rules. No new GM screen or hidden NPC tracking is implied.

## Model complexity and resume checkpoint

Carry proposal allocation forward: current Codex Builder for each bounded job; different author/model privacy reviewer; Claude Opus 5.5 Manager acceptance. Lighter current Sonnet work is acceptable for fixtures/data only with independent review. No automatic model dispatch, external catalog lookup, paid generation or provider SKU assumption. Escalate security uncertainty, inability to keep legacy outputs or a needed migration to Manager.

Resume with CLI status and this design/spec/tasks; preserve completed work across model switches. All planning artifacts are complete and validation passed; the done note records exact output. Next is Manager review, then the first unchecked task of job 1 if authorized. No implementation has happened during this spec job.
