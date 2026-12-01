---
generated: true
source: "../gm-rules/campaign-folder.md"
tags:
  - "rules"
---

Written 2026-11-21. How a campaign folder is laid out and kept up, for any world. `NarutoLarp/` and `BlackCloverLarp/` keep their existing layout and are not changed by this guide.

## Why this differs from the older folders

The older folders had more tracking files than anyone could keep current. In NarutoLarp the per-chapter state files and the chapter index stop at chapter 7 of 46, and the note that says "nothing here is canon yet" was still there at chapter 46. In BlackCloverLarp, structured tracking only began with an audit after chapter 62, which then found 29 inconsistencies. The same ruling was copied into five files and drifted.

So this layout has fewer files, one home for each fact, and one page that is always current.

## Layout

```
<Campaign>/
  README.md               what is here, what is decided, how to start
  GM.md                   GM-private: how this campaign is run, in under two pages
  OGFile.md               the transcript. Append-only. The source of truth
  STATE.md                the one current-state page. Replaced every chapter
  rulings-log.md          append-only: rulings, corrections, overrides, table agreements
  canon-exceptions.md     where this story deliberately departs from the source
  rules/
    universe.md           the world guide
    <power system>.md     how the world's abilities work at this table
    progression.md        how characters grow
    house-rules.md        this campaign's changes to the universal rules
  entities/
    characters/_TEMPLATE.md, <name>.md     player character sheets
    npcs/*.md             people, each with want / plan / next move
    factions.md
    locations.md
  threads/                GM-private
    story-threads.md      situations the story can pick up
    clocks.md             pressures that advance on their own
  chapters/
    index.md              one line per chapter: number, title, date played, who was in it
  visuals/                see gm-rules/image-workflow.md
  research/               source notes, with what is verified and what is not
```

The StoryForge importer (`apps/web/src/lib/import/`) needs `OGFile.md` at the root, chapter headings written `# Chapter N — Title` with an em dash, and reads `entities/characters/*.md`, `entities/npcs/*.md`, [[Groups]], [[Places]], [[Canon exceptions]] and `rules/**/*.md`. This layout keeps all of those. One caveat: the importer's character-sheet and status parsers currently look for Naruto section names and a chakra pool, so sheets from another world import as documents but their fields are not picked up until the parser is generalised. That is an application change for a separate, reviewed proposal.

## One home for each fact

| Fact | Lives in | Never copied to |
|---|---|---|
| What happened | `OGFile.md` | anywhere as the authority |
| Where everyone is and what shape they are in, right now | [[Current state]] | sheets, GM.md |
| What a character can do, and their limits | their sheet | STATE, GM.md, rulings log |
| Why a ruling was made, and corrections | [[Rulings log]] | sheets (the sheet shows the result only) |
| What a person or group wants and plans | their entity entry | GM.md |
| What is coming | `threads/clocks.md` | GM.md, chapters |

If two files disagree, the chapter wins, then the sheet, then STATE.

## STATE.md

One page, replaced after every chapter, and safe for players to read. It holds: the date in the story; one line per player character (where, condition, reserves as a band); who is with whom; the open threads as the players know them (capped at about twelve); what changed last chapter; and what is owed. Template: `templates/STATE.md`.

The clocks and their current steps, the next reveal on each thread, and the spotlight tally are private. They live in the "Private tracking" section of `GM.md` and are updated at the same time.

Do not keep a state file per chapter. If an old state is needed, the transcript has it.

## rulings-log.md

Append-only, newest at the bottom, one entry per ruling:

```
## R-014, chapter 9, 2026-12-02
**Ruling:** <what was decided>
**Why:** <the reason from the world or the table>
**Applies to:** <who or what>
**Replaces:** <R-number, or "nothing">
```

A correction is a ruling too, with a **Root cause** line: what was wrong, how it happened, what is true now. Table agreements from before chapter 1 are the first entries.

## Corrections without rewriting

- Never edit an old chapter in `OGFile.md`.
- A replacement is appended at the end with the next chapter number: `# Chapter 15 — Title (replaces Chapter 14)`. Whole numbers only, because the importer reads `# Chapter <number> — <title>` and the older campaigns' "5 Final", "49 (Revised)" and "60.5" headings do not fit it. Add a single line under the old heading: `> Replaced by Chapter 15. See R-0xx.` That one line is the only edit ever made to old text.
- Then read forward from the old chapter for anything that depended on it, and list what you found in the ruling.

## Files players do not read

`GM.md`, everything under `threads/`, and any section headed "GM-private" are not for players. Each starts with a banner saying so. Nothing from them is ever pasted into a chapter.

`GM.md` holds procedure only, in under two pages: which files to read before writing, this campaign's table agreements, each character's private breakthrough conditions, and the current plan in the form of conditions ("if they go north, the Wardens ask for help"). It does not hold a script. When the plan changes, edit it and add a dated line to a short change list at the bottom. Do not stack "this section overrides the one above" headers.

## After every chapter (about five minutes)

1. Append the chapter to `OGFile.md` and one line to `chapters/index.md`.
2. Replace [[Current state]].
3. Add any rulings to [[Rulings log]].
4. Update a sheet only if something on it changed.
5. Advance the clocks whose triggers happened, and update the private tracking section of `GM.md`.
6. Write the image plan, if the chapter earned images.

## Every ten chapters: consolidation

1. Bring every sheet up to date against the last ten chapters.
2. Trim the thread ledger: resolve, pay off, or close anything stale.
3. Write a half-page arc summary into `chapters/index.md`.
4. Hand the result to a **different model** to check against the chapters (`templates/handoff-consolidation-review.md`). Findings come back marked fix-now or owner-decision. Two rounds at most.
5. Record "consolidated through chapter N" at the top of [[Current state]], so the next pass knows where to start.

This is the only recurring continuity review. (Chapter images have their own check each time.) It exists because every continuity problem in the two earlier campaigns was found long after it happened.

---
*Built from `../gm-rules/campaign-folder.md`. Change that file and rebuild; edits made here are overwritten. Tags such as [C] and [O] are explained in [[Canon and invention]].*
