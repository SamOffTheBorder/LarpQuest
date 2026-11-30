# Review: universe-from-vault fixes, round 2 (2026-11-25)

Reviewer: Claude Opus subagent. I am not the author; the builder was a Claude Sonnet subagent.
What I reviewed: the round-2 changes to `apps/web/src/lib/import/vault-universe.ts`, `apps/web/scripts/run-universe-from-vault.ts` and `apps/web/src/lib/import/vault-universe.test.ts`, checked against round-1 findings 1-5 (`handoffs/2026-11-25-done-universe-from-vault-fixes-review.md`).

**Verdict: REQUEST CHANGES.** One small fix is needed (finding 1). Everything else is either fixed or an owner decision.

## Checks run

- PowerShell, from `apps/web`: `npx vitest run src/lib/import/vault-universe.test.ts` gave `Test Files 1 passed (1)`, `Tests 29 passed (29)`.
- Adversarial probes. The fixtures were synthetic and lived only in the scratchpad (`...\scratchpad\probe2\probe3.ts`, `p4.ts`). I ran them with `npx tsx` from `apps/web`. Nothing was written into the repo.
- Not run: build, typecheck, database, git, network or model calls. I did not open `HunterXHunterLarp/`.

## Probe results

| Case | Result |
|---|---|
| Round-1 cases 1-5 (`%%` secret divider, HTML secret divider, heading with HTML marker, heading with `%%` marker, list item) | Fixed, no leak |
| `gm-private` marker inside a paragraph | Fixed |
| Multi-line `%%` and HTML comments containing a secret word or the marker | Fixed |
| Secret word split across lines inside a comment (`Se` / `cret`) | Fixed: the joined text is checked |
| Nested HTML comments (`<!-- a <!-- secret --> b -->`) | No leak. HTML closes at the first `-->`, so the stub covers it; the trailing ` b -->` stays in the public text |
| Secret comment inside a code fence | Fails closed: the cut fires |
| `gm-private` comment inside a code fence | Only the code block is dropped. This is correct, because Obsidian renders it literally |
| CRLF line endings, all variants | Fixed |
| Comment touching a callout (before the `>`, inside the `[!gm]` header, after it; marker comment inside a `[!note]`; secret comment inside a callout) | No leak |
| Front matter: comment containing a secret word; comment spanning the closing `---` | Private. The spanning case makes the whole note private, treated as unclosed front matter |
| `- gm: true` (list of maps), quoted `'GM Only': yes`, `GM Note::`, `[!Private]` | Private |
| `--include "05 Chapters/Story"` (matches nothing) | Gives `unmatchedIncludes=["05 Chapters/Story"]`, and the warning prints only the value |
| `<!-- S e c r e t -->` used as a divider | **Leaks.** See finding 1 |

## Findings (ranked)

1. **Fix-now (small).** A letter-spaced secret word in a comment does not leave a stub. The text after it goes public.
   - Where: `apps/web/src/lib/import/vault-universe.ts:106`. The stub decision calls only `mentionsSecret`.
   - Why it misses: `mentionsSecret` does not catch letter-spaced spellings. Probe output: `mentionsSecret('S e c r e t')` is `true`, but `mentionsSecret('<!-- S e c r e t -->')` and `mentionsSecret('%% S e c r e t %%')` are both `false`.
   - Why this is a regression: before round 1, `bodyMentionsSecret` ran on the raw body, saw the comment, and made the whole body private. Now the comment is removed before that check runs.
   - Fix:
     - Strip the comment delimiters before testing: `const inner = match.replace(/^(%%|<!--)|(%%|-->)$/gu, '')`.
     - Then test `mentionsSecret(inner)`, each line of `inner`, and a skeleton check equivalent to `bodyMentionsSecret([inner])`.
     - Do not pass a raw line starting with `---`, because `bodyMentionsSecret` slices off front matter first.
   - Add a test for the `<!-- S e c r e t -->` divider case.
2. **Owner-decision (low).** `<!-- gm-private -->` alone on the line above `## Heading` hides only its own paragraph, not the section below it.
   - This matches the pre-change baseline and the `stripPrivateSections` convention: to hide a section, the marker goes on the heading line.
   - Leave as is unless the owner expects the marker to apply to the section that follows.
3. **Owner-decision (low): over-hide.** My judgment is that this is acceptable fail-closed behaviour, not over-skipping worth fixing.
   - A comment such as `%% is this a secret door? %%` cuts the rest of the note to private. Before round 1 the same note's whole body went private, so nothing is lost compared with that.
   - A nested `type: secret` was already private before round 2, through `cutLine` on the front matter.
   - New in round 2: a nested `hidden: true` now makes the note private, while a nested `gm: false` stays public.
   - The dry run shows 0 public characters for affected notes, so the owner can spot and fix them.
   - Leaking is the expensive failure here, so I would not loosen these.
4. **Owner-decision (unchanged from round 1, finding 4).** A `%%` inside inline code or a fence still sends the rest of the note to private. This fails closed.
5. **Optional (cosmetic).** Removing a paragraph marker leaves runs of blank lines (`"Public para.\n\n\n\nAfter."`). Collapsing three or more newlines in the public output would tidy it. This does not affect correctness.

## What I am not flagging

- Finding 2 (the callout runs until a blank line), finding 3 (`[!private]`, `gm notes::` variants, quoted and nested keys) and finding 5 (the `--include` warning) all behave as the brief asks.
- The warning prints only the value, with no path.

## Follow-up: round 3

Reviewed: `commentInnerMentionsSecret` in `apps/web/src/lib/import/vault-universe.ts:100-105`, its call at line 116, and the new test. The builder's done note is `handoffs/2026-11-25-done-universe-from-vault-fixes-3.md`.

**Verdict: APPROVE.**

### Checks

- PowerShell, from `apps/web`: `npx vitest run src/lib/import/vault-universe.test.ts`. The builder reported `Tests 30 passed (30)`. My round-2 run gave 29 of 29, and the only change since then is the one new test.
- I re-ran all the round-2 probes (`probe3.ts`) plus new round-3 probes (`p5.ts`). Both use synthetic scratchpad fixtures only.
- Not run: build, typecheck, database, git, network or model calls. I did not open `HunterXHunterLarp/`.

### Results

- **Spaced comment, fixed:**
  - `span_letterSpaced` now hits the secret cut, and only `Public.` stays public.
  - The same holds for `%% S e c r e t %%`, CRLF line endings, an unclosed `<!-- S e c r e t`, and a spaced comment inside a `[!note]` callout. That last case leaves no public text.
- **Guard line `'x'`:**
  - It only feeds the yes/no secret check, and it is never written into the output. No probe showed an `x` in the public text.
  - A comment whose inner text starts with `---` and then spells the word with spaces is still caught (`dashLead`).
  - A comment holding only `---` stays public, with no false cut.
- **False positives:** none seen.
  - A harmless comment (`todo: fix map`) leaves the text after it public.
  - So does `%% ecret %%`, where the guard letter `x` joined onto the comment text does not form a secret word.
- **Rest of the earlier probe set:** same results as round 2.
  - `fence_markerComment` is the case my probe script marks as a leak, and it is still accepted: `<!-- gm-private -->` inside a code fence. Obsidian shows that text literally, and the result matches the old behaviour.

### Findings

- None fix-now.
- Earlier owner-decision items 2-4 stand unchanged: a marker above a heading hides only itself, over-hiding is accepted as fail-closed, and `%%` inside code sends the rest of the note to private.
- Item 5, collapsing extra blank lines, was skipped by the builder. It remains optional and cosmetic.
