# Review: universe-from-vault fixes (2026-11-25)

Reviewer: Claude Opus (subagent). Author: Claude Sonnet. Brief: `handoffs/2026-11-25-reviewer-universe-from-vault-fixes.md`.
Judged against: first review `handoffs/2026-11-25-done-universe-from-vault-review.md`, fix brief `handoffs/2026-11-25-builder-universe-from-vault-fixes.md`, done note `handoffs/2026-11-25-done-universe-from-vault-fixes.md`.

## Verdict: REQUEST CHANGES

Six of the seven fixes are real and work: front matter keys, the new fail-closed conventions, the compression warning, the error allowlist, the required `--schema-from-universe` flag, and the tests. But fix 1 (comments) opened a new leak that the code before the fix did not have. Comments are removed **before** the secret cut and the `gm-private` marker check run. So a comment that is itself the privacy marker (`%% SECRET %%` used as a divider, or `<!-- gm-private -->` on a heading) gets thrown away, and the GM text it guarded becomes public. One fix-now item. The rest are low.

## What I ran

- PowerShell, from `apps/web`: `npx vitest run src/lib/import/vault-universe.test.ts` gave `Test Files 1 passed (1)`, `Tests 22 passed (22)`, exit 0.
- A synthetic probe (`npx tsx` on a script in the session scratchpad; it imports `splitVaultNote` and `parseVaultUniverseArgs`, with all inputs written inline). No vault, build, database, git, network or model calls. I wrote the probe in `src/lib/import/` first, then moved it to the scratchpad before running it. Nothing was left in the repo.

Probe results (`leak` means the planted sentence ended up in `publicText`):

| Case | reason | leak | in private |
|---|---|---|---|
| `%% SECRET - GM only below %%` then a GM line | none | **yes** | no |
| `<!-- secret -->` then a GM line | none | **yes** | no |
| `## Mayor <!-- gm-private -->` + body | none | **yes** | no |
| `## Mayor %% gm-private %%` + body | none | **yes** | no |
| `- GM item <!-- gm-private -->` | none | **yes** | no |
| `> [!gm]` block + lazy continuation line (no `>`) | none | yes | no |
| `> [!private]` callout | none | yes | no |
| `gm notes:: ...` inline field | none | yes | no |
| nested front matter `meta:\n  gm: true` | none | yes | no |
| quoted key `"gm only": true` | none | yes | no |
| `[gm:: ...]` bracketed field | none | no | yes |
| `` `50%%` `` inline code / `%%` inside a code fence | none | no | rest of note moved to private |
| unclosed `%%` | none | no | yes |
| `<!-- a <!-- b --> X -->` | none | X public (correct: HTML comments do not nest, so Obsidian shows X too) | n/a |
| `sec<!-- -->ret` | secret-line | no | yes |
| `Publish: "False"`, `GM Only: yes`, `privacy: GM`, `player_facing: no` | front-matter-private | no | yes |
| `> [!GM]- folded`, nested `> > [!gm]` | none | no | yes |

## Findings (ranked)

### 1. A comment that holds `secret` or `gm-private` no longer protects the text it marks. Fix now.
`apps/web/src/lib/import/vault-universe.ts:122-124` (`splitVaultNote` calls `extractComments` before `splitCleanNote`) and `:94-104`. `cutLine` (line 136) and `stripPrivateSections` (line 143) only ever see the text with comments removed. So:
- `%% SECRET: GM only below %%` or `<!-- secret -->` used as a divider: only the comment goes private. Every line under it stays public. Before the fix, `cutLine` matched that line and everything after it went private. **This is a regression.**
- A `gm-private` marker written as a comment on a heading, list item or paragraph (`## Mayor <!-- gm-private -->`) is removed. The section then goes to public canon. Before the fix, the marker was seen and the section was dropped. **Also a regression.**

Fix (fails closed, small): when a comment is removed, put a stub in its place instead of nothing. Write the literal word `secret` if `mentionsSecret` (or the same normalised test) matches the comment text, and `gm-private` if the comment holds that marker. Keep the comment's newlines (`'\n'.repeat(count)`) so the line structure and the cut position don't move. Another option is to run `cutLine` and the marker check on the original text and map the result. Add tests for these five cases: a `%%` secret divider, an HTML secret divider, and a `gm-private` comment on a heading, on a list item and on a paragraph.

### 2. Callout block ends at the first line without `>`; lazy continuation lines leak. Fix now (cheap) or owner-decision.
`vault-universe.ts:112-114`. In CommonMark, a line right after a blockquote paragraph that has no `>` still belongs to the quote ("lazy continuation"). Obsidian follows this as far as I know, but I could not check it here without opening a vault. The loop stops at the first line without `>`, so that line goes public. Failing closed costs little: keep moving lines until the next blank line.

### 3. Some conventions are still not caught. Owner decision (low).
These were outside the manager's list in the fix brief, so they are not defects against it:
- `[!private]` callouts (the first review recommended them; `GM_CALLOUT` at `:95` matches only `gm` and `secret`);
- `gm notes::` and `gm_notes::` inline fields (`:97` needs `gm` right before `::`);
- nested front matter keys (`meta:\n  gm: true`) and quoted keys (`"gm only": true`). The key regex at `:80` needs an unquoted key at column 0.

All are cheap to add. Ask the owner whether the HxH vault uses any of them.

### 4. `%%` inside inline code or a code fence moves the rest of the note to private. Owner decision (acceptable).
`COMMENT` (`:94`) does not know about code. This fails closed: nothing leaks, but public lore can disappear without notice. The dry run's public/private character counts will show it. I accept it as is. The owner should look for notes with surprisingly high private counts in the dry run.

### 5. `--include` that matches no default still does nothing without warning. Fix if convenient (carried over from review item 10).
`vault-universe.ts:255-256`. In the probe, `--include "05 Chapters/Story"` gave 7 excludes, so nothing changed. This was not in the fix brief.

## Answers to the brief's questions

1. **Are the 7 fixes real and complete?**
   - Comments: the stripping works for inline, multi-line, unclosed and adjacent comments, and the text goes to private. It is not complete, because of finding 1.
   - Keys: correct. `GM Only`, `gm_only`, `GM-Only`, `Publish`, `player_facing` and `player-facing` all normalise and are caught.
   - New conventions: correct for the listed set, including quoted `"False"`, folded `[!GM]-` callouts and nested `> > [!gm]` callouts. The callout boundary has the lazy continuation gap (finding 2).
   - Compression, errors, flag and tests: correct.
2. **Can GM text reach public canon, or note text reach output?**
   - Public canon: yes, through finding 1 (a regression) and finding 2, plus the uncovered conventions in finding 3.
   - Output: no.
     - The dry run prints paths and counts only.
     - Error messages print only for argument/locality errors and allowlisted classes. I checked each class's message: `UniverseNotFoundError` and `UniverseVersionNotFoundError` print ids only; `SpendCapExceededError` prints the cap amount; `ProviderRateLimitError` prints a fixed message, with the provider text kept in `cause`, which is not printed. "No public canon found" is our own message.
     - Everything else prints `failed`.
3. **Compression warning.**
   - `run-universe-from-vault.ts:33-37` prints `WARNING: Canon compression failed for: summary|rules` to stderr and sets `process.exitCode = 1`.
   - The "created" line still prints first. That line is true (the universe exists), and the exit code is non-zero, so the script never reports a clean success on a null summary or rules.
   - The null check is right: `compressCanonBible` always attempts both parts, whatever `canon_compression` is set to (`universes.ts:175-243`), so a null part is a real failure, not a policy skip.
4. **Is `--schema-from-universe` required on real runs only?** Yes (`vault-universe.ts:250-252`). The probe confirmed it: a real run without the flag throws, a dry run without it is accepted, and a non-UUID value is rejected.
5. **Is the comment-join side effect acceptable?** Yes. `sec<!-- -->ret` joining into "secret" and tripping the cut fails closed. The probe confirmed the line goes private. Finding 1 is the opposite case (a comment that hides a marker), and that one is not acceptable.

## Required before the real run

Fix finding 1, with tests. Finding 2 is recommended in the same pass. The owner answers 3 and 4. The earlier owner items from the first review (3, 4, 5, 8) still stand, apart from those the manager already decided.
