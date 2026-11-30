# Review: profile-character-library spec, round 2

Reviewer: Claude Opus (subagent). Date: 2026-11-26. Brief: `handoffs/2026-11-26-reviewer-profile-character-library-spec-round2.md`.
Author of the fixes: Claude Sonnet (`handoffs/2026-11-26-done-profile-character-library-spec-fixes.md`).
This was review only. I edited no file except this one, and ran no build, database, git, network or model calls.
All paths below are under `openspec/changes/profile-character-library/` unless they start with `apps/` or `supabase/`.

## Verdict: REQUEST CHANGES

The rewrite records decisions 1 to 7 as decided, and most of the round 1 findings are fixed. Four fix-now gaps stop slice 1 from being buildable as written:

- **A:** task 1.3 contradicts the scan in task 1.3a.
- **B:** the schema editor's publish path skips the write-side merge.
- **C:** the campaign-config Zod rejects `character_like`.
- **D:** the `--derive-out` file shape is undefined.

Two items need a decision:

- **E:** the player-claim scenario cannot be reached under today's code.
- **F:** which module owns the `description`/`notes` constants, and how the two changes handle those keys.

All of these are document edits. None of them reopens a Manager decision.

## F1-F11 status

| Finding | Topic | Status | Where it lives now |
|---|---|---|---|
| F1 | Raw `entity_schema` reads bypass the merge | Partly fixed | `tasks.md` 1.3 and 1.3a; `design.md` D3; base-character-fields "Merge into every universe schema". Task 1.3 contradicts the scan (finding A). |
| F2 | Progression slug not checked against the registry | Fixed | `tasks.md` 1.4; `design.md` D5; research-pipeline "Derived progression model is a registered slug". `none` is the base-only slug. |
| F3 | Importer guard premise and refusals | Fixed | `tasks.md` 1.6; `proposal.md` Why; `design.md` Context |
| F4 | Image path not bound to its owner | Fixed | `tasks.md` 2.1, 3.2 and 2.7; `design.md` D6 and D7; profile-character-library "Private library images bound to their owner's folder" and "Image copy re-checks the source path" |
| F5 | Derivation inside a real import | Fixed, with minor gaps | `tasks.md` 1.5; `design.md` D5 and D10; base-character-fields "Preview derivation". Gaps are findings G and H. |
| F6 | Schema editor can strip base fields | Partly fixed | `tasks.md` 1.7; `design.md` D2 and D3a; base-character-fields "Schema editor protects base fields". The editor's write path is not merged (finding B). |
| F7 | Schema sources at import | Partly fixed | `tasks.md` 1.6; `design.md` D5; base-character-fields "Vault importer schema sources". Config and file sources cannot carry flags (finding C); the derive-out shape is undefined (finding D). |
| F8 | Account deletion leaves library images | Fixed | `tasks.md` 2.6; `design.md` D6; `specs/account-deletion/spec.md` |
| F9 | Spectator can use a library character | Fixed | `tasks.md` 3.1; `design.md` D7; scenario "Spectator refused" |
| F10 | Player claim path | Settled by decision 5, but one scenario cannot be reached | `tasks.md` 3.1; `design.md` D7 and Risks; scenarios "Player copy claimed", "Player claim refused" and "Owner and GM imports unclaimed". See finding E. |
| F11 | Smaller points (`callStructured`, validator and extraction context, the 2.4 exception, the bucket analogy, the non-text clash, `notes`, image visibility) | Mostly fixed | As listed in the fix done note. D1 misstates the `notes` situation (finding F). |

## Ranked findings

### A. Fix-now: task 1.3 allows an approach the scan in task 1.3a fails

**Where:** `tasks.md` 1.3 and 1.3a; `design.md` D3; base-character-fields "Merge into every universe schema", scenario "No raw schema read outside the loader".

**Problem:**

- Task 1.3 says to route the two raw reads "through `toUniverseVersion` or `parseEntitySchemaWithBase`".
- The two reads are `apps/web/src/lib/engine/turns.ts:1630` (`loadUniverseContext`) and `apps/web/src/lib/engine/dice.ts:211`.
- A builder who keeps those `.select(...)` calls and wraps the result in `parseEntitySchemaWithBase` gets merged data.
- That builder still fails task 1.3a and the requirement "No production code outside `universes.ts` SHALL select the raw `entity_schema` column".

**What the scan does catch:** both known reads. Outside `universes.ts`, the only raw selects in production code are `turns.ts:1630` and `dice.ts:211`. The selects at `universes.ts:462` and `:483` are inside the loader, and there is no `select('*')` on `universe_versions`.

**The `memory-worker.ts` exemption is redundant.** `memory-worker.ts:178` selects only `context_policy`, so the scan would pass without the exemption. It does no harm.

**Fix:**

- Make task 1.3 say: "add a loader in `universes.ts` that both call sites use". `toUniverseVersion` already exposes every column `turns.ts` and `dice.ts` need.
- Drop the `parseEntitySchemaWithBase` option for those two sites, or else narrow the scan so it accepts it.
- Optionally widen the scan beyond `.select(` call sites. A column list held in a constant would evade a check that only looks inside `.select(...)`. If the scan matches the bare word `entity_schema` in string literals, it needs a word boundary so it does not hit `p_entity_schema`.

### B. Fix-now: the schema editor's publish path skips the write-side merge

**Where:** `tasks.md` 1.7; `design.md` D3 (around line 41: "covers every caller") and D3a (around line 57); base-character-fields "Schema editor protects base fields", scenarios "Toggle opts a type in" and "Saved version stores merged fields".

**Problem:**

- `apps/web/src/lib/engine/schema-editing.ts:189-216` (`publishSchemaEdit`) does three things:
  1. loads `previous` through `getUniverseVersion`;
  2. runs `applySchemaEdits`;
  3. calls the `save_universe_version` or `publish_universe_version` RPC directly.
- It never goes through `createUniverse` or `publishUniverseVersion`, so D3's claim that the write side "covers every caller" is false.
- The read-side merge covers types that were already character-like when the version loaded.
- It does not cover a type newly flagged by the `character_like` toggle in the same edit, such as `hero` in the toggle scenario. That type is stored without the base fields, which breaks "Saved version stores merged fields".

**Fix:**

- Task 1.7 applies `withBaseFields` to the result of `applySchemaEdits` (around `schema-editing.ts:190`) before the RPC.
- Add a test in which a newly toggled type is stored with the base fields.
- List the editor as a write-side caller in D3.

### C. Fix-now: the campaign-config Zod rejects `character_like`

**Where:** `tasks.md` 1.2 and 1.6; base-character-fields "Vault importer schema sources" and "Preview derivation", scenario "Reviewed schema is the imported schema".

**Problem:**

- `apps/web/src/lib/import/campaign-import-config.ts:27-35` validates each entity type as `z.object({label, fields: z.array(z.unknown())}).strict()`, so a type carrying `character_like: true` fails to parse.
- Task 1.2 adds the flag only to `entityTypeSchema` in `schema.ts`.

**Consequences:**

1. A curated config cannot flag a type whose key is not `character` or `npc`. That type silently gets no base fields, through `--schema-from-config` and through the configured importer.
2. `--schema-from-file` validates with "the same Zod parts", so it rejects a `--derive-out` file in which the derivation set `character_like: true`. The research-pipeline requirement mandates that flag. The round trip in "Reviewed schema is the imported schema" therefore cannot pass.

**Fix:** task 1.2 (or 1.6) also adds an optional `character_like: z.boolean()` to the strict per-type object in `campaign-import-config.ts`. Add a test that a flagged config and a flagged schema file both parse.

### D. Fix-now: the `--derive-out` file shape is not defined

**Where:** `tasks.md` 1.5 and 1.6; `design.md` D5; base-character-fields "Preview derivation".

**Problem:**

- Task 1.6 defines the file as "the `universe` shape without `name`, plus `version: 1`".
- In `campaign-import-config.ts`, that shape requires five camelCase keys: `entitySchema`, `progressionModel`, `progressionConfig`, `resolutionModel` and `resolutionConfig`.
- The derivation result (`schemaDerivationResultSchema`, `apps/web/src/lib/research/schemas.ts`) has only three keys, all snake_case: `entity_schema`, `progression_model` and `progression_config`. It has no resolution fields.
- Nothing says how `--derive-out` maps one shape to the other, or what it writes for resolution.

**Fix:**

- Specify the mapping in task 1.5 and D5: the key renames, plus a fixed registered resolution model and config written by the importer.
- State whether the file holds the merged or the unmerged schema. The merge is idempotent, so either works, but it should be pinned.
- Say that the file holds full field definitions, so it may include field descriptions even though the printed preview must not. This keeps a builder from applying the print rule to the file.

### E. Owner-decision: the "Player copy claimed" scenario cannot be reached

**Where:** profile-character-library "Use a library character in a story", scenarios "Player copy claimed" and "Player claim refused"; `tasks.md` 3.1; `design.md` D7 step 5 and Risks (around line 151).

**Problem:**

- `apps/web/src/lib/engine/entity-claims.ts:83` calls `requireRole(entity.story_id, actingUserId, ['owner','gm'])`, which throws for a player.
- Under today's code, "Player copy claimed" can never fire, and task 3.1 can test only the refused branch.
- The fallback is buildable, and the spec invents no new claim mechanism. That is good.

**One build detail is missing:** `createEntity` and `assignEntity` do not run in one transaction. The spec should say:

- the action catches only the role or forbidden error from `assignEntity`;
- the action does not roll back the created entity;
- the action returns the "created unclaimed" notice.

Without that, a builder may let the throw fail the whole action after the entity row and its history row already exist.

**Decide one of:**

- (a) Keep the fallback, and mark "Player copy claimed" as forward-compatible, or remove it until a claiming change lands.
- (b) Open a separate `entity-claiming` change that lets a player claim an unclaimed entity they created. Either way, this change should not alter `assignEntity`.

### F. Owner-decision (Manager): the `description` and `notes` keys versus `character-generator`

**Where:** `design.md` D1 (around line 26); `tasks.md` 1.1; base-character-fields scenario "Existing keys reused"; `openspec/changes/character-generator/tasks.md` 4.1, 6.2, 6.4 and 6.5.

**The key names agree today.** Both changes use `description` and `notes`:

- character-generator 4.1: "Reserved data keys `description` and `notes` defined here as constants", in `lib/engine/character-generation.ts`;
- this change: `BASE_CHARACTER_FIELDS` in `lib/engine/base-fields.ts`.

**D1 is wrong.** D1 says the generator reserves a notes key without naming it. That contradicts the change's own scenario "Existing keys reused", which names both keys correctly. Fix the D1 sentence.

**Still to settle:**

1. **Which module owns the constants.** Two definitions will drift. Recommendation: whichever change ships first owns them, and the other imports them, probably from `base-fields.ts`.
2. **How the keys are handled.** character-generator 6.4 and 6.5 carry `description` and `notes` through `parse-form-data.ts` "since they are not in the field list". After this change they *are* schema `text` fields on every character-like type. On a pinned universe, the generate panel's textareas and the schema form would then render and submit the same keys twice. The unpinned-universe path (no schema) still needs the reserved-key route.

The Manager should pick one rule for both changes before either ships.

### G. Fix-now (minor): slice 1 points too vague to build

**Where:** `tasks.md` 1.4, 1.5 and 1.6; base-character-fields "Vault importer schema sources" and "Preview derivation".

- **`--base-fields-only`:**
  - It does not name the single type's key and label (for example `character` / "Character").
  - It does not give its resolution model and config, or its `progressionConfig` (presumably `{}`).
- **`--derive-preview` inputs:**
  - `buildSchemaDerivationPrompt(input: DraftInput, scoping, progression, entities)` (`apps/web/src/lib/research/prompts.ts:157`) needs a `DraftInput` plus the outputs of research stages 1, 3 and 4.
  - Nothing says what feeds those from a vault scan. If the earlier stages run too, they are more model calls: the paid-call approval, the budget guard and the `usage_log` wording must cover all of them, not only the derivation call.
- **Flag combinations:** nothing says what happens when:
  - `--derive-preview` is combined with a schema source, or used on a real (non-dry) run;
  - `--derive-out` is given without `--derive-preview`.

  These need refusal rules and scenarios like the four-source ones.
- **Task 1.4:** it merges in `lib/research/publish.ts` at publish time, but the research-pipeline requirement also says merge notes are "surfaced for review". No task names the file or UI that shows them in the research review flow.

### H. Fix-now (minor): the base-only scenario contradicts the code

**Where:** base-character-fields "Vault importer schema sources", scenario "Base-only universe publishes".

- The scenario says "no model call is made".
- A real run goes `importVaultUniverse` → `createUniverse` → `compressCanonBible`, and that step makes model calls. `vault-universe-import.ts` says so in its header.
- Change it to "no schema-derivation call is made".

### I. Fix-now (minor): the existing prompt line is not removed

**Where:** `tasks.md` 1.4.

- `apps/web/src/lib/research/prompts.ts:145-148` tells the model to define a `backstory` text field on every character type.
- Task 1.4 adds "forbid redefining base keys" but does not say to remove or replace those lines, so the prompt would contradict itself.
- Name the removal in task 1.4. The hardcoded slug list at `prompts.ts:139`, which lacks `gated_capability_ladder`, is already covered by "build its progression slug list from `registeredProgressionModels()`".

### J. Fix-now (minor): the save-to-library "Caps enforced" scenario is ambiguous

**Where:** profile-character-library "Save a story character to the library", scenario "Caps enforced".

- The THEN reads "the save is refused or the images beyond the cap are skipped and reported", which a test cannot pin down.
- Split it: at 50 characters the save is refused with a message; with more than 8 readable images the save succeeds, and the extra images are skipped and reported.

### Trivia (no action required)

- Task 1.6 lists `--model-preset` among flags to add, but it already exists. Say "reuse".
- Task 2.4's "when slice 6 exists" refers to slice 6 of the player-privacy change without naming it. `player_profile_settings` is in no migration yet. The requirement is correctly conditional, but name the change.

## Answers to the 11 questions

1. **Findings.** See the table.
   - The 1.3a scan catches both raw reads I found in round 1 (`turns.ts:1630`, `dice.ts:211`). `memory-worker.ts` never selects `entity_schema`, so its exemption is moot.
   - Task 1.3's `parseEntitySchemaWithBase` option conflicts with the scan (A).
2. **Decision 1.**
   - **Covered:**
     - the four sources;
     - "two refused" and "none refused, listing the four flags", each with scenarios;
     - `--schema-from-config` reads only `config.universe`, never `storyDefaults` or `sources`, and imports no chapters or characters;
     - the name comes from `--name`;
     - the NarutoLarp defaults are removed from both the CLI and `buildVaultUniverseInput` (requirement "No NarutoLarp default", task 1.6);
     - a dry run with the config, file or base-only source is zero-env, with a scenario.
   - **Open:** the flag-combination gaps in G, and config and file flags in C.
3. **Decision 2.**
   - **Covered:**
     - derivation runs only under `--derive-preview`, never in a real import;
     - a hosted preset is a paid call needing per-use approval;
     - the preview prints structure only;
     - rule 6: role `researcher`, model from `localModelConfig()` or the default preset;
     - rule 7: `callStructured` (`gateway.ts:514`, `MAX_STRUCTURED_ATTEMPTS = 2`, `StructuredOutputError` at `:175`);
     - rule 8: `usage_log` through `createUsageRecorder(null, ownerId)`, including calls that fail after tokens were billed.
   - **Confirmed in code:**
     - `usage_log.story_id` is nullable (`supabase/migrations/20260812000006_api_keys_and_usage.sql:28`);
     - the precedent is real: `vault-universe-import.ts:62` and `apps/web/src/lib/research/publish.ts:95`.
   - **Not met:** `--derive-out` does **not** yet write exactly the shape `--schema-from-file` reads (C, D).
4. **Decision 3.** Yes. The slug is refined against `registeredProgressionModels()` (`progression-models.ts:235`), and the prompt's list comes from the same registry. `none` is registered as `DEFAULT_PROGRESSION_MODEL` (`:214`). The scenario "Registered slug accepted" uses `gated_capability_ladder`, which is registered (`:177`, `:211`).
5. **Decision 4.** Yes.
   - The `with check` on insert and update ties path segments 1 and 2 to `user_id` and `character_id` (spec; task 2.1).
   - The copy helper re-checks the prefix before any service-role read (spec; task 3.2).
   - Refused scenarios exist for another user's folder and for another character's folder.
   - Account deletion removes `profile-character-images/<user_id>/` (task 2.6; `specs/account-deletion`; `apps/web/src/lib/engine/account-deletion.ts` exists).
6. **Decision 5.**
   - The fallback, with its notice, is buildable, and no new claim mechanism is invented.
   - `assignEntity` is owner/GM only (`entity-claims.ts:83`), so "Player copy claimed" cannot be reached today.
   - Catch-without-rollback must be stated (E).
7. **Decisions 6 and 7.** All present:
   - caps of 50 characters, 8 images and 5 MB;
   - png, jpeg and webp only, with gif refused;
   - the clash rule both ways: on use, the stored field wins and the key is skipped and reported; on save, a story-side base key that is not text is skipped and reported;
   - controller-visible fields are skipped on save;
   - "Decisions (2026-11-26)" at `proposal.md:70-80`;
   - story creation is a non-goal at `proposal.md:68`.

   Wording fix in J.
8. **`notes`.** The key names agree today: both use `description` and `notes`. D1 is wrong to say otherwise. Who owns the constants, and the duplicate handling, are open (F).
9. **Slice 1 buildability.**
   - Every named file and function exists today, and no slice 1 task depends on a later slice. The files checked are `universes.ts`, `turns.ts`, `dice.ts`, `schema.ts`, `schema-editing.ts`, `prompts.ts`, `research/schemas.ts`, `publish.ts`, `vault-universe.ts`, `vault-universe-import.ts`, `scripts/run-universe-from-vault.ts`, `campaign-importer-configured.ts` and `campaign-import-config.ts`.
   - Blocking: A (contradictory instruction), B (missing editor merge), C (config Zod not in scope) and D (undefined file shape).
   - Too vague: G.
10. **New problems.**
    - D3 "covers every caller" (B).
    - D1 contradicts the scenario "Existing keys reused" (F).
    - The base-only scenario contradicts the code (H).
    - The prompt self-contradiction (I).
    - The ambiguous caps scenario (J).
    - No genre, universe or media conditional is added. "Hunter x Hunter" appears only in proposal and design prose (`proposal.md:16` and `:68`, `design.md:138`).
    - No deferred item is pulled in early: no vector, no `universe_id`, no proposals, no Inngest.
11. **Checks.** Below.

## Checks

`openspec validate profile-character-library`, run from the project root (exit 0):

```
Change 'profile-character-library' is valid
```

Line endings, by byte count. Bare LF is LF minus CR, and it is 0 for every file.

| File | Bytes | CR | LF | Bare LF |
|---|---|---|---|---|
| proposal.md | 9748 | 80 | 80 | 0 |
| design.md | 21152 | 151 | 151 | 0 |
| tasks.md | 8381 | 34 | 34 | 0 |
| specs/base-character-fields/spec.md | 10839 | 153 | 153 | 0 |
| specs/entity-schema/spec.md | 1478 | 29 | 29 | 0 |
| specs/profile-character-library/spec.md | 8263 | 149 | 149 | 0 |
| specs/research-pipeline/spec.md | 1771 | 33 | 33 | 0 |
| specs/account-deletion/spec.md (new) | 652 | 13 | 13 | 0 |
| specs/account-data-export/spec.md (unchanged) | 567 | 13 | 13 | 0 |

These match the fix done note. Every scenario heading is exactly `#### Scenario:`, and every requirement uses SHALL or MUST and has at least one scenario.

## Not re-reported (already known)

- Research publish accepts an unregistered `progression_model`.
- Spectators can reach `createEntity`.
- The `entity-claiming` spec allows players to claim, but `assignEntity` is owner/GM only.

Finding E builds on the third item but asks a different question: whether this change's scenario can be reached.
