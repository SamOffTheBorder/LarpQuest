# Hunter × Hunter LARP

A campaign folder for a group story in the world of Hunter × Hunter. Prepared 2026-11-21.

## Where things stand

**Ready:** the world, the Nen rules, places, groups, people, story threads, the character sheet, continuity files and the image setup.

**Decided 2026-11-23:** four players and their characters (Vanitas, Noah, Zyaire, Yuma), the era (E0, October 1998), and the table agreements; all in `rulings-log.md`, R-001 to R-012. **Chapter 1 is written.** Current position: `STATE.md`.

## Start here

| If you are | Read |
|---|---|
| A player | `session-zero.md`, then `rules/universe.md` and `rules/nen.md` |
| The GM | `GM.md`, then everything |
| Browsing in Obsidian | open the vault at `obsidian/Hunter x Hunter larp/` and start at **Home** |

## What is in the folder

| File | What it is | Players may read |
|---|---|---|
| `session-zero.md` | The decisions to make together and the character questions | yes |
| `rules/universe.md` | World guide: tone, the Hunter Association, the map, the eras, dangers, mysteries, hard rules, dials | yes |
| `rules/nen.md` | How Nen works at this table, including how to build an ability and how power is priced | yes, except the last section |
| `rules/progression.md` | How characters grow | yes, except the last section |
| `rules/house-rules.md` | What this campaign changes from the general GM rules | yes |
| `entities/characters/_TEMPLATE.md` | Blank character sheet | yes |
| `entities/locations.md` | 25 places: 21 from the source, 4 original | yes, except "GM-private" lines |
| `entities/factions.md` | Groups and what they want | yes, except "GM-private" and "Next, if nobody interferes" lines |
| `entities/npcs/canon.md` | Characters from the source, and the limits on using them | yes, except "GM-private" parts |
| `entities/npcs/original.md` | People invented for this campaign | **no** |
| `threads/story-threads.md` | Situations the story can pick up | **no** |
| `threads/clocks.md` | Pressures that move on their own | **no** |
| `GM.md` | How the campaign is run; private notes | **no** |
| `STATE.md` | The one current-state page | yes |
| `rulings-log.md` | Rulings, corrections and table agreements, with reasons | yes |
| `canon-exceptions.md` | Where we depart from the source, and what we added | yes |
| `OGFile.md` | The transcript. Empty until chapter 1 | yes |
| `chapters/index.md` | One line per chapter | yes |
| `visuals/` | Style bible, image manifest, reference sheets, chapter images | yes |
| `research/canon-research.md` | First-pass canon notes and their limits | yes |
| `obsidian/Hunter x Hunter larp/` | The players' Obsidian vault: the same world as linked notes, with everything GM-private left out | yes, all of it |
| `tools/build-vault.py` | Rebuilds the vault from the files above. Run it after every chapter or change to the world files. Tests: `tools/test_build_vault.py` | n/a |
| `obsidian/_retired/` | Where the build moves vault notes whose source has gone or been made private. Created when first needed. Nothing is deleted | GM only |

## Canon and invention

Entries in the world files carry tags:

`[C]` canon, confident · `[C?]` canon as recalled, detail unverified · `[O]` original to this campaign · `[F]` fan inference

Under a canon heading, the scenery, hooks and advice written for this campaign are ours, even where a line has no tag of its own.

**How reliable the canon is.** The research could not open the main fan wiki, and nobody re-read the manga for this. The files were written from memory of the series by several AI writers and then read by a different model. Treat `[C]` as "we are confident", not "verified against the page". The weakest areas are listed in the "Confidence report" at the end of `rules/universe.md` and in `research/canon-research.md`. The manga is also unfinished: nothing about how the Dark Continent voyage ends is canon.

If anyone at the table knows the series better than a file does, the file gets corrected.

## Original names

Invented for this campaign, so nobody goes looking for them in the manga:

- **Region and places:** the Verrow Reach; Port Verrow (Navigator's Row, the Saltlick, the Harbour Council); Karsa Deep (the Pumphouse, the Waterline Gate); the Ashfall Line (Cinder Halt, the brakemen); Tolme Monastery; the Glasshouse.
- **Groups:** the Quiet Ledger; Greywater Salvage Company; the Lantern Wardens; the Collectors' Table; the Null Choir; the Ashfall Line Company; the Mortar Set.
- **People:** everyone in `entities/npcs/original.md` (17 entries and a list of walk-on names), plus a few named only in `threads/`.
- **Ideas and things:** the Open Hymn and "The Open Door" pamphlet; Tolme's "breathing discipline"; ash-salamanders; and a few more whose names would be spoilers, kept in the GM-private files.
- **House rules, not canon:** aura bands, capacity units, the pricing procedure, the Hatsu worksheet, mastery tiers and breakthrough conditions in `rules/nen.md` and `rules/progression.md`.

Canon places described with invented detail (marked `[O]` inside their entries): Jappon, Swaldani City, the Kakin capital, Lake Mobius's shore, the World Tree's surroundings, and all of Glam Gas Land beyond its name.

## Rules this campaign runs on

`gm-rules/UNIVERSAL_GM_RULES_v2.md` (proposed), with the changes in `rules/house-rules.md`. Images follow `gm-rules/image-workflow.md`.

## Importing into StoryForge

The folder follows the layout the campaign importer reads. One caveat: the importer's character-sheet parser currently expects Naruto-shaped sheets, so these sheets will come in as documents without their fields until that parser is generalised.
