---
generated: true
source: "../gm-rules/image-workflow.md"
tags:
  - "rules"
  - "images"
---

Written 2026-11-21. Applies to any campaign folder. The Hunter × Hunter folder is the first to use it.

## The rule in one paragraph

After a chapter is complete, it may get **up to one image per player** (their character, or a moment that mattered to them) and **up to two more** (a place, another character, an event). With five players that is seven at most. It is a ceiling: skip any slot that has no strong moment. One Codex account generates the images with ChatGPT's built-in image tool, the other account checks them against the reference sheets, and the owner has the last look. No image is made before its chapter exists.

## How the tools actually work

Checked on this PC on 2026-11-21, read-only.

| Fact | Evidence |
|---|---|
| Both Codex accounts have the same `imagegen` skill | `~/.codex/skills/.system/imagegen/SKILL.md` and the `~/.codex-b` copy are identical |
| Its default path is the built-in `image_gen` tool, which needs no API key and makes no API call billed per use | The skill text: "Does not require `OPENAI_API_KEY`" |
| Its fallback is a command-line script that needs `OPENAI_API_KEY`. **That path is a paid API call** | Same skill text. Covered by hard rule 3: never without the owner's approval for that use |
| Dispatched (unattended) Codex jobs on both accounts have generated images this way | Codex A: done note of 2026-11-10 in MTO-MMORPG, "Built-in generation only; no CLI/API fallback or paid tools used". Codex B: done note of 2026-11-21, "built-in `image_gen` only: four original generations plus four targeted edits" |
| Files land in `<codex home>/generated_images/<session>/exec-<id>.png` and must be copied into the project | The skill's save-path policy, and the folders themselves: 39 sessions under `~/.codex`, 16 under `~/.codex-b` |
| A reference image has to be opened with `view_image` before the tool can use it | The skill: built-in edits work on images "visible in the conversation context" |
| A live end-to-end test in this project | See "Smoke test" at the end of this file |

Not known: whether built-in generation counts against each ChatGPT plan's usage allowance, and how many images a plan allows per day. Past done notes show eight images in one job without a refusal. If a job is refused for usage, it stops and reports; nobody switches to a paid path.

**Paths that cost money and are therefore off unless the owner approves that specific use:** the `image_gen.py` command-line fallback (OpenAI API), StoryForge's own chapter illustration (`turn_config.media.illustration`, which calls OpenRouter), and the Higgsfield connector (credits).

**Known limits of the built-in tool**, from earlier jobs: it cannot hold exact proportions or true flat views, a second view of the same subject drifts from the first, it adds things nobody asked for, and it sometimes returns a different size than requested. Plan for one corrective edit per image and accept "close and recognisable", not "identical".

## Who does what

| Step | Who | Why |
|---|---|---|
| Choose the moments, write the plan and the handoff | Manager (Claude) | Knows the chapter and the cap |
| Generate | One Codex account | Has the image tool |
| Check against references | The **other** Codex account | A different author than the generator, as the shared rules require |
| Accept | Owner | Taste, and whether a likeness is right |

**Which account generates.** Odd-numbered chapters: Codex A generates and Codex B checks. Even-numbered chapters: the reverse. This spreads usage over both plans. If one account is out of usage or unavailable, the other generates and the Manager checks instead, since the Manager is also a different author. If neither can generate, the plan and prompts are kept ready and the chapter simply has no images yet.

Each job names its account explicitly with `-CodexHome`. That turns off the dispatch script's automatic switch to the other account, which is what we want here: the generator and the checker must never be the same account.

## One-time setup per campaign (after characters exist, before chapter 1)

These are references, not chapter images.

1. **Style bible.** The owner settles the look. The Manager fills [[Style bible]].
2. **Style anchor.** One Codex job makes two or three candidate images of a neutral scene in that style. The owner picks one. It becomes `visuals/style-anchor.png` and is shown to the tool before every later image.
3. **Character sheets.** For each player character: a fixed appearance block in `visuals/characters/<name>/sheet.md`, then one reference image (full figure, plain background, neutral pose, standard outfit). The owner and the player approve it. It becomes `ref-v1.png`.
4. **Recurring places and people** get the same treatment the first time they matter, not in advance.
5. **References are checked before the owner sees them.** A different agent than the generator (the other Codex account, or the Manager) compares each reference image with its written description, using `templates/handoff-image-review.md` with the reference handoff in place of a plan.

Whether real photos of the players are used as likeness references is the owner's and each player's decision. Earlier attempts with photos gave different faces on each try, and designed looks held better. The default here is designed looks from a written description.

## Per chapter

1. **The chapter is complete.** Not provisional, not waiting on a player.
2. **Plan.** The Manager writes `visuals/chapters/ch-NNN/plan.md` from `templates/image-plan.md`: one row per image, each with its slot, the moment, a short quote from the chapter that shows it happened, the references to load, and the full assembled prompt. Each player has at most one slot, and there are at most two extra slots (`extra-1`, `extra-2`). The cap counts final images, one per slot; a corrected version of the same slot is not another image.
3. **Assemble every prompt from fixed text**, in this order:
   1. the style bible block, word for word;
   2. the appearance block of each character in frame, word for word, at its current version;
   3. the location block, if the place has one;
   4. the shot card: what is happening, framing, light, mood.
   Nothing is retyped from memory. If a description is wrong, fix the sheet, not the prompt.
4. **Generate.** The Manager writes the handoff from `templates/handoff-chapter-images.md` and dispatches it. The generator opens the style anchor and each reference sheet with `view_image`, makes one image per row with the built-in tool, copies it into the chapter folder, and writes the exact prompt beside it. The generator may make one corrected version (`-v2`) of an image for a named defect.
5. **Check.** The other account gets `templates/handoff-image-review.md`. It looks at every image beside its references and gives each one a verdict: accept, fix (with the exact defect), or drop. A requested fix goes back through a new handoff from the Manager and is saved under the next version number (`-v3` if a `-v2` already exists). No file is ever overwritten. An image gets at most two corrected versions in total, whoever asked for them; after that it is dropped or the owner decides.
6. **Owner look.** The Manager lists the accepted images. The owner can veto any.
7. **Record.** The manifest gains rows and never loses one. A row's status, checker and file path are updated in place when its image is checked or moved. Rejected images move to `_rejected/` inside the chapter folder. Nothing is deleted.

## Keeping things consistent

- **Appearance blocks have versions.** When a character's look changes in the story, the block gets a new version with the chapter it started in, and the old one is kept. A changed look gets a new reference image.
- **Similar characters get enforced differences**: a colour, a silhouette, a signature item that is in every prompt. Two earlier characters with the same hair were hard to tell apart.
- **"Never" lines.** Each sheet lists what must not appear (glasses, a beard, a weapon they do not carry).
- **Canon characters and places** are described in words from the source's design. Do not ask the tool for a named copyrighted character and expect accuracy; describe them.
- **Say how many people are in frame.** The tool adds bystanders freely (both test images had three times the people asked for). A character shot states the count: "two people only".
- **No readable text** in images, and no watermarks.
- **Spoilers.** An image never shows something a player's character has not seen, unless the whole table saw it in the chapter.

## Storage

Inside each campaign folder:

```
visuals/
  style-bible.md              the look, palette, line and avoid list (pasted into every prompt)
  style-anchor.png            the approved style reference (after setup)
  manifest.md                 one row per image: chapter, file, slot, generator, checker, status
  characters/<name>/
    sheet.md                  appearance block with versions, never-lines, signature items
    ref-v1.png                approved reference image
    ref-v1.prompt.txt         the exact prompt that made it
  locations/<place>/          same layout as a character: sheet.md, ref-v1.png, ref-v1.prompt.txt
  npcs/<name>/                same, for recurring non-player characters
  chapters/ch-NNN/
    plan.md                   what will be made and why
    chNNN-01-<slot>-v1.png    images, numbered in plan order
    chNNN-01-<slot>-v1.prompt.txt
    _rejected/                images that were checked and not kept
```

File names: `ch` + three-digit chapter + two-digit order + slot (a character's name, or `extra-1`, `extra-2`) + version. A corrected image is `-v2`; the original stays.

`NarutoLarp/` and `BlackCloverLarp/` are ignored by git, and images are large. Whether a new campaign's `visuals/` folder is committed is the owner's call.

## Commands

Run from PowerShell. The handoff file is the whole brief.

```powershell
# Generator on account A (odd chapters)
& "$env:USERPROFILE\.agents\bin\codex-dispatch.ps1" `
  -Handoff "C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest\handoffs\<date>-codexA-images-<campaign>-chNNN.md" `
  -Project "C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest" `
  -Role Builder -Model gpt-6.1-terra -Effort medium -CodexHome "$env:USERPROFILE\.codex"

# Checker on account B
& "$env:USERPROFILE\.agents\bin\codex-dispatch.ps1" `
  -Handoff "C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest\handoffs\<date>-codexB-review-images-<campaign>-chNNN.md" `
  -Project "C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest" `
  -Role Reviewer -Model gpt-6.1-sol -Effort medium -CodexHome "$env:USERPROFILE\.codex-b"
```

Swap the two `-CodexHome` values on even chapters. Logs go to `handoffs/logs/`. The dispatch script also posts a temporary "Codex A/B is working" marker for the owner's presence display and clears it when the job ends.

## If something is unavailable

| Situation | What happens |
|---|---|
| The generator account is out of usage or not logged in | The other account generates; the Manager checks |
| Neither account can generate | The plan and prompts stay in the chapter folder, marked "not generated". The chapter is not held up |
| The built-in tool refuses a prompt | The job records the refusal and the prompt. The Manager rewrites the card once. No paid fallback |
| A job suggests the API or another paid tool | It stops and asks. Only the owner can approve that, for that one use |

A done note never says an image was generated unless the file is in the chapter folder.

## Smoke test

Run 2026-11-21 to confirm that each account can generate from a dispatched job in this project. The subject was neutral: a harbour street with no player characters and no chapter content.

| Account | Result | File | Time from dispatch to done |
|---|---|---|---|
| Codex A (`~/.codex`) | Generated with the built-in tool. No paid path used | `HunterXHunterLarp/visuals/_smoke-test/style-anchor-candidate-a.png`, 1672 x 941 | about 2 minutes |
| Codex B (`~/.codex-b`) | Generated with the built-in tool. No paid path used | `HunterXHunterLarp/visuals/_smoke-test/style-anchor-candidate-b.png`, 1672 x 941 | about 3 minutes |

Both jobs copied the file into the project, kept the original under the Codex home, wrote the prompt beside the image, and reported where the picture departed from the prompt (more people than the four or five asked for; the camera lower than asked; clouds in a sky described as clear). Done notes: `handoffs/2026-11-21-done-image-smoke-test-A.md` and `-B.md`.

What the test showed about the tool: it follows a long style block well, and it adds people and detail freely. Both test images came back at 1672 x 941, close to but not exactly the 16:9 asked for; two images are not enough to say that is what it always returns. For character images that last habit matters: prompts should state how many people are in frame.

These two pictures are test output and style candidates. Neither is an approved style anchor, and neither illustrates a chapter.

---
*Built from `../gm-rules/image-workflow.md`. Change that file and rebuild; edits made here are overwritten. Tags such as [C] and [O] are explained in [[Canon and invention]].*
