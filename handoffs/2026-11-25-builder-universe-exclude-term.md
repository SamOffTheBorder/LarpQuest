# Handoff: universe importer `--exclude-term` option

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards.
Date: 2026-11-25. Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Why

The owner wants the Hunter x Hunter universe to hold only the base world as it stood before chapter 1. Invented places and groups must not appear in it. Whole notes can already be left out with `--exclude <path>`. But invented names also turn up as stray lines inside notes that are otherwise kept, such as era notes and Nen house rules. This job adds a generic option that drops those lines.

The option must stay generic: no universe names or genre logic in the code (project rule 1). The terms are supplied only on the command line.

## Read

- `apps/web/src/lib/import/vault-universe.ts`: `parseVaultUniverseArgs`, `scanVault`, `splitVaultNote`, `formatVaultDryRun`, `isExcludedFolder`.
- `apps/web/scripts/run-universe-from-vault.ts`
- `apps/web/src/lib/import/vault-universe.test.ts`
- For background on the privacy rules the scan already enforces, read `handoffs/2026-11-25-done-universe-from-vault-fixes-2-review.md`. Do not weaken any of them.

## In scope

1. **The option:** `--exclude-term <text>`, repeatable, parsed in `parseVaultUniverseArgs`. Reject an empty term or one shorter than 3 characters with a usage error. Add it to the usage line in the runner and in the parser's error text.
2. **Matching:** case-insensitive, at word boundaries on both ends of the term. Treat the term as literal text, never as a regex; escape it. Letters, digits, apostrophes and hyphens inside the term are literal. Example: `Collectors' Table` matches `the collectors' table` and `[[03 World/Groups/Collectors' Table|Collectors' Table]]`. `Tolme` must not match `Tolmen`.
3. **What gets dropped** when a block mentions any term:
   - A heading line: the heading and its whole section, up to the next heading of the same or higher level.
   - A list item: the item plus its more-deeply-indented continuation lines and sub-items.
   - A table row: that row only.
   - Any other prose: the paragraph, meaning the run of non-blank lines it belongs to.
   - Front matter: drop the matching key's line. If that empties the front matter, drop the block.

   Apply this to the text that goes to public canon and to the text that goes to private canon, both. The term filter runs in addition to every existing privacy step. It must never let back in text that the secret split, GM front matter or the `gm-private` marker removed. Choose the order so that holds, and say in the done note which order you chose and why.
4. **Dry run:** after the existing output, print a per-term count of dropped blocks, and the relative paths of notes that lost at least one block, with a count per path. Never print note text or the dropped lines. With no terms given, print nothing extra.
5. **Tests** with synthetic fixtures under the OS temp directory only:
   - each block type above;
   - case-insensitivity and word boundaries, including `Tolme` vs `Tolmen`;
   - a term inside a wikilink;
   - an apostrophe term;
   - a regex metacharacter in a term, for example `a.b` must not match `axb`;
   - a section drop that stops at the right heading;
   - a front matter key;
   - an interaction test showing the filter cannot resurrect secret or GM-private text;
   - dry-run output that contains counts and paths but no fixture text (assert a sentinel string never appears);
   - parser errors for empty and short terms.

## Out of scope

- Never open `HunterXHunterLarp/` or any vault folder. Use synthetic fixtures only.
- Do not change the default excludes, the secret handling or the `--schema-from-universe` behaviour; a separate change handles the schema.
- No build, database, git (including stash), network or real model calls. Do not restart any process.

## Acceptance checks

From `apps/web`, in PowerShell, run these and paste the real output:
- `npx vitest run src/lib/import/vault-universe.test.ts`
- `npm run typecheck`

## Return

Write the done note at `handoffs/2026-11-25-done-universe-exclude-term.md`. It covers:
- what changed, with files;
- the filter order you chose and why;
- the check output;
- anything skipped.

If blocked, write the blocker there and stop.
