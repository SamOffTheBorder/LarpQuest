---
tags:
  - home
---

# How this vault works

## Two kinds of note

**Generated notes.** Most of the vault is built by a script from the campaign folder. A generated note has `generated: true` in its properties and a line at the bottom naming the file it came from. Do not edit these here: the next rebuild overwrites them. Change the source file and rebuild. The script keeps a list of the notes it owns in a hidden file, `.build-manifest.json`.

**Our notes.** Everything in **00 Start Here** and **07 Notebooks**, the fill-in sheets in **02 Session Zero** (the numbered ones), and any note you create yourself. The script never writes to a note that is not on its list, and it never deletes anything.

| Folder | Generated or ours |
|---|---|
| 00 Start Here | ours |
| 01 How We Play | generated, except [[How we play (short version)]] |
| 02 Session Zero | [[Session zero]] is generated; the numbered sheets are ours to type in |
| 03 World | generated, except [[Canon and invention]] |
| 04 Characters | generated from the character sheets |
| 05 Chapters | generated from the transcript, the state page and the rulings log |
| 06 Images | generated, except [[Images - how it works]] |
| 07 Notebooks | ours: one notebook per player, see [[Notebooks - how they work]] |
| Templates | generated |

## The campaign folder is the source

The vault sits inside the campaign folder, `LarpQuest/HunterXHunterLarp/`. The files there are the real ones. If the vault and a campaign file disagree, the campaign file is right; if a summary and a chapter disagree, the chapter is right.

| In the vault | Comes from |
|---|---|
| [[World guide]], the Guide notes, [[Eras]] | `rules/universe.md` |
| [[Nen]] and its 18 topics | `rules/nen.md` |
| [[Progression]] | `rules/progression.md` |
| [[House rules]] | `rules/house-rules.md` |
| [[Places]] | `entities/locations.md` |
| [[Groups]] | `entities/factions.md` |
| [[People]] | `entities/npcs/canon.md` |
| [[Characters]] | `entities/characters/` |
| [[Chapters]] | `OGFile.md` |
| [[Current state]], [[Rulings log]], [[Canon exceptions]] | the files of the same name |
| [[Gallery]], [[Style bible]] | `visuals/` |
| The GM rules, lessons and image workflow | `LarpQuest/gm-rules/` |

## Rebuilding

After a chapter, a new character sheet or any change to the world files, from the campaign folder:

```
python tools/build-vault.py
```

It rewrites the generated notes that changed and adds new ones (a note per chapter, a sheet per character, accepted chapter pictures in the gallery). A generated note whose source has gone, or has been made private, is moved out of the vault to `obsidian/_retired/` in the campaign folder and reported. Nothing is deleted.

The script's tests: `python -m unittest tools/test_build_vault.py`.

## What is not here

The GM's private files are never read into the vault:

- `GM.md`: how the campaign is run, and the GM's private tracking
- `threads/`: situations the story can pick up, and pressures that move on their own
- `entities/npcs/original.md`: people invented for this campaign

Anything marked GM-private inside the other files is removed on the way in, and so is each group's "what they do next" line. After building, the script checks every note in the vault, ours included, for the private labels and for a list of known secret names, and stops with an error if it finds one.

Two limits. The check works on labels and known names: a secret written into a public section without a label is not caught, so the GM labels as they write. And the private files are in the campaign folder beside this vault, so the honour system applies: reading them spoils the story for you.

**Do not type secrets here.** Everyone at the table can read this vault. Something meant only for the GM goes by the private route agreed in [[1 Table agreements]].

## Finding things

- **Links.** Names of places, groups and people are linked the first time they appear in a note. Hover to preview.
- **Graph view.** Notes are coloured by kind: places, groups, people, Nen, eras, chapters.
- **Tags.** `#canon/source`, `#canon/unsure` and `#canon/original` say where an entry comes from. `#to-answer` marks the notes waiting for us. `#world/place`, `#world/group`, `#world/person`, `#world/nen`, `#world/era` and `#chapter` sort the rest.
- **Attachments.** Pictures you paste into a note are saved in the Attachments folder, away from the pictures the script manages in 06 Images.
- **Templates.** The Templates folder is set as the vault's template folder. "Insert template" offers the blank [[Character sheet]] and the [[Character questions]].

## Adding a player

Make a new note in **02 Session Zero** called "4 Character questions - Name" and insert the [[Character questions]] template.
