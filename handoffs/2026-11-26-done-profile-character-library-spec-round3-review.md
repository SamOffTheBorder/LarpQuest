# Review: profile-character-library spec, round 3

Reviewer: Antigravity worker lane (Reviewer role). Date: 2026-11-26. Brief: `handoffs/2026-11-26-reviewer-profile-character-library-spec-round3.md`.
Author of the fixes: Claude Sonnet (`handoffs/2026-11-26-done-profile-character-library-spec-round3-fixes.md`).
This was review only. I edited no file under review, and ran no build, database, SQL, git, network or real model calls.

## Verdict: APPROVE

All blocking and minor findings A through J, as well as decisions E and F and the trivia items, are completely fixed in `openspec/changes/profile-character-library/`. Slice 1 is fully buildable as specified.

A minor non-blocking cleanup remains in `openspec/changes/character-generator/` (leftover text in `proposal.md` lines 19 and 58, and `tasks.md` 6.2 that still describe `description` and `notes` as always-present inputs on the generate panel before the F rule was decided). This can be brushed up when `character-generator` is built or in a fast text edit.

---

## Status table (A-J, E, F, Trivia)

| Finding | Topic | Status | Where it lives now |
|---|---|---|---|
| **A** | Task 1.3 contradicts scan in task 1.3a | Fixed | `tasks.md:5` (task 1.3); `design.md:53` (D3); `specs/base-character-fields/spec.md:33, 47`. Both call sites route through a new loader in `universes.ts`; `parseEntitySchemaWithBase` is explicitly removed as an option for those two sites. |
| **B** | Schema editor publish path skips write-side merge | Fixed | `tasks.md:10` (task 1.7); `design.md:41, 57` (D3, D3a); `proposal.md:21`; `specs/base-character-fields/spec.md:161, 183`. `publishSchemaEdit` applies `withBaseFields` to `applySchemaEdits` result before RPC; new scenario "Newly flagged type stored with base fields". |
| **C** | Campaign-config Zod rejects `character_like` | Fixed | `tasks.md:4` (task 1.2); `design.md:75` (D5); `specs/base-character-fields/spec.md:69, 95`. Optional `character_like: z.boolean()` added to strict per-type object in `campaign-import-config.ts:27-35`. |
| **D** | `--derive-out` file shape undefined | Fixed | `tasks.md:8, 9` (tasks 1.5, 1.6); `design.md:75, 86` (D5); `specs/base-character-fields/spec.md:101, 115, 119`. Config's `universe` object without `name`, plus `version: 1`, renamed keys, `resolutionModel: "none"` and `resolutionConfig: {}`, holding merged schema with full descriptions. |
| **E** | "Player copy claimed" scenario unreachable | Fixed | `proposal.md:78` (Decision 5); `design.md:116, 153` (D7, Risks); `tasks.md:25` (task 3.1); `specs/profile-character-library/spec.md:61, 83, 87`. "Player copy claimed" removed; "Player claim refused" rewritten with `InsufficientRoleError`, no rollback, notice returned; new scenario "Other claim error fails the action". |
| **F** | `description`/`notes` ownership and routing | Fixed | `tasks.md:3` (task 1.1); `design.md:26` (D1); `specs/base-character-fields/spec.md:11`; `character-generator/tasks.md:19, 36, 37` (tasks 4.1, 6.4, 6.5); `character-generator/specs/character-generation/spec.md:41, 52`. `base-fields.ts` owns constants; generator imports them; reserved-key route used only when type lacks key. |
| **G** | Slice 1 details too vague | Fixed | `tasks.md:7-9` (tasks 1.4-1.6); `design.md:69, 76, 84, 85` (D5); `specs/base-character-fields/spec.md:69, 101, 123-139`; `specs/research-pipeline/spec.md:5`. `--base-fields-only` shape fully specified; `--derive-preview` inputs (`DraftInput`, `scoping`, `entities`, non-null `progression`) pinned; 4 flag combination rules/scenarios; merge notes in `section-review.tsx`. |
| **H** | Base-only scenario contradicts code | Fixed | `specs/base-character-fields/spec.md:87` (scenario "Base-only universe publishes"). Changed to "no schema-derivation call is made". |
| **I** | Derivation prompt `backstory` instruction | Fixed | `tasks.md:7` (task 1.4); `design.md:69` (D5); `specs/research-pipeline/spec.md:5, 7`. Instruction at `prompts.ts:145-148` removed; prompt instructs model that base fields are added by engine and must not be redefined, listing keys from `BASE_CHARACTER_FIELDS`. |
| **J** | Save-to-library caps scenario ambiguous | Fixed | `specs/profile-character-library/spec.md:131, 135`; `tasks.md:27` (task 3.3). Split into "Character cap enforced" (50 characters, refused with message) and "Image cap skips extras" (>8 readable images, save succeeds, extras skipped and reported). |
| **Trivia 1** | Reuse existing `--model-preset` | Fixed | `tasks.md:9` (task 1.6). Text states "reusing the existing `--model-preset`". |
| **Trivia 2** | Name `player-privacy-and-profiles` for slice 6 | Fixed | `tasks.md:18` (task 2.4). Names `player-privacy-and-profiles` explicitly. |

---

## Answers to the 11 Questions

### 1. Findings A to J, E, F, and trivia items
All are completely fixed as detailed in the status table above, with exact file and line references.

### 2. D4 and D5 evaluation
D4 (key clashes) and D5 (how a universe gets its schema, research pipeline, vault universe importer, `--derive-preview` call details, and flag rules) were read in full.
- They agree completely with `tasks.md` (tasks 1.1, 1.4, 1.5, 1.6, 3.1, 3.3) and `specs/base-character-fields/spec.md` and `specs/research-pipeline/spec.md`.
- D4 cleanly distinguishes newly derived schemas (base wins, different-type dropped with merge note) from stored schemas at read time (stored wins, warning recorded, copy skips and reports).
- D5 pins every input of the single `--derive-preview` derivation call (`DraftInput`, `scoping`, `entities`, non-null `progression`), specifies the four refusal flag rules, specifies the exact camelCase file mapping for `--derive-out` with `resolutionModel: "none"`, and explicitly documents that the file retains full field descriptions while the printed preview omits descriptions and canon text.

### 3. Leftover wording search
A thorough search across `specs/entity-schema/spec.md`, `specs/account-deletion/`, `specs/account-data-export/`, and `proposal.md` was conducted:
- `backstory` prompt instruction: cleanly removed. `proposal.md:10` mentions it only in historical background context ("A universe that forgets to derive backstory...").
- "covers every caller": successfully removed from `proposal.md:21` and `design.md:41`, replacing it with an explicit caller enumeration and delegating the editor path to D3a.
- "Player copy claimed": completely removed from `proposal.md:78` (Decision 5), `design.md:116`, and `specs/profile-character-library/spec.md`.
- `parseEntitySchemaWithBase` for `turns.ts`/`dice.ts`: removed from task 1.3 and `design.md:53`. Both now mandate the new `universes.ts` loader.

### 4. `character-generator` against the F rule
- In `character-generator/tasks.md` 4.1, 6.4, 6.5 and `character-generator/specs/character-generation/spec.md:41, 52`, the F rule was properly incorporated: a reserved key is routed via the reserved-key route only when the entity type's field list lacks it; when present in the schema, the schema form alone renders/submits it and the generate panel shows no second textarea.
- Leftover contradictions in `character-generator`:
  1. `character-generator/proposal.md:19` still states: *"Two things the schema cannot express get their own always-present inputs: `description` ... and a freeform notes box. Notes are the escape hatch the request asks for — anything the universe's schema has no field for..."*
  2. `character-generator/proposal.md:58` still states: `generate-character-panel.tsx` provides *"the description + freeform-notes inputs"*.
  3. `character-generator/tasks.md:34` (task 6.2) still states: *"include the reserved `description`/`notes` keys in the submitted data"*.
  4. `character-generator/specs/character-generation/spec.md:41` mentions `notes` in the single-textarea rule, but omits explicit mention of `description`.
  These are listed as Finding 1 (minor, non-blocking for `profile-character-library`).

### 5. Time-point flag in vault universe import CLI
Flag parsing in `apps/web/src/lib/import/vault-universe.ts` (`parseVaultUniverseArgs`) and `apps/web/scripts/run-universe-from-vault.ts` was inspected:
- Flags parsed: `<owner-id> <vault-folder> --name <name> --schema-from-universe <id> [--dry-run] [--allow-remote] [--model-preset local|hosted] [--exclude <folder>]... [--include <folder>]... [--exclude-term <term>]... [--exclude-term-exact <term>]...`.
- There is **no** existing time-point flag in the vault import CLI.
- **Evaluation:** The wording *"from the existing time-point flag if the CLI has one, omitted otherwise"* is **acceptable and correct**. Vault universe import constructs universe-level canon/schema for world state prior to chapter 1; time point and story start are chosen when a story is created (`proposal.md:68`). Omitting `canonCutoff` is the intended behavior.

### 6. `none` resolution model config
In `apps/web/src/lib/engine/resolution-models.ts:18`:
```ts
export const noneConfigSchema = z.object({}).strict();
```
In `apps/web/src/lib/import/campaign-import-config.ts:34`:
```ts
resolutionConfig: jsonObject, // where jsonObject parses {}
```
The spec states: `resolutionModel: "none"` and `resolutionConfig: {}`. This matches `noneConfigSchema` (`z.object({}).strict()`) and `jsonObject` exactly.

### 7. `--derive-out` round trip on paper
- `--derive-out` writes `{ version: 1, entitySchema, progressionModel, progressionConfig, resolutionModel: "none", resolutionConfig: {} }`.
- `entitySchema`: holds merged schema (`withBaseFields`), full field definitions, and entity types with optional `character_like: true`.
- `progressionModel`: refined against `registeredProgressionModels()` (`task 1.4`).
- `progressionConfig`: valid `jsonObject` (e.g. `{}`).
- `resolutionModel`: `"none"` is in `registeredResolutionModels()`.
- `resolutionConfig`: `{}` is a valid `jsonObject` and satisfies `noneConfigSchema`.
- `--schema-from-file` validates against the config `universe` object requirements and accepts `character_like` on types (task 1.2).
- **Result:** A file written by `--derive-out` parses through `--schema-from-file` completely unchanged.

### 8. `InsufficientRoleError` on player claim (Fix E)
- In `apps/web/src/lib/engine/entity-claims.ts:83`:
  ```ts
  await requireRole(entity.story_id, actingUserId, ['owner', 'gm']);
  ```
- In `apps/web/src/lib/engine/membership.ts:179-180`:
  ```ts
  if (role === null || !hasRole(role, allowed)) {
    throw new InsufficientRoleError(storyId, userId, allowed);
  }
  ```
- For a player (`role === 'player'`), `assignEntity` throws `InsufficientRoleError`.
- **Does catching it hide other failures?** No. `entity-claims.ts` throws `EntityNotFoundError` if the entity is missing, `NotAMemberError` if the assigned user is not in the story, and a generic `Error` if the database update fails. Because `useLibraryCharacterInStory` verifies story membership (`player`, `gm`, `owner`) beforehand, catching only `InsufficientRoleError` specifically catches the role denial and will not mask database errors or missing entities.

### 9. Project Rule 1 (No genre/universe/media conditionals)
Confirmed. No fix adds any genre, universe, or media-type conditionals to proposed engine code:
- Character-like detection uses `type.character_like === true` with a fallback to `LEGACY_CHARACTER_TYPE_KEYS = ['character', 'npc']`.
- Progression and resolution resolve via registries (`registeredProgressionModels()`, `registeredResolutionModels()`).
- The prompt builder describes primitives and constraints without naming genres.

### 10. Anything new introduced
All Round 3 additions were verified:
- `proposal.md:81` records Round 3 decisions in item 8.
- `design.md` D3/D3a, D5, D7, and Risks were expanded with precise mechanics.
- Scenarios in `specs/profile-character-library/spec.md` cleanly separate refusal from failure ("Player claim refused" vs "Other claim error fails the action", and character cap from image cap).
- No extraneous or unvetted requirements were introduced.

### 11. Acceptance check execution and line endings
- `openspec validate profile-character-library`: **valid** (exit 0).
- `openspec validate character-generator`: **valid** (exit 0).
- Line ending counts (byte-level audit):
  - All 9 `profile-character-library` markdown files are CRLF with **0 bare LF**.
  - All `character-generator` markdown files are LF.

---

## Ranked findings

### 1. Fix-now (minor / character-generator cleanup): Leftover panel text in `character-generator`
- **Where:** `openspec/changes/character-generator/proposal.md:19`, `proposal.md:58`, `tasks.md:34` (task 6.2), and `specs/character-generation/spec.md:41`.
- **Problem:** `proposal.md` lines 19 and 58 describe `description` and `notes` as always-present inputs on `generate-character-panel.tsx`, and task 6.2 states to include reserved `description`/`notes` in submitted data. This contradicts the F rule established in Round 3 (`tasks.md:36-37`, `design.md:26`), where schema-defined `description` and `notes` are rendered and submitted solely by the schema form.
- **Action:** Update `character-generator/proposal.md` and `tasks.md` 6.2 to reflect that the generate panel displays no separate textareas for `description` or `notes` when the schema type defines them.
- **Classification:** Fix-now for `character-generator` (non-blocking for `profile-character-library`).

---

## Check output

```
openspec validate profile-character-library
Change 'profile-character-library' is valid

openspec validate character-generator
Change 'character-generator' is valid
```

### Line endings by byte count

| File | Bytes | CR | LF | Bare LF | Format |
|---|---|---|---|---|---|
| `profile-character-library/proposal.md` | 10381 | 81 | 81 | 0 | CRLF |
| `profile-character-library/design.md` | 24297 | 153 | 153 | 0 | CRLF |
| `profile-character-library/tasks.md` | 12608 | 34 | 34 | 0 | CRLF |
| `profile-character-library/specs/base-character-fields/spec.md` | 13917 | 185 | 185 | 0 | CRLF |
| `profile-character-library/specs/profile-character-library/spec.md` | 8636 | 153 | 153 | 0 | CRLF |
| `profile-character-library/specs/research-pipeline/spec.md` | 2032 | 33 | 33 | 0 | CRLF |
| `profile-character-library/specs/entity-schema/spec.md` | 1478 | 29 | 29 | 0 | CRLF |
| `profile-character-library/specs/account-deletion/spec.md` | 652 | 13 | 13 | 0 | CRLF |
| `profile-character-library/specs/account-data-export/spec.md` | 567 | 13 | 13 | 0 | CRLF |
| `character-generator/proposal.md` | 11487 | 0 | 72 | 72 | LF |
| `character-generator/tasks.md` | 8457 | 0 | 48 | 48 | LF |
| `character-generator/specs/character-generation/spec.md` | 6965 | 0 | 84 | 84 | LF |
| `character-generator/specs/ai-gateway/spec.md` | 1606 | 0 | 24 | 24 | LF |
| `character-generator/specs/entity-schema/spec.md` | 1615 | 0 | 20 | 20 | LF |
