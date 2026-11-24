# Handoff: audience split, round 3 (finish finding A)

**From:** Manager  **To:** Builder (not Claude Opus, which reviewed this)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest (StoryForge)  **Task id:** `campaign-import-config` audience fixes 3

## Goal
The re-check `handoffs/2026-11-23-done-campaign-import-config-audience-fixes-2-review.md` returned REQUEST CHANGES on one item, finding 1. A private heading with a blank line under it leaks its first paragraph when that paragraph sits on top of `---` or `===`.

## Manager decision
Fail closed. Inside a private section, only an ATX heading at the same or a higher level, or the end of the file, ends the section. Remove the setext branch for private sections entirely.

Change the keep test at `campaign-audience.test.ts:173-178` to match. A setext heading directly after a private section now stays private. This trade is accepted: the binding rule is that ambiguous text goes private, and the real files contain no setext underlines.

## What to do
1. Make the change in `campaign-audience.ts` around lines 57-61.
2. Add tests, each of which must fail before the change. Every case below must come out private:
   - `#### GM-private\n\ncanary\n---`
   - the same with `===`
   - a second paragraph on top of the underline
   - a whitespace-only blank line
3. Update the keep test as described above, and record in the note that it changed and why.
4. Remove the unused `priv` at `campaign-audience.test.ts:52`.

## Scope
- **Do:** edit `campaign-audience.ts`, its test, and your done note.
- **Do not touch:**
  - the 4-star label and `GM-privates` (owner decision);
  - D, the 2-space footnote, the double BOM, the code-span heading and the escaped hyphen;
  - owner items 5, 7, 9, 10, 14, 15 and 16;
  - `entity-block-parser.ts`, or any other file;
  - `HunterXHunterLarp/` (read-only; never quote its GM-private text);
  - `package.json`, `.env*` (do not read these) and the vaults.
- No new dependency, no deletes, and no git commands that change anything.
- **Do not run** any database, model, network or build step, and never `supabase db reset`.

## Acceptance checks
- [ ] The new tests fail before the change and pass after it. Show both runs.
- [ ] The counts 25/1/3, 17/1/4 and 37/11/9 are unchanged, and the real-file interleave checks pass.
- [ ] From `apps/web`, run `npx vitest run src/lib/import` and `npm run typecheck`, and paste the output as it is.
- [ ] `grep -i -n "hunter\|naruto"` over both modules prints nothing.

## Return format
Write `handoffs/2026-11-23-done-campaign-import-config-audience-fixes-3.md` with:
- what was done;
- the files and lines changed;
- the real output of every check;
- anything that failed or was skipped.

## If blocked
Write what stopped you in the note.

## Gate
REVIEW GATE: a model other than you re-checks this.
