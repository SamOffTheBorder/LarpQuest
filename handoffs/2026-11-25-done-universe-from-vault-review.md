# Review: universe-from-vault import (2026-11-25)

Reviewer: Claude Opus (subagent). Author: Claude Sonnet. Brief: `handoffs/2026-11-25-reviewer-universe-from-vault.md`.
Standard: `handoffs/2026-11-25-builder-universe-from-vault.md`, done note `handoffs/2026-11-25-done-universe-from-vault.md`, CLAUDE.md rules 1-8.

## Verdict: REQUEST CHANGES

The structure is sound. The writer calls `createUniverse` only. The dry run is clean. Nothing is half-written on failure. Two fixes are needed before the real run, because they are ways GM text can reach public canon: findings 1 and 2. The other findings are small or need an owner decision.

## What I ran

- PowerShell, from `apps/web`: `npx vitest run src/lib/import/vault-universe.test.ts src/lib/engine/import-reference-images.test.ts`, which gave `Test Files 2 passed (2)`, `Tests 110 passed | 1 skipped (111)`, exit 0.
- A synthetic probe script (scratchpad only, `npx tsx`) passed 21 crafted notes through `splitVaultNote` and a temp folder through `scanVault`. It never touched the real vault, a build, a database, git or a model.

Probe results (`publicLeak=true` means the planted GM sentence ended up in `publicText`):

| Case | reason | public leak | in private |
|---|---|---|---|
| `%% GM: ... %%` Obsidian comment | none | **yes** | no |
| `<!-- GM: ... -->` HTML comment | none | **yes** | no |
| `> [!gm]` callout | none | **yes** | no |
| front matter `GM Only: yes` | none | **yes** | no |
| front matter `privacy: gm` | none | **yes** | no |
| front matter `publish: false` | none | **yes** | no |
| front matter `player-facing: false` | none | **yes** | no |
| Dataview inline `gm:: ...` | none | **yes** | no |
| front matter `private:` (empty) | none | yes | no |
| `tags:` list item `- gm` / `tags: [lore, GM]` | front-matter-private | no | yes |
| BOM + `gm: true` | front-matter-private | no | yes |
| CRLF / spaced `S e c r e t` line | secret-line | no | yes |
| "secret" in a front matter value | secret-line | no | yes |
| `## Mayor (gm-private)` section | none | no | **no (dropped)** |
| unclosed code fence holding `gm-private` | none | no | no (dropped) |
| unclosed code fence, no marker | none | yes (as code) | no |
| `gm notes: ...` front matter key | none | no | no (dropped) |
| note opening with a `---` horizontal rule closed later | none | no | no (dropped as front matter) |
| root file `04 Characters.md` | n/a | included | n/a |

## Findings (ranked)

### 1. Obsidian `%%` comments and HTML comments go to public canon. Fix now.
`src/lib/import/vault-universe.ts:100-103`: public text is `lines.slice(fm.end, bodyEnd)` passed through `stripPrivateSections`. That function removes only `gm-private` markers. `%% ... %%` and `<!-- ... -->` are hidden in Obsidian's reading view, and vault authors commonly use them for GM-only asides. Today they reach `canonBible` and the summarizer. Fix: strip both comment forms from the public text, inline and multi-line, before `stripPrivateSections`, and append the stripped text to `privateText`. Add tests for both forms.

### 2. Front matter keys containing spaces are missed. Fix now.
`vault-universe.ts:75-79` (key regex) and `:32` (`PRIVATE_FLAG_KEYS`): the regex accepts spaces in keys, but the sets list only `gm-only` / `gm_only` / `gmonly`. So `GM Only: yes`, which the regex reads as the key `gm only`, leaves the note public. Fix: normalise the key by turning runs of spaces and underscores into `-` before the lookup, and add a test.

### 3. The private-marking vocabulary is narrow. Owner decision.
`vault-universe.ts:32-34`. These conventions are not recognised: `publish: false` (Obsidian Publish's own exclusion flag; inverted polarity), `privacy: gm`, `player-facing: false`, callouts like `> [!gm]` / `> [!private]`, and Dataview inline fields `gm:: ...`. "Secret" is caught everywhere, but only by word. Recommendation: add `publish: false` and `player-facing|player_facing: false` as whole-note private, add `privacy` to `PRIVATE_VALUE_KEYS`, and treat `[!gm]` / `[!private]` callout blocks and `gm::` lines as private. Better still, the owner should confirm which conventions the HxH vault actually uses (the dry run can't show this because it prints no text).

### 4. Folder-only exclusion can still let player-character material in. Owner decision.
`vault-universe.ts:21-29`. `02 Session Zero` and `00 Start Here` are included by default. Session Zero often holds player backstories and character-creation answers. Player characters may also have entries under `03 World/People`. Exclusion is by folder prefix only (and a root file named `04 Characters.md` is included, which is minor). Recommendation: before the real run, the owner reads the dry-run path list and passes `--exclude` for any PC-bearing folder or note (`--exclude` takes a file path too, because it is a prefix match). Consider making `02 Session Zero` a default exclude.

### 5. Text stripped by `gm-private` is dropped, not copied to private canon. Owner decision; acceptable as is.
`vault-universe.ts:103`. `stripPrivateSections` returns only the removed headings, not the removed text, so mirroring the text would need a new helper. Dropping it fails closed for privacy: nothing leaks. The cost is that the GM-side canon loses those sections. The same silent loss applies to front matter body keys such as `gm notes:` and to text between a leading `---` horizontal rule and the next `---`. I consider this acceptable for a first import. If the owner wants the GM canon complete, a follow-up should add a `privateSections` return to `stripPrivateSections`. It must not loosen the public strip.

### 6. Failed canon compression is silent. Fix now (small).
`src/lib/engine/universes.ts:211, 225-236`: `compressCanonBible` turns `StructuredOutputError` into a `null` summary or rules-only result and the universe is still created. Under the default `canon_compression: 'rules_only'` (`vault-universe-import.ts:31`), a null `rulesOnly` means the new universe carries no usable canon, and `run-universe-from-vault.ts:32` reports success anyway. Fix: in the CLI, print a warning (no text, just which of summary/rules-only is null) using the returned `UniverseVersion.canonBibleSummary` / `canonBibleRulesOnly`.

### 7. Errors after the scan are all reported as "failed". Fix now (small).
`scripts/run-universe-from-vault.ts:35-40`. Hiding messages after the locality phase is right, because model or DB errors can echo note text. But a valid-looking UUID that doesn't exist (`UniverseNotFoundError` from `getLatestUniverseVersion`, `vault-universe-import.ts:34`), "No public canon found", and budget refusals all print only `failed during universe creation: failed`. Fix: allowlist those known, text-free error classes and messages. The bad-id path is otherwise correct: the UUID is validated at parse time (`vault-universe.ts:195`), and a missing universe throws before any model call or write.

### 8. Raw public notes are not persisted; only the compressed output is. Owner decision (information).
`universes.ts:311, 316-330`. The public `canonBible` feeds compression only; the RPC stores `summary` and `rules_only`. The private raw text is stored in `canon_documents`. Under `rules_only` the lore (places, people, groups) will be cut down to hard rules in turn context. With `--schema-from-universe` the source universe's `contextPolicy` is copied instead, which is likely what the owner wants. The owner should check that the HxH universe's `canon_compression` gives the lore coverage they expect.

### 9. The default schema without `--schema-from-universe` is the NarutoLarp schema. Owner decision (low).
`vault-universe-import.ts:26-32`. This is a data default, not a conditional, so rule 1 holds, and it matches the existing importer. Running an HxH vault without the flag would produce Naruto sheet fields. Consider making the flag required for this script. The Manager's documented command already passes it.

### 10. Minor items. Fix now if convenient.
- `vault-universe.ts:198`: `--include` matches only exact default entries. `--include "05 Chapters/Story"` does nothing, silently. Reject an `--include` that matches no default.
- `--schema-from-universe` does not check that the source universe belongs to `ownerId` (service-role read). The CLI is owner-run with the service key, so the risk is low.

## Answers to the brief's questions

1. **Can PC notes or GM text reach public canon?** Yes, through findings 1-4. These parts work correctly: the default folder excludes, the secret-line split (including CRLF, look-alikes, letter-spaced spellings, "secret" inside front matter, and the fail-closed whole-body check), GM front matter in its listed vocabulary (scalar, inline array, list form, BOM), and the unclosed fence making the whole note private. An unclosed code fence is harmless: with a `gm-private` marker the block is dropped, and without one it is just public code text. Dropping `gm-private` text instead of moving it to private is acceptable (finding 5).
2. **Dry run.** It prints only the name, paths, character counts and totals (`vault-universe.ts:140-149`). It makes no model, network or database calls. The CLI imports the env, campaign-cli and writer modules dynamically, and only after the `dryRun` return (`run-universe-from-vault.ts:16-25`). `import-reference-images.mjs` has only node imports at the top level, creates its Supabase client inside `main`, and guards `main` on direct execution (line 340). Paths do expose note titles (for example PC names under `04 Characters`). The brief allows paths.
3. **Real run.**
   - It calls `createUniverse` only (`vault-universe-import.ts:52`). No story, entity, chapter or `entity_history` writes.
   - A bad id is rejected at parse time when it is not a UUID. A UUID that doesn't exist throws `UniverseNotFoundError` before any spend, but the message is hidden (finding 7).
   - Usage is logged. `createUsageRecorder(null, ownerId)` and `createBudgetGuard(null, ownerId)` follow the research-publish pattern, and `callStructured` with role `summarizer` resolves through `modelConfig` (rules 6-8; the Zod schemas are in `compressCanonBible`).
   - No half-built universe. Both compressions run before the single transactional RPC (`create_universe_with_version` / `save_universe_version`), so a throw writes nothing except the `usage_log` rows for tokens already billed. The one silent partial outcome is null compression (finding 6).
4. **Tests.** They cover the handoff's six required cases and pass. Gaps:
   - `%%` and HTML comments, and keys containing spaces (would have caught findings 1 and 2);
   - list-form `tags`;
   - a secret line inside front matter;
   - a `gm-private` section;
   - `UniverseNotFoundError` propagating before `createUniverse`;
   - no assertion that `createUsageRecorder` gets `(null, ownerId)`;
   - no test of the CLI (that the dry run does not import the writer, and the phase/error masking).

   The supabase-not-called assertion is weak, because `createUniverse` itself is mocked. It is acceptable, since `createUniverse` is the boundary.

## Other notes

- The done note says the full suite has 1 failure, in `turns.test.ts:1180`. Per the brief I ignored it.
- The author reports one read-only `git diff --stat`, against the no-git rule. No state changed, and nothing needs doing.

## Required before the real run

Fix findings 1, 2, 6 and 7, with tests. The owner answers 3, 4, 5, 8 and 9 (or accepts the recommendations). Then the Manager runs the dry run and the owner reviews the path list.
