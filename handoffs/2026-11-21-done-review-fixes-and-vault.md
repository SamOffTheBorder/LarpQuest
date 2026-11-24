# Done note: review fixes and vault

**By:** Codex, Reviewer lane  **Date:** 2026-11-21  **Handoff:** `handoffs/2026-11-21-reviewer-fixes-and-vault.md`

## Result

Done: the second review is complete; most earlier corrections are present, but privacy filtering and preservation defects need correction before relying on the vault rebuild for continued play. No reviewed source was edited and no owner decision was made.

## What was done

- Compared the current documents against R1–R17 and the owner's requirements.
- Read the entire vault builder and all 17 handwritten/fill-in notes; sampled generated notes as specified below.
- Compared private source material with the published vault; ran read-only, in-memory probes of filtering, linking, ownership detection and chapter splitting.
- Ran the permitted vault build exactly once. Existing vault Markdown and gallery files were unchanged by hash comparison.
- Wrote only this done note outside that authorized build.

## Checks

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| One status/evidence row per earlier finding | pass | All 17 rows below; R15 remains an owner decision. |
| Ranked new findings with classification and locations | pass | N1–N11 below. |
| All six questions answered | pass | Numbered answers below. |
| Required reading and generated-note samples | pass | Coverage inventory below. |
| Single permitted build | pass | Exit 0; exact output below. |
| Privacy filter handles heading hierarchy and Markdown list variants | fail | N1: in-memory probes retained private content without triggering the final label guard. |
| Human content is reliably protected | fail | N4–N5: substring ownership test and unguarded attachment overwrites. No current human file was overwritten. |
| Current vault wikilinks/embeds and table aliases | pass | `BROKEN WIKILINKS []`; `UNESCAPED TABLE WIKILINK PIPES []`. Scan excluded fenced examples. |
| Frontmatter | pass | YAML parser: `{"frontmatterNotes":152,"generated":136,"errors":[]}` across 153 Markdown files; Welcome has no frontmatter. |
| Required configuration JSON | pass | `JSON OK app`, `JSON OK templates`, `JSON OK graph`, `JSON OK bookmarks`; all bookmark paths exist. |
| No chosen PCs/start or chapter | pass | All fill-in answers blank; `CURRENT CHAPTER NOTES []`; transcript contains only instructions and a backticked heading example. |
| Build leaves current vault unchanged | pass | `EXISTING FILES CHANGED: []`; `NEW MARKDOWN FILES: []`. Hash scope: pre-existing vault Markdown and `06 Images/files/*`. |

Exact output of `python HunterXHunterLarp/tools/build-vault.py` from the project root:

```text
Vault: C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest\HunterXHunterLarp\obsidian\Hunter x Hunter larp
Generated notes: 136
Images copied or kept: 2
```

## Failed or skipped

- Substantive failed checks are reported above and in the findings. Review only: no repairs attempted.
- Did not open `.obsidian/workspace.json`, real-player photos, or image pixels. Image-generation evidence was checked against the two existing smoke-test done notes and the manifest; no generation was attempted.
- No git commands, paid calls, application tests, deployments, deletes, or live-place writes. This scope concerns documents and the Python builder, not the StoryForge application.
- No existing graphify graph: `Test-Path graphify-out/graph.json` returned `False`. Its build/extraction workflow was skipped because it would write additional artifacts. Used direct source review. Used the Obsidian Markdown skill for syntax checks.
- Python's PyYAML was unavailable (`PYYAML AVAILABLE False`); the existing `apps/web/node_modules/yaml` parser successfully validated all frontmatter instead. No package was installed.
- An initial chapter probe supplied through the Windows shell did not preserve the literal em dash and returned no chapter matches. Repeated it using `\u2014`; the corrected probe reproduced N10. That initial result is not evidence against the bug.
- Did not edit a claim table, check off the handoff itself, or append the done-note template's suggested history log: the handoff expressly permits editing only this done note. Task completion is recorded here.
- Historical claims about all earlier research, 25 citation checks, uncommitted status, and old-file preservation cannot be independently proved by these present files alone. No historical git comparison or reread of old campaigns was commissioned. No fresh external canon certification was attempted; this review verifies the requested corrections and disclosures against the supplied baseline.

## Questions for the owner

- Keep the proposed absolute agency/pacing/breakthrough restrictions, or make them adjustable? R15 is still open; the decision note fairly identifies this as a choice.
- Approve version 2 and its fight-pause exception, or retain version 1? Confirm lethality and permanence as part of adoption/session zero.
- Confirm roster, source-spoiler tolerance, visual style, likeness preferences and repository storage/commit choices. All remain unanswered in the vault.
- No new design choice is needed to fix the builder defects. Keep character secrets out of the shared question sheets; the Manager should provide a private answer route.

## Review

**Reviewer:** Codex, Reviewer lane, independent of the Manager/Claude author named in this handoff. These are findings, not implemented changes or approval of the package. In this section, `H/` means `HunterXHunterLarp/` and `V/` means `HunterXHunterLarp/obsidian/Hunter x Hunter larp/`.

### Earlier findings: verification

| Finding | Status | Current evidence |
|---|---|---|
| R1: public/private tracking boundary | Resolved in current tracking content | `H/STATE.md:6,27–31`, `H/GM.md:36–56`, `gm-rules/UNIVERSAL_GM_RULES_v2.md:215–224`: public threads contain only known facts, private tracking is separate. `H/entities/factions.md:3` excludes Next/private lines and generated groups omit them. Remaining publication risks are N1–N3/N6; stale procedural pointer is N11. |
| R2: canon dial | Resolved | `H/threads/clocks.md:209–223` now explicitly maps High/Middle/Low to the world guide; Middle allows major changes. Matches `H/rules/universe.md:249`. |
| R3: guaranteed victory/power ceiling | Resolved | `H/rules/nen.md:190,434` grants temporary power but leaves whether a blow lands to play; `H/rules/progression.md:184` distinguishes permanent advancement from the one-fight vow exception. |
| R4: Kurapika's chains | Resolved | `H/entities/npcs/canon.md:174` puts the death vow on Chain Jail and allows Judgment Chain on others; `H/research/canon-research.md:16` explicitly supersedes the old chain claim. |
| R5: affinities, revenge, resurrection and copying | Resolved for active campaign rulings | `H/entities/npcs/canon.md:138,332` corrects Knov/Palm and Meleoron's target. `H/rules/nen.md:191,354,379,386` and `H/rules/universe.md:230` distinguish self-return from the house limit on reviving another person, leave Kite's mechanism uncertain, and qualify copying. Research remains an explicitly superseded first pass (`H/research/canon-research.md:7,15`), not cleaned historical text. |
| R6: PC control consent | Resolved | `H/rules/nen.md:389` requires agreement for any length of time; exceptions require an explicit session-zero agreement. |
| R7: image cap and versions | Resolved | `gm-rules/image-workflow.md:57`, `gm-rules/templates/image-plan.md:7`, chapter handoff `:23,34`, image review `:24`: unique player slots, two extras, versions distinguished from slots. |
| R8: correction evidence/versioning | Partly resolved | `gm-rules/image-workflow.md:65` defines next versions and two total corrections; chapter handoff `:20,24` prevents overwrites. But its acceptance check `:35` permits edit instructions only for v2, although the same template now commissions v3; N7. Image-review `:23` correctly handles all later versions. |
| R9: costs and growth payouts | Partly resolved | Ken/Ko costs reconciled at `H/rules/nen.md:61–62,310–312`; honest-time qualification added at `H/rules/progression.md:73`; skip sentence corrected at `:89`. However `H/rules/nen.md:301` still says any Ko at Working moves down a band, while `:61,312` qualify it as a Ko committing everything. Clarify that remaining narrower discrepancy; N11. |
| R10: no numbers/capacity | Resolved | `H/rules/house-rules.md:13` now says no numeric aura pool and explicitly permits capacity counting. |
| R11: original NPC contradictions | Resolved | `H/entities/npcs/original.md:269` now concerns selling an irreplaceable licence, not revocation; `:299` removes C3 and gives an evidence-based arrest condition. |
| R12: reference candidates and review | Resolved for the reported defect | `gm-rules/templates/handoff-reference-images.md:20–22,34,44` gives one row per candidate, accounts for a correction, and requires independent review before owner choice. Workflow `:50` supplies the reference-review route; image-review template `:25` adapts checks. |
| R13: storage/manifest contract | Resolved | `gm-rules/image-workflow.md:67,88–98` specifies directory-based place/NPC references and mutable status/checker/path fields; `H/visuals/manifest.md:3` agrees. Chapter handoff `:13` now fits that layout. |
| R14: confidence tags | Resolved at the document-disclosure level | `H/rules/nen.md:93,120–121` qualifies Specialist uncertainty; `H/rules/universe.md:112,235` labels the outline/inference; `H/entities/locations.md:5` and `H/entities/factions.md:5` explicitly distinguish invented scenery/hooks/advice from canon identity/history. `V/03 World/Canon and invention.md:20` carries the exception into the vault. This is correction of the overclaim, not independent canon verification. |
| R15: rigid pacing/agency rules | Owner-decision retained; fairly presented | `gm-rules/README.md:73–81` lists the meaningful restrictions and allows campaign overrides. `V/00 Start Here/Decisions we need to make.md:26–38` asks rather than claiming approval. Spotlight tie-break improved at universal rules `:85`, `H/GM.md:28`; cameo stretch defined at canon NPCs `:17`. |
| R16: lethality/permanence and provisional rewrites | Resolved in disclosure/procedure | `gm-rules/README.md:40` discloses table-choice lethality and retained permanence; universal rules `:130` restates losses, `:96` requires appended replacement for recorded provisional text. Adoption remains the owner's choice, not this review's. |
| R17: unfinished review text/recurring reviews | Resolved | `gm-rules/README.md:59–81` replaces the placeholder with dated review status; `gm-rules/campaign-folder.md:106` now says the only recurring **continuity** review and explicitly distinguishes chapter-image checks. The claim that all fixes are complete still needs qualification (N8). |

### New findings, ranked

| Rank | Classification | File and line | Finding, root cause and correction |
|---|---|---|---|
| N1 — high | **fix-now** | `H/tools/build-vault.py:148–168,658–661` | **Private filtering fails open for ordinary Markdown structures.** Inside a private level-3 section, any heading (including a level-4 child) ends skipping; the child body is published. A private bullet removes only its first line, retaining continuation text and nested lists. `* **GM-private:**`, `[GM-private]`, and `GM-Private` are missed by both stripping and final label guard. Full-file `GM-PRIVATE` banners are not recognised either, if such a file enters a copied-source path. Reproductions below retain secrets without triggering the label guard. Parse heading ancestry/list extent, define supported labels case-insensitively, and reject unrecognised private labels before publication. Also, `## GM-private` always discards the entire remainder, even a later peer public section; this can silently lose public material. |
| N2 — high | **fix-now** | `V/02 Session Zero/4 Character questions - David.md:76–78` (same in the other four), `H/session-zero.md:83`, `V/00 Start Here/Home.md:22` | **Shared fill-in sheets invite private answers into the players' vault.** Question 15 offers telling only the GM immediately above a shared Answer field; Home tells each player to fill their sheet here. No private route is supplied. Root cause: the source question was copied unchanged into shared forms. State explicitly that GM-only secrets must be sent through a separate private route, with no shared answer text. Current answers are blank, so no actual player secret has leaked yet. |
| N3 — medium | **fix-now** | `V/03 World/Places/Port Verrow.md:15`; `V/03 World/Places/Karsa Deep.md:16`; corresponding mixed sources `H/entities/locations.md:230,242` | **Some hooks publish their concealed answers.** Port Verrow says “one is a spy, one is a [Null Choir] courier”; Karsa says of rival permits, “one of them is [forged].” These are hidden encounter facts, even though the source author did not put them under a private label. Root cause: all hook text is treated as public description. Keep the public premise but move those answers behind the private boundary. These come from the mixed location source itself, not a copied secret from the fully private NPC/threads files. No PCs or opening have been selected by these hypothetical hooks. |
| N4 — medium | **fix-now** | `H/tools/build-vault.py:299–317`; `V/Templates/Character questions.md:2`; `V/00 Start Here/How this vault works.md:69–73` | **Ownership is inferred from a substring, and insertable templates carry the ownership marker.** `is_ours` accepts any frontmatter containing the text `generated: true`, including a human description/comment. The documented Insert template workflow also brings that property into a new human note. A subsequent generated path collision can overwrite the human note despite the promise to protect it. Probe with frontmatter `notes: human generated: true example` returned True. Parse the actual boolean property, and ensure insertable templates do not transfer builder ownership to user-created notes; use a stronger ownership record where collisions matter. Generated notes deliberately edited in place remain explicitly disposable under the documented policy; that alone is not a bug. |
| N5 — medium | **fix-now** | `H/tools/build-vault.py:567–575,609`; `V/.obsidian/app.json:2` | **Image copying can overwrite human attachments or conflate different images.** `bring()` uses only the source stem, writes JPEG directly when the source is newer, and has no ownership/collision check. Obsidian saves human attachments into this same directory. Two accepted sources in different chapter directories with the same stem resolve to one JPEG and both gallery entries embed it. Root cause: flat stem-based identity plus mtime-only freshness. Namespace by source path/chapter, track generated assets, and refuse to replace unowned destinations. No collision was observed in the current two smoke-test images. |
| N6 — medium | **fix-now** | `H/tools/build-vault.py:448–450,651–668`; `V/00 Start Here/How this vault works.md:52,62` | **Stale publication is preserved without privacy validation.** Removing/renaming a source, or moving a formerly public entry into a private section, leaves its old generated note in the vault. Only newly rendered notes are scanned; stale notes merely appear in a success report. Missing `copy_whole` sources return silently before that stale report. Thus correcting a leak in the source can leave the old disclosure readable. Preserve data, but fail publication clearly and arrange an owner-approved retirement/quarantine for stale published notes; validate the complete player-visible output. This is a future reproducible control-path risk, not an observed stale secret today. Required `read()` sources instead raise FileNotFoundError; they do not silently become empty. |
| N7 — medium | **fix-now** | `gm-rules/templates/handoff-chapter-images.md:24,35`; `gm-rules/image-workflow.md:65` | **The v3 fix handoff fails its own prompt check.** Fix-round instructions allow next-number corrections, but acceptance `:35` permits edit instructions only “for a -v2”; a valid v3 instruction therefore fails a literal check. Generalise it to every corrected version, matching the review template. This is the outstanding part of R8. |
| N8 — medium | **fix-now** | `V/00 Start Here/What has been set up.md:18,25,135–136`; `gm-rules/README.md:68`; `V/00 Start Here/How this vault works.md:62` | **Completion/privacy claims exceed the evidence.** “Sixteen were fixed”/all 16 applied overlooks the remaining R8/R9 issues, and “refuses to finish if any GM-private text would enter” is disproved by N1. The historical reading summary also says the earlier notes/rules/images were read in full, whereas `gm-rules/lessons-from-past-campaigns.md:14–19` documents partial/unopened files and five of ten ImagesSent viewed. Describe coverage and fixes precisely, and describe filtering as limited until repaired. Counts themselves check out: 136 generated notes; 37 source-person entries plus a rules note; 18 Nen topics; 16 groups; 25 places plus the region hub. |
| N9 — low | **fix-now** | `H/tools/build-vault.py:251–279` | **Autolinking does not protect all Markdown code/link contexts.** Only triple-backtick fences, single-backtick spans, wikilinks and simple inline Markdown links are protected. Tilde-fenced and indented code are rewritten; an angle-bracket URL with `?q=Netero` becomes an invalid URL containing a wikilink. Reproductions below. Track supported Markdown contexts before replacing text. Current vault scan found no broken wikilinks or table aliases, and ordinary word boundaries worked in probes. |
| N10 — low | **fix-now** | `H/tools/build-vault.py:494–504`; `:171–186` | **Heading splitting treats fenced examples as document headings.** The correct `# Chapter N — Title` format works, but an example of it inside a fenced code block becomes a chapter and corrupts the split body. Corrected in-memory probe produced `Chapter 001 - Example only` with body consisting of a closing fence. General heading splitter has the same context-blind design. Ignore headings inside code fences. Current transcript's backticked one-line example is safe and no chapter currently exists. |
| N11 — low | **fix-now** | `H/GM.md:19`; `H/rules/nen.md:301,61,312`; `V/01 How We Play/How we play (short version).md:26,54` | **A few procedural summaries still disagree.** GM read instructions still locate clocks/spotlight in STATE despite moving them into GM private tracking. Working-band text charges any Ko while the technique/cost table charges an all-committing Ko. Short play guide says open on the longest-waiting PC unconditionally, while v2 `:85` triggers after two chapters; its skirmish definition omits v2 `:154`'s “Outcome not in real doubt.” Align these summaries with the detailed rules, preserving the unresolved owner choice about strictness. |

### Answers to the six questions

1. **Fix verification.** Fourteen earlier findings are resolved at the requested document level; R8 and R9 are partly resolved; R15 is fairly retained for the owner. The table above supplies evidence for each. The most important new issues come from publishing/rebuilding the player vault, not from the corrected chain, canon-dial or power-ceiling wording. “Resolved” does not ratify the proposed rules or certify every canon statement.

2. **Leaks.** No match was found in any vault Markdown for the builder's eleven campaign-secret sentinels, including the Karsa method/vault/guardian, Quist's hidden patronage, the named gallery victim, the treasurer and private Hatsu names. Comparing the fully private files and labelled sections found no copied original-person secret, actual clock table/step, thread plan, scheduled reveal or character-specific breakthrough condition. Public leader names alone are not findings. N3 identifies hidden answers in unlabelled location hooks, with their exact mixed-source locations. `V/03 World/Nen/Hatsu worksheet.md:46–48,70–72` does retain `[GM-private]` example weaknesses from `H/rules/nen.md:255–257,279–281`; the source explicitly says they are shown as teaching examples, so these are **not** classified as leaked campaign secrets. They nevertheless demonstrate that the broad “anything marked GM-private” claim is false. Source-arc deaths, Nen facts and future-era history are deliberately published source spoilers; owner acceptance remains open and warnings are prominent. They are not conflated here with original campaign secrets.

3. **Script.** N1 and N4–N6 are the principal privacy/preservation risks. It never explicitly deletes files. Unmarked existing Markdown is normally skipped, and numbered forms are created only if absent. Direct `open(..., 'w')` writes are non-atomic, so interrupted writes also lack recovery; no interruption was induced. Mandatory missing files raise before the final note-writing loop; optional copied sources silently skip and retain stale output. Forms/images are written before final rendered-note privacy checks (`:634–635` versus `:651–662`), so a failed build is not transactional. Chapter matching uses the correct em dash; code-fence awareness is missing. Aliased table links are escaped correctly in current output; short aliases did not match inside larger words. Existing ordinary inline links/code remained intact in probes; N9 records unsupported contexts. The permitted build completed cleanly, with the exact output above; that does not prove the filters safe.

4. **Handwritten accuracy.** N8 records overstated privacy/fix/history coverage. Document counts and the absence of PCs/chapters/style approval are supported. The short play guide substantially matches v2/house rules, with the two actionable summary omissions in N11. The decisions note leaves adoption, fight rule, guardrail strictness, roster, source spoilers, pictures and saving open; lethality appears in the table-agreement link and permanence is disclosed in the linked version-change table. It does not silently choose any of these. The image summary agrees on caps, built-in-only generation, rotating independent checking, owner choice, references and spoilers. Its abbreviated setup at `V/06 Images/Images - how it works.md:38–44` does not restate the independent reference-check step added to the full workflow `:50`; add that step for clarity, though it links to the authoritative full procedure and does not explicitly prohibit it. Historical generation methods are supported by the two smoke-test reports, not reverified by a new tool call here.

5. **Undecided means undecided.** Pass. No player character, era, start or opening is fixed; no chapter was found. Hypothetical hooks, world scenery and example abilities do not constitute a chosen opening. Five named sheets are acceptable provisional roster conveniences: `V/00 Start Here/Decisions we need to make.md:40–44` explicitly asks who is playing and offers to match sheets to the answer; `H/session-zero.md:5` disclaims a fixed count. All five sheets are blank. N2 concerns future private answers, not preselected characters.

6. **Obsidian correctness.** All 153 Markdown files were scanned for wikilink/embed targets and unescaped alias pipes in table rows outside fenced examples: no unresolved target, missing embed asset or table alias-pipe defect found. Parsed all 152 frontmatter blocks with the installed YAML parser: no errors, exactly 136 `generated: true` booleans. Handwritten callouts use valid `> [!info]`, warning, important and todo forms; no malformed callout was found in required samples. All four required JSON files parsed: attachment destination exists, shortest links/automatic updates are sensible, Templates exists, graph colour groups have valid alpha/RGB values, and bookmark targets resolve. No workspace file or Obsidian UI was opened, so actual reading-view/UI rendering was not observed. N9/N10 are future generation-context bugs, not falsely reported current broken links.

### Selected in-memory reproduction output

These probes executed the reviewed functions without writing test files or altering sources. The single real build above was separate.

```text
STRIP nested heading '#### Detail\nSECRET_NESTED\n### Public\npublic' final_label_guard False
STRIP multiline bullet '  SECRET_CONTINUATION\n- Public' final_label_guard False
STRIP star bullet '* **GM-private:** SECRET_STAR' final_label_guard False
STRIP case label '- **GM-Private:** SECRET_CASE' final_label_guard False
STRIP bracket label '[GM-private] SECRET_BRACKET' final_label_guard False
STRIP h2 boundary '' final_label_guard False
OWNERSHIP false-positive True
AUTOLINK 'Neterology Nenophile preNen Nen_test' -> 'Neterology Nenophile preNen Nen_test'
AUTOLINK '~~~md\nNetero\n~~~' -> '~~~md\n[[Isaac Netero|Netero]]\n~~~'
AUTOLINK '    Netero\n    Nen' -> '    [[Isaac Netero|Netero]]\n    [[Nen]]'
AUTOLINK '<https://example.test?q=Netero>' -> '<https://example.test?q=[[Isaac Netero|Netero]]>'
```

The corrected fenced chapter probe produced two chapter notes (`Chapter 001 - Example only`, body a closing triple-backtick fence; `Chapter 002 - Real`, body `Story`) plus the chapter hub. No probe-generated notes were saved.

### Coverage

Read in full:

- Project `AGENTS.md`, `CLAUDE.md`; shared `~/.codex/AGENTS.md`; this handoff, the previous review handoff and done note, and the done-note template. Recovered truncated relevant output with smaller reads.
- `gm-rules/README.md`, `UNIVERSAL_GM_RULES_v2.md`, `campaign-folder.md`, `image-workflow.md`, and all seven `gm-rules/templates/*` files.
- Campaign `README.md`, `STATE.md`, `GM.md`, `session-zero.md`; all four `rules/*.md`; `entities/locations.md`, `entities/factions.md`, both NPC files and `entities/characters/_TEMPLATE.md`; both thread files; `visuals/manifest.md`, `visuals/style-bible.md`; `research/canon-research.md`; `OGFile.md`, `canon-exceptions.md`, `rulings-log.md`; all 682 lines of `tools/build-vault.py`.
- All 17 non-generated vault notes: all four `00 Start Here/*`; the short play guide; all nine numbered Session Zero sheets (five character sheets and four group sheets); `Canon and invention`; `Images - how it works`; `Welcome`.
- All 16 generated Group notes. Eight Place notes in full: Port Verrow, Karsa Deep, Ashfall Line, Tolme Monastery, Whale Island, Yorknew City, Mitene Union, Verrow Reach. Eight Person notes: Isaac Netero, Pariston Hill, Ging Freecss, Knov and Palm Siberia, Kurapika, Gotoh and the butlers, Light and Neon Nostrade, Surviving Chimera Ants. Six Nen notes: Hatsu worksheet, The applied techniques, The hexagon, Conditions/limitations/vows, Aura bands, What Nen cannot do at this table. Also Current state, Eras, People hub and Characters hub in full.
- Required four `.obsidian` JSON files and both earlier image smoke-test done notes.

Sampled/automatically inspected: other generated notes were scanned for link/embed targets, tables, frontmatter and private sentinels, not all semantically read. `gm-rules/lessons-from-past-campaigns.md` opening coverage table/evidence excerpts were read to assess the handwritten history claim. Graphify skill was read in a truncated output; its write-producing workflow was not used. Obsidian Markdown skill read in full.

Skipped: `.obsidian/workspace.json`, real photos, image pixels, old campaign transcripts, application implementation/builds, external publication/canon rechecking, and unrelated project content. No assumptions about unread contents support the findings.

## Next

Manager should repair fix-now items, especially N1–N6, and qualify the completion claims. This was the last scheduled review loop: report remaining defects and owner choices to the owner rather than describing the vault as privacy-safe or the proposed rules as adopted. Preserve the pending session-zero/start decisions and all originals; no approval for deletion or promotion is implied.
