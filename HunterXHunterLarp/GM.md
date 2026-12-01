# GM.md: Hunter × Hunter LARP

GM-PRIVATE. Players: reading this file spoils the campaign.

Procedure only. Keep this file under two pages. Plans are conditions, never scripts.

## Status

Session zero settled 2026-11-23 (R-001 to R-012). Four players: Sammy (Vanitas), Noah (Noah), Tamarii (Zyaire), David (Yuma). Chapter 1 written 2026-11-23. Era E0, October 1998; the 287th Exam is the canon clock about three months out. Fights: the standing rule (stop before the first blow, at least two stops) until the owner accepts the v2 change (R-012).

## Rules this campaign runs on

1. `gm-rules/UNIVERSAL_GM_RULES_v2.md` (proposed version; if the owner keeps version 1, change this line to `UNIVERSAL_STORY_GM_PROMPT.md`).
2. `rules/house-rules.md` for what differs here.
3. `rules/nen.md` and `rules/progression.md` for how power works and grows.

## Read before writing a chapter

1. `STATE.md`: where everyone is and the open threads as the players know them. Then "Private tracking" below: clock steps, next reveals, the spotlight tally.
2. The last two chapters in `OGFile.md`.
3. The sheets of the characters in the scene.
4. `threads/clocks.md`: which triggers fired; which clocks move.
5. Entity entries for the people and places in the scene.
6. `rulings-log.md` from the last consolidation onward.
7. "Planted information" below: anything due to be asked in this chapter's scene, and its exact answer. Never paraphrase or contradict a planted answer in any chapter; if the person or place it came from appears, check the row first. Leave planted answers out of "catch me up" reports and every summary (house rules).

Then, before writing, answer three questions silently:

- Has anyone gone two chapters without a choice that mattered? Open on them. If several have, open on whoever waited longest and give the others the next scenes.
- What does the world do this chapter that the players can see?
- Is the group in the same scene? If not, what brings them back, and when?

## After the chapter

The six steps in `gm-rules/campaign-folder.md`, "After every chapter". If the chapter planted a detail that will be asked for later, add its row to "Planted information" now, with the exact wording used in the chapter. If a gate was asked, mark the row and log the result in `rulings-log.md`. Then rebuild the players' vault: `python tools/build-vault.py`.

## Private tracking

Updated every chapter. None of this goes in `STATE.md`, which players read.

**Clocks**

| Clock | Step | Last moved | What the players noticed |
|---|---|---|---|
| The engine returns (scene clock: Kemp and two brakemen, about half an hour) | 1 of 3 (gone on; 2 = whistle heard, reversing; 3 = arrives) | ch. 1 | Shale said so |
| C4 Taxidermist's Season | 1 (a live juvenile ash-salamander taken; he is escorting it) | ch. 1 | camphor, the case, what Yuma overheard |
| C5 The Wardens Break | 0; a shooting on the tracks in this scene moves it to 2 | | lanterns that did not go down |
| Canon: 287th Exam | about 3 months out | | nothing yet |

**Next reveal on each open thread**

| Thread | Next reveal or move | Earliest |
|---|---|---|
| Van seven | a juvenile ash-salamander in a cage among crates of beast parts; it mimics words it has heard; it is cold because it needs heat | ch. 2 |
| The man from first class | Mordecai Thistle. Gives his name pleasantly if asked; shows his licence to anyone who blocks him. Will not hurt a child in front of a carriage of witnesses unless cut off from the specimen | ch. 2 |
| The lanterns | Fennel Ashby with Hazel Dunmore and Cob. They cut the coupling one car too far forward by mistake and are horrified that there are passengers | ch. 2 |
| Shale | Bettany Shale, Manipulator (iron she has handled). Follows orders, dislikes Thistle, will not fire on children | ch. 2 |
| The word "Nen" | the first adult who owes the group an explanation, or the first canon contact in Port Verrow | ch. 2 to 4 |

**Spotlight:** last chapter in which each character made a choice that changed something / had a real scene / moved their own thread.

| Character | Choice | Scene | Own thread |
|---|---|---|---|
| Vanitas | none yet | ch. 1 | ch. 1 (left Tolme) |
| Noah | none yet | ch. 1 | none yet |
| Zyaire | none yet | ch. 1 | ch. 1 (the envelope) |
| Yuma | none yet | ch. 1 | ch. 1 (Tolme's refusal) |

Chapter 1 was all GM placement. In chapter 2 every answer must visibly change the scene; Noah has had the least of his own and goes first if the answers are even.

**Planted information:** details given once that a later gate will ask for (house rules, "Remembering what you were told"). Fill in when planting, never later. Keep two or three open at a time. Gate limits are in the house rules.

**What players may use when a gate is asked** (R-006): their own notes plus the chapters, read back.

| Detail, as said | Planted (ch.) | Who heard it | Where it will be asked | Exact answer (what opens the gate) | Speaker honest? | If wrong | Other way | Asked (ch., result) |
|---|---|---|---|---|---|---|---|---|
| "Tallow Stair, the green door. Knock four times and ask for Madam Oriel. Give this into her hand and no other." | 1 | Zyaire only (Vanitas and Yuma were on the platform, out of earshot) | Port Verrow, at the door, ch. 4 or later: a doorkeeper who opens only to the right knock and the right name | green door on Tallow Stair; four knocks; Madam Oriel; into her hand only (a servant offering to take it is the test) | yes | the door stays shut, and the household reports to Sablehold that the heir failed the first step | Nib Calloway sells the way in for a price and a favour, or a retainer comes down to fetch him (time, and embarrassment at home) | |
| "follow the rail, never the road, and count the signal posts. There's a refuge hut at every third post, always on the north side." | 1 | all four | only if they are on foot in the badlands in ash at ch. 4 or later; before that it is colour and any sensible use works | follow the rail; every third signal post; north side | yes | a night in the open: everyone is worse for it and something finds them | a Warden lantern, if the Wardens are friends by then | |

## Private notes on the player characters

Hidden Hatsu weaknesses are set when each Hatsu is designed. What each offered to give up is on the sheets (R-009).

### Vanitas (Sammy)
- **Breakthrough conditions:** (1) he gives up a real, open way out in order to stay with or for someone he has come to love, and says why aloud. Payout: the halo manifests; capacity +1. Cost: the halo is bound to that person, and while he is estranged from them it will not light. (2) he admits aloud that he has been running from being kept and not toward anything, while someone dear is in mortal danger. Payout: the first wing. Cost: a visible mark, and a vow whose wording he did not choose.
- **Wants in twenty chapters:** free in the truest sense, able to take on anyone, and with a love interest; to lead and be admired. If he dies, a return he arranged himself (R-003).
- **Easy to write for:** an open situation or a few options. Likes relationships and romance, mysteries, fights, scheming. Put someone his age worth flirting with in front of him by chapter 3 (written at their age, R-004).

### Noah (Noah)
- **Breakthrough conditions:** (1) he concedes a fight he could have kept fighting, aloud, because going on would cost someone else. Payout: his aura takes its terrifying property all at once. Cost: that opponent keeps the win; beating them later does not undo it. (2) he walks by choice into something he cannot see or understand, to reach someone. Payout: a sensing refinement. Cost: his sight dims while it is active (the seed of the eyesight vow, if he ever swears it).
- **Wants in twenty chapters:** feared.
- **Easy to write for:** direct questions. Likes fights, mysteries, relationships, humour. No death; injury rarely.
- **Secret:** not told yet (R-005).

### Zyaire (Tamarii)
- **Breakthrough conditions:** (1) having said he sacrifices nothing, he gives up something of his own (standing, the family's approval, a win) for someone outside the family. Payout: the calm state and the first white in his hair. Cost: what he gave up stays gone, and the family notices. (2) he loses, says without anger what the loss taught him, and something he loves is in danger at the time. Payout: capacity +1. Cost: a scar, and the black-and-red state becomes harder to hold back.
- **Wants in twenty chapters:** free, a little feared by villains, respected by many Hunters, able to defend himself.
- **Easy to write for:** anything. Likes big fights, horror, mysteries, scheming, love. Fine with being hurt and with losing.
- **The family:** waits for word from Madam Oriel. The Dark Continent pets are known to the players and not to the characters; never show them before he chooses to go home or someone goes looking.

### Yuma (David)
- **Breakthrough conditions:** (1) he tells the others the whole truth of the betrayal, unprompted. Payout: his first Hatsu arrives nearly formed. Cost: one of them trusts him less for a while, played honestly. (2) he stays and asks for help aloud instead of slipping away, while a friend is in mortal danger. Payout: capacity +1. Cost: the necklace is damaged or lost.
- **Wants in twenty chapters:** free, and strong enough to see the whole world.
- **Easy to write for:** a few options, and open situations. Likes fights, humour, relationships. Horror least. No death.
- **Use his listening:** each chapter he hears one thing nobody else does.

## Current plan, as conditions

- If the group opens or defends van seven, the Wardens owe them and Fennel asks for more; Thistle remembers four faces.
- If the group sides with the railway or stays seated, the crate reaches Port Verrow, Coalfax offers brakeman work, and C5 moves.
- If anyone blocks Thistle with their body, that is a real fight between non-users and a Nen user: warn out of character first (R-003) and stop before the first blow. He will not damage a specimen and prefers no witnesses.
- If shooting starts, neither Kemp nor Shale will hurt a child; the Wardens are who gets hurt.
- If they reach Port Verrow, exam season is starting: Navigator's Row, Nib Calloway, the Mortar Set, Corvo. With canon characters on high: Kite is the licensed Beast Hunter the Wardens have been writing to (busy, arrives late, judges people by how they treat animals); Wing and Zushi can pass through on the way to Heavens Arena; Tonpa works the Row every exam season. None of them solves anything.
- If they ask an adult what the brakeman did, they get a real answer in pieces. Nen access is "a little fast".

## Using the source's cast

Canon characters appear often (dial: high) and can hire, test, teach, obstruct, befriend and threaten. They do not rescue the group, do not land the deciding blow, and do not hand out a lesson every chapter. Each entry in `entities/npcs/canon.md` has a "Limits at this table" line. Use it.

## Change list

- 2026-11-21: file created. No plan yet.
- 2026-11-23: session zero settled; chapter 1 written; first plan, clocks and plants recorded.
