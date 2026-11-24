# Done note: Hunter x Hunter StoryForge readiness plan

**By:** Codex, Reviewer lane (GPT-6)  **Date:** 2026-11-23  
**Handoff:** `handoffs/2026-11-23-reviewer-hxh-storyforge-readiness-plan.md`

## Result

Done: planning deliverable complete; the current importer is unsafe for this folder, and no import, application change, database operation, model call or runtime verification was performed.

**Evidence convention:** **[C]** means read from repository code, followed by `path:line` (ranges are inclusive). **[F]** means read from a campaign/specification/evidence file, not independently verified canon. **[P]** means proposed behavior, estimate, inference or assumption; it is not implemented or approved. All prescriptions, commands and acceptance expectations below are **[P]** unless explicitly described as current code. Paths in the importer table abbreviate `apps/web/src/lib/import/` as `I/` and `apps/web/src/lib/engine/` as `E/`.

**Claim / task:** [x] Read-only planning; sole write claim is this note. Returned to Manager for review. The handoff's explicit “write only the plan note” scope takes precedence over the shared requests to edit STATUS and append a done-note log. Neither was edited.

## Recommendation and smallest-first options

**[P] Recommend a bounded hybrid of (b) and (c): a data-configured importer with public entities and private reference documents in the existing private-universe store.** Use a reviewed import configuration to supply the campaign name, schema, progression settings, source audiences and rule severities; extend the heading parser; route private documents and private fragments before parsing, compression, history or archival. Do not build a universal natural-language character-sheet parser when there are no player sheets to import. Players create their characters through the existing schema form after session zero.

**[P] Important product distinction:** the 17 original NPC entries should initially be GM reference documents, not `entities` rows. This preserves all their material inside StoryForge without exposing their names or abilities. Public canon people, factions and places become typed entities. If the owner requires hidden NPCs to be independently editable, tracked entities before discovery, this recommendation is insufficient: that is a separate entity/history visibility feature with RLS and every service reader audited. Do not pretend `controlled_by`, inactive status, a private-looking JSON key or an import flag supplies read privacy.

| Option | What the owner gets | Work / cost [P] | Missing / risk |
|---|---|---|---|
| (a1) Current command on original folder | An empty story, rule canon and partial reference entities | No code work; compression calls still occur | **Reject.** Leaks private sources and entity descriptions, wrong universe name/schema, no useful PC sheet, 111 skipped blocks. [C/F] Details below. |
| (a2) Current command on a manually prepared copy | A staging story with only safe rules/documents and manually reformatted public reference entries | Approximately 1–3 hours preparation plus manual schema editing and compression | [P] Copy only approved public sources; physically omit original NPCs, threads and GM.md; remove private lines including “Next, if nobody interferes”; omit derivative duplicates/assets unless individually audited. Keep the required empty OGFile and rules folder. Rewrite public entity headings into supported forms. Precreate a correctly titled unpinned story and set models before passing its ID. Still gets a universe named NarutoLarp, Naruto cause tags and fields; schema editor can fix fields but does not change progression config or universe name. Private material stays outside the app. This does **not** satisfy the complete goal. |
| (b) Heading recognition plus real GM-only entities | Correct typed public and hidden entities, history and readable references | [P] Parser is small; real entity privacy is several separately reviewed jobs, not a 90-minute importer tweak | [C] Entity and history SELECT are member-wide; service readers also return whole records (`E/entities.ts:137–173`; `supabase/migrations/20260812000002_entities_and_history.sql:44–60`). A parser-only patch would make more secrets visible. |
| (c1) App-only world creation / attach canon | A correctly named story/world, manually entered schema and rules | [P] Several hours manual work; research/premise paths may add model calls | [C] Blank story creation needs no premise call (`apps/web/src/app/stories/new/actions.ts:19–56`). Merely uploading/pasting rules does not seed typed entities, guarantee audience separation, or supply the template schema. Avoid feeding GM material into public world advice or character-design flows. |
| **(b+c), recommended** | Correct world settings and schema, public reference entities, complete private reference source in protected canon, zero chapters | [P] Five bounded builder jobs below, roughly 6–8 builder hours plus review/verification; no dependency or new engine model | [P] Private NPCs are documents until explicitly revealed. Model compression is lossy and generated prose cannot be proven spoiler-free; retain raw sources and require GM review of chapter 1. |

## 1. What each source becomes today

**[C] Common routes:** `I/campaign-folder.ts:43–100` recursively reads **every** Markdown document and supported image, requires root OGFile.md, excludes only the exact character `_TEMPLATE.md` from sheet parsing, selects NPC/faction/location sources and recursively reads rules (`:106–123`). Nothing reads the README audience table as policy. Files not selected for normalization can still enter the archive.

**[C] Normalized destinations:** `I/campaign-importer.ts:231–252` creates one universe/version, named **NarutoLarp**, with a fixed Naruto schema and cause tags; pins the supplied story and sets campaign format. `:266–301` creates public entities, with a creation history row through `E/entities.ts:181–208` and `supabase/migrations/20260813000002_turn_and_entity_operations.sql:57–80`. `:308–401` replays only parsed chapters; with zero chapters there are no chapter rows or replay diffs. `:407–411` archives documents and images. Rules are JSON entries in version records, not a separate campaign-rules table.

**[C] Archive route A:** `I/campaign-supplemental.ts:53–64` writes `story_import_sources`; `I/public-archive.ts:4–11` omits any basename GM.md/canon-exceptions.md and any document containing either literal filename anywhere, then strips marked blocks. It does **not** exclude `threads/`, `entities/npcs/original.md`, `_retired/`, file-private banners or “Next, if nobody interferes”. `I/private-content.ts:11,36–92` recognizes GM-private markers, not README policy; a banner paragraph is removed without making the rest of its file private. Archive SELECT is allowed to every member (`supabase/migrations/20260906000003_campaign_import_sources.sql:7–22`).

**[F] Baseline:** supplied `handoffs/evidence/hxh-import/dry-run-2026-11-23.txt:1–14` reports 0 chapters, 0 sheets and seven factions. It reports 111 reference blocks skipped, three private removals and 49 member/warn rules. This run did not rerun it. **[C]** Dry-run `I/dry-run-report.ts:64–74,103–145` does not accept sourceDocuments or imageAssets, so its private-removal count is not a full privacy audit.

| Campaign source | Current normalized rows / skips [C/F] | Current archive and privacy outcome [C, inferred by applying A] |
|---|---|---|
| `README.md` | No normalized rows. Audience policy is inert (`I/campaign-folder.ts:78–98`). | Omitted: contains the excluded filenames. |
| `GM.md` | No private-canon import. Only canon-exceptions is passed as private canon (`I/campaign-importer.ts:237–247`). | Omitted by basename; protected by omission, but lost from app. |
| `session-zero.md` | No normalized state or answers (`I/campaign-folder.ts:78–98`). | A keeps it. No choices invented. |
| `rules/universe.md` | 13 public/warn rule entries; public compression input under `rule_files`; private filter applied (`I/universe-builder.ts:109–119,127–176`). | Omitted from archive because it references canon-exceptions.md. Public rules/canon remain. |
| `rules/house-rules.md` | 8 public/warn entries, public compression input (same code). | Omitted from archive because it references GM.md/canon-exceptions.md. Public rules/canon remain. |
| `rules/nen.md` | 18 public/warn entries; last GM-private section stripped, **not preserved privately** (`I/universe-builder.ts:115,161`). | A keeps sanitized public part. Hidden-weakness/breakthrough procedure lost from app. |
| `rules/progression.md` | 10 public/warn entries; final private section stripped. A GM-private mention in ladder row also triggers block removal (`I/private-content.ts:55–61`); dry-run names ladder among removals. | A keeps sanitized part; private procedure lost. Verify the entire ladder table survives: filtering only handles heading/list/blockquote specially, so marker in a table can remove the whole table (`:68–81`). |
| `entities/characters/_TEMPLATE.md` | Excluded from sheets, no PC entity. Fixed Naruto schema is nevertheless created (`I/campaign-folder.ts:78–82`; `I/campaign-importer.ts:242`; `I/universe-builder.ts:52–97`). | A keeps template text. Its existence does not define app fields. |
| `entities/locations.md` | Only **The Verrow Reach** becomes a **faction**, with creation history. 25 numbered place entries skipped. Named-group heuristic overrides source type (`I/entity-block-parser.ts:170–208`). | A keeps GM-private-filtered text. Raw entity parser does not call private filter (`:256–278`); the region happens to have no private details in its short block. Places are not canon-compression input (`I/campaign-importer.ts:237`). |
| `entities/factions.md` | No factions recognized from the numbered headings. References remain unnormalized (`I/entity-block-parser.ts:183–208`). | A keeps it with GM-private bullets removed, but **all “Next, if nobody interferes” bullets remain member-readable**. E.g. source `:198,213,228,243,259`; README `:30` prohibits them. |
| `entities/npcs/canon.md` | Four collective headings become factions: Spiders, surviving Ants, Zodiacs as a body, Kakin princes; individual `[C]` people skipped. [F] Baseline lines 9–12; [C] heuristic above. Each entity gets creation history. | A keeps sanitized document. Entity descriptions are raw, so any private lines inside recognized blocks persist in public data/history. The Kakin princes block includes a depth-four GM-private section at source `:373?374`, which the depth-two/three section splitter retains in its raw body. This is a definite public entity/history leak; do not rely on archive filtering to clean it. |
| `entities/npcs/original.md` | **The fixer** and **The Drowned Foreman (Absalom Pike) [O]** become factions + creation history, despite whole-file GM privacy. [F] Baseline lines 13–14. [C] raw extraction `I/campaign-importer.ts:279–300`, parser `:185–208`. | **LEAK:** A removes its first banner paragraph but retains the roster, descriptions, abilities and secrets. README `:32` forbids the entire file. |
| `threads/story-threads.md` | No clock/thread engine records or private canon; source-only (`I/campaign-folder.ts:84–98`; `I/campaign-importer.ts:237–247,407`). | **LEAK:** A retains all thread content after banner removal. References original.md, not an excluded filename. |
| `threads/clocks.md` | No clock records or private canon (same routes). | **LEAK:** A retains clock steps/triggers after banner removal. |
| `canon-exceptions.md` | Whole file goes into private canon; compressed separately. No actual numbered exception rules: current X-001 is fenced example; exception parser needs numeric heading (`I/universe-builder.ts:138–161`). No `canon_exceptions` override rows. | Omitted from A. **Over-private:** README `:38` permits it to players. Only owner/entitled GMs can read private version source; players lose this permitted reference. |
| `STATE.md` | No live `world_ledger` or entity-state import; archive only (`I/campaign-importer.ts:237–247,308–411`). | Omitted for GM.md cross-reference. Players lose an approved public reference. |
| `rulings-log.md` | No ruling/override records; source-only. | A keeps format and “no entries yet”. |
| `OGFile.md` | Parser returns zero chapters and an issue (`I/chapter-parser.ts:349–360`); importer ignores issues and loops over empty list (`I/campaign-importer.ts:308–315`). | A keeps empty transcript, including fenced/inline heading example. No fake chapter. |
| `chapters/index.md` | No chapter rows; only OGFile drives backfill (`I/campaign-importer.ts:308`). | A keeps index. |
| `research/canon-research.md` | No research-stage records, structured rules or canon injection. | A keeps reference text. `[C]` tags are not external verification. |
| `visuals/style-bible.md`, `visuals/manifest.md` | No style settings automatically configured; source-only. | A keeps both. |
| `visuals/_smoke-test/*.png` | Imported assets, not generated images; storage + story_import_assets rows (`I/campaign-supplemental.ts:67–91`). | All members can select metadata and objects (migration `20260906000003:45–65`). “Private bucket” means signed-in story members, not GM-only. |
| `visuals/_smoke-test/*.prompt.txt` | Ignored: only Markdown and supported images selected (`I/campaign-folder.ts:58–66`). | No archive row. |
| Every `obsidian/Hunter x Hunter larp/**/*.md` | Archive-only; not normalization sources (`I/campaign-folder.ts:78–98`). 160 current Markdown files [F, filesystem inventory]. | A applied independently per file. The vault is intended public (README `:43`), but it is a duplicate generated source, not a privacy authority. Individual file routes enumerated in Appendix A. |
| Images inside `obsidian/` | Every JPG copied, including duplicate smoke-test candidates (`I/campaign-folder.ts:47–65`). | Member-readable assets; not deduplicated by image content. |
| `tools/*.py`, `.pyc`, `.bak-*` | Ignored by extension (`I/campaign-folder.ts:58–66`). | No rows. |
| Future `obsidian/_retired/**` | Recursively scanned if present; no current retired directory found in inventory. | **Future leak risk:** A has no retired-path exclusion, despite README `:45` saying GM only. |

**[C] Exposure beyond the importer:** entities and creation history are member-readable (`entities_and_history.sql:44–60`); entity list/detail services return whole `data` (`E/entities.ts:137–173`), entity detail renders it (`apps/web/src/app/stories/[storyId]/entities/[entityId]/page.tsx:69–78`). There is no archive browsing page located by the `story_import_sources` caller search: only the writer and imported-chapter provenance reader (`I/imported-chapters.ts:9–14`). That does not make the table private: a signed-in member can query it directly. Story Markdown/PDF/EPUB exports currently read chapters and projected dice, not entity/source/private-universe payloads (`E/export.ts:55–106,197–238`). With zero chapters those exports do not directly leak these source files; later model-written prose can disclose their implications. Personal account export has no private-universe/source payload reader in the inspected file. No blanket “nothing can ever leak” certification is possible without runtime tests and later output review.

## 2. Zero chapters and retry behavior

**[C]** `dry-run-import.ts:25` exits 1 because `I/dry-run-report.ts:126–128` requires no chapter issues. `run-import.ts:27–45` does not run this report or reject its issue; it creates/accepts a story then calls importCampaign. Thus a valid empty campaign can import an empty story, while the dry-run fails. Current import writes a universe and entities first. No global transaction wraps the process.

**[C]** The chapter-only duplicate guard (`I/campaign-importer.ts:216–229`) does not establish safe retry for a zero-chapter import. First-pin RPC refuses a previously pinned target, even after clearing its pin (`supabase/migrations/20261122000006_universe_first_pinned_at.sql`; `openspec/changes/gm-only-rule-visibility/design.md:60–70`). A failed run can leave an unpinned universe, a pinned partial story or some entities. Do not rerun against the same target simply because chapters=0.

**[P]** Add an explicit `allowEmptyTranscript` import configuration setting. Empty is expected only when that setting is true and no malformed chapter-looking headings exist; preserve real malformed-chapter errors. Dry and write preflight must agree, report “session zero / 0 chapters”, and validate configuration/privacy before model calls or writes. Never manufacture chapter 0/1. Preserve current_turn=0 on a new target. On partial failure, archive the target and start a new eligible story after investigation; retain orphan universe rows for audit.

## 3. Character fields and player workflow

**[C]** Current import always creates character/faction/location schema types, even with zero sheets; it is Naruto-shaped (`I/universe-builder.ts:52–97`). `_TEMPLATE.md` is not parsed. The sheet parser explicitly searches Jutsu, Chakra Budget and Current State (`I/entity-sheet-parser.ts:289–305`); README's claim that sheets are mere documents is incomplete: a named sheet can produce partial parsed data plus issues, and the write path consumes non-null sheets without checking their issues (`I/campaign-importer.ts:255–260`). Do not use it for future HxH sheets.

**[P]** Supply an explicit schema in the reviewed import configuration, derived from `_TEMPLATE.md:7–98`. Keep all fields optional initially, so reference NPCs with descriptions validate. Use existing primitives only (`E/schema.ts:16–75`; `E/field-vocabulary.ts:32–87`):

| Sheet section [F] | Proposed keys / primitive [P] |
|---|---|
| Quick Reference | `description`, `quick_reference`: text; `hunts`, `reputation`: string |
| Identity | `identity`: text preserving calm/cornered, wants, fear/flaw, both moral lines, tell; `age`: number; `origin`: string |
| Ties | `ties`: text, including reason to stay and unsettled ties |
| Hunter Standing | `licence`, `speciality`: string; `stars`: number min 0/max 3; `money_debts`, `contacts`: text |
| Nen Profile | `nen_status`: enum ordinary/nodes_opened/principles_learned/hatsu; `nen_category`: enum unknown + six categories; `category_discovery`, `aura_appearance`: text; `capacity_used`, `capacity_available`: number min 0; `capacity_notes`: text |
| Techniques table | `techniques`: capability_list, each tier in lowercase with public since/note text |
| Hatsu blocks | `hatsu`: capability_list for name/status/cause; `hatsu_worksheets`: text retaining category, concept, effects, range/duration/targets, activation, vows/penalties, cost, Light/Moderate/Heavy capacity, tier and known weakness, one block per named ability |
| Skills Without Nen / Gear | `skills_without_nen`, `gear`: text |
| Goals and Next Steps | `goals_next_steps`: text retaining the whole four-column table |
| Relationships / Sheet History | `relationships`: relationship_map; `sheet_history`: text for narrative milestones; actual changes also use entity_history |
| Current state (STATE.md, not template authority) | `current_state_location`, `current_state_condition`: string; `aura_band`: enum Fresh/Working/Strained/Spent; `recovery_notes`: text |

**[C/P]** Capability schema validates id/name/status and permits additional item data (`E/schema.ts:139–162`), but that does not promise a convenient UI for arbitrary nested worksheet fields. The paired text worksheet is the smallest lossless editable representation; do not claim structured validation of every vow or price. No numeric aura resource. No hidden weaknesses, private breakthroughs, unrevealed NPC facts or player secrets in any public field.

**[C]** Schema editor can add/update/remove fields and publish a new immutable version without recompression; removing a field does not erase old stored data/history (`E/schema-editing.ts:42–59,144–177,189–216`). It carries progression/config unchanged. Existing World page exposes this editor to GM/owner (`apps/web/src/app/stories/[storyId]/world/page.tsx:36–65`); its AI proposal path uses world_builder (`world/schema-actions.ts:27,99–100`), so UI field editing can add model calls. **[P]** Prefer the reviewed schema at initial import, avoiding a second setup pass and stranded Naruto fields.

**[C]** Players can create via schema-driven Entities form (`entities/page.tsx:52–72`; `entities/actions.ts:106–146`), but new entities have controlledBy=null. Only GM/owner assigns control (`E/entity-claims.ts:69–95`); players cannot self-claim. Character designer calls character_designer and saves an advisory draft (`entities/actions.ts:55–91`), not a substitute for a valid schema or GM approval. **[P]** Test create → GM assignment → player edit/submission before inviting the whole table; keep character_draft public-safe and ensure its existing save path remains compatible with the configured schema.

## 4. Rule audience and severity

**[C/F]** All 49 existing rules are warn/member because they come from ordinary H2 rule-file sections; tags `[C]`, `[C?]`, `[O]`, `[F]` encode provenance, never severity/audience (`I/universe-builder.ts:127–176`; campaign README `:49–55`). Canon exceptions alone default block/GM. The Manager's existing decision is other imports warn, canon exceptions block (handoffs/STATUS.md, Manager decisions). Do not silently override that global policy.

**[P]** Proposed HxH-specific **data mapping**, for Manager approval: of the same 49 public sections, make Nen §17 and Universe “Hard rules of this world” block; make House “Tags used in every world file”, “Images”, “Check-in”, and Universe “Confidence report” log; retain the other 43 warn. Result: **2 block / 43 warn / 4 log, all member-visible**. Use stable exact section IDs emitted by dry-run, not translated-heading substring guesses. Approving block on the entire world-hard-rules section is stronger than approving only its absolute limits: its qualified death rule, imperfect canon bylaws and “world moves” rule may flag legitimate prose. Alternatively split its 11 statements and approve individually; that changes counts and is extra work. Block means validator severity, not proof that prose complies.

**[P]** Preserve final private Nen/progression sections, private GM procedure, NPC secrets, threads and clock guidance as private **canon documents**, not blindly one blocking rule per narrative section. If selected private constraints need validator enforcement, add separately approved GM/warn checks with opaque IDs; do not put secret names/headings in IDs (member flags retain IDs). Existing redaction support: `E/rule-visibility.ts:13–49`. Public canon-exceptions text should remain public under this README; ratified numbered departures can be member/block if explicitly mapped. There are **zero** ratified departures today. Keep provenance, uncertainty and session-zero qualifications in every source passed to compression.

## 5. Progression, combat and dice

**[P]** Select existing `gated_capability_ladder`, configuration `{"causeTags":["training","real-use","discovery","vow","breakthrough"]}`. Lowercase statuses map to Theoretical/Developing/Mastered. Teacher discovery and persuasive access are narrative events; do not award a mastery step merely for tagging “training”. Reference sources: progression `:22–24,30–36,44–73,94–123`.

**[C]** Registered alternatives are none, ability_unlock and gated_capability_ladder. Gated transitions are theoretical→developing→mastered|lost, mastered/lost terminal; only a nonempty declared cause tag is checked (`E/progression-models.ts:137–201`). It does not enforce time elapsed, teachers, paid vows, capacity, legal new items or continuing refinement. A mastered ability cannot become lost through that transition table. **[P]** Those are explicit gaps managed by narrative validation/GM rulings; do not invent a new progression model or claim mechanical enforcement.

**[P]** `resolution_model='none'`, config `{}`: house-rules `:17` explicitly says no dice, and nen `:326–345` judges information, conditions, bands, terrain and teamwork. **[C]** Resolution registry supports none/single_die/dice_pool; enabled models bind numeric fields/resources, not qualitative mastery/bands (`E/resolution-models.ts:5–43,104–143`). `none` disables automatic configured checks; optional free dice remain available separately (`E/dice.ts:271–290`), so “none” is not an absolute prohibition on users clicking free rolls. **[P]** Tell players not to roll for adjudication; do not build a new dice disable feature for setup.

**[P]** `combat_pause='before_first_blow'`; `resource_regen='none'`; chapter format campaign. **[C]** `E/turn-modes.ts:197–226` offers never/turning_point/before_first_blow, and percentage pool regen none/slow/standard/fast. Those regen rates do not represent safe Zetsu rest, food, sleep or injury caps (`nen.md:316–324`). Recovery remains explicit story state. **[P]** Mismatch to disclose: before_first_blow demands minimum two stops for every fight, whereas proposed universal v2/house rules permit skirmishes in one pass and finish when deciding is over (`gm-rules/UNIVERSAL_GM_RULES_v2.md:152–167`; house-rules `:21`). Existing v1 requires two stops (`UNIVERSAL_STORY_GM_PROMPT.md:176–184`). Choose whether v2 is adopted; existing setting is the closest fit, not exact v2 support. No new turn model proposed.

**[P]** Carry the chosen universal GM document into canon explicitly as well as campaign house rules: the folder reader does not load repository siblings and markdown references are not executed. Do not assume the standalone UNIVERSAL prompt file is already injected into every engine call. The campaign rule that planted answers never enter summaries needs a targeted generation/memory acceptance check before live play; importer privacy alone cannot enforce that (`house-rules.md:59–60`).

## 6. Import model calls and local prerequisites

**[C]** Parsing/entities/history/archive make no model calls. `I/campaign-importer.ts:249` passes story.modelConfig, usage recorder and budget guard to createUniverse; `E/universes.ts:311–314` compresses public and private inputs separately. All compression uses **summarizer**, structured Zod output (`:194–237`). Normal separate mode: 2 public + 2 private = **4 logical calls**, because current canon-exceptions exists even with no ratified departures. One structured retry can double attempts. Combined mode: normally **2** logical calls, one per audience; on invalid structured output it falls back to two separate calls per audience, up to **12 attempts total** across both audiences (2 combined attempts + 4 fallback attempts per audience). Transport/auth/budget errors abort rather than fallback (`:208–211`). Recommended private routing still has two audience inputs, so these call-count shapes remain; chunking/context overflow is not implemented here. Full raw private canon can be much larger than the current exceptions file; prove its size fits the selected bridge/model before running.

**[C]** Existing CLI new-story path uses useLocalModelPreset=true (`run-import.ts:31–38`), and current local preset is Ollama, not Claude subscription (`E/stories.ts:297–304`; `apps/web/src/lib/ai/roles.ts:353–365,391–392`). **[P]** Always precreate the staging story and save explicit subscription settings before import. At minimum set summarizer; set all text roles for later play. Avoid silently falling back to OpenRouter, embeddings, image or video providers.

**[C]** Concurrent bridge work currently exposes `claude-code/<model>@<effort>`; supported UI labels include fable/opus/sonnet/haiku, effort low/medium/high/xhigh/max (`ai/roles.ts:466–501`). These are observed code choices, not proof any alias/effort works under this account. Gateway routes through CLAUDE_BRIDGE_URL/token and reports bridge-down guidance (`ai/gateway.ts:310–312,411`). Launcher starts bridge on loopback 8791, web on 3100, local Supabase and Inngest (`storyforge-local.bat`, final launch section; `scripts/claude-bridge.mjs`, final line). Launcher-generated token is inherited by its child windows; a separate import shell must use the same session token without printing/logging it, or start bridge and CLI in a shared secured environment. Do not put a token in this note or command history. Re-read these files after the concurrent job finishes.

**[P]** No owner-approved API spend is implied by this plan. Confirm subscription route, CLI login, allowance and model/effort support; get any necessary per-use approval before paid API calls. Import does not require research pipeline jobs: Inngest is only needed if separately choosing research, not for deterministic folder import plus synchronous compression. Check compression outputs non-null and key hard limits present; `E/universes.ts:223–242` can return null on structured failure rather than throwing, so import success is not evidence of complete canon.

## 7. Builder jobs and independent review

**[P]** Manager first approves the privacy representation and commissions/validates a narrow OpenSpec change (CLAUDE.md spec-first rule). Work in an isolated branch/copy; coordinate scripts/AI files with their current author. Each job below is approximately 90 minutes of bounded implementation; if it exceeds that, return a scoped follow-up rather than broadening silently. No HxH or genre conditions in engine code. Campaign editorial values belong in reviewed configuration, not engine branches.

1. **Import settings/preflight, zero-chapter mode.** Files: `I/campaign-folder.ts`, `campaign-importer.ts`, `dry-run-report.ts`, `universe-builder.ts`, their tests, CLI scripts after claim release. Add a validated configuration input (proposed `--config`, not available today) for universe name/schema/progression/rule mapping/audience policy; preserve legacy Naruto default deliberately. Validate before model calls/writes; report configuration and expected counts; distinguish intentionally empty from malformed transcript; reject unsafe target/retry. Acceptance: empty campaign 0 chapters/current_turn 0; correct name/schema/config with zero sheets; malformed input fails before writes; legacy Naruto fixtures pass; no model calls in dry-run.
2. **Audience partition shared by all sinks.** Files: `I/private-content.ts`, `public-archive.ts`, `campaign-folder.ts`, `campaign-importer.ts`, `universe-builder.ts`, `campaign-supplemental.ts`, tests. Use a single format-driven partition: configured whole private paths/prefixes plus GM-private blocks plus configured private labels such as “Next, if nobody interferes”. Preserve raw private fragments with source path/section provenance in privateCanonBible. Build public rules, compression input, entities and archives from the public result only; original private NPC file never becomes public entities/history. Exclude generated/retired directories via configured source inclusion, not a universe-name branch. Acceptance: distinct secret canaries in every syntax/file route absent from every public sink and present in private documents; a table containing one private row keeps public rows; public canon-exceptions, STATE and rules no longer disappear just for links. No new RLS tables required for this choice.
3. **Named-heading entities.** Files: `I/entity-block-parser.ts`, `campaign-importer.ts`, tests and dry-run counts. Recognize numbered H2 `[C]/[C?]/[O]` entries and tagged H3 people; strip numbering/tag decorations for display while retaining provenance; source-path type is authoritative for locations/factions, and collective NPC records need explicit structural handling. Do not turn “The fixer”, category headings, era sections, internal-faction reference lists or walk-on-name lists into fake people. Confirm 25 numbered locations plus the named Verrow Reach region (26 if approved), 16 numbered factions, curated named canon cast; report collective entries separately. Acceptance: reviewed name/type manifest with no drops or false entities; no private rows; correct creation history; existing Naruto headings/aliases remain supported. Freeze counts from this reviewed manifest rather than inventing a canon-person total here.
4. **Setup configuration and safe private-source viewing.** Files: a staging config/prepared-copy artifact in `handoffs/evidence/hxh-import/`, no source campaign edits; Rules page and `E/rule-visibility.ts` only if needed to expose raw private docs. Encode schema/mapping above. Provide GM-only raw-source display through existing story-specific viewer RPC, with text/Markdown sanitization and no private props sent to player components. Existing Rules projection prefers compressed private canon (`E/rule-visibility.ts:35–39`); compression is not full source browsing. Acceptance: all original private source readable verbatim by owner/entitled GM, none by player/spectator/unrelated GM; create empty PC, fill every sheet section, assign, edit and submit; no false inference that AI draft grants abilities. This job may split if UI takes longer.
5. **Local-run harness and verification evidence.** Files: import CLI scripts after current claim release, focused tests/SQL verification fixture, docs/runbook. Add local URL guard (current CLI only comments “local”), explicit configuration forwarding, final story/universe IDs, before/after counts, preflight and failure manifest without secrets. No auto-delete rollback. Acceptance: mocked model/failure-path tests; local transaction-scoped privacy tests of existing RLS; full app tests/typecheck/build and docs build if docs changed; real import performed only by Manager after approval, bridge-only usage evidence, player-page/export check and archive retirement demonstrated. Builder must not treat this plan as permission for paid generation or database writes.

**[P] Independent reviewer must** inspect shared partition use at every sink, raw private preservation (not just removal), SQL/RPC entitlement at exact pin and ownership transfers/clones, private names in rule IDs/dry-run/logs, source images, source history, retained tables, counts, partial failure/retry, field coverage and actual control assignment. Review source context and generated public/private payload fixtures; do not approve solely from passing tests. Never review code authored by the reviewing model; Manager chooses an eligible different author/model under shared rules.

## 8. Manager runbook after implementation/review

**[P] These are future instructions, not executed evidence. Stop before running until Manager has approved the plan and the scoped change.** Current commands and proposed commands are distinguished. Do not use hosted `db push`, reset, deletion, account deletion, backfill scripts or paid research to prepare this campaign.

1. Record `git status --short` and reviewed revision; reconcile concurrent bridge/script changes. Confirm migrations `20261122000002` through `000006` and other required reviewed changes are applied locally; do not bulk-apply half-written migrations. Existing local config: API 55321, DB 55322, Studio 55323, SMTP 55324 (`supabase/config.toml:10–30`). Use the existing launcher only after its own review. Runtime localhost connectivity was not checked here. Confirm app's actual resolved Supabase hostname is loopback **inside the import process**, without printing any keys; require new CLI guard to refuse otherwise.
2. Sign in as intended owner, create **blank** story “Hunter x Hunter — session zero (staging)”, no universe, no premise generation, no characters/turns. Set explicit Claude subscription text-role choices, especially summarizer; leave image/video/embedding work disabled/unrequested. Record owner UUID and story UUID from UI/Studio; this plan has no verified account IDs. Ensure target has never been pinned, not merely currently unpinned. Save turn settings above using app settings. Do not start a turn yet.
3. In local Studio SQL editor, record global counts and target counts below. An existing Naruto story must not change. Use recorded IDs, not a title lookup. SQL is observational and placeholders must be replaced:

```sql
select 'stories' as kind, count(*) from stories
union all select 'universes', count(*) from universes
union all select 'universe_versions', count(*) from universe_versions
union all select 'private_versions', count(*) from universe_version_private
union all select 'entities', count(*) from entities
union all select 'history', count(*) from entity_history
union all select 'chapters', count(*) from chapters
union all select 'sources', count(*) from story_import_sources
union all select 'assets', count(*) from story_import_assets
union all select 'usage', count(*) from usage_log;

select id, title, status, current_turn, universe_id, universe_version,
       inherits_private_universe, universe_first_pinned_at
from stories where id = '<STORY_UUID>'::uuid;
select 'entities' as kind, count(*) from entities where story_id = '<STORY_UUID>'::uuid
union all select 'history', count(*) from entity_history where story_id = '<STORY_UUID>'::uuid
union all select 'chapters', count(*) from chapters where story_id = '<STORY_UUID>'::uuid
union all select 'sources', count(*) from story_import_sources where story_id = '<STORY_UUID>'::uuid
union all select 'assets', count(*) from story_import_assets where story_id = '<STORY_UUID>'::uuid;
```

4. Build the reviewed prepared copy/configuration under evidence, preserving original campaign. Exclude generated vault duplicates, tool artifacts and unapproved images; explicitly include selected universal GM rules. Record its source-file/name/type/audience manifest and checksum. Current read-only command, from `apps/web`, is:

```powershell
npx tsx --require ./scripts/server-only-shim.cjs scripts/dry-run-import.ts ../../HunterXHunterLarp
```

   **[C]** This currently exits 1 on empty transcript and is incomplete for privacy. **[P]** After builder job 1, proposed exact interface (builder must implement or update runbook):

```powershell
npx tsx --require ./scripts/server-only-shim.cjs scripts/dry-run-import.ts ../../handoffs/evidence/hxh-import/prepared --config ../../handoffs/evidence/hxh-import/import-config.json
```

   Require 0 chapters, 0 PC sheets, configured HxH schema, approved entity manifest, 49 mapped public sections if retaining whole-section rules, preserved private documents, and no unresolved privacy/parse issue. The 26 locations/16 factions proposal is not a measured parser result. Record final exact public-canon count E, public sources S, approved assets A and private source count D before write. No runtime counts are claimed in this note.
5. After bridge/model approval, use existing command syntax only for the no-code route, **not** on the unsafe original folder:

```powershell
npx tsx --require ./scripts/server-only-shim.cjs scripts/run-import.ts <OWNER_UUID> <PREPARED_FOLDER> <STORY_UUID>
```

   Recommended path requires proposed job-1/5 interface:

```powershell
npx tsx --require ./scripts/server-only-shim.cjs scripts/run-import.ts <OWNER_UUID> ../../handoffs/evidence/hxh-import/prepared <STORY_UUID> --config ../../handoffs/evidence/hxh-import/import-config.json
```

   Token environment must match bridge session. Record real exit code, IDs, counts and redacted errors. If failure: stop, inspect exact phase, archive partial story, do not repin/reimport blindly. Current preloader loads environment with `@next/env` (`scripts/server-only-shim.cjs`, last line); no `.env` contents need appear in logs.
6. Repeat baseline queries. Relative to the already-created staging story: +1 universe, +1 public version, +1 private version; +E entities and +E creation-history rows; **0 chapters / 0 replay diffs**, current_turn still 0, campaign format, correct schema/progression/resolution, private inheritance true with first-pin timestamp. +S archive rows, +A asset rows/objects. Rule entries expected 49 public with proposed 2/43/4 split, and only explicitly mapped private rules; no ratified exception entries. Usage count depends on combined/separate/retries; inspect summarizer route/attempts and successful non-null compression instead of insisting on exactly four usage rows. Global deltas can be contaminated by other jobs, so compare story-scoped records and recorded IDs.
7. Check raw public payloads before adding actual players. Query target data and test canaries from the fixture, not only the literal GM-private label:

```sql
select type, count(*) from entities where story_id = '<STORY_UUID>'::uuid group by type;
select source_path from story_import_sources where story_id = '<STORY_UUID>'::uuid order by source_path;
select entity_schema, progression_model, progression_config, resolution_model,
       resolution_config, validation_rules, canon_bible_summary, canon_bible_rules_only
from universe_versions where universe_id = '<UNIVERSE_UUID>'::uuid and version = 1;
select jsonb_array_length(validation_rules) as public_rules
from universe_versions where universe_id = '<UNIVERSE_UUID>'::uuid and version = 1;
select count(*) from story_import_sources
where story_id = '<STORY_UUID>'::uuid
  and (source_path in ('GM.md','entities/npcs/original.md')
       or source_path like 'threads/%' or source_path like 'obsidian/_retired/%');
-- Must be zero, but also inspect CONTENT canaries: path checks alone are insufficient.
```

   Open a separate player account/session and `/stories/<id>/rules`, `/entities`, individual entity/history pages, World and export. Rules shows only public rules/canon; no private-source response or hidden NPC cards. Empty-story export contains no private context. Test source table and private RPC directly as the member (SQL editor is admin, not proof of player isolation). Local transaction test, with registered fixture player UUID:

```sql
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"<PLAYER_UUID>","role":"authenticated"}', true);
select count(*) from universe_version_private
 where universe_id = '<UNIVERSE_UUID>'::uuid and version = 1; -- 0
select * from load_private_universe_for_viewer(
 '<STORY_UUID>'::uuid, '<UNIVERSE_UUID>'::uuid, 1); -- no private row
select source_path, content from story_import_sources where story_id = '<STORY_UUID>'::uuid;
select name, data from entities where story_id = '<STORY_UUID>'::uuid;
select diff from entity_history where story_id = '<STORY_UUID>'::uuid;
rollback;
```

   Repeat with spectator, unrelated account/GM, entitled owner/GM, and a player-created story on this universe; correct owner/GM must see D private documents, other cases must not. SQL fixture must verify helper parameter order/signatures against applied migrations before running. Page checks must inspect responses, not only hidden DOM. Do not log actual private text to public evidence.
8. After session zero, players create via Entities → Character, fill sheet fields/worksheet, GM assigns controller. Optional designer call only after model approval. Create/open the first freeform turn only once the group, era, place and opening are agreed; submit player intentions then generate/review chapter 1. Verify planted facts are absent from subsequent summaries/prompts and private references remain private. This is a separate generation acceptance step, not something the importer proves.
9. Undo without deletion: owner uses story **Archive** (`apps/web/src/app/stories/[storyId]/page.tsx:210–213`; `E/stories.ts:364–365`). Rename clearly as retired if needed; record story/universe IDs and failure phase. Archive preserves membership and read access; it is **not** a remedy for a privacy leak. If anything private reached member rows/history, restrict access through the existing member-management workflow and stop further use; do not attempt “cleanup” by rewriting append-only history. Retain unused universe/version rows, never publish/list them, and do not affect other campaigns. Fresh attempt uses a new unpinned staging story, never deletion as rollback.

## 9. Questions for the owner / table before chapter 1

**[F/P]** These remain choices, not filled-in defaults (session-zero `:3–105`):

- Who is playing now, their accounts, and which accounts are owner/GM/player; do not infer attendance from pre-generated notebook names.
- Five world dials; PvP consent, content limits, relay consent, secret channel and memory-gate lookup agreement; adopt universal v2 or retain v1, acknowledging the combat-stop mismatch.
- Era/date, starting place, shared reason to stay together, Hunter status, starting Nen access, shared first aim and opening scene.
- Each character's identity, ties, skills, Nen theme/type choice, limits and prices, personal aims, play preferences and designed appearance. GM alone sets undiscovered weaknesses and personal breakthrough conditions, privately.
- Claude model/effort per active role (especially summarizer for import, narrator, validator/gatekeeper/extractor, character_designer/world_builder if used); account login/allowance; whether combined canon passes are wanted. Do not interpret a catalog alias as tested support.
- Whether images are used, style/likeness consent, where stored, and approval of each paid call; no image generation is necessary to start.

**[P] Manager decisions before dispatch:** approve private original NPCs as GM reference documents rather than hidden tracked entities; approve proposed severity mapping and handling of public canon-exceptions; approve staged execution only after independent review. Escalate to owner only where the product tradeoff or existing approval rules require it. No owner response is needed for completion of this plan.

## What was done / checks

Only this plan note was created. Repository source, campaign authority files, importer evidence and relevant specifications were inspected with read-only file/line searches. Current CLI scripts were reread near the end because they are in the concurrent work area; they still had the behavior cited above. The working tree contains many pre-existing modifications; no claim of a clean tree or stable reviewed revision is made.

| Handoff check | Result | Real evidence / limitation |
|---|---|---|
| Per-file storage/privacy trace | pass (static) | Production importer and SQL policies cited above; Appendix A enumerates every current Markdown source, including derivative notes. No runtime assertion. |
| Options / zero chapters / schema / settings / calls / runbook | pass (plan) | Sections 2–8; proposed flags explicitly distinguished from existing flags. |
| No implementation, DB or model work | pass | No importer execution, DB command, build/test, HTTP request or model call was made. |
| Graphify existing graph | skipped | `Test-Path graphify-out/graph.json` returned `False`. Building a graph would violate the sole-note-write scope; direct source reading used. |
| Full runtime, RLS, UI and generation checks | skipped | Forbidden by handoff. Existing dry-run evidence was read, not rerun. No health/credentials/account/bridge functionality asserted. |
| Independent review of this plan | pending | Manager must review; author did not approve own plan. |

## Failed or skipped

**Actual read/search failures:** PowerShell passed wildcard paths literally to rg in several discovery calls: `The filename, directory name, or volume label syntax is incorrect. (os error 123)` for `supabase/migrations/*`, `apps/web/src/lib/engine/export*`, `HunterXHunterLarp/threads/*.md`, and `supabase/migrations/20261122000006*`. Replaced these with directory searches / exact filenames. Initial guessed `apps/web/src/lib/export`, `E/entity-control.ts` and `E/control.ts` paths did not exist; located actual `E/export.ts` and `E/entity-claims.ts`. A bracketed route Get-Content call returned `A parameter cannot be found that matches parameter name 'Encoding'`; corrected to `-LiteralPath` and read Rules page successfully. Several combined read outputs were truncated; follow-up targeted excerpts were used for cited behavior. These were inspection errors, not failing application checks.

**Scope-limited omissions:** no runtime tests/builds/DB/network/models; no full review of unrelated AI work; no external HxH canon research; no claims/log edits outside this note. Source format/privacy review is not an exhaustive line-by-line lore audit. Generated Obsidian files were inventoried/routed, not certified as free of semantic spoilers. Any future code change still needs normal tests and independent review.

## Review

**Reviewer:** Pending Manager / different author-model review of this plan. Static findings for dispatch, ranked:

1. **P1 fix-now:** raw private original NPCs persist as entities/history and archive; threads persist in member archive. Root cause: audience policy not applied before normalization and archive filter recognizes marker blocks, not whole private files. `I/campaign-importer.ts:279–300,407–411`; `I/public-archive.ts:4–11`.
2. **P1 fix-now:** simply supporting more headings would expose more private facts. Root cause: raw entity parser bypasses shared filtering and entity read model is member-wide. `I/entity-block-parser.ts:256–278`; `E/entities.ts:137–173`; entities/history migration `:44–60`.
3. **P2 fix-now:** HxH gets Naruto name/schema/cause tags with zero sheets; most named entities lost. Root cause: fixed universe builder and mismatched heading grammar. `I/campaign-importer.ts:240–244`; `I/entity-block-parser.ts:183–208`.
4. **P2 fix-now:** “Next, if nobody interferes” remains public; filtered private source is dropped instead of preserved. Root cause: marker-only filter without audience partition. `I/private-content.ts:11,55–81`; `I/universe-builder.ts:115,161`.
5. **P2 fix-now:** dry-run incomplete and zero-chapter status disagrees with write path; partial-target retry unsafe. `I/dry-run-report.ts:64–74,126–145`; `I/campaign-importer.ts:216–251,308`; `dry-run-import.ts:25`.
6. **Owner/Manager decision:** private reference documents versus full hidden NPC entities; whole-section block/log policy; universal v2 adoption. These are proposed tradeoffs, not approved fixes.

## Next

Manager reviews this plan, chooses privacy representation and rule mapping, then commissions a validated scoped change and the bounded builder jobs. Coordinate with concurrent Claude bridge author before touching scripts. Return for independent code review before local import. Owner receives the short click sequence after runtime verification: open local StoryForge → session-zero story → Rules → Entities/create character → GM assigns controller → first turn after agreements. Nothing has been imported or promoted by this task.

## Appendix A: exhaustive current Markdown routing inventory

The following table is appended from a filesystem read inventory. **[C/P]** “A: keep/filter” and “A: omit” are static deductions from `I/public-archive.ts:4–11`, not execution of that function. “Normalize” is the specialized path from `I/campaign-folder.ts:73–98`; destinations and exceptions are explained in section 1. Every Markdown file has the archive path even if it is not a specialized source. Non-Markdown assets/ignored files are covered separately above.

| Source relative to HunterXHunterLarp | Specialized normalization | Archive route today |
|---|---|---|
| `canon-exceptions.md` | private canon + numbered-exception parser (0 rules) | A: omit |
| `chapters/index.md` | none | A: keep/filter |
| `entities/characters/_TEMPLATE.md` | none | A: keep/filter |
| `entities/factions.md` | entity-block parser | A: keep/filter |
| `entities/locations.md` | entity-block parser | A: keep/filter |
| `entities/npcs/canon.md` | entity-block parser | A: keep/filter |
| `entities/npcs/original.md` | entity-block parser | A: keep/filter |
| `GM.md` | none | A: omit |
| `obsidian/Hunter x Hunter larp/00 Start Here/Decisions we need to make.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/00 Start Here/Home.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/00 Start Here/How this vault works.md` | none | A: omit |
| `obsidian/Hunter x Hunter larp/00 Start Here/What has been set up.md` | none | A: omit |
| `obsidian/Hunter x Hunter larp/01 How We Play/Campaign folder guide (full text).md` | none | A: omit |
| `obsidian/Hunter x Hunter larp/01 How We Play/GM rules v2 (full text).md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/01 How We Play/House rules.md` | none | A: omit |
| `obsidian/Hunter x Hunter larp/01 How We Play/How we play (short version).md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/01 How We Play/Image workflow (full text).md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/01 How We Play/Lessons from Naruto and Black Clover.md` | none | A: omit |
| `obsidian/Hunter x Hunter larp/01 How We Play/What changed from v1 and why.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/02 Session Zero/1 Table agreements.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/02 Session Zero/2 When and where.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/02 Session Zero/3 Who we are as a group.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/02 Session Zero/4 Character questions - David.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/02 Session Zero/4 Character questions - Gino.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/02 Session Zero/4 Character questions - Noah.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/02 Session Zero/4 Character questions - Sammy.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/02 Session Zero/4 Character questions - Tamarii.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/02 Session Zero/5 Images.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/02 Session Zero/Session zero.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Canon and invention.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Canon exceptions.md` | none | A: omit |
| `obsidian/Hunter x Hunter larp/03 World/Eras.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Eras/E0 - Before the 287th Exam.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Eras/E1 - 287th Exam and Heavens Arena (about Jan to mid 1999).md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Eras/E2 - Yorknew (September 1999).md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Eras/E3 - Greed Island (late 1999 to 2000).md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Eras/E4 - Chimera Ant crisis (2000 to 2001).md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Eras/E5 - Chairman Election (2001).md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Eras/E6 - Dark Continent expedition (2001 onward, unresolved in canon).md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Groups.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Groups/Beyond Netero's Expedition.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Groups/Chimera Ants.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Groups/Collectors' Table.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Groups/Greywater Salvage Company.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Groups/Heavens Arena's Floor Masters.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Groups/Hunter Association.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Groups/Kakin Royal Family.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Groups/Kurta Survivors.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Groups/Lantern Wardens.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Groups/Mafia Community.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Groups/NGL's Hidden Leadership.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Groups/Nostrade Family.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Groups/Null Choir.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Groups/Phantom Troupe.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Groups/Quiet Ledger.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Groups/Zoldyck Family.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Guide/Canon dials to set together.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Guide/Confidence report (what we are unsure of).md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Guide/Dangers.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Guide/Hard rules of this world.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Guide/Hunter Association - licence, exam and ranks.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Guide/Open mysteries.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Guide/Technology, travel, money, daily life.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Guide/The map in words.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Guide/Things worth remembering.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Nen.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Nen/Aura and nodes.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Nen/Aura bands.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Nen/Awakening.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Nen/Capacity (memory).md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Nen/Conditions, limitations and vows.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Nen/Finding your type.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Nen/Hatsu worksheet.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Nen/How fights are judged at this table.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Nen/If the story starts before Nen.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Nen/Mastery tiers in fights.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Nen/Nen after death, curses and exorcists.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Nen/Nen beasts, parasitic and joint types, objects and contracts.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Nen/Specialists.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Nen/The applied techniques.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Nen/The four principles.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Nen/The hexagon.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Nen/The six categories.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Nen/What Nen cannot do at this table.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Battera and Tsezguerra.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Beyond Netero.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Biscuit Krueger.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Cheadle Yorkshire.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Chrollo Lucilfer.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Genthru.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Ging Freecss.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Gon Freecss.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Gotoh and the butlers.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Hanzo.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Hisoka Morow.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Illumi Zoldyck.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Isaac Netero.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Kakin princes.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Killua Zoldyck.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Kite.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Knov and Palm Siberia.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Knuckle Bine and Shoot McMahon.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Kurapika.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Leorio Paradinight.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Light and Neon Nostrade.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Menchi.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Mizaistom Nana.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Morel Mackernasey.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Pariston Hill.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Pokkle.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Razor.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Rules for using canon characters.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Satotz.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Senritsu.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Silva and Zeno Zoldyck.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Spiders (Troupe members).md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Surviving Chimera Ants.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Ten Dons and Shadow Beasts (people).md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Tonpa.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Wing.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Zodiacs.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/People/Zushi.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Ashfall Line.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Black Whale.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Dolle Harbor.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Glam Gas Land.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Greed Island.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Heavens Arena.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Jappon.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Kakin Empire.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Karsa Deep.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Kukuroo Mountain.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Lake Mobius.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Lukso Province.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Meteor City.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Milsy Wetlands.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Mitene Union.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Port Verrow.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Swaldani City.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Tolme Monastery.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Trick Tower.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Verrow Reach.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Visca Forest Preserve.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Whale Island.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/World Tree.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Yorknew City.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Zaban City.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Places/Zevil Island.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/Progression.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/03 World/World guide.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/04 Characters/Characters.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/05 Chapters/Chapters.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/05 Chapters/Current state.md` | none | A: omit |
| `obsidian/Hunter x Hunter larp/05 Chapters/Rulings log.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/06 Images/Gallery.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/06 Images/Images - how it works.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/06 Images/Style bible.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/07 Notebooks/Notebook - David.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/07 Notebooks/Notebook - Gino.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/07 Notebooks/Notebook - Noah.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/07 Notebooks/Notebook - Sammy.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/07 Notebooks/Notebook - Tamarii.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/07 Notebooks/Notebooks - how they work.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/Templates/Character questions.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/Templates/Character sheet.md` | none | A: keep/filter |
| `obsidian/Hunter x Hunter larp/Welcome.md` | none | A: keep/filter |
| `OGFile.md` | chapter parser (0 chapters) | A: keep/filter |
| `README.md` | none | A: omit |
| `research/canon-research.md` | none | A: keep/filter |
| `rules/house-rules.md` | canon + section rules | A: omit |
| `rules/nen.md` | canon + section rules | A: keep/filter |
| `rules/progression.md` | canon + section rules | A: keep/filter |
| `rules/universe.md` | canon + section rules | A: omit |
| `rulings-log.md` | none | A: keep/filter |
| `session-zero.md` | none | A: keep/filter |
| `STATE.md` | none | A: omit |
| `threads/clocks.md` | none | A: keep/filter |
| `threads/story-threads.md` | none | A: keep/filter |
| `visuals/manifest.md` | none | A: keep/filter |
| `visuals/style-bible.md` | none | A: keep/filter |

**[F] Inventory totals:** 182 Markdown files; 160 beneath obsidian. Counts are filesystem inventory, not database rows.

**[C] Read snapshot SHA-256 (for Manager to detect concurrent edits before dispatch):**

| Source | SHA-256 |
|---|---|
| `apps/web/src/lib/import/campaign-importer.ts` | `dcb4a083d96dda98d7b82fb8b63b456f956320ae619b022ce293efcfdb3ebc52` |
| `apps/web/src/lib/import/public-archive.ts` | `90c1071d3afbda0fbd0aaa64f737cc4fd53105d171c906e34ce1f101b95d6ca8` |
| `apps/web/src/lib/import/private-content.ts` | `4dfa36fd74de488d689a81c523f7c10ec0033f7eb011d166f3ab0ce2899744aa` |
| `apps/web/src/lib/import/entity-block-parser.ts` | `871abc5ba13152c9dcf9b7e1c5aacb89820fb212629d7300482b24b652f1bb87` |
| `apps/web/scripts/run-import.ts` | `9136578e5cbf59a57f578c46d4d897efe35bbb7f4cc8b41d2f91de9f5930b543` |
| `apps/web/scripts/dry-run-import.ts` | `8805b1917c52a6c55d8c6b018bf7dfc3f1b0ed631907af4cf85cd360166a2a9a` |
| `apps/web/src/lib/ai/roles.ts` | `3d75afc55d1c7f00f87abc0fb80af0f9beaefe1456b879b56c0969c0d8be0ef7` |
