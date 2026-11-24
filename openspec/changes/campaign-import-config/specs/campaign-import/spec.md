## MODIFIED Requirements

### Requirement: Dry-run report before any write
The system SHALL support running the campaign importer in a read-only dry-run mode that parses a campaign folder and reports chapter count, entities discovered, and parse issues, without writing any table/object or calling a model or network service. Configured dry-run and real import MUST consume the same deterministic preflight plan. Configured dry-run SHALL enumerate every planned sink: public rules/canon, public entities with types and safe provenance, entity creation-history counts, chapters/replay counts, member source archives/assets and private document paths. It MUST report rule IDs, severities and audiences, source/config digests, selections/exclusions, merges/skips and errors. Private document headings/text/names from private sources MUST NOT appear; private paths and safe counts are permitted. Planned counts MUST be distinguished from actual database counts and write-time target checks.

#### Scenario: Dry run touches no tables
- **WHEN** the importer is invoked in dry-run mode against a campaign folder
- **THEN** it produces a report of parsed chapters and entities with no insert/update/object upload, database/network read or model call

#### Scenario: Dry run surfaces unparseable chapters
- **WHEN** a chapter does not match the expected chapter-boundary or STATUS-table shape
- **THEN** the report names the chapter and issue instead of silently skipping it or guessing its content

#### Scenario: Dry run surfaces retcon and provisional markers
- **WHEN** a chapter contains struck-through retcon text or a provisional/locked callout
- **THEN** the report identifies the chapter and marker for owner review and retains the existing parsing behavior

#### Scenario: Complete audience-aware manifest
- **WHEN** a configured folder contains public rules, entities, private documents, excluded derivatives and public/private images
- **THEN** the report lists each sink's intended counts, complete public entity name/type manifest, private document paths only and omission diagnostics without exposing private text

#### Scenario: Write consumes the planned snapshot
- **WHEN** a configured preflight succeeds and the write path starts
- **THEN** it consumes the same already-read planned source bytes and payloads instead of independently rereading/repartitioning raw files

### Requirement: Universe and version created from campaign rules
The importer SHALL create a `universes` row and initial published `universe_versions` row from the campaign's universe/progression rules and entity-schema inputs. A configured import MUST use its validated universe name, entity schema, progression model/configuration and resolution model/configuration, including when no character sheets exist. It SHALL populate canon and validation rules through existing universe creation with the story's modelConfig, summarizer role, Zod-validated structured outputs, budget checks and usage recording on every attempt. Public and private canon MUST be supplied separately. Deterministic parsing MUST make no model calls. The resulting version MUST follow existing immutable universe-versioning and private-entitlement rules. Unconfigured imports MUST preserve their legacy mapping.

#### Scenario: Entity schema derived from character sheet fields
- **WHEN** an unconfigured legacy campaign's template/rule mapping is imported
- **THEN** the legacy universe schema uses the established engine primitive mapping without changed Naruto fixture output

#### Scenario: Configured world with no sheets
- **WHEN** a valid configuration specifies an entity schema and registered progression/resolution settings and there are zero sheets
- **THEN** those settings and schema are used exactly, with no campaign-name branch or fallback to a different world's fields

#### Scenario: Audience-separated compression
- **WHEN** selected rules/references contain both public and private material
- **THEN** existing summarizer compression receives disjoint public/private inputs, the raw private source is retained privately, and every model attempt retains existing budget, Zod and usage behavior

#### Scenario: Missing required compressed output
- **WHEN** canon creation returns a missing required compressed form after structured-output retries
- **THEN** the importer reports incomplete import with known IDs/counts instead of claiming complete canon or rerunning writes automatically

#### Scenario: Imported universe is versioned like any other
- **WHEN** the universe owner later edits the schema or progression configuration
- **THEN** a new immutable version is created and the imported version remains unchanged

### Requirement: Import is repeatable without duplicating a prior run
The system MUST NOT duplicate universes, entities or chapters when import is rerun targeting a story already populated by an earlier run. Before model calls or universe creation, the write importer SHALL require an owned target that is currently unpinned, has never previously been pinned, has current_turn zero, and has no chapter, entity or turn. It MUST recheck eligibility immediately before first pin, preserve the protected first-pin RPC and refuse ineligible targets without modifying them. Single-writer owner-only staging is a run prerequisite; this change MUST NOT claim new transactional concurrency enforcement. Import failure MUST report confirmed partial writes without deletion, history rewrite or automatic retry into the partial target.

#### Scenario: Re-import into a new story is unaffected
- **WHEN** the owner imports the same campaign into a different new eligible story
- **THEN** a fresh independent universe/entities/chapters set is created

#### Scenario: Re-import against an already-imported story is rejected
- **WHEN** the target has chapters from a prior import
- **THEN** the importer rejects before model calls or new universe/entity writes

#### Scenario: Empty-chapter target is nevertheless ineligible
- **WHEN** the target has a prior pin timestamp, a current pin, any entity, any turn or nonzero current_turn despite having no chapters
- **THEN** the importer refuses it before model calls or writes

#### Scenario: Eligibility changes before pin
- **WHEN** the recheck observes a competing write or the protected first-pin RPC refuses eligibility
- **THEN** import stops and reports its phase and confirmed partial state without bypassing the RPC or deleting records

## ADDED Requirements

### Requirement: Campaign-owned import configuration
Both scripts SHALL accept `--config <path>` and otherwise discover `<campaign>/storyforge-import.json` when present. Configuration MUST be strict Zod-validated version 1 data carrying universe/schema/progression/resolution, allowEmptyTranscript, source exclusion/private/public-archive selectors, private labels, explicit extra public rules, source entity types/collective headings, stable-ID severity overrides and new-story defaults. Explicit missing config, invalid JSON, unknown fields, unknown registered values, unknown severity keys, invalid schema or unsafe paths MUST fail preflight without model calls/writes. Configuration paths SHALL resolve as specified in design.md; only explicit external-rule entries can leave the campaign root, and only within the campaign-parent realpath boundary. Selectors MUST use exact portable relative paths or directory `/**` patterns with component boundaries. No conditional on genre, universe or media type is permitted in engine/importer behavior.

#### Scenario: Implicit and explicit configuration
- **WHEN** an explicit --config path is supplied or the default campaign file exists
- **THEN** both scripts use the same validated configuration, with explicit path taking precedence

#### Scenario: Invalid configuration is not a fallback
- **WHEN** a selected config has invalid JSON, an unknown key/model/setting/section ID or a bad schema
- **THEN** preflight returns a safe actionable error and makes no model call or write instead of choosing legacy defaults

#### Scenario: No configuration exists
- **WHEN** no explicit config is given and the default file is absent
- **THEN** existing legacy source selection, Naruto mapping, rules, parser output and empty-transcript dry-run failure remain pinned by fixtures, subject only to the new write locality/target guard

#### Scenario: Traversal and prefix confusion
- **WHEN** an in-folder selector attempts traversal/absolute paths or a source symlink escapes its allowed boundary
- **THEN** preflight rejects it; a selector threads/** never selects threads-other/file.md

#### Scenario: External rule source
- **WHEN** an explicitly allowlisted Markdown file resolves inside the campaign-parent boundary
- **THEN** it is read as a rule source, partitioned and archived using its stable extra-rules identity, with no recursive or link-followed external discovery

### Requirement: One audience partition before every sink
Configured preflight SHALL apply exclusion before whole-file privacy, then marked block/label privacy, then public inclusion. Excluded paths MUST reach no rule, canon, entity/history, archive, asset upload or private-document sink. Whole-file private Markdown MUST be preserved only privately and MUST NOT produce public entities, rules or archives. GM-private syntax and configured private line labels MUST partition Markdown structurally, preserving both sides and public prefixes. Public-archive overrides MUST bypass only conservative basename/cross-reference omission, never privacy/exclusion. Rule/canon/entity/history/source/archive-image payloads and dry-run MUST all derive from this one partition. Private images MUST be omitted from existing member-readable storage/metadata with path-only diagnostic; their bytes MUST NOT be placed in private document JSON or public inputs.

#### Scenario: Exclusion wins over privacy
- **WHEN** obsidian/_retired/a.md matches both exclusion and private selection
- **THEN** neither public nor private import payload contains it

#### Scenario: Whole-file private source
- **WHEN** a configured private file or leading GM-private banner contains otherwise unmarked roster and ability text
- **THEN** the entire selected Markdown is preserved as a private document and no public sink contains its text or entities

#### Scenario: Private headings and labels
- **WHEN** selected Markdown has a GM-private heading at any depth, a private bold-label block or a configured Next, if nobody interferes label
- **THEN** its owned content is preserved privately and removed from all public sink payloads while following public peer sections remain

#### Scenario: Private lists and inline tails
- **WHEN** a private list item has continuation text, or a paragraph has a private tail after a public prefix
- **THEN** only private owned text is routed privately, safe siblings/prefix remain public, and the complementary content is not discarded

#### Scenario: Private table row
- **WHEN** a table has public rows plus one data row marked GM-private
- **THEN** only that data row goes private, while public header/separator and other rows remain usable in every public sink

#### Scenario: Literal examples and nested quotes
- **WHEN** source contains fenced heading examples, inline code or a nested quote containing private marked text
- **THEN** examples do not create real entity/chapter boundaries and no private literal text escapes into a public sink

#### Scenario: Public cross-reference document
- **WHEN** a publicArchive-selected STATE, rule file or canon-exceptions document mentions GM.md but contains a private fragment
- **THEN** the public part is archived and usable as public canon while the private fragment remains private

#### Scenario: Image audience
- **WHEN** a selected image is public, private or excluded respectively
- **THEN** only the public image can create an asset/object record; private images produce only safe omission diagnostics, and excluded images create no sink records

### Requirement: Private source provenance and existing entitlement
Configured imports SHALL preserve selected private Markdown with original source path, section identity and content in existing private universe canon documents. They MUST use existing atomic audience persistence and protected first pin without migrations, new RLS or `canon_exceptions` writes. Only existing entitled owner/GM viewers and trusted engine readers SHALL obtain private content; public universe columns, rules, entity data and history, source rows, images, exports and reports MUST NOT acquire private source payloads from this import. Public IDs/provenance MUST NOT encode private section text. No raw-source screen is introduced.

#### Scenario: Hidden references remain documents
- **WHEN** original NPCs, GM procedure, threads/clocks or private rule-file final sections are selected privately
- **THEN** raw documents/fragments are saved with path and section provenance in private canon, with no corresponding hidden entity or structured-clock record

#### Scenario: Role and pin isolation
- **WHEN** a player/spectator, unrelated GM or an owner of a self-created story on another owner's universe reads the imported private version
- **THEN** existing private entitlement denies access, while the source owner and entitled GM at its exact pin retain their existing access

#### Scenario: Secret identifier
- **WHEN** a private heading contains a secret NPC name
- **THEN** that heading is retained privately but not embedded in public rule IDs, entity provenance, report diagnostics or filenames created for public storage

### Requirement: Intentionally empty configured campaigns
A configured campaign with allowEmptyTranscript true SHALL accept zero real chapters, exit dry-run successfully and print “0 chapters”. It MUST create no chapter, turn or replay diff and MUST leave a new story's current_turn zero. The setting MUST NOT suppress malformed chapter-looking heading errors or other real parse errors. Fenced/inline heading examples MUST NOT count as chapters or malformed-heading candidates. With the setting false, existing no-chapter error behavior SHALL remain.

#### Scenario: Session zero
- **WHEN** allowEmptyTranscript is true and the transcript has only introductory text and a code example of a chapter header
- **THEN** dry-run exits 0 with 0 chapters and the write plan has zero chapters/turns/replay diffs

#### Scenario: Malformed chapter heading
- **WHEN** allowEmptyTranscript is true but a nonliteral chapter-looking heading has an invalid dash, level, number or missing title
- **THEN** dry-run exits nonzero and write preflight refuses it rather than treating it as an empty campaign

### Requirement: Source-driven heading reference entities
Configured imports SHALL recognize numbered H2 entries tagged [C], [C?] or [O] and tagged H3 people, including Markdown decoration, using only public partition text. Source configuration SHALL decide entity type; exact configured collective headings in character sources SHALL become factions. Display names MUST omit numbering and tags; entity data and manifest MUST retain safe source/heading/tag/number provenance compatible with the configured schema. Existing structural aggregate, aliases, roster and reference-note handling MUST remain; ambiguous candidates MUST be reported rather than resolved by campaign-name exceptions. No whole-file private source SHALL yield entities/history.

#### Scenario: Numbered places and groups
- **WHEN** tagged numbered H2 entries occur in sources declared location and faction
- **THEN** display names omit numbering/tags and their entities keep the declared types, including place names beginning The

#### Scenario: Named people and declared collectives
- **WHEN** a tagged H3 in a character source is or is not in collectiveHeadings
- **THEN** it becomes faction or character respectively with public-only description/provenance

#### Scenario: Reference section and private child
- **WHEN** a source has a category heading such as The fixer and a recognized public entity with a private H4 child
- **THEN** the category creates no fake entity and the real entity's data/history omit the private child

#### Scenario: Stable provenance and merged aliases
- **WHEN** recognized entries merge under existing explicit alias rules
- **THEN** the single valid entity retains safe contributing-source provenance and the dry-run lists every merge without exposing private source headings

### Requirement: CLI write locality and new-story defaults
The write script SHALL parse the effective Supabase URL and refuse non-loopback writes unless --allow-remote is explicit, before story creation/model calls. The override MUST NOT bypass owner, eligibility, configuration or audience checks. Loopback recognition MUST use parsed host semantics, not substring matching or DNS lookup, and reject credential-bearing/invalid URLs. Configured storyDefaults SHALL apply through existing engine functions only when the script creates the story. Supplied targets MUST retain their title, model configuration and turn settings; universe pinning remains the import's operation. Both scripts MUST reject unknown/duplicate/invalid flags without writes.

#### Scenario: Local and remote addresses
- **WHEN** the effective Supabase host is literal localhost, 127.0.0.1 or [::1]
- **THEN** the locality guard permits the write path subject to every other check

#### Scenario: Remote without override
- **WHEN** the effective URL is remote or a localhost-looking hostname such as localhost.example.org without --allow-remote
- **THEN** no story/model/storage/database write is attempted and the error contains no token/credential

#### Scenario: Remote override remains scoped
- **WHEN** --allow-remote is explicit but the target is ineligible
- **THEN** locality alone is bypassed and import is still refused before writes

#### Scenario: Supplied story settings
- **WHEN** a configured import is given an eligible existing story with its own title/settings/models
- **THEN** no storyDefault overwrites them, including chapter format, combat pause or resource regeneration

#### Scenario: Script creates the story
- **WHEN** a configured import creates its own target
- **THEN** title/format/combat-pause/resource-regen defaults are applied through existing authorized engine functions and no model IDs are loaded from campaign configuration

### Requirement: Import accounting and safe failure evidence
The write script SHALL print story/universe IDs and actual confirmed per-table counts written, separately from logical document/rule counts and planned counts. It MUST include entity creation history, chapter/replay writes, source and asset/object records, private version and usage attempts; failures MUST identify phase/known IDs/confirmed partial counts or explicitly unknown counts without private text or credentials. No deletion or automatic replay into a partially imported target is permitted.

#### Scenario: Empty campaign accounting
- **WHEN** an eligible empty campaign import succeeds with E entities and no chapters
- **THEN** accounting shows E entity creations and E creation-history rows, zero chapters/replay diffs/turn creations, applicable version/source/asset/usage writes and unchanged current_turn zero

#### Scenario: Failure after first pin
- **WHEN** a later entity/archive write fails
- **THEN** the failure report identifies confirmed earlier writes and does not claim rollback, zero writes or safe retry on the same target

### Requirement: Reviewed Hunter x Hunter campaign configuration and manifest
The implementation SHALL add HunterXHunterLarp/storyforge-import.json with all-optional fields from design.md, approved source/audience/external-rule configuration, gated_capability_ladder cause tags training/real-use/discovery/vow/breakthrough, resolution none, allowEmptyTranscript true, and approved new-story defaults. Among the original 49 campaign rule sections, exactly four approved stable IDs SHALL be log and the other 45 warn; no campaign section SHALL be block. Additional universal rules SHALL be reported separately. Existing ratified numbered canon-exception block/GM policy MUST remain. The builder SHALL save a full offline public name/type/source manifest and counts under handoffs/evidence/hxh-import for Manager approval before any import.

#### Scenario: Campaign fixture and full manifest
- **WHEN** dry-run reads the original HxH folder with its default configuration
- **THEN** it succeeds with the chapters and character sheets the folder holds at the time of the run (1 chapter and 4 sheets on 2026-11-23; 0 of each before session zero), configured schema/settings, public reference manifest, private-path list, excluded derivative/smoke-test assets, 4 log and 45 warn original sections, separately counted universal rules and zero ratified exceptions

#### Scenario: Review precedes execution
- **WHEN** the third builder produces the dry-run manifest
- **THEN** the result is returned to Manager for name/type/count approval without running import, database operations or model generation

### Requirement: Configured character sheets become character entities
A configuration MAY declare one character-sheet directory with excluded file names, an entity type, an optional preamble field and an ordered list of heading-to-field mappings. For each selected sheet the importer SHALL create one entity of the declared type from the public side of the audience partition only: the name is the sheet's first level-one heading, each mapped level-two section's Markdown body is stored verbatim in its mapped field, the text between the title and the first level-two heading is stored in the preamble field when one is declared, and the source path is recorded. A heading matches a mapping when it equals the mapped heading ignoring case, or starts with it followed by a space and an opening parenthesis. Every mapped field MUST exist in the configured schema for that type with a text or string kind, checked when the configuration is loaded. A level-two section with no mapping MUST NOT be stored in the entity; it SHALL be listed in the dry-run manifest by sheet path and heading so the Manager can approve or map it. A sheet with no level-one heading, or two sheets with the same name ignoring case, MUST fail preflight. The parser MUST contain no campaign, universe or genre name. A configured campaign MUST NOT pass sheets through the legacy sheet parser, and an unconfigured campaign's sheet handling MUST stay unchanged. Player control of an imported character is assigned afterwards by a GM through the existing screens.

#### Scenario: Sheet sections map to fields
- **WHEN** a configured sheet has a title, a preamble line and level-two sections named in the mapping
- **THEN** the plan holds one entity named by the title whose mapped fields contain each section's public text exactly and whose preamble field holds the preamble

#### Scenario: Heading with a parenthetical
- **WHEN** a sheet heading is a mapped heading followed by a parenthetical note
- **THEN** it maps to the same field as the plain heading

#### Scenario: Unmapped section
- **WHEN** a sheet has a level-two section the configuration does not map
- **THEN** that section is absent from the entity data and the dry run lists the sheet path and heading for approval

#### Scenario: Private text inside a sheet
- **WHEN** a sheet section contains a private marker
- **THEN** the private piece is absent from the entity data and present in the private documents

#### Scenario: Template and duplicate names
- **WHEN** the sheet directory holds an excluded template file and two sheets with the same title
- **THEN** the template yields no entity and preflight fails naming the two paths

#### Scenario: Mapped field missing from the schema
- **WHEN** a mapping names a field the configured type does not define as text or string
- **THEN** the configuration is rejected at load with the mapping's position

### Requirement: Configured campaigns with existing chapters
A configured campaign whose public transcript holds one or more chapters SHALL import each as a published chapter in order, with its number, title and public prose, and SHALL set the story's current turn to the last imported chapter number so the next turn continues from it. A configured import MUST NOT run the legacy status-row replay, MUST write no replay diff, and MUST schedule no extraction, memory or embedding work for imported chapters; the report SHALL say that imported chapters carry no extracted state. Private pieces of the transcript stay in the private documents.

#### Scenario: One played chapter
- **WHEN** a configured campaign with one chapter in its public transcript is imported into an eligible new story
- **THEN** the story has one published chapter with that prose, current turn 1, no replay diffs and no queued extraction or memory job for it

#### Scenario: Legacy replay untouched
- **WHEN** an unconfigured campaign is imported
- **THEN** its chapters are replayed exactly as before

## Model complexity

Implement with the proposal/design allocation: privacy partition and sink verification require the current Codex Builder plus independent different-author/model review, with Claude Opus 5.5 Manager acceptance. Lighter current Sonnet fixture/data work requires the same review. No automatic provider/model switch, new paid call or unverified catalog choice is part of these requirements. Resume through CLI artifact/task status; escalate security uncertainty or a needed migration instead of weakening the contract.
