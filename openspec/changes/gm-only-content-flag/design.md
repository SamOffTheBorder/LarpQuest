# Design: GM-only content flag

## 0. Ground truth this design builds on

Each of these facts was checked in the code on 2026-11-24.

- **Where GM-only text lives.**
  - Private universe material sits in `universe_version_private`: `validation_rules`, `canon_documents`, `canon_bible_summary` and `canon_bible_rules_only`. The engine loads it with `loadPrivateUniverseForEngine(universeId, version, { storyId })` (`apps/web/src/lib/engine/private-universe.ts`), and the turn context builder (`turns.ts` around line 1585) already does this every turn. It also exposes `privateContext: boolean`.
  - Rules with `visibility: 'gm'` can also come through the resolved rule set (`rule-engine.ts:64`, `rules/page.tsx:177`).
  - Unfired arc beats are GM-private (`stripPrivateArcDirection` in `world-authoring.ts`).
  - GM notes are paragraphs inside `chapters.prose` that start with `**GM note…:**` (`lib/markdown/gm-notes.ts`). `database-privacy-hardening` slice 9 moves them to `chapter_gm_notes`.
- **Publication.** `turns.ts:856-942` validates the chapter and then publishes it, through `publish_chapter_with_private_flags` when private flags exist and through `publish_chapter` otherwise. After that it updates duration, runs `continueFight` in try/catch, runs `runBeatCheck` in try/catch, and returns. That last slot is the post-publish slot.
- **Private validator flags.** `splitPrivateFlags` (`rule-visibility.ts`) leaves a stub in the member-visible `validation_report`. The stub keeps the rule id and severity and replaces the description with "A GM-only rule flagged this chapter." Details go to `chapter_private_flags`, which is written once, atomically with publication, and has no dismiss state.
- **Existing actions.**
  - `hideChapter` / `unhideChapter` (`chapters.ts`) set `hidden_at`, through `hideChapterAction` (`moderation-actions.ts`). A hidden chapter disappears for non-managers from the chapter list, export, share links and search.
  - `editChapterProse` (`chapters.ts`) calls the `edit_chapter_prose` RPC, which re-queues extraction, through `editChapterProseAction`. `reviseChapterAction` lives beside it in `rollback-actions.ts`.
  - No action exists for dismissing a flag.
- **Sibling: player-privacy-and-profiles.** Section 1.3 and task 4.8 specify `findPrivateLeaks(prose, privateTexts)`. It finds verbatim spans of at least 24 characters, with case and whitespace normalized. It runs after generation and writes a GM-only flag that names a note id or field key, never the matched text. If the check throws, the error is logged and publication goes ahead.
- **Sibling: database-privacy-hardening.** Slice 9 (`20261124000009_manager_store.sql`) sets the manager-only store pattern:
  - a composite FK to `chapters(id, story_id)`;
  - select policy `can_read_private_story(story_id)`;
  - no write policies;
  - `revoke all from anon, authenticated; grant select to authenticated; grant all to service_role`;
  - never added to `supabase_realtime`.

  Slice 6 makes `chapters_select` manager-only, so player chapter reads go through server loaders.

## 1. Sources: what counts as GM-only text

A registry (a dispatch table) maps each source kind to a loader. A loader returns segments, and each segment has a `sourceKind`, a `sourceRef` and its text.

| Source kind | Loader reads | v1 default | `sourceRef` example |
|---|---|---|---|
| `universe_private_canon` | `canon_documents`, `canon_bible_summary`, `canon_bible_rules_only` from the already-loaded private universe | on | `canon_documents:<key>#<n>` |
| `gm_rule` | text of rules with `visibility: 'gm'` (description and examples) | on | the rule id |
| `arc_direction` | text of unfired arc beats | **off** (owner question 1) | `beat:<beat id>` |
| `player_private_note` | registered by player-privacy if owner question 2 is accepted | off until then | note id or field key |

- **Segmentation.** Each document is split into paragraphs, and each paragraph into sentences with `Intl.Segmenter(lang, { granularity: 'sentence' })`, which carries no genre knowledge. A segment is one sentence, or a rule's whole text. `#<n>` is the segment's index, so `sourceRef` never carries a heading or any other text.
- **Exclusions.** GM-note paragraphs are not a source in v1: while they sit inside the prose they are masked (section 2.1), and once slice 9 lands they no longer appear in prose at all. They could become a source later, if the owner wants to know when the narrator echoes a GM note into the story text.

**Public reference corpus.** This is the text players are allowed to know:

- public universe canon (`publicCanonBibleText`);
- the text of public rules;
- names and public descriptions of the story's entities;
- the story premise.

Previously published chapters are deliberately **not** part of it. If they were, one leak would become "public" and stop flagging. Repeat flags for an intentional reveal are handled by story-wide dismiss instead (section 5).

## 2. The check: three options

### 2.1 Option (a): deterministic term and phrase matching (recommended default)

**Preparation of the prose.**

1. Normalize to NFKC.
2. Mask every GM-note paragraph by replacing each of its characters with a space, so character offsets stay valid. This matters only until slice 9 moves the notes out of the prose.
3. Split into sentences with `Intl.Segmenter`. A window is a sentence together with the sentence after it, so a disclosure spread over two sentences still scores.

**Tokens and stems.**

- Tokens match `\p{L}[\p{L}\p{N}'’-]*`, compared lowercase. The original casing is kept for the anchor test.
- Light stemming is driven by data from `lang/<code>.ts` (`en` first):
  - remove a possessive `'s` or `’s`;
  - plural `-ies` becomes `-y`, `-es` becomes nothing after `s/x/z/ch/sh`, and `-s` becomes nothing when not preceded by `s`;
  - remove `-ed` or `-ing` when at least 3 letters remain, and undo the doubled consonant (`stopped` becomes `stop`).
- No Porter-style aggressive stemming, because it merges distinct names.
- A stopword list (about 300 entries) lives in the same file.
- Languages are a dispatch table keyed by code. They are not genre data.

**Distinctiveness (where false positives are controlled).** Each check builds two indexes per story: the private segments and the public corpus. A feature is eligible only if it passes the rule for its tier:

| Tier | Feature | Eligible when | Weight |
|---|---|---|---|
| T1 verbatim | normalized character span of ≥ 24 chars shared by prose and one private segment (the sibling's `findPrivateLeaks`, generalized) | the span is not contained in the public corpus, and it contains at least 2 non-stopword tokens | 3 (flags alone) |
| T2 phrase | stemmed token n-gram, n = 3..6, with ≥ 2 content (non-stopword) stems | the n-gram does not occur in the public corpus | 2 |
| T3 anchor | single token, length ≥ 3, not a stopword, capitalized in ≥ 80% of its occurrences in private text and not only at sentence start | the stem does not occur anywhere in the public corpus | 1, or 2 when it appears in ≥ 2 private segments and is ≥ 4 chars |

- Entity names are in the public corpus, so a player character's name, a known NPC or a public place can never be a T3 anchor. This one rule removes most of the expected noise.
- A word that is common everywhere, such as "sword" or "Tuesday", cannot be a T2 or T3 feature unless the public corpus is nearly empty. A guard covers that case: if the public corpus has fewer than 200 content tokens, T3 weight is halved. A story whose players know almost nothing gives the "absent from public" test little power.
- Rare-but-lowercase single words (a possible T4) are left out of v1. Admitting them safely needs a general word-frequency list, which is a new data asset. It is listed as future work.

**Scoring.**

- For each prose window and each private segment, sum the weights of the distinct features they share. Each stem counts once. A T1 span overrides any T2 or T3 features inside it.
- A window is flagged when its best segment scores at least `FLAG_THRESHOLD = 2`.
- Overlapping flagged windows that point to the same segment merge into one finding.
- In practice:
  - one long verbatim phrase flags;
  - one secret phrase flags;
  - two secret names in the same breath flag;
  - a single secret name that appears in more than one private segment flags;
  - a single one-off capitalized word does not.
- The weights, the threshold, the n range and the 80% and 200-token constants live in one `constants.ts` with a `MATCHER_VERSION`. Slice 5 calibrates them.

**Output per finding.**

- `sourceKind`, `sourceRef`, `spanStart`, `spanEnd` (offsets into the published prose), `score`, the highest tier, and `matchedTerms`.
- `matchedTerms` holds the matched stems, at most 12 of at most 64 chars each. They are written only to the manager-only table and never logged.
- `suppressionKey` is `sha256(sourceKind | sourceRef | sorted matched stems)`.

**Cost.** CPU and memory only. Building the indexes is linear in private plus public text, and matching is linear in prose length times the number of candidate segments. A hash map from features to segments keeps the candidates few. Expected time is well under 50 ms for a chapter against a few hundred KB of canon. Slice 5 measures it.

**What it will miss (plainly).**

- **Paraphrase.** "The duke is secretly the cult's founder", rewritten without any of the private wording, is not caught.
- Implication and inference: events that make a secret obvious without naming it.
- Synonyms, and translation into another language.
- A narrator that invents the secret on its own in different words.
- A secret whose distinctive words are also public words, for example a twist that is only an unusual combination of known names. T2 still catches it if the phrase itself is private.

Realistically, (a) catches name drops and copied or lightly reworded phrasing. Those are the most common ways models leak context they were given. It does not catch a model that understands the secret and retells it.

**Expected false positives.**

- A secret the GM revealed on purpose (dismiss it for the story).
- A private name that has become known in play but was never added to public data (dismiss it, or move the fact to public canon, after which it stops flagging automatically).
- Coincidental shared phrasing between the narrator and private text. The rule of at least 2 content stems for T2 keeps this rare.
- Stories with almost no public data (the halved T3 weight limits this).

Targets for slice 5, which are not yet measured:

- at most 1 open flag per 20 existing local chapters, after intentional reveals are dismissed;
- recall on the synthetic fixtures (section 7) of at least 95% verbatim, at least 80% reordered or inflected, about 30% for synonym substitution, and about 0% for paraphrase.

If the false-positive target is missed, the thresholds change. The design does not.

### 2.2 Option (b): ask the existing private validator batch (optional)

`runValidation` already calls the private batch whenever GM-only rules or private canon exist. Option (b) adds one engine rule to that batch only: `standard.gm_only_disclosure` at `warn` severity, with a description along the lines of "the chapter discloses GM-only canon or a GM-only rule to players".

- **Cost.** No extra call when the private batch already runs. Some extra output tokens. If the private batch would not have run, for example when `canon = 'combined'` folds it away or there is no private material, (b) does nothing; it never adds a call.
- **What it adds.** Paraphrase and implication. A model can recognize a retold secret.
- **Hard constraints.**
  1. It never blocks. Its severity is pinned to `warn`, so `buildBlockRetryAddendum` never lists it.
  2. It never produces a member-visible stub. `splitPrivateFlags` must drop this rule id completely instead of stubbing it. Its findings are held in memory and written to `chapter_gm_content_flags` in the post-publish slot, with `tier = 'validator'` and no span unless the model quotes one that matches the prose exactly.
  3. Its output is parsed through the existing validator Zod schema (rule 7) and is logged by the existing call's `usage_log` row (rule 8).
- **Risks.**
  - More output tokens per turn.
  - Possible drift in how the model judges the other private rules when the prompt grows.
  - False positives from a model that is over-cautious.
  - The validator runs before publication, so (b) also judges the draft. That is fine, because it is advisory and never feeds the retry.
- It needs the paid test (task 6.4) before the owner turns it on for any story.

### 2.3 Option (c): a dedicated model call (rejected)

A separate `gm_content_checker` role, run on every chapter, would add one call per chapter. The owner explicitly asked for fewer calls, and model-call-reduction is removing calls of exactly this kind. It would also need its own private-context isolation, role, Zod schema and `usage_log` path. Rejected. If (a) together with (b) turns out to be insufficient, (c) can be reconsidered later as an on-demand action that a GM presses for one chapter.

### 2.4 Recommendation

| | (a) terms | (b) validator fold-in | (c) dedicated call |
|---|---|---|---|
| Extra model calls | 0 | 0 (only rides an existing call) | +1 per chapter |
| Catches verbatim and names | yes | usually | usually |
| Catches paraphrase | no | sometimes | sometimes |
| Deterministic and testable for free | yes | no | no |
| Default | **on** (`terms`) | optional (`terms_validator`) | not built |

## 3. When it runs

1. **After publication, in the post-publish slot** in `turns.ts`, after `runBeatCheck`, inside its own try/catch. On error it logs `console.error` with the chapter id and the error class only, never text, and returns. Publication has already committed, so the check cannot delay or reverse it (rule 2).
2. **After a GM edit or revision.** `editChapterProseAction` and `reviseChapterAction` call the check after their write succeeds, also inside try/catch. Earlier open flags for that chapter become `superseded`.
3. **Re-check when sources change.** The check row stores `prose_sha256`, `sources_sha256` and `matcher_version`. A chapter whose stored hashes differ from the current ones is stale. The GM panel offers "Re-check" for stale chapters.
4. **Existing chapters.** A GM-triggered "Check older chapters" action runs the check over every chapter that has no check row or a stale one, in batches of 25. It does not run during page render, because writes during render make loads slow and racy. See owner question 6.

**Pre-publication: not in v1.** Running (a) on the draft and putting its hits into the narrator retry addendum was considered and rejected.

- **Priming.** Telling the narrator "do not mention X" puts X back into the prompt and raises the chance of a paraphrased leak, which (a) cannot see. The pink-elephant problem.
- **Cost.** Each retry is a full narrator call, so the check would add calls, against the owner's direction.
- **Policy.** Retrying until the flag clears is blocking by another name. The owner chose flag-not-block.

The only pre-publication involvement allowed is option (b): the private validator batch already sees the draft, and its finding is advisory and never enters the retry.

## 4. Storage and readers

### 4.1 Why new tables

`chapter_private_flags` is not reused.

- It is written once, inside the publication transaction.
- It has no status and no dismiss state.
- Its rows carry validator flags in a fixed JSON shape.

This check runs after publication, re-runs after edits, and needs a status for each finding. `canon_exceptions` cannot be used either, because members can read it.

### 4.2 Tables (draft SQL in `drafts/gm_content_flags.sql`)

- **`chapter_gm_content_checks`.** One row per chapter, upserted on each run.
  - Columns: `chapter_id` (pk), `story_id`, `prose_sha256`, `sources_sha256`, `matcher_version`, `mode` (`terms` or `terms_validator`), `checked_at`.
  - A row exists even when nothing matched, which is how the panel tells "checked, clean" apart from "never checked".
- **`chapter_gm_content_flags`.** One row per finding.
  - Columns: `id`, `chapter_id`, `story_id`, `source_kind`, `source_ref`, `span_start`, `span_end`, `prose_sha256`, `score`, `tier` (`verbatim`, `phrase`, `anchor` or `validator`), `matched_terms text[]`, `suppression_key`, `status` (`open`, `dismissed` or `superseded`), `dismiss_scope` (`chapter` or `story`, null unless dismissed), `dismissed_by`, `dismissed_at`, `created_at`.
  - Checks:
    - span offsets come as a pair, with start ≤ end;
    - dismiss fields are set if and only if status is `dismissed`;
    - `matched_terms` has at most 12 entries.
- **Both tables.**
  - Composite FK `(chapter_id, story_id) → chapters(id, story_id)` on delete cascade. The unique key already exists as `chapters_id_story_id_private_flags_key`.
  - RLS select `using (can_read_private_story(story_id))`, to `authenticated`.
  - No insert, update or delete policies.
  - `revoke all from anon, authenticated; grant select to authenticated; grant all to service_role`.
  - Not added to `supabase_realtime`.
- **Writes** go through two service-role-only RPCs:
  - `record_gm_content_check(p_chapter_id, p_story_id, p_prose_sha256, p_sources_sha256, p_matcher_version, p_mode, p_findings jsonb)`, in one transaction:
    1. supersede every open flag on the chapter, because each run replaces the previous run's open findings;
    2. skip findings whose `suppression_key` matches a story-scoped dismissal in the same story, or a chapter-scoped dismissal on this chapter for the same prose hash;
    3. insert the rest as open;
    4. upsert the check row.
  - `set_gm_content_flag_status(p_flag_id, p_user_id, p_action, p_scope)`, where `p_action` is `dismiss` (scope `chapter` or `story`) or `restore`. It checks that `p_user_id` is the owner or a GM through `story_members` before it updates. Restore works only while the flag's prose hash is still the chapter's current one.

  The app also checks the manager role first. The RPC check is defence in depth, because service-role calls bypass RLS.

### 4.3 What the check never writes

- Nothing to `chapters`: no column, no `validation_report` entry, no member stub. Writing to `chapters` would fire a realtime update and change data players can see, and a stub such as `gm_only_disclosure` would tell players that this chapter touches a secret.
- No `entity_history` row. The check changes no entity state, so rule 3 does not apply, and members can read `entity_history`. A dismissal is audited in the flag row itself (`dismissed_by`, `dismissed_at`). Rows are never deleted; superseded rows stay.
- No `usage_log` row in `terms` mode, because no model is called. In `terms_validator` mode the existing validator call already writes its row.
- No log line containing prose, private text, matched terms or a `sourceRef`.

### 4.4 Player routes that must never see a flag

| Route | Guard |
|---|---|
| Chapter page and chapter card (`chapter-card.tsx`, `chapters/page.tsx`) | the marker is a separate server component, rendered only when the viewer is a manager; the player RSC payload carries no flag fields |
| Search (`lib/engine/search.ts`, `search_story`) | the flag tables are not indexed or joined |
| Export (`lib/engine/export.ts`) | not read, including a GM's own export (owner question 5) |
| Share links (`share-links.ts`) | not read; anonymous viewers have no grant |
| Realtime | tables not in the publication; nothing written to `chapters` |
| Voice Lab snapshot (`lib/voice-lab-render.ts`, `lib/voice-lab/cast*.ts`) | not read |
| Creator public view and overlay (`lib/creator/public-view.ts`) | not read |
| Consistency page (`consistency-report.ts`) | unchanged; it reads only `chapter_private_flags` |

Slice 4 adds an import-boundary test. It lists the only modules allowed to import `private-content-check/store` or to name either table, and fails if any other module does. A SQL test covers RLS (section 7).

## 5. GM view and actions

- **Marker.** For managers only, the chapter card shows a small "GM review" badge with the count of open findings. The badge is a separate async server component, `GmContentFlagMarker`. It reads through the user-scoped client, so RLS applies, after `requireUser()` and a manager check. For players the component is never rendered, so its data is never fetched or serialized.
- **Panel.** Opening the badge lists each open finding with:
  - the matched passage, derived at render time from `span_start`/`span_end` against the current prose (if `prose_sha256` no longer matches, the finding is shown as superseded);
  - the matched terms highlighted;
  - the source kind and `sourceRef`;
  - the tier and score.

  The panel does not display the private source text. The GM can open the source in the world editor.
- **Actions.**
  - **Dismiss**, scope "this chapter" or "the whole story". A new minimal server action calls `set_gm_content_flag_status`. A story-scoped dismissal stops future findings with the same `suppressionKey` from being written. A "Dismissed" filter in the panel lists dismissed findings, and **Restore** sets one back to `open`, which also lifts the story suppression.
  - **Edit chapter.** Opens the existing `editChapterProseAction` flow. A successful edit re-runs the check (section 3).
  - **Hide chapter.** The existing `hideChapterAction`. Players will notice a missing chapter, so the confirm dialog says so. Unhide is the existing `unhideChapter`.
- **Stale and unchecked.** The panel shows "Not checked yet" or "Sources changed, re-check" with a button that calls the check server action.

## 6. Per-story switch

- `model_config.passes.gm_content_check: 'off' | 'terms' | 'terms_validator'` is added to the strict `passes` object in `roles.ts`, next to the keys from model-call-reduction.
- An absent key means `'terms'`. The settings action deletes the key when it is set back to the default, as model-call-reduction does.
- **No cost without GM-only material.** The check first asks every enabled source loader whether it has content, using data the turn already loaded (`privateContext`, the resolved rules). If none does, it returns immediately: no extra reads and no rows. So "on by default" costs nothing for a story with no private material.
- The settings page shows the switch under Validation with one line: "Checks published chapters for wording from GM-only material. Flags for GM review; never blocks."

## 7. Tests and measurement

**Fixtures.** All are made up. No campaign text appears anywhere in tests, fixtures, logs or this change. Example: a private canon document about an invented harbor guild whose invented leader is secretly an invented person, a public canon with different invented names, and prose variants.

**Unit tests (vitest, `private-content-check/*.test.ts`).**

- Tokenizer, stemmer and stopwords.
- Each tier fires on its fixture and does not fire on a public-only term.
- An entity name is never an anchor.
- A single one-off anchor does not flag; two anchors in one window do.
- GM-note masking keeps offsets.
- Window merge.
- `suppressionKey` is stable regardless of term order.
- No source content means no work.
- The registry dispatch has no branch on genre.
- A thrown loader is reported as an error result, not thrown into the turn.

**Turn tests.**

- A failing check after publication leaves the chapter published, and the turn returns normally.
- The check writes nothing to `chapters` or `validation_report`.
- With `off`, nothing is called.

**SQL test (`drafts/tests/gm_content_flags_manager_only.sql`).** House style (`begin; do $$ … $$; rollback;`, synthetic `@private-test.invalid` users, `set local role authenticated`):

- the owner and a GM can select;
- a player in the same story, a member of another story and anon cannot;
- no authenticated insert, update or delete;
- neither table is in `supabase_realtime`;
- `record_gm_content_check` and `set_gm_content_flag_status` cannot be executed by `authenticated`;
- dismiss by a player id is refused;
- a re-check supersedes the earlier open flags;
- a story-scoped dismissal suppresses the same key on a later chapter, and restore succeeds while the prose hash still matches.

**Measuring the false-positive rate without paid calls.**

`apps/web/scripts/measure-gm-content-check.ts`:

- It runs against the **local** Supabase stack only. It refuses any URL that is not localhost or 127.0.0.1.
- It reads stories and chapters through the service role and runs the pure matcher in memory.
- Its output is aggregate only: per story, chapters checked, chapters flagged, findings by tier, score histogram, and time per chapter. It never prints prose, private text, terms or `sourceRef` values. With `--write` it also records findings to the local flag table, so a GM can label them in the UI. The default is dry run.
- **Precision:** the GM reviews the written local flags in the panel, and the script's `--report` mode counts dismissed (false positive or intentional) against kept findings.
- **Recall:** the script's `--inject` mode takes the made-up fixture secrets, injects them into copies of local chapters held in memory at four edit levels (verbatim; reordered or inflected; synonym-substituted from a fixture synonym map; fully paraphrased by hand in the fixture file) and reports the detection rate at each level. It never writes injected prose anywhere.
- It makes no model call at any point. The results feed the constants in `constants.ts` and are recorded in the slice 5 done note as numbers only.

## 8. Relationship to sibling changes

- **player-privacy-and-profiles 4.8.** Its `findPrivateLeaks` becomes tier T1 of this matcher, moved into `private-content-check/verbatim.ts` and re-exported under its old name. Player-private notes register as the `player_private_note` source. If owner question 2 is accepted, its leak flags go to `chapter_gm_content_flags` instead of `chapter_private_flags`, and its "gm-no-peek" mode becomes a per-source rule: findings from that source show the GM a count and the `sourceRef` only, never the passage. That is a sibling task. This change only leaves the registry slot and the `source_kind` value. Whichever change lands first creates the shared module; the second one imports it.
- **database-privacy-hardening.** This change depends on its helper `can_read_private_story` (already applied) and copies its slice 9 pattern. Once slice 9 moves GM notes out of the prose, the masking step has nothing to do, but it stays harmless.
- **model-call-reduction.** It shares the `passes` object. Under `canon = 'combined'`, option (b) rides the combined call if that call still carries the private material; otherwise (b) does nothing.

## 9. Open owner decisions

1. **Arc beats as a source.** Unfired beats are GM-private by design, but a narrator that "foreshadows" them is often doing what the GM wants. Recommendation: build the `arc_direction` source and leave it off by default, with a settings checkbox.
2. **One store for player-privacy leak flags.** Recommendation: yes. One panel, one dismiss flow, and one place a player route must never read. It costs a small change to the sibling's task 4.8.
3. **Default mode.** Recommendation: `terms`. Allow `terms_validator` per story only after the paid test (task 6.4), which the owner approves before it runs.
4. **Story-wide dismiss.** Recommendation: allow it, with Restore. Without it, a deliberate reveal re-flags in every later chapter.
5. **Flags in a GM's export.** Recommendation: never. Exports get passed around, and the panel is the place to review.
6. **Backfill of existing chapters.** Recommendation: a GM-triggered "Check older chapters" button plus the local measurement script. Do not run the check automatically during page render.

## 10. Risks

- **False reassurance.** A clean result does not mean no leak. The panel says "No wording from GM-only material found", not "No leak", and the docs section states the paraphrase limit.
- **Leaking the existence of a flag.** Covered by writing nothing to `chapters`, keeping the tables out of realtime, rendering the marker server-side for managers only, and the import-boundary test. A hidden chapter is still visible to players as a missing chapter. That is the GM's choice and the dialog says so.
- **Private names that are short or ordinary words.** They cannot be anchors once they appear in public text. When they are private only, they flag at T3, and story-wide dismiss is the outlet.
- **Large canon.** The feature index is built per check. If slice 5 measures more than 200 ms per chapter, cache the private index keyed by `sources_sha256` in process memory. That would be an optimization, not a design change.
