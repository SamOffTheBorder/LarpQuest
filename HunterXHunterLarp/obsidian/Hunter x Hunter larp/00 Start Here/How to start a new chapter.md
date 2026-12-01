---
tags:
  - guide
aliases:
  - Starting a chapter
  - How chapters work
---

# How to start a new chapter

Every chapter goes the same way: **read the last chapter, write your turn, Sammy sends all four turns, the GM writes the next chapter.**

## 1. Everyone: read where we are

- Open [[Chapters]] and click **Latest**.
- Scroll to the bottom. The **Your turn** section has a question for each character.
- If you've lost track of anything, [[Current state]] has where everyone is and what we know.

## 2. Everyone: write your turn

Answer the question for your character in a few lines. Things that help:

- **What you do** and **what you say**, in your character's words.
- **What you're aiming for**: "I want to get the van open before the man reaches the door."
- **Anything you notice or ask about**: "Does Yuma recognise the smell?"

You don't need to be fancy, and short turns are fine. You're saying what your character *tries*; the chapter says what happens.

**Don't decide for someone else's character.** "I grab Noah and we run" is fine to ask, but Noah's player says whether Noah goes along with it.

Anything that's a secret from the other players does **not** go in this vault or in the group chat. The private route doesn't exist yet ([[Decisions we need to make]]).

## 3. Sammy: send the turns to the GM

When all four turns are in, or someone says "go without me", paste them in one message like this:

```text
Chapter 2 turns:

Vanitas (Sammy): ...
Noah (Noah): ...
Zyaire (Tamarii): ...
Yuma (David): ...
```

If someone is skipping this round, write "Yuma: skip, keep him with the group" (or wherever they should be).

## 4. The GM chat writes the chapter

The chapter appears in [[Chapters]] after the vault is rebuilt. Each chapter note has **← previous** and **next →** links at the top and bottom, and ends with a new **Your turn**. Then it's back to step 1.

### Starting a fresh GM chat

If the old chat is gone or full, open a new Claude chat in the LarpQuest project folder and paste this first, before sending the turns:

```text
You are the GM for the Hunter × Hunter LARP in HunterXHunterLarp/. Continue the story one chapter at a time.

Read first, in order: HunterXHunterLarp/GM.md, STATE.md, rulings-log.md (R-001 onward are the table agreements), rules/house-rules.md, rules/nen.md, rules/progression.md, the four sheets in entities/characters/, the last chapter in OGFile.md, then gm-rules/UNIVERSAL_GM_RULES_v2.md and gm-rules/campaign-folder.md.

Turns come from Sammy, one message holding all four players' turns. Don't change a character without their player's yes. Fights: build up, stop before the first blow, then one exchange at a time with at least two stops. Lethal danger only after a clear out-of-character warning. End every chapter with one direct question per player.

After each chapter: append it to OGFile.md as "# Chapter N — Title" (em dash), replace STATE.md, add a row to chapters/index.md, update GM.md and rulings-log.md, then rebuild the players' vault with "python tools/build-vault.py" from HunterXHunterLarp/ and check that nothing private got in. Save long text with the Write tool. Don't commit unless asked.

Read the files, tell me in two or three lines where the story stands, then wait for the turns.
```

Then paste the turns from step 3.

## Where things are

| You want | Go to |
|---|---|
| The latest chapter and the list of all of them | [[Chapters]] |
| Where everyone is right now | [[Current state]] |
| Rulings and table agreements | [[Rulings log]] |
| Your character | [[Characters]] |
| Your own notes (nobody reminds you later) | **07 Notebooks** |
| The chapter pictures | [[Gallery]] |

## Good to know

- Chapter notes are made from the transcript every time the vault is rebuilt. **Notes you type into the Chapters folder get overwritten**, so keep your thoughts in your notebook.
- Some details are said only once and asked for later ([[Things worth remembering]]). When that happens you may use your notes and the chapters, so jot down names, directions and anything that sounds like instructions.
- If something in a chapter contradicts the [[Current state]] page, the chapter is right.
