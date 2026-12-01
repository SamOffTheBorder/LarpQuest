---
tags:
  - home
  - update
date: 2026-11-21
---

# What has been set up

Written 2026-11-21. This is the full account of the work: what was studied, what was built, what was checked and what was deliberately left alone. Nothing here spoils the story.

## In short

- The transcripts of the two earlier stories (Naruto and Black Clover) were read in full to find what worked and what dragged.
- A revised set of GM rules was written from that evidence. It is **proposed**: the old rules are untouched and still in force until the owner says otherwise.
- A way to make chapter pictures with ChatGPT's image tool through the two Codex accounts was worked out and tested once on each account.
- A complete Hunter × Hunter campaign folder was built, with our characters, the era, the starting place and the opening left open.
- A different AI model (Codex B) reviewed it twice. The first pass found 17 problems. The second confirmed most of the fixes and found 11 more, most of them in the script that builds this vault. All but one are fixed; that one is a choice for the owner.
- This vault was built from the campaign folder so the players can browse it.

No chapter has been written. No chapter image has been made. No application code was changed. Nothing was committed to git.

## Update 2026-11-22: things worth remembering

A new rule for this world: some details our characters are told will be asked for again chapters later (a password, a name, a face, a number, a route, what an enemy's ability did). They are said once and never flagged. When they are asked, nobody reminds us, and a wrong answer closes that way in. There is always another way, and it costs more. The point is that what we hear matters and keeping notes pays.

| What changed | Where |
|---|---|
| New guide section with how it plays and where this world asks for it (exam, Greed Island, the underground, brokers, Nen fights, places) | [[Things worth remembering]], from `rules/universe.md` |
| New hard rule 11: what a character was told is the player's to remember | [[Hard rules of this world]] |
| The full procedure: planting, asking, answering, getting it wrong, and two changes to the general rules ("catch me up" leaves planted details out entirely, and a planted answer is written only in its chapter and the GM's table, never in summaries, the state page, the rulings log or image prompts) | [[House rules]], "Remembering what you were told" |
| A short section for players | [[How we play (short version)]], "Remembering" |
| A new table question: may we read old chapters back at that moment, or only our notes? Suggested default: notes and memory only | [[1 Table agreements]], question 10; [[Decisions we need to make]] |
| A new folder, **07 Notebooks**, with a notebook for each player | [[Notebooks - how they work]] |
| The GM's private file gained a "Planted information" table: the exact answer is written down when the detail is planted and never changed | `GM.md` (not in this vault) |

These rule changes were written by Claude and have not yet been read by another model. Like the rest of the house rules they are proposals until the table agrees in session zero.

## 1. What the earlier stories showed

The transcripts were read in full: Naruto chapters 1 to 46 and Black Clover chapters 1 to 80. Their GM notes and rules files were read in part, all 19 rendered images were viewed, and five of the ten images the players sent. The full write-up, with chapter and line references and a table of exactly what was and was not read, is [[Lessons from Naruto and Black Clover]].

**What worked**

- Scenes where all five characters act together, each doing something different. They were the best scenes and the rarest (Black Clover ch. 18, 27, 38, 76; Naruto ch. 12).
- A setup planted, tested and paid off later. David's water-only rule ran from Naruto ch. 4 to ch. 26, when he chose to lose rather than show his ice.
- Consequences traced to one specific choice (Naruto ch. 40 back to ch. 37).
- A refusal that comes with a reason and a way forward ("The answer is no. The answer is not never.").
- Honest losses, and side characters with their own voice.

**What held the stories back**

- The group was almost never together: four squads in one story, four towns in the other. Most chapters were solo sections side by side.
- Short inputs ("Continue") got generic paragraphs back, which gave those players even less to write about.
- Long quiet stretches with nothing pressing: ten training chapters in a row, a thousand-line time skip.
- Fights failed two opposite ways: too fast in Black Clover, chopped into setup-only chapters in Naruto. Players asked for weightier fights at least eight times.
- One player was refused the same thing about five times in each story.
- Results were announced before the players chose, and one arc was scripted twenty chapters ahead.
- Chapters rewritten in place made events happen twice.
- Bookkeeping grew to a third of late chapters and still drifted.
- Characters from the source took the deciding moments.
- Pictures were occasional, unlinked to chapters, and the same character looked different each time.

Not read: the 14 real-life photos of the players (left unopened on purpose), a few Naruto world files, and anything held only in the StoryForge database.

## 2. What other projects contributed

Every project folder on the Desktop was surveyed, read-only. Only the MTO game has a developed way of working with several AI agents. A few of its habits were adopted because the stories needed them:

- one short current-state page, with "the chapter wins over any summary";
- a log of rulings and corrections, each with its cause;
- pictures built from fixed text blocks, with the prompt saved beside each image;
- canon marked confident or unsure, with invention kept separate;
- review by a different model than the author.

Left out on purpose: job scheduling, claims tables, timers and autonomous mode. A story run for a handful of friends does not need them.

## 3. The revised GM rules (proposed)

The rules live in `LarpQuest/gm-rules/`. Copies are in this vault:

- [[How we play (short version)]]: one page for players
- [[GM rules v2 (full text)]]
- [[What changed from v1 and why]]: every change with the evidence for it
- [[Campaign folder guide (full text)]]: how a campaign's files are kept current

The main changes from the old rules:

| Before | Now |
|---|---|
| Consistency came first | The aim is that every player wants to write their next turn; consistency serves that |
| Nothing kept the group together | Characters are tied to each other before chapter 1; splits are short; the world brings them back |
| Every chapter had the same heavy template | No fixed template. Three things are required: every action honoured, an open ending, a short state note |
| A request for more power got a no | It gets a price or a route, and the same no is never given twice |
| Every fight in two halves | Three sizes of fight. Stops are for real decisions |
| Quiet chapters could be empty | The world moves every chapter |
| Old chapters were rewritten in place | A replacement chapter is added; the old one stays |
| Three to six picture prompts every chapter | At most one picture per player plus two, only where there is a strong moment |

> [!important] One change for the owner to look at
> The standing rule since Naruto chapter 9 is that **every** fight stops before the first blow and has at least two stops. The new rules keep that for fights that matter and let a minor skirmish finish in one pass. It is a one-line change either way. See [[Decisions we need to make]].

## 4. Chapter pictures

How it works, in short: [[Images - how it works]]. In full: [[Image workflow (full text)]].

- Both Codex accounts have the same built-in image tool. It needs no API key and is not billed per use.
- Each account made one test picture on 2026-11-21 from an unattended job, in about two to three minutes. Both are in the [[Gallery]]. They show an invented harbour, not our characters, and neither is approved as the campaign's look.
- For each chapter one account makes the pictures and the other checks them. They swap every chapter.
- The paid ways of making images (an API key, the app's own illustrator, Higgsfield) are off unless the owner approves that one use.

Not known yet: how many pictures a ChatGPT plan allows per day.

## 5. The Hunter × Hunter campaign

The campaign folder is `LarpQuest/HunterXHunterLarp/`. This vault shows the parts players may read.

| What | Size | In this vault |
|---|---|---|
| World guide: premise, tone, the Association, the map, daily life, dangers, mysteries, hard rules, the five dials | 269 lines | [[World guide]] |
| Eras: seven starting points in the timeline | 7 | [[Eras]] |
| Nen rules: principles, techniques, categories, bands, capacity, vows, pricing, the ability worksheet, limits | 436 lines, 18 topics | [[Nen]] |
| How characters grow, in Nen and outside it | 184 lines | [[Progression]] |
| Places | 25 (21 source, 4 original) | [[Places]] |
| Groups | 16 (11 source, 5 original) | [[Groups]] |
| People from the source, with limits on how each is used | 37 notes | [[People]] |
| House rules for this campaign | 1 page | [[House rules]] |
| Blank character sheet | 1 | [[Character sheet]] |
| Session zero: the decisions and the character questions | 21 character questions | [[Session zero]] |
| Continuity pages | 3 | [[Current state]], [[Rulings log]], [[Canon exceptions]] |
| Picture setup | style notes and 2 test images | [[Style bible]], [[Gallery]] |

**Also built, and kept out of this vault because reading it would spoil the story:** people invented for the campaign (17), situations the story can pick up (15), pressures that move on their own whether we act or not (10), and the GM's procedure notes. They are plans in the form "if this, then that". None of them fixes an outcome, and none decides anything about our characters.

**Left open on purpose:** our characters, the era, the starting place, the opening scene. No first chapter exists.

**Canon and invention are kept apart.** Every entry is tagged as canon we are confident of, canon as recalled, original, or fan inference. The canon was written from memory by AI writers and checked by another model, not against the manga page by page. See [[Canon and invention]].

## 6. This vault

Built by a script from the campaign folder: 136 generated notes, plus the notes in **00 Start Here** and the fill-in sheets in **02 Session Zero**. How it is kept up to date: [[How this vault works]].

The script was written by Claude, reviewed by Codex B, repaired by Codex A and then read by Claude again, so no part of it was checked only by whoever wrote it. It comes with its own tests (`tools/test_build_vault.py`).

## 7. Checks that were run

| Check | Result |
|---|---|
| Citations in the lessons write-up | 25 checked against the transcripts by line number. All matched |
| Image tool on Codex A | Worked. One test image, built-in tool, no paid path |
| Image tool on Codex B | Worked. One test image, built-in tool, no paid path |
| First review by a different model (Codex B) | 17 findings: 6 high, 10 medium, 1 low. 16 fixed, 1 left as an owner decision |
| Second review (Codex B): the fixes, the build script and this vault | 14 of the 16 fixes confirmed, 2 found only partly done, and 11 new findings: 2 high, 6 medium, 3 low. All since fixed |
| Build script repair (Codex A), then read by Claude | Done, in two passes: the repair, then four smaller points from Claude's read. The script's 14 tests pass. One line was added by Claude afterwards (keep the gallery pictures if the image library is missing) and has not been read by another model |
| Vault build | Runs clean. It removes text under the GM-private labels, checks every note in the vault for those labels and for a list of known secret names, and stops if it finds any. It cannot catch a secret that someone writes into a public section without a label |
| Links in the vault | Checked by a scan: none broken |
| Application tests | Not run, because no application code changed |
| The rules in actual play | Not tested. No chapter has been played under them |

**What the reviews caught, and what was done**

- Pages players read were carrying things that are the GM's (what each thread reveals next, how far each pressure has advanced, what each group is about to do). Fixed: those now live in the GM's private file, and this vault leaves them out.
- The "canon events" dial was described two different ways. Fixed: one meaning everywhere.
- Several canon facts were wrong or stated too confidently: which of Kurapika's chains carries the death vow, Knov's and Palm's Nen types, who Meleoron wants revenge on, and whether Nen can ever bring someone back. Corrected or marked as unsure.
- A rule would have let one player's character control another's for a moment without consent. Fixed: it always needs the other player's agreement.
- The picture limit was only counted in total. Fixed: it is now checked as one slot per player plus two extras.
- A few numbers disagreed between the Nen and progression rules. Fixed.
- Second review: the script's privacy filter missed some ordinary ways of writing a private note (a sub-heading inside a private section, a private bullet that runs over several lines, different capitalisation). Fixed, with tests.
- Second review: the script could have overwritten a hand-written note or picture in some name clashes, and left an old note readable after its source was made private. Fixed: it now keeps a list of what it owns, never touches anything else, and moves retired notes out of the vault without deleting them.
- Second review: two place hooks gave away their own answers. The answers were moved to the GM's side.
- Second review: the character question sheets invited "tell only the GM" answers in a vault everyone reads. They now say not to, and the table agreements ask how secrets reach the GM.
- Second review: this note overstated what had been read and fixed. Corrected.

After the second review there was no third: the rules allow two rounds. Of the fixes made after it, the script changes were written by Codex A and read by Claude. The document fixes were made by Claude and have not been read by another model.

## 8. What was not done, and why

- **No chapter 1.** We choose characters and the start together first.
- **No characters, era, start or opening chosen.**
- **No chapter pictures.** There is no chapter to illustrate.
- **No reference pictures of our characters.** They do not exist yet.
- **No change to the StoryForge app.** Its tests require existing stories' prompts to stay exactly as they are, so adding the new guidance is a designed change, not a text edit. Two changes are worth proposing later: an opt-in setting for the new guidance, and a character-sheet importer that is not shaped around Naruto sheets.
- **The old rules, the Naruto story and the Black Clover story were not touched.**
- **Nothing was committed to git.**

## 9. Where the files are

```
LarpQuest/
  UNIVERSAL_STORY_GM_PROMPT.md      the old rules, untouched, still in force
  gm-rules/                         the proposed rules, lessons, image workflow, templates
  HunterXHunterLarp/                the campaign
    README.md  session-zero.md  STATE.md  rulings-log.md  canon-exceptions.md
    OGFile.md                       the story transcript (empty until chapter 1)
    rules/                          world guide, Nen, progression, house rules
    entities/                       places, groups, people, character sheets
    threads/  GM.md                 GM-private
    visuals/                        style bible, manifest, images
    tools/build-vault.py            rebuilds this vault
    obsidian/Hunter x Hunter larp/  this vault
  handoffs/                         the briefs and reports for the Codex jobs
```
