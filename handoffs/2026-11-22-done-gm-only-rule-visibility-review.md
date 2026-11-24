# Done note: GM-only rule visibility and import owner decisions review

**By:** Codex B, Reviewer (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-gm-only-rule-visibility.md`

## Result

Done: independent scoped review completed; both changes need corrections before approval. This is a review result, not implementation or promotion approval.

- **gm-only-rule-visibility: CHANGES NEEDED.** Source-pinning authorization bypass, incomplete validation context, archive cross-reference gap, and image-prompt disclosure path remain.
- **campaign-import-polish group 5: CHANGES NEEDED.** Severity/routing and the required real-source phrase checks pass; aggregate false positives and missing visibility counts remain.

## What was done

- Read shared/project rules, both Builder handoffs and done notes, the previous import-fix done note, relevant build-plan constraints, both change specifications, changed application modules and callers, migrations and SQL tests.
- Independently inventoried direct tables, RPC grants, server readers, generation streaming, pages, exports, search, clone and realtime paths. Reviewed the Manager's cascade changes and the final `privateContext` edit.
- Ran the required full unit suite, typecheck and read-only real-campaign dry run. Added a check-only probe script under `handoffs/logs/` using actual source functions with model/database dependencies stubbed; no paid calls or database writes.
- Claim: review of these two packets only, completed by this note. `handoffs/STATUS.md` was read but not edited because the dispatch permits writes only to the done note and logs.
- Wrote this note and `handoffs/logs/2026-11-22-gm-visibility-review-current-*`, `2026-11-22-gm-visibility-review-probes.cjs` and its log; appended the done-note history. No source, spec, migration or campaign edits, commits, deletes, builds, Supabase commands or live writes.

## Review

**Reviewer:** Codex B, independent of the submitted Builder/Manager changes. These findings are returned through this file for Manager dispatch; none was fixed in place.

### F1 — P1, fix-now: creating another story grants access to the source's private universe

`supabase/migrations/20261122000002_gm_only_rule_visibility.sql:35`, `apps/web/src/lib/engine/stories.ts:274`, `apps/web/src/app/stories/new/actions.ts:38`.

The policy trusts owner/GM membership in **any** story pinned to the version. A player can submit the original universe ID to `createStoryAction`; `createStory` resolves it with a service-role read and creates a story with that player as owner, without checking source ownership, visibility or permission to inherit private material. The creating RPC inserts the owner's membership (`20260817000003_create_story_with_universe.sql:33`). The player can then SELECT `universe_version_private` through REST, or visit the new story's Rules page as its owner. Public sources are available in the picker; a private source ID already known to a member also works through a crafted action request. Latest-version pinning suffices for the common/current version; older-version pins also need authorization scrutiny.

Root cause: a caller-created story pin is treated as a trusted private-content entitlement. Clone omission does not close this alternative. The source-level mocked probe confirms that arbitrary IDs reach `create_story` with the requesting player as owner; the policy consequence follows directly from SQL. No runtime exploit was executed against a database. Authorize private inheritance independently of self-created pins, and ensure ordinary new-story/public pin flows cannot mint that entitlement. The SQL test's unrelated story has a NULL universe pin, so it misses this attack.

### F2 — P1, fix-now: image prompts receive GM-note prose and unfiltered entity data

`apps/web/src/lib/engine/image-prompts.ts:177`, `apps/web/src/lib/engine/image-prompts.ts:204`, `apps/web/src/lib/engine/image-prompts.ts:94`.

The service reads raw chapter prose and entity `data`, then sends both into the illustrator prompt. Unlike narrator context (`context.ts:222`), it does not call `stripGmNotes`. The probe supplies a recognized `**GM note on this chapter's shape:**` paragraph and verifies its body appears in the image prompt; an extra private entity field is serialized too. The local GM-note contract explicitly says notes must not enter any model context (`lib/markdown/gm-notes.ts:7`).

The text model may reproduce that material in its returned prompt. Outputs are stored unredacted on member-readable `chapters.image_prompts` (`image-prompts.ts:140`), and, when illustration is enabled, in `chapter_images.prompt` before `generateImage` sends them to the image provider (`chapter-illustration.ts:133`, `chapter-illustration.ts:217`). There is no direct private-universe-table join here: private rule/canon material can enter indirectly when narration/extraction has copied it into prose/entity state. Raw GM-note input is a deterministic, independently reproduced path; reproduction of a note in a model's output was not asserted or tested with a paid call. Strip notes and project approved visual/entity fields before prompting, with regressions. Manager may route the code repair to the image change, but the disclosure must remain a recorded finding here.

### F3 — P1, fix-now: validator context partition drops canon from member rules

`apps/web/src/lib/engine/validator.ts:78`, `apps/web/src/lib/engine/turns.ts:1506`.

The final `privateContext` change is wired through its caller, but is behaviorally incomplete. `canonText` contains public plus private canon. Whenever a private row exists, **all** canon is removed from the member-rule batch. Only GM rules get the combined canon, and that second call is skipped when there are no applicable private rules. Thus a supported private-canon-only version gives no canon to any validator; with private rules, public rules such as `standard.canon_contradiction` still cannot check the supplied canon. The probes reproduce both call shapes. An empty private row also activates this branch.

Root cause: one combined canon string plus a boolean cannot preserve audience-specific validation inputs. Keep public/private canon separately and ensure full-canon enforcement also covers general canon checks while any explanation produced with private context is classified private. Merely passing private canon back into the public batch would recreate the flag-description leak. Existing tests deliberately assert that the member prompt contains no secret, but do not assert retained public-canon checks or private-canon-only enforcement.

### F4 — P2, fix-now: archive exclusion recognizes GM.md references but misses canon-exceptions references

`apps/web/src/lib/import/public-archive.ts:7`.

The function omits both private basenames themselves, but cross-reference omission matches only `GM.md`. A normal document containing `See canon-exceptions.md #1. Secret fixture text.` remains public with its unmarked repeated secret. The probe reproduces this. This conflicts with the change's explicit requirement to exclude documents referring to private source documents. Handle the complete private source set, preserving the conservative policy without matching campaign-specific secret phrases. The current real campaign passes its three required phrase checks; that does not cover this source-reference shape.

### F5 — P2, fix-now: the aggregate heuristic can discard an actual named faction

`apps/web/src/lib/import/entity-block-parser.ts:95`.

A counted name plus three comma-delimited fragments in the first sentence is treated as proof of a collection label, without checking what is being enumerated. Actual-function fixture `- **The Three Wardens** - A named guild led by Ada, Bea, and Cyra.` is dropped as `aggregate-counted-enumeration`, although it is one named faction with character leaders. This violates the preservation intent of the faction/member exception. Require structural evidence of a label enumerating same-type entities; otherwise retain or flag for review instead of silently discarding it.

In the real dry run, the eight newly classified aggregate skips are collection headings/list labels; I did **not** identify a real named entity wrongly removed among those eight. The synthetic case demonstrates the generic false-positive boundary. Two real aggregate-like entries remain: `Training Grounds (numbered)` and `Clan compounds` (`NarutoLarp/entities/locations.md:28`, `:36`). They have no supported same-type roster structure; do not invent name-based exclusions. If the owner intends those removed too, Manager needs an explicit handling decision for unsupported prose-only collections.

### F6 — P2, fix-now: dry run omits required visibility counts

`apps/web/src/lib/import/dry-run-report.ts:54`, `apps/web/src/lib/import/dry-run-report.ts:136`, `apps/web/src/lib/import/dry-run-report.ts:192`.

The report drops `visibility` while constructing its rule records and prints only severity counts. Section B of the owner-decisions handoff explicitly requires counts per severity **and visibility**. The real output has block 12 / warn 30 / log 0, but no GM/member counts. Preserve visibility in the report and print GM 12 / members 30. Also, the skipped-block formatter at line 184 omits `sourcePath` even though records contain it and the aggregate spec requires a source and reason; include it so omissions can be traced.

### F7 — P1, owner-decision: generic proposal history does not establish secrecy of generated or streamed prose

`apps/web/src/lib/engine/turns.ts:1206`, `apps/web/src/lib/engine/turns.ts:798`, `apps/web/src/app/stories/[storyId]/turns/[turnId]/generate/route.ts:76`.

Gatekeeper reasoning and limits derived from private rules remain in its internal return and are interpolated verbatim into narrator instructions. Narrator context also receives private canon. Its output is streamed to the requesting member **before validation**; failed drafts are retained as member-readable `turns.partial_prose` (`turns.ts:1021`, `turn-panel.tsx:413`). A model may quote or paraphrase private rulings there, in eventual prose, or in a public-rule description based on that draft. The existing validator is a consistency checker, not an output disclosure check. A later publication check alone cannot retract streamed text.

This is an identified flow and missing guarantee, not a claimed observed model disclosure. The design explicitly defers semantic-output secrecy; the handoff's stronger "every path" goal therefore cannot receive unconditional approval. Manager/owner must settle the player-visible disclosure boundary, including pre-validation streams and failed drafts, before claiming full privacy. Preserve engine use of private canon while defining the permitted narration/reason output policy.

## Required determinations and independent reader inventory

This inventory groups readers by their actual persisted input, rather than assuming all output is safe because it has no private-table join. Detailed search evidence is in `-current-readers.log` and `-current-rpcs.log`.

| Reader / boundary | Determination |
|---|---|
| Direct `universe_versions`, public universe/version previews | New application writes split private rules/canon before public compression/storage. No private-table join. Legacy public secrets remain by the explicit no-backfill decision. |
| Direct `universe_version_private` | Correct role test for a fixed trusted membership/pin; F1 shows the entitlement can be self-created. Player/spectator and removed member without another entitlement fail; universe owner always passes. Owner/GM at another version fails for this version. Owner/GM in an unrelated story pinned to the **same** version passes by design, which is the important missing SQL scenario. |
| Direct `chapter_private_flags` | Owner/GM membership in that exact story only; player/spectator/unrelated/removed member denied. Universe ownership alone grants no flag access. Composite FK prevents authorizing chapter A as story B. |
| `can_read_private_story` / `can_read_private_universe` RPC | Pinned search paths and explicit authenticated/service grants; boolean authorization results only. Arbitrary IDs do not reveal private text or arbitrary target existence: false for unauthorized IDs, true only for the caller's own ownership/membership relationships. Universe-owner helper can return true for a nonexistent version, but returns no row/content. |
| `save_universe_version`, `publish_chapter_with_private_flags` | Explicitly revoked from PUBLIC, anon and authenticated; service-role only. No browser execution path found. Older version/publication/worker/similarity RPCs are also revoked from browser roles in their defining migrations. |
| `clone_universe` | Copies/returns public version columns only; never selects or copies either new private table. No private inheritance on clone. Its existing caller-supplied `p_owner_id` trust is separate legacy authorization debt; no new private payload is returned by it. |
| Other authenticated RPCs | `search_story` returns chapter/entity snippets, not private rows; `resolve_share_link` returns a story UUID; `is_story_member_for_universe` returns a boolean; invite join, ownership transfer and leave manage membership/story rows, not private payloads. Such membership changes can change private entitlement as specified. No additional private-table reader found in migration inventory. |
| Create/publish/research/schema-edit paths | `universes.ts` routes rules and compresses canon by audience; responses are public rows. Schema edit service-loads and atomically carries private payload forward. Research drafts/jobs are owner-controlled before publishing. New-story pin and premise-finalization creation need F1's authorization repair. |
| Rules server page | Membership checked via `getStory`, private load gated by story owner/GM and session RLS, then pure projection. Player receives neither GM rule text nor count. Original source universe owner can still read directly through RLS even when page story-role gate is narrower. |
| Consistency page/actions | Member authorization before service private-detail fetch; pure projection reasserts generic player descriptions and strips scope IDs. GM override notes are user-authored, not automatic copies of flag text. |
| Gatekeeper reasons/proposals | Full rules/canon enter `universeRulesText` and `buildGatekeeperPrompt`. For a new private-context version, `gatekeeper.ts:196` stores exactly `A GM-only rule was considered in this ruling.`; limits/alternative/cost are null. `getStoryProposalHistory` and Consistency (`page.tsx:151`) display that generic line, not the model reason/check/paraphrase. Full internal reasoning continues to narrator (F7). No private-context bit for legacy public GM rules without a private row is part of the deliberate no-backfill limitation. |
| Moderator reasons — Q5a | `moderation/moderate.ts:69` builds the prompt from **content rating and submissions only**, not universe rules/canon; `turns.ts:630` calls it before context assembly. Its model-written reason is stored unredacted in `turns.moderation_reason` (`turns.ts:635`, `:649`) and block errors reach the turn action/stream. Contrary to the question's premise, no new GM rule is supplied to this moderator, so no direct private-rule reason leak was found. If private context is added later, this unredacted reason sink needs an audience policy. |
| Turn context, validation, retry, streaming and failed drafts | Trusted service private read is independent of triggering role; database errors throw and malformed private rules fail closed. Missing row means legacy behavior. Narrator/Gatekeeper get combined canon/rules; validator has F3. Retry addenda retain private descriptions internally; retry exhaustion reports rule IDs, with imported IDs safely using numbers. Streams/partial prose remain F7. |
| Chapters table/page, share page, export jobs/Markdown/PDF/EPUB | Read prose/public metadata; no private-table join. They inherit any prose disclosure, and raw stored GM-note paragraphs are not made private merely by UI rendering. `export.ts:60` and `share-links.ts:172` read raw prose. Chapter reports for new GM flags are generic at persistence, not just hidden by UI. |
| Search page, chapter-search API, direct search RPC | Read chapter prose/summary and entity data, no rule/canon/private-table join. They can redistribute derived disclosures already in those inputs; direct RPC uses raw chapter search fields rather than the page's cleaned Markdown projection. |
| Entity actions/pages, world advisor/arc authoring, premise creation | Existing `getUniverseVersion`/latest readers return public canon/rules only. Entity state/advisor output can still inherit already-published narrative facts. Voice-lab snapshot API is explicitly owner/GM. |
| Supplemental archive SELECT/sync and import assets | New archive writes pass the public builder, which currently has F4. Real-source selected phrase checks pass. No backfill/retirement of old archived originals; existing rows are not sanitized by simply omitting their next upsert. Image assets are a separate existing member-readable surface. |
| Image worker/prompts/images | F2. Private universe tables are not queried directly, but raw prose/entity inputs and stored prompts are additional disclosure surfaces missing from the Builder's table. |
| Account export, logs and `usage_log` | Account export includes personal submissions/membership/usage, no private version/report. `ai/usage.ts:26` records model/token/cost/status metadata, not prompts or generated explanations. Application errors usually log IDs/messages rather than full model prompts; malformed-output causes and provider error text are not a semantic privacy proof. No new explicit private-payload log insert found. |
| Realtime | Only `research_jobs` is explicitly added to `supabase_realtime` by repository migrations. Neither private table is published. Actual database publication/grant drift was not inspected, as database commands are prohibited. |

Additional paths missed or insufficiently distinguished by the Builder: self-owned source pinning (F1), image prompts (F2), pre-validation SSE/failed partial prose (F7), raw prose passed to export/share/search, and moderator reason handling (not actually a rules reader).

### Atomicity, deletion and legacy behavior

- The publication wrapper calls `publish_chapter`, then inserts private flags in one transaction. A flag insertion failure **does roll back publication and queue inserts**. That is explicitly required by the change's private-flag-failure scenario, and is acceptable under constraint 2: private report persistence is part of publication, while extraction work still runs later. No new extraction wait was introduced. This is not a finding requiring an owner gate.
- Manager's `ON DELETE CASCADE` additions correctly let private dependent rows follow universe-version/story/chapter deletion. Account deletion follows existing parent-table lifecycle rules; the new FKs do not create an extra restriction. Existing chapter `id` uniqueness makes the added `(id, story_id)` unique constraint safe for existing data; it adds a redundant supporting index but correctly binds the composite FK.
- No private row returns null, old visibility-less rules still parse as members, public-only writes use existing RPCs, and public-only proposal explanations keep existing behavior. A missing/failed private read is not silently converted into an empty rule list: database errors throw; absent rows intentionally mean legacy. An absent parent version retains the existing default fallback, but FK integrity normally precludes that for pinned stories.

## Checks

All application commands ran from `apps/web`. Log prefix is `handoffs/logs/2026-11-22-gm-visibility-review-`.

| Check | Result | Actual output / evidence |
|---|---|---|
| `npm test -- --configLoader native --pool threads` | PASS, exit 0 | `Test Files 117 passed (117)`; `Tests 1199 passed (1199)`; duration 3.94s. `current-tests.log`. |
| `npm run typecheck`, first run | FAIL, exit 2 | `tier-model-picker.tsx(16,6): error TS2375` — `onValueChange: ((value: string) => void) \| undefined` incompatible with optional `(value: string) => void` under `exactOptionalPropertyTypes`. `current-typecheck.log`. This is the excluded, actively changing model-tier job; no repair made here. |
| Typecheck, one rerun after parallel work advanced | PASS, exit 0 | `> tsc --noEmit`, no diagnostics. `current-typecheck-rerun.log`. |
| Required read-only dry run | Completed parsing; FAIL exit 1 for source issues | 46 chapters; 15 chapter issues; 9 sheets; 118 non-character entities; 24 merges; 42 rules (12 block, 30 warn, 0 log); 3 private-content section removals. `current-dryrun.log`. No visibility counts printed. |
| Actual-source sink/route probes | PASS, exit 0 | 30 member/warn rules, 12 GM/block rules, 13 public archive documents; zero case-insensitive `Senju father`, `eye arc`, `SA-1` matches in member rules, canon or archives. `probes.log`. |
| Read-only attack/edge probes | Reproduced findings, exit 0 | Arbitrary source pin sent with player as owner; canon-exceptions cross-reference copy retained; named guild wrongly dropped; two real collections retained; GM note/entity fields in image prompt; missing validation canon in both private-row cases. `probes.cjs`, `probes.log`. Assertions intentionally confirm current bugs; exit 0 is not approval. |
| SQL/RLS/advisors | Static review only; execution SKIPPED | Manager reports all SQL assertions/coverage/advisors passed. This run did not execute them or treat the report as independent runtime verification. |
| Builds, real import, browser/REST exploit, paid/provider calls | SKIPPED as scoped | No build, Supabase command, DB write, real import or provider request. |
| Graphify | SKIPPED index build | No `graphify-out/graph.json` exists. Building would write outside the handoff's allowed note/log scope; direct source tracing used instead. |

Dry-run command:

```powershell
node --require ../../handoffs/logs/import-polish-sandbox-user-info.cjs --require ./scripts/server-only-shim.cjs --require ../../handoffs/logs/import-polish-typescript-loader.cjs scripts/dry-run-import.ts
```

The 15 source issues are missing STATUS in chapters 8, 10, 11, 13–16, 18, 20–23 and 25; a retcon/provisional marker in 43; a ragged row in 46. Choji, Ino and Shikamaru still have missing-Jutsu warnings. These are existing data issues, not concealed test failures.

Eight aggregate skip records: Konoha's Major Clans; Five Great Shinobi Villages; Minor Villages and Countries; Land of Snow / Land of Iron / Land of Birds / Land of Tea / Land of Bears and others; Konoha Leadership; Jōnin Sensei & Instructors; Allied-Village Figures; Original NPCs (this campaign). Faction-with-character-roster behavior retains The Akatsuki and its members. Filtering uses general structure/words, not campaign/genre conditionals, but F5 shows its structural evidence is insufficient.

### Would the tests catch the leaks?

- SQL role switching genuinely tests authenticated SELECT denial for the chosen fixed actors, exact-version GM access, universe-owner access, clone rules/private-row omission and wrapper grants. It would **not** fail on F1: unrelated actor is owner of an unpinned story, not an attacker-created pinned story. It also omits spectator, removed-member, same-version unrelated owner/GM, cascade-deletion, and publication-wrapper rollback executions. Clone fixture public canon is null, so that SQL assertion alone is not a test of compressed-canon leakage.
- Rule splitting/projection and service-error tests would fail on their specific direct-payload regressions. Turn mock returns a private rule ID even for the public batch; batch-ID matching tests rejection of that ID, but not an explanation containing secrets under a valid public ID. It does not test model-output confidentiality.
- Actual-source tests catch the required three phrases at the selected sinks and pass independently. They do not cover arbitrary secret paraphrases or later campaign documents such as F4's cross-reference case.
- Existing image tests protect post-publication isolation and basic prompt content, not GM-note removal or field audience projection. They pass with F2 present.
- Validator tests do not cover a private-canon-only row or retained public canon in a mixed version. Aggregate tests protect chosen roster/list fixtures, not a named faction with a counted title and comma-separated leaders. Dry-run tests do not require visibility counts. All pass with F3/F5/F6 present.

## Failed or skipped

The first typecheck failed exactly as recorded; its authorized single rerun passed after parallel work changed. Dry run remains exit 1 for the listed source problems. No source fixes were made. Exploratory reads initially used nonexistent `specs/rule-engine/` and `engine/gm-notes.ts` paths, a wrong turns migration filename, and Windows `rg` wildcard paths; subsequent explicit paths resolved them. Those lookup errors were not counted as application verification. SQL execution, builds, browser/real REST testing and paid calls were skipped by dispatch. Repository migrations were inspected for realtime/grants; actual database drift remains unverified.

## Questions for the owner

- Through the Manager: define trusted private-universe inheritance across stories so creating one's own pinned story cannot expose another story's secrets. The approved omit-on-clone default should also hold against this alternative path; no renewed approval is needed to fix the bypass itself.
- Through the Manager: is the intended privacy boundary limited to stored originals/details, or must it also prevent model-derived disclosure in streamed drafts, failed drafts and published prose (F7)? The current design explicitly defers the latter and cannot satisfy an unconditional every-path claim.
- If prose-only aggregate entries such as Training Grounds/Clan compounds must also disappear, specify handling for ambiguous collection descriptions; do not add campaign-name exceptions. The demonstrated false removal in F5 needs correction regardless.

## Next

Manager should dispatch F1/F3/F4 to the privacy Builder and F5/F6 to the importer Builder, route F2 to the image owner with a regression, and settle F7's disclosure contract. Add the missing adversarial cases, rerun unit/typecheck checks, and have Manager perform the prohibited-here SQL and signed-in checks. Independent re-review is required before either change is marked approved. No gate was cleared.

## Re-review 1

**By:** Codex B, independent Reviewer  **Date:** 2026-11-22. Read the binding Manager decisions in `2026-11-22-builder-gm-only-review-fixes.md`, the Builder done note, listed implementation/tests/spec/docs, new migration 000003, extended SQL fixture, and the creation, premise, Rules, schema-edit, upgrade and transfer callers. No source edits, Supabase commands, builds, database writes or model calls. This section supersedes the original closure status for the five reassigned findings only. F2 is under the image group's separate review; no approval for it is given here. F7 remains with the owner.

**gm-only-rule-visibility: CHANGES NEEDED — F1 remains open (service-read race and unilateral-transfer entitlement consequence).**

**campaign-import-polish group 5: APPROVE — F5 and F6 are closed under the binding conservative-aggregate decision.**

### Per-finding status

| Finding | Status | Evidence |
|---|---|---|
| F1 | **NOT CLOSED** | `supabase/migrations/20261122000003_private_universe_entitlement.sql:5` closes the ordinary self-owned-pin attack. `apps/web/src/lib/engine/private-universe.ts:12` through the private read at line 20 leave a race; the ownership condition also admits the unilateral transfer described below. Creation authorization is corrected at `engine/stories.ts:280`. |
| F3 | **CLOSED within the binding decision** | `engine/validator.ts:66`, `:82`, `:87`; separate public/private canon reaches it from `engine/turns.ts:840` and `:841`. Private-canon-only input now gets a second canon check and all second-batch flags get GM visibility before splitting. |
| F4 | **CLOSED for the known private-source set; conservative over-omission disclosed** | `import/public-archive.ts:5` through `:10` covers both private basenames and cross-references. All seven real additional omissions reference actual private-source rulings. Substring matching also omits harmless mentions and differently named files, detailed below. |
| F5 | **CLOSED under the Manager's keep-ambiguous rule** | `import/entity-block-parser.ts:101` now requires independent same-type peers for inline/list labels; `:278` returns ambiguity records. The original named-guild false positive is retained. Real unsupported collections are intentionally kept and reported. |
| F6 | **CLOSED** | `import/dry-run-report.ts:143` retains visibility; `:189` prints skipped source/reason; `:201` prints audience counts. Observed block 12 / warn 30 / log 0; members 30 / gm 12. |

### F1 remaining findings and attack results

**R1.1 — P1, fix-now: entitlement and private data are read in separate service-role statements.** `apps/web/src/lib/engine/private-universe.ts:12`, `:17`, `:20`, `:31`.

The loader saves the story owner/pin from its first SELECT, reads the universe owner in another SELECT, and then reads the private row through the RLS-bypassing service client. If a story is transferred away after the first SELECT, its saved owner still equals the universe owner. The loader therefore fetches and returns private rules/canon after the transfer despite the current story no longer qualifying. A version upgrade between the first and last reads similarly permits a stale private-version load. This is additional to an already assembled context naturally remaining in memory: here the private-row read itself occurs **after** revocation.

Independent actual-function probe interleaves a committed-state-style owner change immediately after the story result is captured; private data is returned while the current simulated story owner is `attacker`. `logs/2026-11-22-gm-rereview1-probes-final.log` records `REPRO F1 race`. This is a mocked database interleaving, not a claim of a live SQL exploit. The new SQL helper checks the condition within one SELECT and does not have this particular multi-request gap; the service loader bypasses that protection. Make retrieval of private content and verification of the current story pin/owner relationship one database read/transaction, with a regression for an ownership/pin change before the protected fetch. A final JavaScript recheck is another gap, not an atomic boundary.

**R1.2 — P1, owner-decision within F1: transferring an attacker-owned story *to* the source owner can mint private entitlement without the source owner's acceptance.** `supabase/migrations/20260824000005_transfer_story_ownership.sql:18`, `:41`, `:49`, `:52`, `:55`; new entitlement migration `:5`.

Precondition: the universe owner is already a member of a story controlled by the attacker, for example after accepting an ordinary player/spectator invite. That is not currently a private-source entitlement. The attacker can invoke the authenticated `transfer_story_ownership` RPC as current story owner, naming that member. The RPC requires membership but no target acceptance; it promotes the target to owner, demotes the attacker to GM, and changes `stories.owner_id`. Owner equality now holds and the attacker has the GM role required by `can_read_private_universe`. They can SELECT the private row at the pin, and engine generation now inherits it too. They need not change the universe, forge a JWT, or persuade the source owner to perform the transfer.

This follows statically from the real RPC and new policy; fixed-state loader probes also confirm transfer-back/equality enables inheritance. The SQL test only changes `stories.owner_id` **away** from the source owner; it does not exercise the real transfer RPC's demotion and the reverse direction. The implementation faithfully follows the Manager's equality condition, but that condition plus unchanged unilateral transfer does not fully satisfy "Nothing a caller creates can mint that entitlement." The binding instruction forbids changing the transfer function, so this is returned to the Manager/owner to resolve rather than silently changing the agreed inheritance model. A source-owner-confirmed entitlement or transfer acceptance would require an explicit scoped decision.

Other requested F1 cases:

- **Self-owned pin / unrelated same-version owner or GM:** denied by the new SQL predicate and service loader when owner equality does not hold. The extended fixture now covers the former attack, unrelated same-version roles, spectator and retired membership. Manager reports SQL assertions/RLS/append-only checks pass; I did not execute SQL.
- **Transfer away, completed before a fresh read:** loader returns null and RLS denies former trusted GMs, except the universe owner retains their explicit universe-owner right. Existing `chapter_private_flags` remain governed by current story owner/GM membership, so a transferee can see historical private flag details; the binding decisions explicitly leave that table's role policy unchanged. This is not source inheritance being reloaded.
- **Transfer back / story owner later becomes universe owner:** fresh equality enables inheritance. That is the binding dynamic rule, not a frozen creation-time grant; R1.2 explains why the unilateral transfer path matters.
- **Removed GM:** fresh session private reads lose their membership entitlement unless they qualify through another trusted story or own the universe. `generateTurn` asserts current membership before loading context; a fresh call from a removed member is rejected. The engine loader itself intentionally authorizes the story, not a triggering user. No claim is made that membership removal can revoke an already-running authorized generation or text already disclosed (F7).
- **Version upgrade:** `upgradeStoryUniverseVersion` still requires story ownership (`engine/stories.ts:340`); it does not change source ownership. The loader matches the exact current pin (`private-universe.ts:14`) and the SQL predicate exact version (`000003:8`). Upgrading a non-entitled story does not normally grant private content. The interleaving gap is R1.1.
- **Schema editing:** `engine/schema-editing.ts:193` uses the shared loader with the authenticated source-owner ID supplied by `world/schema-actions.ts:153`; non-source-owners receive no private content and the existing publish RPC checks source ownership before publishing. No caller-provided source-owner ID is exposed by the action. It returns a public version, not the copied private data. `requireEditableStory` itself only checks membership despite its owner-only comment, but the source publish/upgrade checks prevent this becoming a private-content bypass.
- **Premise finalization:** `engine/premise.ts:480` calls `createStory`, so it cannot bypass the new universe-read authorization. Premise generation's public-only universe reader is unchanged. Direct creation RPC remains unavailable to authenticated callers.
- **Rules page:** `rules/page.tsx:63` passes the particular story ID; the shared viewer loader checks that story, then performs a session-RLS read (`private-universe.ts:24`). Another entitled story cannot normally make this page show private content for an unrelated owned story. A removed GM fails the fresh session read. The viewer preflight unnecessarily loads private data with service privileges before the session read; it is internal, not directly returned without the session result.
- **Creation refusing an allowed universe:** `engine/stories.ts:280` queries `universes` with the actual session, using the existing owner/public/source-member RLS predicate. It does not impose source-owner equality on the right to use **public** content. Own, public and member-readable universes are therefore allowed; no extra false refusal found for an authenticated creation path. No-session operator calls with only a user ID are no longer sufficient, which is appropriate for this session-authorized path. Missing universes produce `UniverseNotFoundError` before writes, while database errors remain errors. An owned/readable universe with no published version still cannot be pinned, as before. The mocked refusal test covers denial; actual signed-in owned/public/member RLS creation was not run here.

### F3 canon, detail splitting and call cost

The old two failures are repaired: the member batch always receives public canon, and private canon without private rules still invokes `standard.canon_contradiction` with combined canon. All other standard checks are entity/submission checks in the current standard pack; no additional canon-consuming standard ID was found. Public research rules get public canon, and GM research rules get combined canon, as directed. The private standard check can still be suppressed by the existing canon-exception mechanism, intentionally.

Every second-batch flag is overwritten with `visibility: 'gm'` **after** evaluation/suppression, including a standard rule ID. The existing actual `splitPrivateFlags` then replaces its description and removes scope IDs before publication. An independent second-batch-only synthetic violation confirms its private text is absent from the actual member splitter output. A rule-ID lookup cannot reclassify that flag as public later. The duplicate public canon check may also produce a public explanation about public facts; arbitrary narrative-derived leakage remains F7, not a guarantee supplied by this partition.

There is an existing context limitation: `engine/turns.ts:1571` documents that public `canon_compression: 'full'` has no stored raw public bible and resolves to null. Thus a public canon check can still lack public canon in that legacy mode, or where no public compression was produced. This fix preserves rather than introduces that limitation; it does not prove all canon is available in every old version. Imported campaigns use `rules_only`, and the repaired path carries its available public canon correctly. Private raw documents are used when the selected private compression is null. Empty rows produce no private batch; absent/visibility-less legacy fixtures pass.

**Cost:** one validator call per draft without private context; two concurrent calls when applicable private rules or private canon exist. The added call repeats chapter/entity context, combined canon and the standard canon check. Both use the validator role, budget guard, usage recorder and one structured-output retry. With the existing initial attempt plus two block retries, this is up to six logical validator calls per turn instead of three; malformed outputs can double physical attempts again. Exact dollars depend on the configured model/tokens and were not measured with paid calls. Concurrent guards check existing spend rather than reserve a shared total, so they are not a hard transactional combined-call spending ceiling. The extra call and duplicate standard-check work are the binding decision, not an unapproved new model role.

### F4 archive omissions: 13 to 6, independently compared

I reconstructed the previous filter from its reviewed logic over the same untouched sources, then compared it with the new actual builder. Seven additional files were dropped; each has a real reference to `canon-exceptions.md`, with substantive ruling-derived content beside it:

| Newly omitted document | Actual reference / whether private material is referenced |
|---|---|
| `NarutoLarp/entities/characters/david.md:32` (also 134) | Yes: ratified concealed bloodline/costs and a later petition referencing exception 11. Not merely a naming example. |
| `NarutoLarp/entities/characters/noah.md:86` | Yes: exception 9's discount/non-discount ruling in a capability-cost table. |
| `NarutoLarp/entities/locations.md:87` (also 115, 126) | Yes: exception 8's roaming-beast divergence, exception 2's starting split and related established-place context. |
| `NarutoLarp/entities/npcs/antagonists.md:23` (also 44, 58, 66) | Yes: private-source divergences/rulings for beasts, surviving bloodlines, and the swordsmen thread. |
| `NarutoLarp/rules/house-rules.md:84` | Yes: an awakening trigger explicitly tied to exception 4, not a harmless filename mention. |
| `NarutoLarp/rules/progression.md:40` (also 44) | Yes: exception 12's hosting path and exceptions 3–6 bloodline rulings. |
| `NarutoLarp/rules/universe.md:12` (also 59, 65, 146, 148, 162) | Yes: several substantive exception-derived rulings, even though some later lines are only procedural instructions. |

Retained six: `chapters/index.md`, `entities/characters/{choji,ino,shikamaru,ty}.md`, `rules/chakra-tracking.md`. No source was deleted or edited. These omissions affect the raw supplemental archive; normalized character/entity/rule outputs are separate sinks and are not removed by this archive filter.

The filter is deliberately broader than Markdown-link parsing: an ordinary sentence about the filename is enough to remove a document, even when it repeats no private fact. The substring implementation also treats a reference to a **different** filename such as `public-canon-exceptions.md` as a private-source reference. Both cases were reproduced. This is a nonblocking over-omission limitation under the Manager's conservative policy; no such false-positive-only document explains any of the seven real omissions. If archive completeness is later desired, distinguish actual private basename/path references from suffix matches rather than restoring unfiltered documents. No claim that every reference repeats a secret is needed for the binding whole-document exclusion rule.

### F5 and F6 real output

The original guild fixture is kept. Inline/slash labels are now dropped only when their literal same-type peers exist independently in the same parsed source (`entity-block-parser.ts:101`); existing same-type heading/roster handling remains. Cross-file or alias-only proof is not inferred, so ambiguity favors retaining entities.

**Yes, real aggregates are now kept:** Five Great Shinobi Villages and the multi-land list return as ambiguous entries, increasing reference entities from 118 to 120. This is explicitly authorized by the Manager's decision; it is not a recurrence of the old silent-false-positive bug. Six structurally supported heading skips remain: Konoha's Major Clans; Minor Villages and Countries; Konoha Leadership; Jōnin Sensei & Instructors; Allied-Village Figures; Original NPCs (this campaign). Every skip prints its source and reason.

The possible-aggregate section has 15 named entries with source paths. It includes the required Training Grounds and Clan compounds, the two restored collections, and genuine organizations/locations such as Medical Corps, Seven Ninja Swordsmen, Land of Waves and Demon Brothers. It is useful as a review inventory, **not a list safe to mass-remove**. Its plural-name heuristic is noisy and no per-entry suspicion reason is shown. It also collects candidates before global cross-file merging, so duplicate candidates can occur on other inputs; current real output has 15 distinct names. These are nonblocking usability limits under the conservative decision.

Observed rule counts are **42 total: block 12, warn 30, log 0; members 30, gm 12**. Missing visibility defaults to members. Real-source sink scans still find zero prohibited phrase matches in member rules, public canon and the six archived documents.

### Re-review checks and evidence

Evidence prefix: `handoffs/logs/2026-11-22-gm-rereview1-`. All npm commands ran from `apps/web`.

| Check | Real result |
|---|---|
| Same scoped selection as Builder: all `src/lib/import` plus private-universe, validator-audiences, stories, turns, validator, universes, schema-editing and rule-visibility tests | **PASS**, exit 0: `Test Files 22 passed (22)`; `Tests 257 passed (257)`. `scoped.log`. |
| `npm run typecheck` | **PASS**, exit 0: `tsc --noEmit`, no diagnostics. `typecheck.log`. |
| Full `npm test -- --configLoader native --pool threads` | **FAIL**, exit 1: `Test Files 1 failed | 122 passed (123)`; `Tests 27 failed | 1252 passed (1279)`. All failures in the active `src/lib/ai/model-bakeoff.test.ts`; representative `Error: Invalid known-answer scoring: summarizer-1`, plus 24-versus-25 fixture-count expectations. Settings tests pass in this observed run. `full.log`. Not attributed to these fixes or hidden by scoped approval. |
| Production prompt extraction selection | **PASS**, exit 0: 2 passed / 28 skipped; one test file passed. The 28 are intentionally excluded by `-t 'current production prompt extraction'`. `prompt.log`. |
| Existing read-only dry run command | Parsed successfully, **exit 1**: same 46 chapters / 15 existing chapter issues / 9 sheets; now 120 reference entities; 6 aggregate heading skips / 15 possible aggregates; counts above. `dryrun.log`. |
| Builder's source scan command, independently rerun | **PASS**, exit 0: memberRules/publicCanon/memberArchive each `0 prohibited phrase matches`; members 30, gm 12, archive documents 6. `source.log`. |
| Independent actual-function probes | **PASS for reproductions**, exit 0: archive 13→6 and all seven reference inventories; harmless/suffix filename omissions; stable-state owner/pin transitions; remaining F1 ownership race; second-batch standard detail redacted; named guild retained. `probes-final.log` and `probes.cjs`. Passing repro assertions are not security approval. |
| SQL tests, RLS/append-only checks | **Manager-reported PASS** after applying 000003. Static review only here; no Supabase or database execution. Tests miss R1.1 interleaving and the real transfer-RPC reverse direction. |
| Builds, source writes, live requests, paid/model calls | **SKIPPED as instructed**. No source/spec/migration/campaign edits. Only this appended section and logs/history written. |

The first independent probe run failed because my test mistakenly assumed `program.md` contains the substring `gm.md`; it does not. The corrected harmless-suffix fixture is `public-canon-exceptions.md`; the original failing probe output is preserved in `probes.log`, and the complete rerun passes in `probes-final.log`. One exploratory `rg` targeted nonexistent `engine/ownership.ts`; the actual transfer implementation is the SQL RPC and member action, both read above. No application failure was inferred from either probe/setup lookup error.

### Re-review handback

Manager should dispatch an atomic protected private read for R1.1 and resolve R1.2's unilateral-transfer entitlement consequence within the stated inheritance policy. Do not alter the transfer function without revising its binding scope. Keep F2 with the image review and F7 with the owner. Campaign group 5 needs no further code change from this review; the separate full-suite bake-off failures still prevent claiming a clean whole-tree acceptance. No deployment, promotion or owner gate is cleared.

## Re-review 2

**By:** Codex B, independent Reviewer (GPT-6) **Date:** 2026-11-22 **Handoff:** `handoffs/2026-11-22-reviewer-gm-only-rereview2.md`

**Verdict: CHANGES NEEDED.** R1.1 and R1.2 are closed under the binding creation-provenance decision. A new integration regression prevents newly imported campaigns from inheriting their own private source rules. Review is complete; implementation and promotion are not approved.

### Finding R2.1 — P1, fix-now: importing a campaign leaves private-rule inheritance disabled

`supabase/migrations/20261122000004_private_universe_inheritance.sql:14`, `apps/web/src/lib/import/campaign-importer.ts:238`, `:249`, `:423`; `apps/web/scripts/run-import.ts:32`.

The supported import entry point first creates an empty story with `universeId: null` (or accepts an existing empty story). The importer then creates a new universe owned by that same user, saves the GM-only exception rules and private canon there, and updates the target story's universe pin. The new trigger unconditionally forces `inherits_private_universe = false` whenever `universe_id` changes, including service-role updates. Its only creation-time stamper ran before this universe existed, so the imported story never receives a true stamp. Setting the flag alongside that pin UPDATE would also be overridden. The one-time migration backfill cannot help imports performed afterward.

Result: private content is stored successfully, but subsequent turn context, Gatekeeper, validator and the story Rules page all omit it. The universe owner's independent direct-table read still works; it does not repair story inheritance. Version upgrades and ownership transfers also cannot repair this false stamp. This is a deterministic integration consequence of the inspected code, not a database runtime reproduction. It regresses the campaign's intended enforcement after moving exception rules out of the public row.

Root cause: the stamp lifecycle assumes the universe exists at story insertion, while the existing importer intentionally creates the story first. The Builder was explicitly forbidden to change the importer, so return the lifecycle/scope conflict to the Manager. Reconcile fresh import creation with the binding provenance rule, including the supported existing-empty-story input, and add a regression crossing the importer/database boundary. Do not restore generic owner-equality entitlement or allow client repins to mint the stamp. If preserving an existing target requires an exception to the binding creation rule, the Manager must explicitly decide that exception before a Builder implements it.

`apps/web/src/lib/import/campaign-importer.test.ts:388` seeds an unpinned story; its fake does not execute the SQL trigger. The pin assertions at `:440` check universe/version only. Those tests pass with this regression. The SQL repin test (`supabase/tests/gm_only_rule_visibility.sql:199`) actually confirms that changing source burns a stamp, but never runs the legitimate import lifecycle or asserts private enforcement afterward.

### Answers to the seven review questions

1. **R1.1 closed.** Migration 000004 at `:73`/`:85`/`:96` defines the story, source-owner and viewer functions as single SQL SELECTs, joining authorization and payload in the same snapshot. The story/viewer reads match both the current pin and supplied expected pin. `apps/web/src/lib/engine/private-universe.ts:11` and `:22` make one RPC each and do no JavaScript ownership comparison. A committed transfer or upgrade before that SELECT cannot authorize the old private read. This does not revoke context already lawfully loaded before a transfer.

   **R1.2 closed.** Migration 000004 at `:45`–`:49` stamps creation only for a source-owner-created story; `:62`–`:66`, `:76`–`:80` and `:99`–`:106` require the stamp plus current owner equality in RLS, engine and viewer reads. An outsider's story remains unstamped after a unilateral transfer to the universe owner. `supabase/tests/gm_only_rule_visibility.sql:141` exercises that real transfer and subsequent former-owner/now-GM denial.

2. **Client protection is correct in the inspected schema.** Original `stories_insert` checks the user owns the inserted row, and `stories_update` checks story-owner membership (`20260812000001_stories_and_members.sql:79`, `:82`); neither protects this new column itself. The invoker BEFORE INSERT/UPDATE trigger does. A client cannot insert true, set false to true, or clear true on the same source. A source change forces false even if the client supplies true. An upsert takes the same INSERT/UPDATE trigger paths; omitted/default false cannot overwrite a legitimate true stamp on the update branch. An anon request cannot satisfy the existing owner policies, and is not a privileged trigger role. Direct false-stamped client-created pins confer no private entitlement.

   The trigger compares **current_user**, not session_user or a JWT claim, with service_role or the dynamically looked-up owner of the exact seven-argument `public.create_story` function (`000004:24`). Inside that security-definer creation function, current_user is its owner, so this works when the hosted function owner differs from local postgres. Merely belonging to a privileged role is not equality with that role. This is a SQL execution-role boundary, not proof that only one particular function can ever stamp: privileged server SQL can also do so, which the binding decision explicitly permits. Actual hosted ownership/grant drift was not inspected.

   Searches found no other current production story INSERT/copy/upsert function. The historical five-argument overload was removed by `20260824000002_fix_create_story_overload_and_marketplace_rls.sql:18`; the seven-argument replacement retains its signature and service-only grant (`000004:55`). Other story updates, including import and premise ledger writes, do not supply the stamp. The backfill at `000004:5` touches only matching-owner pinned stories, before installing protection, with the required pre-shipping justification. Null/unmatched pins stay false. No private content is backfilled.

3. **Ordinary creation works; import does not.** Blank-form creation uses `createStoryAction` → `createStory` (`stories/new/actions.ts:56`, `engine/stories.ts:274`) → service RPC (`:292`). Premise finalization also uses that function (`engine/premise.ts:480`). A readable owned universe is passed at insertion and stamps true; no universe or somebody else's public universe stamps false. The guided research path publishes an owned universe and links to the same new-story flow (`stories/new/guided-actions.ts`, `universes/[draftId]/review/publish-button.tsx:26`), with no alternate story INSERT. Import is the exception described in R2.1.

   For a properly stamped story, `turns.ts:1360` loads universe context, and `:1507` calls the protected loader; merged private rules/canon reach narration and Gatekeeper, with public/private canon separately passed to validation at `:834`–`:841`. Retry uses the assembled context; it does not bypass the loader for a fresh operation. Rules uses the session viewer RPC (`rules/page.tsx:63`). Schema editing uses the source-owner RPC at `schema-editing.ts:193`, carrying private data through the atomic save at `:209`. Version upgrade changes only universe_version (`20260817000003_create_story_with_universe.sql:71`), preserving a valid stamp; subsequent reads use the new pin. Read errors throw at `private-universe.ts:15`/`:25`, malformed private payloads fail Zod parsing, and callers do not catch these as an empty private rule list. Denial/absence intentionally returns null. The existing absent-public-version fallback is unchanged and normally prevented by pin foreign keys.

4. **All three read functions are correctly bounded.** Each has `security definer`, `stable`, and fixed `search_path = public, pg_temp`. Story and source-owner functions revoke public/anon/authenticated execution and grant only service_role (`000004:82`, `:92`); viewer grants authenticated/service_role after revoking defaults (`:108`). The service-only source-owner function trusts the verified owner ID supplied by server code, then checks it in the same SELECT. All return zero rows for missing or unauthorized IDs/pins, normalized to null by maybeSingle; there is no explicit existence/error oracle for a denied valid UUID. Database failures remain errors.

   The viewer membership predicate at `000004:104`–`:106` is complete: the membership belongs to this story, its user matches auth.uid(), and its role is owner or gm. Its enclosing statement independently requires this story's stamp, pin and current owner equality. Players, spectators, removed members and unrelated GMs cannot borrow another story's entitlement. The universe owner retains independent direct-table access through the helper's first branch (`:60`); the story viewer RPC intentionally still requires story owner/GM membership as specified.

5. **Real transfer coverage is present.** SQL `:141`–`:159` transfers an outsider story TO its universe owner and verifies RLS, viewer and engine denial, plus the real owner/GM role changes. `:161`–`:178` transfers a stamped story AWAY and checks all three denials and retained historical flag access. `:179`–`:194` transfers it BACK and checks restored exact-pin RLS/viewer/engine access and current GM historical flag access. These are calls to the existing authenticated transfer RPC, not direct owner_id updates. Manager reports runtime PASS; this run independently reviewed the SQL but did not execute it.

6. **Mutation sensitivity is mixed.** Removing the stamp condition from the helper, story RPC or viewer RPC would fail their post-unilateral-transfer checks. Removing owner equality from those predicates would fail the transfer-away checks. Removing the source-owner check from the owner RPC would fail its outsider-load check (`SQL:72`). Removing an expected-version condition is covered by stale/upgrade tests for the story RPC. Unit tests at `private-universe.test.ts:23`, `:31`, `:38` assert the exact single RPC and arguments, and their mocks expose no table API, so reinstating the previous JavaScript multi-query loaders would fail.

   **Limits:** unit tests do not execute SQL, so removing flag/owner predicates inside a SQL function would leave these units green. SQL behavioral tests would remain green if the same RPC were rewritten internally as multiple statements with a race but identical sequential behavior; there is no concurrent transfer/read test or SQL-definition assertion. Single-statement atomicity is established here by static inspection. The unit named 'uses the protected fetch result after ownership or pin changes' (`:46`) simply mocks null; it does not independently simulate a transfer. No source mutations or database concurrency experiments were permitted/performed.

   Additional nonblocking coverage gap: negative viewer calls all use an unentitled story or transferred-away story. The 'borrow another story entitlement' case (`SQL:189`) targets `other_story`, which itself has no stamp. Removing the viewer's membership EXISTS alone would therefore escape the present fixture: add player/spectator/unrelated/removed-member calls against the otherwise entitled trusted_story. Direct-table RLS tests for those actors do not exercise the viewer security-definer bypass. There is also no explicit unknown-ID/no-private-row SQL equivalence case, hosted function-owner variation test, migration backfill fixture, or upsert tamper test; those determinations above are static, not asserted runtime coverage.

7. **Documentation:** design, spec and architecture docs accurately describe the new predicates, transfer directions, version-only preservation and historical flags. None explains that the supported fresh import lifecycle loses private enforcement. The implementation obeys the unconditional repin reset, but the combined import/private-enforcement promise is incomplete: resolve R2.1 and update the relevant design/spec if the lifecycle or inheritance rule changes. Existing tasks 5.6 and 6.5 remain unchecked, appropriately; no closure or hosted gate is cleared here. F2 remains with the image review, and F7 remains the previously recorded owner decision; neither is reopened or approved by this scoped review.

### Checks and actual output

Commands ran from `apps/web`, without network/provider/database calls:

| Check | Result | Actual output |
|---|---|---|
| `npx --no-install vitest run src/lib/engine/private-universe.test.ts src/lib/engine/stories.test.ts src/lib/engine/turns.test.ts src/lib/engine/universes.test.ts src/lib/engine/schema-editing.test.ts --configLoader native --pool threads` | PASS, exit 0 | `Test Files 5 passed (5)`; `Tests 86 passed (86)`; start 14:05:15; duration 464ms. |
| `npm run typecheck` | PASS, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics. |
| `npm test -- --configLoader native --pool threads` | FAIL, exit 1 | `Test Files 2 failed \| 121 passed (123)`; `Tests 5 failed \| 1295 passed (1300)`; start 14:05:24; duration 3.71s. Failures below, in the explicitly concurrent gateway/image work. |
| Migration/SQL/RLS/advisors | SKIPPED independently, as instructed | Manager reports migration applied locally, all GM SQL assertions/RLS/regression tests pass and advisors report no issues. Not re-executed or relabeled independent evidence. |
| Build, network, database access, source/spec/config edits | SKIPPED, as instructed | No such actions performed. Graphify index build also skipped: no graph exists and index writes are outside the allowed handoff-only write scope. |

Observed full-suite failures, preserved without attributing them to this change:

```text
FAIL src/lib/ai/gateway.test.ts > structured attempt accounting regressions
  records exactly one failed request for transport
  records exactly one failed request for invalid JSON
AssertionError: expected [] to have a length of 1 but got +0
  src/lib/ai/gateway.test.ts:63:25

FAIL src/lib/ai/gateway.test.ts > structured attempt accounting regressions
  records exactly one failed request for billed HTTP error
AssertionError: expected { role: 'summarizer', …(6) } to match object { succeeded: false, …(3) }
Expected: completionTokens 2, costUsd 0.04, promptTokens 9
Received: completionTokens 0, costUsd 0, promptTokens 0
  src/lib/ai/gateway.test.ts:64:28

FAIL src/lib/ai/gateway.test.ts > structured attempt accounting regressions
  checks the budget again and refuses a retry after billed malformed output exhausts the cap
Expected: "cap reached"
Received: "Structured output for role \"summarizer\" failed validation after 2 attempt(s)."
  src/lib/ai/gateway.test.ts:74:106

FAIL src/lib/engine/image-prompts.test.ts > image prompt privacy and payer boundary
  makes no text or render call when illustration is disabled
AssertionError: expected { claimed: true, …(2) } to match object { skipped: true }
Expected: skipped true
Received: chapterId "chapter-1", claimed true, promptCount 0
  src/lib/engine/image-prompts.test.ts:422:49
```

Exploratory lookup issues: two rg calls used a literal Windows `engine/guided*` path and printed `The filename, directory name, or volume label syntax is incorrect. (os error 123)`; the actual guided implementation is under `app/stories/new/guided-actions.ts` and was subsequently read. A guessed standalone upgrade migration path did not exist; the function was found/read in `20260817000003_create_story_with_universe.sql`. Some combined read outputs exceeded the output limit; targeted reads/searches supplied the relevant sections. None of these was treated as an application check failure or success.

### Handback

Manager should dispatch R2.1 with an explicit import lifecycle decision/scope, add the importer-to-private-loader regression and viewer role negatives, then obtain another independent review. The current full-suite failures belong to the concurrent image/gateway job and still preclude claiming a clean whole-tree result at this observation time. No new owner question is required for the review itself; any exception to the binding creation rule must come back through the Manager. No source changes, deletes, commits, paid calls or promotion were performed.

## Re-review 3

**By:** Codex B, independent Reviewer (GPT-6) **Date:** 2026-11-22 **Brief:** Manager's Re-review 3 message; Builder Round 3 in `handoffs/2026-11-22-done-gm-only-review-fixes-round2.md`.

**Verdict: CHANGES NEEDED.** R2.1 is closed for genuinely fresh and never-pinned existing empty import targets. The new RPC does not enforce the stated lifetime condition, "has never had a universe": clearing an old pin makes the same story eligible again. All observed app checks pass.

### R3.1 — P2, fix-now: current null pin is mistaken for never having had a universe

`supabase/migrations/20261122000005_first_universe_pin.sql:13`, `:35`; `docs/docs/architecture/validation-gatekeeping.md:189`; `openspec/changes/gm-only-rule-visibility/specs/gm-only-rule-visibility/spec.md:4`.

The binding instruction in this dispatch permits creation inheritance on the first pin of a story that **has never had a universe**. The guarded UPDATE tests only `s.universe_id is null`; the trigger exception likewise tests only the previous row's null pin. There is no persistent record that a story was previously pinned. Both universe pin columns are nullable together (`20260817000001_universes.sql:52`), and the trigger explicitly allows clearing them while setting inheritance false (`000005:32`–`:43`).

Deterministic counterexample, for a chapterless story: successfully first-pin it; use a server UPDATE to set universe_id and universe_version to null; call the first-pin RPC again with its current owner and an owned universe/version. Every predicate now passes again and the trigger preserves true. This also applies to an originally pinned story that is later cleared. No deletion, transfer or forged client stamp is needed. This is static SQL reasoning, not a runtime database reproduction. The finding does not depend on authenticated clients being able to execute the clearing UPDATE; the server path alone shows the supposedly lifetime predicate is not implemented. Existing direct client policies/helper permissions were not changed or assumed to grant a new usable clearing route.

The plain importer retry still fails while the original pin remains, as intended. However, the stronger documentation claim that the same story cannot be pinned a second time is false after clearing the pin. The updated spec/design narrow eligibility to *currently* unpinned rather than preserving the dispatch's *never previously pinned* requirement. Neither the SQL fixture nor the importer fake tests a pin → clear → first-pin sequence, so all checks pass with this defect.

Root cause: creation provenance is inferred from mutable current state. Preserve durable prior-pin provenance, or otherwise enforce the never-pinned invariant across clearing/source changes, through a Manager-scoped follow-up. Add SQL cases for both a formerly first-pinned and an originally pinned story whose pin was cleared; require refusal without further target changes. Do not broaden entitlement to owner equality alone. If the Manager instead intends current-null eligibility, that would be an explicit revision to this dispatch's decision, not an assumption the Reviewer can make.

### Requested confirmations

| Question | Determination and evidence |
|---|---|
| R2.1 for fresh and existing empty stories | **Closed for the two genuinely never-pinned paths.** Import calls the protected helper before entity/chapter writes (`campaign-importer.ts:249`); the helper passes story, verified owner and new universe/version to the RPC (`:423`–`:428`). The RPC sets pin/stamp together (`000005:9`–`:17`), and the replacement trigger allows the definer's null-to-non-null stamp (`:35`–`:40`). Import units explicitly cover both fresh createStory and existing-empty targets (`campaign-importer.test.ts:424`–`:438`). SQL creates the empty target before its universe (`gm_only_rule_visibility.sql:228`), first-pins it at `:235`, asserts true and engine private-canon access at `:236`–`:241`, and tests owner/viewer reads at `:253`–`:260`. Existing-empty and newly created targets use the same helper; their age does not affect eligibility. |
| Function eligibility and refusal | **Correct for present-state conditions; lifetime condition fails R3.1.** One UPDATE requires matching story owner, source owner, actual version, current null universe and no chapters (`000005:12`–`:16`). Null/unknown/mismatched arguments match no row. No qualifying row raises SQLSTATE 23514 / first_universe_pin_refused (`:19`–`:21`); it performs no other writes. An exception rolls back this function's statement. SQL refusal cases exercise pinned target, chapter-present target, both owner mismatches and missing version (`SQL:242`–`:251`, `:263`–`:294`). Those assertions verify pin/stamp unchanged; they are not a full-row bytewise comparison. Prior universe creation in the importer is a separate completed write and remains intact on refusal. |
| Who can stamp after replacing the trigger | **Client protection remains intact.** Existing same-source INSERT/UPDATE stamp checks are preserved (`000005:45`–`:57`), using actual SQL current_user against service_role or the dynamic create_story owner. The new exception additionally trusts the dynamic first-pin function owner for a null-to-non-null true stamp (`:36`–`:39`). It trusts that SQL role, not an unforgeable identity of one call frame, consistent with the previously accepted server-role boundary. Ordinary service_role source changes outside the definer exception still burn the stamp; privileged SQL running as that function owner is part of the trusted boundary. As before, function ownership need not be local postgres. Actual hosted ownership/grant drift was not inspected. |
| Private readers and transfers | **Re-review 2 rules preserved, with R3.1's lifetime caveat.** Migration 000005 changes neither RLS/private read functions nor transfer_story_ownership. Migration 000004 still requires stamp plus current owner equality and exact pin (`:62`–`:66`, `:73`–`:80`, `:96`–`:106`), retains direct universe-owner access, and restricts session viewer reads to that story's current owner/GM. Its service-only owner RPC remains owner-checked. Unilateral transfer does not itself set a stamp; transfer away suspends a true stamp and back restores it. Existing historical private-flag access is unchanged. Prior real-transfer SQL cases remain in the fixture. A source change outside the new exception clears the stamp, but clearing the source does not permanently disqualify a later RPC as the dispatch requires. |
| Signed-in function access | **Denied.** RPC security definer and fixed search_path at `000005:6`; public/anon/authenticated execution revoked at `:25`, service_role granted at `:26`. SQL actually attempts an authenticated call and catches insufficient_privilege (`:296`–`:308`), then checks anon/authenticated grants (`:309`–`:312`). Caller-supplied IDs cannot bypass the execute privilege. Manager reports these pass; no independent DB execution here. |
| Import refusal and fallback | **Correct.** Awaited helper throws with the database message (`campaign-importer.ts:430`–`:431`); no plain-update fallback or catch resumes import. Pin refusal occurs before chapter-format, entity and chapter writes. Unit `campaign-importer.test.ts:441` asserts the propagated message, one RPC, zero plain pins and unchanged story/entity/chapter/history state. A universe may already have been created; the docs correctly preserve it. |
| Retry documentation | **Accurate for the ordinary unmodified target, overstated as a lifetime guarantee.** After a successful pin, a later import failure leaves that pin and subsequent calls refuse. Counter/chapter-failure tests at `campaign-importer.test.ts:520`/`:531` verify this. Failures before a successful pin do not necessarily require a new target, and docs correctly qualify the new-target statement as after first pin. R3.1 explains why clearing a chapterless target can currently defeat the supposed permanent second-pin prohibition. |
| Regression sensitivity | Removing the importer RPC call or restoring the old UPDATE would fail unit assertions on exact pinCalls, true stamp and zero plain pins (`:424`–`:438`). Removing the SQL function entirely would fail SQL on undefined_function; importer units alone would still pass because they implement the RPC in their fake (`:193`–`:208`). Removing only the trigger exception while retaining migration 000004's reset would let UPDATE run with a false stamp, causing SQL's explicit `first pin did not atomically stamp import inheritance` assertion (`:237`) and engine private-canon assertion (`:241`) to fail. Removing the protection trigger entirely would fail earlier authenticated tamper cases. No source mutations were performed; these are static assessments of test sensitivity. Current-null and never-pinned remain indistinguishable in the fake and fixture; add R3.1's negative cases. The nonblocking viewer-role/concurrent-atomicity coverage limitations recorded in Re-review 2 are unchanged. |

### Checks and observed output

All commands ran from `apps/web`. No application check failed.

```text
npx --no-install vitest run --configLoader native --pool threads src/lib/engine/private-universe.test.ts src/lib/engine/stories.test.ts src/lib/engine/turns.test.ts src/lib/engine/validator.test.ts src/lib/engine/validator-audiences.test.ts src/lib/engine/universes.test.ts src/lib/engine/schema-editing.test.ts src/lib/engine/rule-visibility.test.ts src/lib/import/
Exit 0
Test Files  22 passed (22)
     Tests  263 passed (263)
  Start at  14:15:22
  Duration  2.26s

npm run typecheck
Exit 0
> web@0.1.0 typecheck
> tsc --noEmit
No diagnostics.

npm test -- --configLoader native --pool threads
Exit 0
Test Files  124 passed (124)
     Tests  1350 passed (1350)
  Start at  14:15:21
  Duration  5.85s
```

Database execution, Supabase commands, builds, network, real imports, source edits and mutation tests were **SKIPPED as instructed**. Manager reports migration 000005 applied locally, GM SQL/RLS/four other SQL tests passed and advisors found no issues. This is reported evidence, not an independent runtime rerun. One exploratory rg command used the literal Windows wildcard path `supabase/migrations/20260817000002*`, producing `The filename, directory name, or volume label syntax is incorrect. (os error 123)` and exit 1 for that combined read; subsequent reads used the actual `20260817000001_universes.sql`. This was a lookup error, not an application test failure. No Graphify index exists; no index was built within the handoff-only write scope.

### Handback

R2.1 is closed for fresh and previously never-pinned empty targets. Manager should scope the lifetime eligibility fix and negative regression in R3.1, preserving the server-only and atomic-read boundaries, then obtain re-review. No owner question is required unless the Manager proposes revising the explicit never-pinned decision. Review is done; no promotion or owner gate is cleared. **CHANGES NEEDED.**

## Re-review 4

**By:** Codex B, independent Reviewer (GPT-6) **Date:** 2026-11-22 **Brief:** Manager's Re-review 4 message, R3.1 only; Builder Round 4 in `handoffs/2026-11-22-done-gm-only-review-fixes-round2.md`.

**Verdict: APPROVE — R3.1 closed within the stated backfill scope.** No new fix-now or owner-decision finding in this round. Scoped tests/typecheck pass; three observed full-suite failures in deadline/turn-lock tests remain with the concurrent work. This is scoped review approval, not a clean whole-tree acceptance or hosted promotion.

### Requested determinations

1. **Both pin-clear-repin cases are closed.** `supabase/migrations/20261122000006_universe_first_pinned_at.sql:16` adds `s.universe_first_pinned_at is null` to the protected RPC's guarded UPDATE. The timestamp is recorded on insertion with a universe (`:36`–`:42`) and on the first null-to-non-null pin update (`:47`–`:50`). Clearing a source never clears provenance. The special trigger stamp exception independently requires the old timestamp to be null (`:57`–`:63`), so trusted definer-role SQL cannot reuse that exception after clearing a previous pin.

   `supabase/tests/gm_only_rule_visibility.sql:320`–`:382` loops over the already RPC-first-pinned import target and a new story created with a pin. It asserts each has a timestamp, clears the pin through service_role while preserving that timestamp and clearing inheritance (`:355`–`:360`), invokes the first-pin RPC again (`:366`), requires the exact refusal/23514 (`:367`–`:372`), and compares the full row against its pre-call JSON snapshot (`:373`–`:375`). The following direct definer-owner pin UPDATE must retain the timestamp and fail to mint inheritance (`:377`–`:381`). These tests directly cover R3.1's two sequences. Runtime PASS is Manager-reported; execution was prohibited here.

2. **Timestamp immutability is enforced for ordinary SQL writes under every role.** The trigger has no privileged timestamp exemption. Any non-null timestamp supplied on INSERT raises insufficient_privilege (`000006:37`–`:39`); an INSERT omitting it or supplying null remains valid. Any distinct timestamp value on UPDATE, including null-to-value, value-to-null or replacement, raises insufficient_privilege before the inheritance early-return paths (`:44`–`:46`). An unchanged timestamp is allowed; the trigger itself records the first pin afterward. Thus signed-in owners, service_role and function-owner ordinary writes cannot clear/alter provenance. This assumes the protection trigger remains enabled; no claim is made that a database administrator cannot change schema/disable triggers.

   SQL tests try authenticated-owner clearing (`SQL:327`–`:338`), service_role clearing/replacement (`:341`–`:354`), client prefill on an unpinned row (`:386`–`:396`) and client timestamp insertion (`:398`–`:407`). The authenticated UPDATE checks permit either trigger refusal or policy denial with no change; the service-role cases specifically require a raised exception and therefore exercise protection beyond RLS. Signed-in replacement is covered statically by the same unconditional DISTINCT check rather than a separate runtime case.

3. **No existing legitimate write path is blocked by this immutability.** Repository searches found no production story-row INSERT/copy/upsert path supplying this timestamp, and no runtime timestamp writer beyond the new trigger. The current create_story uses an explicit column list without the timestamp (`000004:45`); its returned composite automatically acquires the new table field without reinserting it. The earlier five-argument creation overload was already removed. Import uses the protected first-pin RPC (`campaign-importer.ts:249`, `:423`), whose UPDATE omits timestamp input and lets the trigger set it. Later import counter and format updates omit it as well.

   Version upgrade changes universe_version only (`20260817000003_create_story_with_universe.sql:71`); transfer changes story owner_id only (`20260824000005_transfer_story_ownership.sql:55`). Schema editing writes universe versions and then uses the version upgrade path, not a whole-story replacement (`schema-editing.ts:193`–`:220`; `stories.ts:345`). Archive/restore updates status only (`stories.ts:405`). Delete uses DELETE (`:383`), to which this INSERT/UPDATE trigger does not apply. No production INSERT SELECT/copy of an entire stories row was found. A future copy containing a recorded timestamp would be rejected and would need to omit this trigger-owned field; this is not an existing regression. Statement-level administrative restore/replication workflows were not exercised or newly authorized.

4. **Backfill is correct for the explicit Manager scope.** `000006:2` adds a nullable timestamptz column with null default; `:3` assigns now() only to currently pinned existing rows. It runs before replacing the trigger, so the previous trigger does not reject the new field assignment. Existing source/stamp values are unchanged; normal updated_at maintenance may run. Using migration time records known prior pin existence, not a recovered historical first-pin time. Currently unpinned rows remain null. Pre-migration pins already cleared cannot be reconstructed; this limitation is explicitly accepted in Builder Round 4 and accurately documented in design `:72` and architecture docs `:191`. Approval does not assert impossible recovery of those historical rows. No existing private content or inheritance stamp is backfilled by 000006.

5. **Earlier boundaries remain intact.** After timestamp processing, the trigger retains the prior client stamp protection and dynamic current_user/function-owner trust checks (`000006:53`–`:81`), adding the lifetime condition rather than removing any condition. A first ordinary pin records provenance even if it confers no private inheritance. Any source change outside the authorized first-pin exception still forces false (`:66`); a version-only upgrade preserves the stamp/timestamp. The protected RPC still requires current null pin, no chapters, matching story owner, matching universe owner and an existing version in one UPDATE (`:11`–`:20`), and refuses with no row changes (`:22`–`:24`). It still revokes public/anon/authenticated execution and grants service_role only (`:28`–`:29`), with fixed search_path/security definer (`:8`).

   Private read functions, RLS helpers and ownership-transfer function are unchanged from Re-review 2: creation stamp plus current owner equality, exact version pin, owner/GM membership for session viewer reads, direct universe-owner access, atomic service reads and unchanged historical chapter-private-flag access. Transfer alone cannot mint inheritance; away/back semantics remain. Import still propagates the RPC error with no fallback (`campaign-importer.ts:430`) and both never-pinned target paths still work. Even clearing a failed import's pin no longer permits retry through this RPC; a new eligible empty target is required. The prior nonblocking viewer-role/concurrent-SQL coverage observations remain limitations, not new R3.1 blockers.

6. **Types and documentation match.** `apps/web/src/lib/supabase/database.types.ts:952`, `:971`, `:990` model the story column as nullable string on Row and optional nullable string on Insert/Update, respectively. These structural database types do not grant write permission; the trigger enforces it. The first-pin RPC return references the stories Row type, so it includes the timestamp. Design `:63`, `:70`–`:72`, spec `:4`/`:50`–`:56` and architecture docs `:189`–`:191` now describe durable never-pinned eligibility, immutable timestamp, refused cleared-pin attempts and the limited backfill. No remaining current-null/lifetime mismatch found in this scope.

7. **Regression sensitivity is adequate for this finding.** Removing only the RPC's timestamp condition (`000006:16`) would permit its UPDATE after clearing. The retained trigger guard would burn inheritance, but the RPC would return success instead of raising; SQL's required refusal at `:372` and unchanged-row comparison would fail. Removing only the trigger exception's old-timestamp condition (`000006:58`) would fail the direct definer-owner pin/stamp test at `SQL:380`. Removing timestamp recording would fail the initial timestamp assertion at `SQL:325`; removing immutability would fail the explicit service clearing/replacement refusals at `:347`/`:353`. The app tests do not execute PostgreSQL; they would not independently detect these SQL mutations. No source mutation or SQL execution was performed here; sensitivity follows from the inspected assertions.

### Checks and real output

All app commands ran from `apps/web`, once each for this review:

| Check | Result | Observed output |
|---|---|---|
| `npx --no-install vitest run --configLoader native --pool threads src/lib/engine/private-universe.test.ts src/lib/engine/stories.test.ts src/lib/engine/turns.test.ts src/lib/engine/validator.test.ts src/lib/engine/validator-audiences.test.ts src/lib/engine/universes.test.ts src/lib/engine/schema-editing.test.ts src/lib/engine/rule-visibility.test.ts src/lib/import/` | PASS, exit 0 | `Test Files 22 passed (22)`; `Tests 277 passed (277)`; start 14:25:45; duration 1.99s. |
| `npm run typecheck` | PASS, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics. |
| `npm test -- --configLoader native --pool threads` | FAIL, exit 1 | `Test Files 2 failed / 122 passed (124)`; `Tests 3 failed / 1379 passed (1382)`; start 14:25:44; duration 5.55s. Details below. |
| SQL migration/RLS/advisors/regressions | SKIPPED independently | Manager reports only 000006 applied, GM SQL/RLS/four other tests passed, local advisors no issues. No Supabase/database commands here; pending moderation migration not applied or evaluated. |
| Builds, network, live/hosted writes, real import, source mutation | SKIPPED as instructed | Handoff notes/status/history only. No deletes, commits, provider calls or promotion. No Graphify index build. |

Full-suite failures observed in the concurrent deadline/turn-lock area, not repaired or assigned a proven root cause in this R3.1-only review:

```text
FAIL src/lib/engine/deadlines.test.ts > sweepDeadlines > skip policy locks with existing submissions only
AssertionError: expected +0 to be 1 // Object.is equality
src/lib/engine/deadlines.test.ts:254:28

FAIL src/lib/engine/deadlines.test.ts > sweepDeadlines > ai_plays generates a placeholder for unsubmitted claimed entities, then locks
AssertionError: expected +0 to be 1 // Object.is equality
src/lib/engine/deadlines.test.ts:268:28

FAIL src/lib/engine/exit-criterion.test.ts > Phase 5 exit criterion: five people coordinate through the app, not outside it > a turn locks on schedule even though one player never shows up, and the story keeps moving
AssertionError: expected +0 to be 1 // Object.is equality
src/lib/engine/exit-criterion.test.ts:341:28
```

### Handback

**APPROVE — R3.1 closed.** Manager can close this scoped finding using the reviewed implementation and reported local SQL evidence. Resolve the unrelated full-suite failures through their assigned lane before claiming green whole-tree acceptance. No owner questions for R3.1, no hosted promotion and no existing owner gate cleared.
