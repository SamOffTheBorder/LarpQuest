# GM Entry Point — Naruto LARP

Read this file first in any fresh chat that will run or discuss this campaign. It tells you what to load, what's settled, what's scheduled but not yet written, and what you must not assume.

## What This Campaign Is

A tabletop-style Naruto campaign, run against the rules in `UNIVERSAL_STORY_GM_PROMPT.md` (one directory up, shared across all campaigns in this project — see `BlackCloverLarp/` for another running example of the same system). An **original genin team** — not an insert into canon Team 7 — navigates the Naruto world on its own arcs. Canon characters (Kakashi, the other Konoha 12, the Akatsuki, etc.) exist in the background and can be encountered, but this team runs its own missions, rivalries, and story separate from canon's main plot. Canon events can still happen on their own schedule in the wider world; they are not guaranteed to resolve the same way, and this team is not guaranteed to be present for or relevant to them.

**Player characters:** **created.** Five PCs, age 12, split across three villages — see `entities/characters/` and `chapters/state-at-0.md`. This campaign runs **three separate cells**, not one team (`canon-exceptions.md` #2).

**The world layer is fully populated.** `rules/universe.md`, `entities/locations.md`, `entities/factions.md`, and both `entities/npcs/` files carry researched Naruto canon — geography, clans, chakra mechanics, kekkei genkai, the Kage lists, the tailed beasts, the Akatsuki, the war history, and a casting roster of canon NPCs. All of it is marked as **source-canon reference, not campaign canon**: nothing becomes this campaign's fact until a chapter puts it on the page. Each of those files has a "this campaign" section at the bottom where established facts get promoted with line citations into `OGFile.md`.

The raw play transcript will live in `OGFile.md` once play begins (immutable once chapters are written — append only, corrections go through the GM-override / `dead-canon.md` process, same as BlackCloverLarp). Everything in this folder should be derived from that file, with line citations back to source, once it exists.

## Load Order

1. **This file** — orientation.
2. `rules/universe.md` — the canon bible: chakra system, natures, kekkei genkai, ranks, mission ranks, Chūnin Exams, villages, Hokage succession. `rules/progression.md` and `rules/house-rules.md` — how advancement is gated and how a session is run. `rules/chakra-tracking.md` — the CP pool scale, depletion bands, and per-fight chakra procedure (each PC's numbers live in their character sheet's "Chakra Budget" section).
3. `entities/characters/*.md` — the player characters: identity, quick-reference (fighting style, voice, tells), full jutsu tables, gear, relationships, current state.
4. `entities/locations.md` (the map in detail — five great countries, villages, minor nations, Konoha's landmarks), `entities/factions.md` (clans, Konoha's internal organizations, the Akatsuki, tailed beasts, war history), `entities/npcs/allies.md` and `entities/npcs/antagonists.md` (the casting roster, with a **power-tier guide** for honest Reality Check rulings).
5. `chapters/state-at-0.md` (or whatever the current state file is) — the authoritative current-state snapshot and prioritized open-thread list.
6. `canon-exceptions.md` — deliberate, ratified departures from Naruto source canon, once any exist.
7. `audit/inconsistencies.md` and `audit/dead-canon.md` — the decision trail for anything flagged as contested or requiring a retcon.
8. `chapters/index.md` — line-range map into `OGFile.md`, for checking source text directly instead of trusting a summary.
9. `entity-history.md` — the append-only ledger of every state change across the campaign.

## Non-Negotiables

- **`OGFile.md` is never edited once a chapter is written.** It's the source record. Corrections live in `audit/dead-canon.md` and `entity-history.md`, pointing at it.
- **Rulings are final; don't re-litigate them.** If a new chapter touches something already ruled on in `audit/inconsistencies.md` or `canon-exceptions.md`, follow the ruling as written rather than treating it as still open.
- **State changes get logged.** Any new chapter's outcomes produce new rows in `entity-history.md` and, where relevant, updates to the relevant `entities/characters/*.md` file and the current `chapters/state-at-N.md` file (kept current as the single "state" pointer as the story advances, with a fresh numbered file superseding the last after each chapter or arc beat).
- **Options at the end of every chapter, no exceptions.** Every chapter ends with a numbered list of 2–4 concrete options per player character — never an open-ended "what do you do?" Full format and rules: `rules/house-rules.md` § "Options at the End of Every Chapter."
- **Combat prompts are always accepted.** Inside any fight, the player can direct how a character fights — stance, sequence, target priority, a specific exchange, a cross-character combo, or an explicit restriction — at whatever granularity they want. Every combat prompt still goes through the Reality Check rule first. Full detail: `rules/house-rules.md` § "Combat Prompts."
- **Every PC fight pauses for prompts (standing procedure, from ch. 8).** Build up to the fight in narrative, get all cells/PCs fighting this chapter into position, then **stop before the first blow** at one combined stopping point that lays out the board for *every* PC fight in the chapter; the chapter ends there. Resolve forward next chapter one exchange at a time, pausing again wherever a fight needs another decision — never resolve a whole winnable fight in one block. "Don't fight" is always a valid answer. Applies to this campaign and any StoryForge LARP. Full detail: `rules/house-rules.md` § "Combat Prompts" → "Standing procedure."

## The Party

| PC | Player | Village | Clan | Bloodline at start |
|---|---|---|---|---|
| **Sammy Uchiha** | Sammy | Konohagakure | Uchiha (branch family) | Sharingan — **dormant** |
| **Gino Uzumaki** | Gino | Konohagakure | Uzumaki (refugee line) | Adamantine Sealing Chains — **dormant**; fūinjutsu prodigy, huge reserves |
| **Noah Chinoike** | Noah | Kirigakure | Chinoike *(concealed)* | Ketsuryūgan — **dormant** |
| **David Yuki** | David | Kirigakure | Yuki *(concealed)* | Ice Release — **active, hidden** |
| **Tamarii** | Tamarii | Kumogakure | Half-Uchiha *(unregistered)* | Sharingan (diluted) — **dormant** |

All age 12, fresh Academy graduates. Full sheets in `entities/characters/`; every bloodline is ratified with stated costs in `canon-exceptions.md` #3–#7.

**Structure: rotating spotlight**, converging at the Chūnin Exams. Konoha and Kiri each hold a two-PC cell; Tamarii is solo in Kumo.

**Six tailed beasts roam free.** Only three are sealed — Shukaku (Gaara/Suna), Gyūki (Killer B/Kumo), Kurama (Naruto/Konoha). Matatabi, Isobu, Son Gokū, Kokuō, Saiken, and Chōmei have no jinchūriki and inhabit mapped territories (`entities/locations.md`). Iwa and Kiri hold no beasts at all. Rules and consequences: `canon-exceptions.md` #8. **A loose bijū is terrain and dread, never an encounter** — a genin cell survives one by fleeing, going unnoticed, or being rescued. **A character *can* become a jinchūriki without any beast being fought — `canon-exceptions.md` #12 (the Vessel Path): re-sealing from a dying host, or a village restraint-team operation. Fighting a beast stays off the table; the sealing and its aftermath are the cost.**

**The Uchiha Massacre is canon and already happened** (~6 years before chapter 1 — canon timing; `canon-exceptions.md` #1). Sammy is an unannounced branch-family survivor — his line had left the district two generations ago and wasn't there; he was ~6 when it happened and has grown up an off-rolls survivor since. Tamarii's Uchiha mother emigrated to Kumo years before the Massacre and survived by distance. Those two, plus Sasuke and Itachi, are every living Uchiha; neither PC's survival connects to the other's publicly. Details and consequences: `canon-exceptions.md` #3 and #6. **Neither PC gets clan tier, techniques, or resources from this** — the compound is sealed and the clan is dead. *(Tamarii's father: see the GM-private SA-1 section below — not player-facing.)*

## The Cells (established chapter 1)

All prerequisites are met; full NPC sheets in `entities/npcs/cells.md`.

| Cell | Village | PCs | NPC genin | Sensei |
|---|---|---|---|---|
| **Team 11** | Konoha | Sammy, Gino | Rin Kaji | **Hoshiko Amagai** — barrier/sensory fūinjutsu |
| **Cell Six** | Kiri | Noah, David | Kanna Suiren | **Jūzō Mikazuki** — Silent Killing, ex-purge enforcement |
| **Squad Three** | Kumo | Tamarii | Osamu Raidon, Chiyo Tsurugi | **Ganta Kurogane** — Lightning + kenjutsu |

## Standing Rulings Already Made

These are set now so they don't get re-litigated at the table:

- **An original PC does not get a canon clan's bloodline by default.** Sharingan, Byakugan, and Rinnegan are off the table absent a deliberate ruling logged in `canon-exceptions.md`. An original kekkei genkai with a stated cost is fine if ruled on at creation. **Four such rulings have been made** for this party — `canon-exceptions.md` #3–#6, each with binding costs. They are settled; do not re-litigate them, and do not read them as a general loosening.
- **A ratified bloodline does not raise a PC's tier.** Three of the four are dormant and awakening-gated (Theoretical on the jutsu table, never available on request or from training); the one active bloodline costs more chakra than it wins at genin scale. Against the tier table in `entities/npcs/antagonists.md` these are still five twelve-year-old genin.
- **Power tiering is enforced honestly.** `entities/npcs/antagonists.md` carries an explicit tier table — a genin cell loses to a jōnin without extraordinary circumstances, and S-rank figures are narrative forces rather than winnable fights. This is the Naruto-specific application of the Reality Check rule.
- **Chakra exhaustion is a hard resource limit**, enforced the way BlackCloverLarp enforces mana burnout.
- **Antagonists get real reasons.** Off-register for this setting otherwise.

### ⚠⚠ A PC's section is canon ONLY once that PC has actually submitted (standing rule, owner, ch. 43)

**A chapter may be written before every player has submitted — but a section written against a *guessed*, *assumed*, or *carried-over* submission is PROVISIONAL, not canon.**

- **Mark it.** Any section written without that PC's real submission gets a visible `⚠ PROVISIONAL — AWAITING <PC>'S SUBMISSION` line at its head, in the chapter, on the page.
- **Regenerate it, don't defend it.** When the real submission arrives, **rewrite that section from the actual submission.** Do not treat the provisional text as established fact, do not bend the player's submission to fit what was already written, and do not require a `dead-canon.md` entry to replace it — provisional text was never canon, so there is nothing to void.
- **Provisional text binds nothing.** It does not set that PC's position, chakra, injuries, relationships, or gains. The STATUS row for a provisional PC is provisional too.
- **⚠ LOCKED sections are the exception and they are never regenerated.** A section is LOCKED once it has run on a real submission, or once it delivers a scheduled GM arc beat (SA-1, SA-2, TS-1, AW-*). **Locked sections are canon and must survive any later regeneration of the chapter around them, untouched, word for word.**
- **Currently locked, by name:** **Chapter 43 § I (Sammy & Tamarii — the fight, the blinding, Rin's kill, the field transplant)** and **Chapter 43 § IV (Tamarii — the pendant, the revival, walking home blind)**. These deliver SA-1 step 3 in full. **Do not alter, re-run, soften, or re-narrate either one for any reason.** If ch. 43 is regenerated for Noah, David, or Gino, those two sections are copied through verbatim.

## Current State At A Glance

**Chapter 1 is written** (`OGFile.md` lines 7–504, "Three Rooms, Three Doors"). All three cells are formed, five NPCs are live, no bloodline has moved, nobody is injured, and no PC spent past Fresh.

**Current state file: `chapters/state-at-5.md`** — always read the highest-numbered `state-at-N.md`; earlier ones are superseded but retained. It carries the prioritized open-thread list, including the GM-private SA-1 progress line.

**Chapters written so far:** 1 (assignments) · 2 (a busy night, no combat) · 3 (first out-of-village missions, first hostile contact) · 4 (downtime/training) · 5 (mission cycle resumes; David buys a greatsword). Chūnin Exams targeted for ~ch. 8–9 as the convergence arc.

Two threads armed in ch. 1 that a fresh GM must not resolve early: **Jūzō Mikazuki's disposition toward bloodlines** (he told two hidden carriers he spent four years on purge enforcement, and asked off it for reasons he has never given), and **Ganta Kurogane's silence** about recognizing Uchiha interceptor taijutsu on Tamarii. Both are deliberately undecided. Ganta's recognition is *not* SA-1 foreshadowing and must not be played as such.

**⚠ OWNER INSTRUCTION (ch. 8, REVISED): only the two Sharingan PCs are scheduled to awaken in the Chūnin Exams arc. Noah and Gino are NOT — they awaken later, at their own earned moments.**

- **Sammy + Tamarii** — SA-1 step 0 pulled forward: each awakens a first **unstable tomoe Sharingan** during the Forest of Death / Exams arc, on-page, mid-fight, as an unforeshadowed shock, with real cost (burnout, hold-cost, vision recoil, injury risk). Tamarii's Senju lineage is now mechanically active (makes his awakening rougher, not stronger) but stays in-story secret — no one, Tamarii included, learns "Senju" yet. **Steps 2–5 of SA-1 (Mangekyō, the eye-theft fight, EMS, blinding, Senju reveal, Rinnegan) are UNCHANGED at ch. 25–30.** Detail: SA-1 § "STEP 0 — REVISED BY OWNER INSTRUCTION."
- **Noah — NO scheduled awakening.** The **Ketsuryūgan** stays dormant on its unchanged gate — **The Hemorrhage Trigger** (genuine near-lethal blood loss in a real fight, never self-inflicted, trained, or requested). It fires whenever the story genuinely produces that wound, on whatever timeline that happens — could be the Exams if a fight really gets that far away from him, could be much later. **Do not steer a fight toward opening his arteries to hit a schedule.** Detail: **AW-2** below (retained, now un-scheduled).
- **Gino — Chains awaken DURING THE TIMESKIP (owner, non-negotiable), gated behind a bond built there.** The story grows Gino a real attachment (a teammate, an NPC, a friend) whose endangerment he cannot stand, he visibly changes through it, that person lands in **real mortal peril**, and the **Adamantine Sealing Chains awaken** — one weak chain, and **it holds; it never kills.** Detail: **AW-3** below. Still never on request. **Trained across the rest of the skip to ON DEMAND, ~20 CP** (owner, ch. 31) — and they still only hold. ~~**Separately:** at the SA-1 step-3 confrontation he gains a distinct offensive technique — RF-2, the Barbed Anchor.~~ **VOID — RF-2 IS CUT. Gino never gains an offensive technique and never kills anyone. Rin kills Tamarii at step 3.** See § GINO, REVISED at the end of this file.

**None of this — no awakening, no lineage — goes into chapter setup, options, or narration as foreknowledge. Each fires in the moment, when the story genuinely produces the gate.** The Sharingan pair are the only ones the Exams arc is *built* to deliver; Noah's and Gino's are open-ended and must not be rushed.

**⚠ OWNER INSTRUCTION (ch. 8): a timeskip is coming — see TS-1 (GM-private section, below).** It is a *deliberately uneven* skip: **Sammy and Noah grow hard and jump the informal power ranking**; **Gino barely trains and loses his standing as the strongest-looking of the five** — the skip is his character arc, the dedicated window for him to get close to people, have them in mortal peril, and awaken the Chains (AW-3) *through a bond* rather than through the training he's been obsessed with. David/Tamarii get ordinary growth. **None of the reasoning is ever stated in a chapter or a response** — the skip's results just exist when play resumes.

**⚠ SA-1 WAS SUBSTANTIALLY REVISED AT ch. 26.** Several long-standing rulings are now dead. If you have read an older version of this file, re-read § SA-1 — the short list of what changed:
- **Rin Kaji does NOT die.** **Hoshiko Amagai** dies instead, because Sammy lets go of her to keep hold of Rin.
- **Both base Sharingans awaken in the TIMESKIP** and train to a **stable three-tomoe**. The ch. 8 "pull it forward to the Exams" instruction never fired and is dead. **No Mangekyō in the skip.**
- **The fight is reversed.** **Tamarii blinds Sammy** (one stroke, both eyes) — Sammy does not take his eyes by force. Gino kills Tamarii; Rin transplants the eyes in the field; **Tamarii survives** via Chiyo's pendant.
- **Tamarii kills Osamu**, runs, and later joins the Akatsuki.
- **Gino's chains still awaken in the TIMESKIP** through the bond (they hold, never kill; **on demand, ~20 CP by skip's end**). ~~What kills Tamarii at step 3 is RF-2.~~ **VOID — RIN KILLS TAMARII. RF-2 is cut.** See § GINO, REVISED.
- **Sammy's Mangekyō trigger is now a precognitive read:** his three-tomoe shows him Rin falling, he pours everything into saving her, and **Hoshiko dies because he acted on a read that was correct.**
- **A beat-by-beat cliffnote map of the whole arc lives in `GMTestingOGFile.md`** — GM-private, never surfaced.

---

## GM-Private Scheduled Arcs — DO NOT SURFACE TO PLAYERS

*This section is GM-only. Nothing here goes in a character sheet, an options list, a chapter's visible text as a labelled reveal, or any player-facing summary. It is a set of standing authorial commitments, tracked here the way `BlackCloverLarp/canon-exceptions.md` tracks its scheduled corrections — commitments to fulfill on schedule, not options to reconsider.*

### SA-1 — The Uchiha eye arc: Sammy's EMS and Tamarii's Rinnegan (~ch. 25–30)

*This whole section is GM-private and stays off both character sheets. `entities/characters/sammy.md` and `entities/characters/tamarii.md` keep exactly what they carry now — Uchiha, Sharingan dormant/Theoretical. Neither "Mangekyō," "Eternal Mangekyō," nor "Rinnegan" is ever written onto a sheet, an options list, or a player-facing summary. Both players learn each beat only when it lands on the page. **Both players have agreed to this arc, including the PC-on-PC fight and the permanent blinding of Tamarii** — it is a ratified plan, not a GM imposition; see the consent note at the end.*

**The lineage that makes the Rinnegan lore-legal.** Tamarii's mother is Uchiha; **his father is Senju** — both Konoha-born, eloped from the village. Full mechanism is ratified in `canon-exceptions.md` #6; the short version a GM needs at the table:

- **Naruto (Ashura) and Sasuke (Indra) remain the current transmigrants. Nothing here touches them.** The one-per-generation rule is respected.
- **The mother, Yuriko, WAS Indra's incarnation.** Pregnant with Tamarii, she took a fatal wound and cast **Izanagi**. She genuinely died in that instant — **Indra's chakra departed to the next vessel (Sasuke)** — and Izanagi undid the death. She came back alive but **hollowed of the transmigrant soul**, one eye spent. The slot is legitimately vacated.
- **She could cast Izanagi because the father's stolen Hashirama-cell material was already in her.** Izanagi needs Senju + Uchiha chakra in one eye. **The pills and the Izanagi are the same mystery** — do not treat them as two.
- **The father is not a transmigrant.** He is an ordinary-line Senju who **stole a small, finite supply of concentrated Hashirama-chakra pills out of Konoha ~15 years ago.** *That theft is the real reason two Konoha clans are hiding in Kumo* — the elopement is the cover story. He has rationed them ever since.
- **Tamarii was in utero for the Izanagi.** Saturated with Hashirama chakra at the exact moment Indra's chakra left his mother. **This is why his Sharingan is "diluted" — it is suppressed, not thin.** Training past it in the skip has a real cause.
- **Hashirama's chakra colonizes** (canon: Zetsu, Danzō's arm growing Mokuton unbidden, Kabuto's clones failing to contain it). A pill **saturates a body**, it does not merely heal.
- **The bridge (step 5):** Indra-charged eyes into an Ashura-saturated body = the Nagato configuration. It reads as an EMS for a moment, then **resolves past it into a Rinnegan.** Nobody planned it.
- **⚠ The Rinnegan CONSUMES the infection — no Wood Release from this.** The whole Ashura charge is spent on the eyes. Mokuton is a separate, later, father-taught arc gated behind an Earth nature he doesn't have (`canon-exceptions.md` #10, reserved).
- **The cap is re-justified, not weakened:** the mechanism is pristine, so the limit is no longer "mismatched blood." It is **the body is right, the boy is not.** He is a teenager, blind for a few chapters, who has never driven a dōjutsu above a trained three-tomoe. Every SA-1 / SA-1a cap stands.

This is GM-private. The Senju fact surfaces at step 4; the Izanagi/Indra history lands with it or later, on the page only.

### ⚠ SA-1 STEP 0 — SUPERSEDED ch. 26: the base awakenings move to the TIMESKIP

**The ch. 8 "pull it forward to the Exams arc" instruction is DEAD.** It never fired on-page — the record shows Sammy eliminated in round one (genjutsu-hit, groggy through the Crush) and Tamarii beating Naruto **with no dōjutsu at all**. Owner instruction at ch. 26 replaces it with a **deliberately parallel structure for both Sharingan PCs**:

| | Timeskip | A few chapters post-skip, on a mission |
|---|---|---|
| **Sammy** | Sharingan **awakens** (scene) → trained to **stable three-tomoe** | **Hoshiko Amagai dies, Rin saved** → **Mangekyō** *(⚠ owner ruling ch. 36: moved up to fire SOON, on the next mission that can genuinely produce it — no longer indefinitely deferred. Still unfired as of ch. 36; see step 2 below.)* |
| **Tamarii** | Sharingan **awakens** (scene) → trained to **stable three-tomoe** | **Chiyo Tsurugi dies** → **Mangekyō** *(⚠ DECOUPLED, owner ruling ch. 36 — fires in the mountain-mine fight already open on the page, independent of Sammy's beat. See step 2 below.)* |

**⚠ THE THREE-TOMOE IS THE SKIP'S CEILING. NO MANGEKYŌ IN THE SKIP, FOR EITHER OF THEM.** The skip delivers the base awakening and the training that matures it; the Mangekyō is always a *scene on a mission*, never a summary line. Staging for both is step 2 below.

**Sammy's awakening** fires on his broadened base condition (`canon-exceptions.md` #3: acute emotional peak). **Tamarii's** fires on his (`#6`), and per the lineage mechanism his Sharingan was *suppressed* rather than diluted — which is why it goes all the way to a **stable, fully-mature three-tomoe** once it opens. **Not in the same scene. Not witnessed by each other.**
- **Real consequences, shown immediately on-page:**
  - **Sammy:** one **unstable tomoe** (occasionally a flickering second). Splitting headache, the world "too bright and too fast," and it **costs him for the rest of that fight** — 3 CP/exchange to hold, involuntary at first (he can't switch it off mid-fight), vision swims for an exchange or two after it drops. Push it while Strained/Critical and he risks a lingering vision defect (`house-rules.md` — injuries persist). First use he can barely act on what he sees — reading one exchange ahead, badly.
  - **Tamarii:** one **unstable tomoe**, and because of the Senju half it is **rougher, not stronger** — it stutters, the tomoe won't hold still, and the recoil is worse (migraine into the next chapter, not just the next exchange). Same 3 CP/exchange hold, same involuntary-at-first, same injury risk. **No Mangekyō, no outcome-changer (SA-1c) yet** — that stays at its beat.
- **Tamarii's lineage is now MECHANICALLY ACTIVE but still IN-STORY SECRET.** The Senju blood is why his awakening is unstable in a *wrong* way (not the clean diluted-Uchiha one-tomoe the sheet predicted). No character — **including Tamarii** — learns the word "Senju." Chiyo (read into the Uchiha fact) sees a rough awakening and nothing more. The father's fate and the Senju reveal **stay at ch. 27–29** per step 4. On the page: an unusually violent, unstable awakening, unexplained.
- **On-page handling — NO foreshadowing, NO labels.** It fires *in the moment* mid-fight, as a shock neither the character nor the reader saw coming — red eyes, the world tilting, then the cost hitting. It is not pre-flagged in setup, options, or narration. Do not write "his Sharingan awakened at last" as if expected; write what happens. After the fight, the sheets get updated (see below) and the state file's GM-private line advances — but nothing goes into player-facing options or summaries beyond what the chapter already showed.
- **The rest of SA-1 is UNCHANGED and stays on schedule.** Mangekyō for both still ~ch. 25 (now *from* a trained tomoe Sharingan — cleaner). The eye-theft fight, EMS, blinding, Senju reveal (~ch. 27–29), and Rinnegan (~ch. 30) all stay exactly where they are. This instruction moves **step 0 only** — the base awakening — not steps 2–5.
- **Post-awakening sheet updates (do these once it fires, not before):** move `Sharingan` from Theoretical → **Developing (unstable)** on the relevant sheet; add the hold cost (3 CP/exchange, involuntary-at-first, post-drop vision swim) to the Chakra Budget; note the awakening chapter and trigger in the sheet's Current State; log an `entity-history.md` row; advance the state file's `[GM-private]` SA-1 line. The `−50% dōjutsu CP` override (`canon-exceptions.md` #9) **applies from this first awakening** — so the hold cost above is already the post-override number (pre-override 6/exchange).

---

**No build-up, no foreshadowing, nothing, until chapter 11 at the earliest — FOR STEPS 2–5.** The base awakening (step 0 above) can and now will happen in the Exams arc; everything from Mangekyō onward still waits. Chapters 1–10 otherwise play both arcs straight. First hint of the *eye-theft / EMS / Rinnegan* through-line drops no sooner than chapter 11.

**The through-line to seed (from chapter 11 onward, escalating, never labelled):**

1. **Heritage keeps opening — both of them.** Tamarii: the parents' departure, the crest he was told not to draw, the unnamed interceptor forms that reach for eyes he doesn't have. Sammy: the half-learned interceptor system with no one left to teach him, the village's undefined stance on stray Uchiha, the weight of the crest. Each chapter that touches either gives *one more true piece*, never the whole picture. *(If the base Sharingan awakened in the Exams arc per step 0, "the eyes he doesn't have" becomes "the eye he can barely control" — same thread, advanced.)*
   - **Grow Sammy ↔ Rin toward step 2 — ⚠ RIN NO LONGER DIES (owner ruling, ch. 26).** Keep deepening the relationship the ch. 6 café outing opened — shared missions, downtime, her chakra-flow reading becoming a thing he relies on, the "firewalled" line eroding. But the step-2 death is now **Hoshiko Amagai**, and **Rin is the one he saves instead.** The attachment still has to be load-bearing by step 2 — not so her death lands, but so **choosing her over their sensei is a real choice with a real reason**, and so the poisoned aftermath has something to poison. Rin survives the entire arc.
2. **Both awaken Mangekyō Sharingan AFTER the timeskip, on a mission, through the death of a cell NPC** — each independently, not in the same scene. Both enter these scenes carrying a **stable, trained three-tomoe** from the skip (step 0). **Deliberately parallel — same beat, opposite failure mode.**

   **⚠⚠⚠ RESTAGED IN FULL, owner ruling ch. 36 — both deaths move up, and the "witnessed murder" spark that used to belong to step 3 fires HERE instead. Read this whole note before touching either character's Mangekyō scene; it changes step 3 downstream (see the note appended at the end of step 3 below).**

   **What fires soon, in this order, both on their own real conditions rather than a fixed schedule:**
   1. **⚠⚠ TIGHTENED FURTHER, owner ruling ch. 38 — Hoshiko Amagai dies NEXT CHAPTER.** No longer "soon" — this is now the immediate target. The staged trigger is unchanged (the two-hands, both-slipping rescue; the three-tomoe showing him Rin dying; Sammy chooses Rin; Hoshiko falls because of it) — **only the timing moved, not the mechanism.** Find or construct the real occasion for it in the very next Sammy-spotlight chapter. Full staging unchanged, quoted below.
   1a. **⚠⚠ NEW, owner ruling ch. 38 — after Hoshiko's death, Sammy (with Rin, and whoever else is traveling with them) meets Tamarii, at or near the tail end of the still-open mine-camp engagement.** This is the eastern-pass convergence from step 3 below, now explicitly tied to fire in the chapter(s) immediately following Hoshiko's death rather than as a separately-scheduled beat. **Owner explicitly confirmed: this meeting is NOT the real step-3 fight.** Sammy's team still does not fight Tamarii here — de-escalation or flight, exactly as staged in step 3's "4" below. The actual Sammy/Tamarii fight (blinding, eye-theft) stays its own later scene, compressed sooner than the original "a few chapters" language but still distinct from this meeting.
   2. **Chiyo Tsurugi dies** in the mountain-mine fight already open on the page (Squad Three, ch. 35–36) — **unblocked, no longer waiting on Sammy's beat**, on Tamarii's own condition (the impaled-ally, distance-failure trigger below).
   2a. **⚠⚠ NEW, owner ruling ch. 36 (correction) — Ganta Kurogane also dies in this same engagement.** Squad Three's sensei does not survive the mountain-mine fight. This is in addition to Chiyo's death, not a replacement for it — **both Chiyo and Ganta are dead before/during Tamarii's kill of Osamu**, leaving Tamarii as the only survivor of Squad Three by the time Sammy's team arrives. (Owner corrected an earlier misstatement that called Osamu "the sensei" — the roster is unchanged: **Ganta is sensei and dies; Osamu is the NPC genin teammate Tamarii kills**, per the existing staging below.) This removes Ganta's ch. 26 "silence becomes untenable" thread (§ step 2 below, "Ganta Kurogane's silence becomes untenable") as a living consequence — **that thread now needs to be resolved via Ganta's death rather than his ongoing concealment**; flag for whoever writes this scene to close it out (e.g., his death is itself what surfaces the interceptor-form knowledge, in his effects, in a report he'd already filed, in what he says with his last breath — pick one deliberately, don't just drop the thread).
   3. **Sammy's team converges physically, via the eastern-pass thread.** The station-keeper's ledger (`entities/npcs/allies.md`, `OGFile.md` ch. 36 § I) logged unattributed Akatsuki cloak traffic through the eastern pass — **steer Team 11 to pursue that lead toward the mountain-mine region**, the eastern pass and the contested mine sitting in the same corridor. **Timing is exact and mandatory, per owner instruction:** Sammy's team arrives **after Chiyo has already died** — they do not see that part — **and exactly when Tamarii kills Osamu.** They arrive mid-act or an instant before it completes, the same way step 3 originally staged "stumbles onto Tamarii killing Osamu, arrives mid-act, too late" — **that beat is now spent HERE, not at step 3.** Sammy tries to intervene and is too late, the same shape as the old step-3 spark, just moved up and now witnessed by his whole team rather than by Sammy in transit alone.
   4. **What Sammy's team actually has, afterward:** they know Tamarii by sight and by act — they watched him kill a teammate, moments after that teammate's own teammate (Chiyo) died. They do not yet know about Sharingan, Mangekyō, or Tamarii's lineage — none of that is visible in the act of a kill — but **this is no longer two strangers meeting cold at step 3.** Hoshiko, if her own death hasn't fired yet at this point, is present and reacts as the jōnin she is: contains the scene, does not let it become a five-way brawl, makes a real command decision about whether Squad Three's survivors (Ganta, Osamu is dead, Chiyo is dead — so just Ganta) are treated as hostile, contained, or left to their own chain of command. **Do not let Team 11 fight Tamarii here.** He is chakra-dead, freshly Mangekyō, and this is not step 3's sanctioned PC-on-PC fight — a premature clash here would spend the real fight cheap. Ganta pulling his own genin back, Hoshiko de-escalating, or Tamarii fleeing before anyone commits are all legitimate outs; pick one honestly in the scene rather than forcing a fight that hasn't been earned yet.

   **This does NOT replace step 3.** The scripted PC-on-PC fight (Sammy blinded, Tamarii's eyes taken, Gino's kill, Rin's transplant) still happens later, per the staging below — **but its spark changes, because the original spark (Sammy stumbling onto the Osamu kill) has now been spent here instead.** See the restaging note at the end of step 3.
   - **⚠ Sammy — HOSHIKO AMAGAI dies, because he let go of her to save Rin. He chose wrong.** (~2–3 chapters post-skip. **Owner ruling ch. 26: this replaces "Rin dies." Rin LIVES.**) His condition — forced into the exact choice his "Won't do" forbids, and failing anyway — is made **literal and physical**:
     - **He has both of them by the hand.** Two hands, two people, something going wrong — a collapse, a drop, a current, debris. Both are slipping. For a moment he is holding them both and it is working.
     - **⚠ THEN THE THREE-TOMOE SHOWS HIM RIN DYING.** His mature Sharingan gives him a genuine read a beat ahead — **he *sees* Rin's grip fail and Rin fall.** Not a vision of the future in the Mangekyō sense; the trained eye doing exactly what a trained eye does, one beat out, and it is **correct.** She *would* have died.
     - **So he pours everything into her.** Both hands' worth of strength, all of his attention, his whole body committed to the one he watched die. It works. **Rin lives.**
     - **And Hoshiko falls, because of it.** He didn't weigh two lives and pick — **he reacted to something he saw**, and the reacting is what killed his sensei. The eye that was supposed to make him fast enough is the thing that aimed him at the wrong person.
     - **⚠ This is the cruelty of it, and it is the whole point:** he was *right*. The read was true, the save was real, Rin is alive because of it. And it cost Hoshiko her life. He will never be able to call it a mistake and never be able to call it right.
     - **Rin sees all of it**, held up by the hand that let go of their sensei — and she will work out, quickly, that Sammy chose her because he saw *her* fall.
     - **⚠ Ordering — the Mangekyō opens AFTER, on Hoshiko's death, not on the vision.** The precognitive flash is his **three-tomoe**, a read, not a dōjutsu upgrade. The **Mangekyō awakens from the loss** — canon shape (Mangekyō comes *from* trauma, never before it) — with the usual berserk, instinct-driven loss of control.
     - **⚠ This seeds SA-1b exactly.** His Mangekyō ability is **combat precognition — the Long Look.** The very first time Sammy saw forward, he was right, and someone died for it. Every future use carries that. Do not state the connection on the page; let it sit.
     - The Mangekyō comes with a **berserk, instinct-driven loss of control** (canon MS: Sasuke post-Itachi, Obito post-Rin).
     - **⚠ The two guilts, and why they cannot comfort each other — play this for the rest of the campaign.** *Sammy's guilt is that he was right*: the read was true, he acted correctly on correct information, and it killed Hoshiko. There is no mistake to atone for, which means there is nothing to fix — every rationalization works perfectly and none of them help. *Rin's guilt is about worth*: she was the one he saw falling, the one he saved, and their sensei paid for it. She believes she was the wrong one to be worth that, and it curdles into trying to *become* worth it — reckless, overtraining, taking risks to justify her own survival. **Each one's comfort is an insult to the other's guilt** — "I'd do it again" confirms Rin was chosen over Hoshiko on purpose; "you should have let me fall" tells Sammy his one true read was the wrong thing to trust. The relationship **survives and is poisoned.** That is a longer, better thread than a grave.
     - **Team 11 loses its jōnin.** Sammy, Gino, and Rin are a cell without a sensei in a village still gutted post-Crush. Real consequences; play them.
     - **Sammy stays on the mission afterward** so Hoshiko's death is not for nothing — pure tenacity, exactly his character. **That is why he is out on the road for step 3.**
   - **Tamarii — Chiyo Tsurugi dies. He chose right and it didn't matter.** (A few chapters after Sammy's.) On a mission post-skip, Chiyo is **impaled** — pinned through by something structural (a spar, a spike, debris, a blade left in). Tamarii's three-tomoe sees it coming; **he cannot close the distance.** Not a reading failure — a *distance* failure, which is the one thing a Sharingan structurally cannot solve. **He gets to her, and she is already dying on the thing that went through her.** The Mangekyō opens there.
     - **⚠ The failed rewind.** His Mangekyō ability (SA-1c, the Second Cut) fires **in that moment, for the first time, uninvited** — and it **works.** The rewind lands. And **she is impaled again**, because the thing that killed her is still there and still in the way: the do-over buys him **a few seconds to speak to her**, not a rescue. He spends his first, unasked-for use of the most frightening power he will ever have on **a goodbye.** That is the trauma that seats the Mangekyō — not that he failed, but that he *succeeded* and it changed nothing.
     - **⚠ THEN HE KILLS OSAMU (owner ruling ch. 26 — both reasons at once).** Osamu **blames Tamarii for Chiyo's death AND intends to report the Sharingan.** It starts as a grief-fight between teammates and escalates into a threat Tamarii cannot allow to walk away — so he is **not purely defending himself and not purely silencing a witness; he is doing both, and cannot separate them afterward.** That is precisely why he can't cleanly justify it to himself, why he runs, and why the Akatsuki becomes thinkable. His fresh, barely-understood Mangekyō is in the mix and makes it uglier than he meant.
     - **He runs.** Missing-nin, alone, hunted by his own village. **He takes a pendant off Chiyo's body** — her sword-smith family's work, something planted in the timeskip (see TS-1) — and wears it. Keep the reason ambiguous: grief, a keepsake, he doesn't fully know. It matters in step 3.
     - His Mangekyō is **unstable** — heavy strain, short duration, rapid deterioration toward blindness with use. Between Chiyo and the fight with Sammy he has, realistically, **one Second Cut left.**
3. **The meeting and the fight — ⚠⚠⚠ FINAL RESTAGING, owner ruling ch. 41: fires next chapter (ch. 42), immediately following Hoshiko's death/Sammy's Mangekyō in the SAME chapter. Both players consenting. ⚠ REVERSED ch. 26: Tamarii takes Sammy's eyes first; Sammy's team leaves with Tamarii's.**

   **⚠⚠⚠ SUPERSEDES the ch. 36 "de-escalate, don't fight" ruling and the ch. 36 "spark is spent" note below — owner ruling ch. 41.** Play diverged from the ch. 36 restaging: Tamarii's actual convergence with Sammy's team never happened. Osamu's death (ch. 39) and Ganta's death (ch. 41) both fired with **no one from Team 11 present to witness them** — Tamarii fled alone, and Sammy's team's own ambush (ch. 40–41) happened on a separate stretch of road, unconnected. **The "witnessed murder" spark was never spent on Team 11 at all.** This means the ORIGINAL step-3 ignition is, in effect, restored and simply relocated: Sammy and Tamarii have **never met**. What ch. 41 changed is only the shape of *how* they meet — not via Sammy stumbling onto an Osamu-killing in progress (Osamu is already dead, days past), but as **two strangers, both freshly and unstably Mangekyō, both raw off a loss they caused by doing the right thing, crossing paths for the first time** — Tamarii mid-flight toward his father's house, Sammy mid-aftermath of Hoshiko's death. **Pick the actual collision honestly when writing it** — proximity, a chance encounter, both wounded and volatile — rather than forcing the old "witnessed killing" beat back in artificially. **Everything from "How the fight goes" onward — the burned Second Cut, the blinding, Rin's transplant, Tamarii's survival via the pendant — stays exactly as staged below.**

   *(Retained for reference — the ch. 36 note below no longer applies as written, since its premise (Team 11 already witnessed a killing) never came to pass in play:)*
   **~~⚠⚠⚠ RESTAGED, owner ruling ch. 36 — the original spark below is SPENT.~~** *(Void per the above — Team 11 witnessed nothing. The original cold-meeting spark, relocated, is back in play.)*

   **Original spark, RETAINED FOR REFERENCE ONLY — do not run as-written; see the restaging note above:**
   - **Why Sammy is there.** He stayed on the mission Hoshiko died on, to finish it. **On the way home, he stumbles onto Tamarii killing Osamu** — arrives mid-act, tries to intervene, and **is too late.** Osamu dies in front of him. So Sammy — who let go of Hoshiko days ago — watches a **second** person die that he could not reach.
   - **That is the spark. It is not mutual recognition — it is a witnessed murder.** Sammy is not fighting a stranger with matching eyes; he is fighting **someone he just watched commit a killing he failed to stop**, while his own failure is still raw. He has a *reason*, and it feels righteous, which is what makes what happens next worse. Tamarii, at his lowest moment — teammate's body at his feet, freshly Mangekyō, barely reachable — **cannot let a witness leave.** Both believe they are the one in the right.
   - ~~**Gino and Rin are with Sammy** (Team 11, on the mission together). They are present for what follows.~~ **⚠ STALE as of ch. 35 — Gino is Akatsuki, not traveling with Sammy's team.** Doesn't block the mechanics below: Rin already does the kill (§ GINO, REVISED, ch. 31 supersedes this regardless), so Gino's presence was never load-bearing for how the fight resolves. **It is Sammy and Rin at this fight, not Sammy/Rin/Gino.**
   - **How the fight goes:**
     1. Sammy, with his weeks-old Mangekyō he cannot control, **gets on top** — drives Tamarii down, battle-damaged and chakra-dead as he already is, and **moves for the finishing blow.**
     2. **Tamarii burns his last Second Cut.** It **works** — the one time the rewind saves him. The moment un-happens; the finishing blow never lands. Instead, in the re-run, **Tamarii slashes out both of Sammy's eyes in a single stroke.**
     3. **Sammy staggers back, blind, screaming.** He never sees anything after this — he only **hears** it.
     4. **⚠⚠ VOID — RIN KILLS TAMARII (owner ruling, ch. 31). RF-2 IS CUT. See § GINO, REVISED at the end of this file. The superseded text follows for reference only:** ~~**GINO KILLS TAMARII — with a NEW offensive technique, NOT his Chains (owner instruction, ch. 26).**~~ His Chains awakened back in the **timeskip** and they **hold; they never kill.** So when Sammy is blind, screaming, and a breath from death, binding is not enough and **something else comes out** — **RF-2, the Barbed Anchor** (full spec in § GM-Private Reserved Forms below). A single rigid barbed spike of chakra-forged metal driven along one line, punching through and anchoring: his sealing craft pointed at killing for the first time.
        - **No warning, no name.** He reaches for something that will stop Tamarii and *this* answers.
        - **He does NOT out-duel a Mangekyō user.** Tamarii is already on his knees — chakra-dead, Mangekyō strain, a fresh slash-wound, unable to stand. The spike finishes **a man who cannot fight back.** Chest or throat.
        - **It is not a victory and Gino does not get to feel like one.** The first time his hands kill, and it is an execution, not a duel.
        - **Cost:** Severe — **~30 CP to erupt**, and it tears going out; his own network takes the barb's shape on the way through. Leaves him toward Strained/Critical and physically hurt. Not repeatable in the same fight.
        - **⚠ It does not become his baseline.** Theoretical→Developing at best afterward, and it stays rare — a thing he can do and is frightened of doing. **The bitter shape of it:** he chased a bloodline his whole life to be the strongest, got the Chains through a bond instead — and then found out the thing that actually kills was never the chains at all. A door that does not close.
     5. **Rin does the transplant, in the field, now.** Sammy's eyes are gone — cut out, not recoverable. So she takes **Tamarii's eyes** off the "body" and puts them into Sammy. She is a chakra-flow reader doing eye surgery in the dirt, in a panic, carrying survivor's guilt about not being worth Hoshiko's life — **this is her trying to be worth it.** It also makes her permanently complicit.
     6. **They leave the instant it's done.** Nobody confirms the kill. They leave because they are **children in shock** — Sammy blind and screaming, Rin's hands bloody, Gino having just killed someone — **not** because they are professionals. Say that on the page. They go straight home to Konoha.
   - **⚠ Tamarii does not die.** Close to it — but **Chiyo's pendant heals him** (planted in the skip; established as more than a keepsake). It keeps him alive; **it does NOT restore his eyes** — those were cut out and are gone. He wakes later, blind, abandoned, believed dead. **He infers Sammy took his eyes** — never saw it, can't prove it, is certain. That certainty is what he carries into the Akatsuki.
   - **⚠ Sammy knows the truth — he heard all of it.** On the ground blind, he heard Gino kill someone and heard Rin decide what went into his skull and whose eyes they were. He never saw any of it and **knows every part of it.** He cannot ever tell himself he didn't. No one lied to him; that would have been kinder.
   - **⚠ Culpability, both sides.** Sammy went for a killing blow on a downed opponent and has a Mangekyō he chose to keep using — he is **not** an innocent who lost control. But he was also stopping a murderer and got blinded for it. **Neither boy is villain-coded and neither is absolved.** The story Sammy will tell if anyone asks — "I was stopping a killer" — is true enough to live with and not true enough to be clean.
   - **⚠ RIN KEEPS SAMMY'S SLASHED-OUT EYES.** After the transplant, she **recovers Sammy's own cut-out Mangekyō eyes from the ground** and preserves them. Field triage at its most horrifying — she has just put a dead boy's eyes into her teammate and now pockets the pair she took out. **This is what makes EMS possible later** (step 3b); without it Sammy is Kakashi — a transplanted Mangekyō, never Eternal. She may or may not explain why she did it; "I wasn't leaving any part of you out here" is enough.
   - **EMS does NOT resolve here.** Sammy has **Tamarii's Mangekyō pair transplanted in** — he can see, he has a Mangekyō, it is **not** Eternal. That is step 3b.
3b. **EMS — a later, deliberate procedure back in Konoha.** Canon condition: **two Mangekyō pairs, close blood relatives.** Both halves now exist because Rin kept the first pair —
   - **Pair #1: Sammy's own Mangekyō eyes**, slashed out on the road, recovered and preserved by Rin.
   - **Pair #2: Tamarii's Mangekyō eyes**, currently in Sammy's skull.
   - **The two are 3rd cousins** — both branch-line Uchiha. Available in-story as the blood-relative explanation if anyone needs it; not a required reveal.
   - **Timing:** chapters later, not immediately. It is a **scene and a procedure**, not a level-up — someone competent has to do it, in a village with no Uchiha left to consult, on a genin whose eyes are already someone else's. Who performs it is an open question worth answering deliberately.
   - **What it grants:** exactly SA-1b's ability **A** (degradation removed) and **B** (the once-per-fight *flinch*). **It does not raise his tier.** Every SA-1b cap stands.
   - **⚠ GM-PRIVATE — the EMS mechanism never appears in a chapter.** On the page it is a procedure and an aftermath; the two-pairs bookkeeping is GM-only.
4. **✅⚠ PARTIALLY FIRED — ch. 44 § II. Tamarii goes home blind — and the father is there.**
   - **What ch. 44 DID deliver:** the nine-day blind walk home; Yuriko's reaction; **the Senju reveal itself, spoken plainly by the father** (*"I'm a Senju. Your mother is an Uchiha. You're both."*); the real reason for the elopement cover (**a child of both clans is not raised, he is *kept*, somewhere safe, where he's useful**); **Yuriko revealed — to Tamarii, in one syllable — to have known throughout**; and Tamarii's furious *"the big secret is a **surname**?"* rejection of it.
   - **What ch. 44 DELIBERATELY DID NOT deliver, and is still ahead:** **the theft is named but not described** — the father ends the chapter having crossed the room to a **box that has been in the house Tamarii's whole life, rationed fifteen years, nearly empty**, having said it is *what I did to keep your mother alive*, **and having not opened it or said what is in it.** No pill administered. No surgery. No Izanagi. No Indra pattern. No mention of Hashirama's name. **"Rinnegan" not said, per this step's standing instruction.**
   - **⏸ The box is the live prompt.** It opens on **Tamarii's own decision**, not on GM fiat. The three routes offered on the page — *demand it open now* / *ask about Yuriko first* (which routes the answer through **her**, not him, and is the darker version) / *tell them what he did on that road first* — each change who narrates the rest of this step. Take whichever he picks and run the remainder of step 4 from there.
   - **Original staging, still authoritative for everything after the box opens:**  A few chapters of coping: sightless, his sword game gutted, the one thing he was best at taken, and a village he can't go back to. **The father has already returned during the timeskip** (see TS-1) — so this is not a stranger arriving on cue; it is a man who has been back in his son's life for a while, being asked for the first time to explain himself. This is where the **Senju reveal** lands: what he is, why they ran (**he stole Hashirama-cell material out of Konoha ~15 years ago** — the elopement was the cover), and how dangerous Senju + Uchiha in one bloodline is to anyone who knows the old history. **Do not say "Rinnegan" here.** Let the dread be about the combination.
5. **The sacrifice — Tamarii's Rinnegan (≈5 chapters after his Mangekyō).** Three things happen in order and the order matters:
   - **The pill.** The father administers **one of his last stolen Hashirama-chakra pills** — **not to restore sight.** Tamarii's sockets are ruined and he is rejecting/dying; the pill is what makes him **survive the surgery**. Hashirama's chakra *colonizes* (canon), so it saturates him. **The father does not know what this will cause** — or he does, and that is a much darker read available to you.
   - **The surgery. The father performs it himself.** No village hospital, no bought-off medic — a family hiding two stolen Konoha bloodlines cannot walk into a Kumo clinic. **He is the surgeon**, which is one more thing about him that does not add up for a man who claims to be nobody.
   - **⚠⚠ THE PARENTS' CHAPTER — a full chapter, placed BETWEEN the surgery starting and Tamarii waking (owner instruction, ch. 26).** Do not compress this into exposition inside the transplant scene. **Tamarii goes under, and the chapter leaves him** — he is unconscious, so the POV can leave without breaking, and the reader gets the entire history in one piece **immediately before the Rinnegan lands.**
     - **What it covers, in order:** Konoha, ~15+ years ago. Who the father was in the Senju line and how close to Hashirama's it really ran. Who Yuriko was in the Uchiha. How they met across the clans' enmity. **The theft** — what he took, why, what he thought it was for, and what it cost. The flight from Konoha and why "we eloped" became the story they told. Kumo, the years of hiding, the registrations without clan names.
     - **⚠ YURIKO'S INCARNATION IS IMPLIED, NEVER STATED (owner instruction, ch. 26).** The chapter must **never** say "Indra," "incarnation," "transmigration," or name the system. What it does instead is **show the pattern** and let a canon-literate reader recognize it: she and the father were **rivals first** — drawn to each other as opposites, matched, unable to leave each other alone, generations of Uchiha–Senju enmity running through two specific people who could not stop circling one another. That is the Hashirama/Madara, Naruto/Sasuke shape. A reader who knows sees it; a reader who doesn't reads a love story that started as a rivalry. **Both readings must work.** Other permitted hints, all deniable: she was *categorically* better than her peers in a way nobody could teach; old Uchiha watched her with something like recognition; something in her ran hotter than her blood accounted for. **Never confirm any of it.**
     - **The centerpiece: Yuriko's Izanagi.** Pregnant with Tamarii, a fatal wound, and an eye that could cast it **only because the father's stolen Hashirama material was already in her.** Show the death — she genuinely dies. Show what it cost: **one eye spent, and something gone out of her that neither of them can name.** *(Indra's chakra departing is the truth; nobody in the room understands it that way. Do not have a character explain the transmigration system. Play it as an absence — she came back **wrong**, or emptier, and they have lived with that for twelve years.)*
     - **The father's absences make sense here.** Where he actually goes, why he is always overdue, what he has been doing with a finite supply of the most valuable contraband in the world.
     - **Whose POV:** either parent, or both across the chapter. Yuriko is the stronger choice if you want the Izanagi to land — she is the one who died.
     - **⚠ Still do NOT say "Rinnegan," and do not name Indra/Ashura as a system.** The chapter's job is to make the reader understand **exactly what is in that boy's blood** while the surgery runs — so that when he opens his eyes at the end, the reader gets there a half-second before Tamarii does. That gap is the whole payoff.
     - **End the chapter on the surgery still in progress** — or on Yuriko in the present, blind, waiting. Then the next chapter is him waking up.
   - **The eyes.** The **mother gives both of her remaining eyes** — Uchiha eyes that grew under Indra's chakra. Set into an Ashura-saturated body, they briefly read as an **EMS**, and then **resolve past it into a Rinnegan as he wakes.** Nobody planned this. Per `canon-exceptions.md` #6, **the Rinnegan consumes the Hashirama charge entirely — Tamarii gets no Wood Release from it** (that is the separate, later, father-taught arc, `#10`).
   - **⚠ THE MOTHER SURVIVES — owner ruling.** She is **completely and permanently blind**: one eye spent on Izanagi years ago, both remaining eyes given to her son. A former incarnation of Indra who cannot see. **Keeping her alive is the harder, better version** — Tamarii lives with what she did rather than merely mourning it, and she remains a living security risk who knows the entire story (the theft, the pills, the Izanagi). Do not kill her here to raise the stakes; the blinding *is* the stakes.
   - Near-death-tier / irreversible-cost beat per `rules/progression.md` § "Awakenings" — never a training result, never on request.

**Guard rails.**
- **The fight is consented, not a twist sprung on a player.** Both players are in. If at any point either player wants out, the arc stops and this section is renegotiated — do not force a blinding or an eye-theft onto a player who has changed their mind.
- **Sammy's EMS — what he gets (REVISED ch. 26).** Sammy has **only the Sharingan line to master** — no second dōjutsu, no elemental exotica competing for his training time — so his eye work goes *deep* rather than wide.
  - **Base Sharingan, fully mastered:** copy ability, motion prediction, chakra perception, genjutsu casting and breaking, and the inherited interceptor forms **finally complete** (the "half a system built for an eye he doesn't have" thread closes).
  - **His own Mangekyō ability:** **combat precognition — the Long Look** (SA-1b ability A).
  - **The ability from Tamarii's stolen eye:** **the flinch** (SA-1b ability B) — the once-per-fight one-exchange undo.
  - **EMS also removes the degradation** — he can use the Long Look often without going blind. That is the whole reason the eye-theft happened, and the guilt never leaves.
  - **Susanoo — NOT gated.** Every MS user has one; Sammy's grows **faster and further than Tamarii's** precisely because Sharingan is his sole focus. **His ceiling is a full / perfect Susanoo** (armored humanoid), reached by ordinary training across the campaign — no endgame lock, no catastrophic-cost wall like Tamarii's Tier 3. Early on it is still a fragment (ribcage / an arm / a blade) and chakra-expensive; it climbs the ladder (fragment → ribcage → skeletal → armored) at a *normal* training pace, ahead of Tamarii's.
  - **What he does NOT get:** **Amaterasu / Blaze Release / Kagutsuchi** (Sasuke's — not "base MS"), **Kotoamatsukami** (Shisui's), **Izanagi / Izanami** (forbidden, eye-cost), **Kamui** (Obito's / Kakashi's space-time). His MS toolkit is precognition + the flinch + Susanoo, full stop.
  - The slow moral corruption of MS/EMS overuse is available as a later burn — not the origin.
- **Not inflated — Tamarii (at genin-to-chūnin scale, which is where he stays until the campaign's final arc).** His unstable Mangekyō ability is the outcome-changer, **SA-1c** — a few uses per eye ever, spent fast: **one on Chiyo's failed rewind, one on Sammy.** His Rinnegan (step 5) is first-form: unstable, draining, limited — Tier 1 + Tier 2 in SA-1a. **Tier 3 (full gravity manipulation, area effects, Chibaku Tensei, landscape-scale devastation) is real and his, but hard-gated to the endgame** — unreachable before the final arc, no matter what, and catastrophically costly even then.
  - **⚠ The cap is re-justified, not weakened.** Per `canon-exceptions.md` #6 the mechanism is now *pristine* (Indra-charged eyes into an Ashura-saturated body, the Nagato configuration) and the Rinnegan is **naturally awakened — no built-in drawback.** So the limiter is not the eye. It is **the body**: Nagato at full Deva Path was frail and fed by the Gedō Statue; Madara needed Hashirama's flesh and then the Ten-Tails; Tamarii is a teenager with a genin-scale chakra system. Reaching Tier 3 is a **whole-campaign progression**, tracked GM-private, never promised to the player as a reward.
  - **⚠ Tamarii's Susanoo — same gate as Tier 3, and DELIBERATELY BEHIND SAMMY'S.** His *ceiling* is a full/perfect Susanoo, but only via the same endgame-only, whole-campaign gate as the Tier 3 gravity work — **never before the final arc.** Before then: a **fragment at most** (a spectral forearm and blade, seconds, enormous cost — a blind boy throwing up one ghost-arm because everything else is gone). **The reason is in-fiction and worth playing:** Tamarii is splitting his training across a Rinnegan, gravity work, rebuilding his blade game blind, and a new nature — while **Sammy has only the Sharingan to master.** So Sammy's Susanoo outpaces his badly for most of the campaign, and Tamarii's only catches up at the very end, if at all.
  - Every other cap in SA-1 / SA-1a / SA-1b stands exactly as written. Until the final arc, Tamarii fights at the same scale as the rest of the party.
- **The −50% cost override (`canon-exceptions.md` #9) is a CP discount only.** Every cap, cooldown, limit, failure mode, and staging note in SA-1 / SA-1a / SA-1b / SA-1c stands as written. It does not loosen the power ceiling for these two or anyone else.
- **Timing (REVISED ch. 26 — supersedes the old ch. 25/27–29/30 chapter numbers).** Sequence, not calendar:
  1. **Step 0 — the timeskip.** Both base Sharingans awaken as scenes *in* the skip and train to a **stable three-tomoe**. **No Mangekyō in the skip for either of them.**
  2. **Sammy's Mangekyō** — ~2–3 chapters post-skip. Rin dies.
  3. **Tamarii's Mangekyō** — a few chapters after Sammy's. Chiyo dies; the failed rewind; he kills Osamu; he leaves Kumo.
  4. **The fight / eye-theft** — a few chapters after that, with Tamarii battle-damaged and alone.
  5. **Senju + theft reveal** — a few chapters of blindness first.
  6. **The pill, the surgery, the Rinnegan** — ≈5 chapters after Tamarii's Mangekyō.
  
  **Steps 2–6 are load-bearing and will need 8–12 chapters minimum to breathe.** Commit to that now rather than compressing them mid-arc.
- **Step 0 is a real gate, not a script.** Each awakening fires when the story genuinely produces a desperate, emotionally-peaked moment inside the skip — "real-and-peak only" from the sheets still applies. It is shown as a scene, not asserted in a summary line.
- **⚠ OPEN THREADS THIS ARC CREATES — decide in play, do not leave unaddressed.** Logged here because each one is a hole a reader will find:
  - **The war crime, and how Sammy walks.** A Konoha shinobi took a Kumo genin's eyes — this is the Hyūga Affair with the roles reversed, and Konoha *gave up a head* over that one. **Sanctioned resolution (owner, ch. 26): Konoha never officially learns it was Sammy.** Tamarii, blinded and running, cannot give a coherent account; the only Sharingan Kumo knows of is **Sasuke Uchiha**, and no one outside Konoha knows a second, off-rolls Uchiha exists. So Kumo's complaint names the wrong man or no man, and Konoha investigates a crime it believes it is clearing. Consequences to actually play: a real diplomatic incident; **Sasuke under a suspicion he cannot disprove**; Sammy **never punished**, which is worse for him than being caught; and **anyone who connects him to it holds a weapon over him for the rest of the campaign.** It also sharpens Tamarii's Akatsuki turn — the village that owed him justice delivered none.
  - **Ganta Kurogane's silence becomes untenable — ⚠⚠ SUPERSEDED, owner ruling ch. 36: Ganta dies in the mountain-mine engagement (see step 2's "2a" note above).** He recognized the interceptor forms in ch. 1 and covered for Tamarii, and the original plan was for that concealment to become a live, unresolved decision he'd have to answer for. **That no longer happens — he doesn't live to answer for it.** Whoever writes the mine fight needs to pick a real, deliberate way for his knowledge of the interceptor forms to surface anyway rather than just vanishing with him (options: his death is what exposes it — Kumo finds it in his effects/report; he says something with his last breath; it stays buried with him and Kumo genuinely never learns Ganta knew, which is its own choice). Don't default to silence by omission.
  - **Whether Chiyo's death buries the Uchiha secret or exposes it.** She was read-in and sworn (ch. 6). Her dying is a fork: the secret dies with her, or her death is what drags it into the light. Pick deliberately.
  - **The father's stash.** Concentrated Hashirama-cell material is the most valuable contraband in the shinobi world — **Orochimaru (armless, post-Crush, hunting exactly this kind of solution), Danzō, and Kabuto all want it.** A stash surviving 15 years in Kumo unfound needs a reason, and post-Crush the pressure on it goes up sharply.
  - **The household after step 5.** A completely blind ex-Indra incarnation, a fugitive thief with contraband Senju material, and a teenager with a Rinnegan. **Kumo will notice a genin's mother going suddenly blind the same week her son's eyes come back.**
  - *(Tamarii joining the Akatsuki shortly after step 5 is the owner's stated intent and needs no GM note here.)*
- **⚠ RIN KAJI — DO NOT KILL HER FOR STEP 0 (owner instruction, ch. 8).** Sammy's *base* Sharingan (step 0) must **not** be triggered by Rin's death. It fires on a desperate fight, his tenacity breaking against a wall, fear for a teammate at genuine peak — **danger, not a corpse.** During this arc / the Konoha Crush, **Rin is put in real danger** — captured, cut off, badly hurt, hostage, a hair from dying — and Sammy's terror for her can be the emotional peak that opens the first tomoe. She survives step 0. Her being endangered and Sammy being unable to reach her in time is exactly the "his 'Won't do' pressed to the edge" beat — but at step 0 he *does* manage to save her (or someone else does, or she saves herself), and the eye opens from the fear, not the loss.
- **⚠ RIN KAJI DOES NOT DIE — SUPERSEDED ch. 26.** The earlier ruling naming Rin as the death that fires Sammy's Mangekyō is **withdrawn by the owner.** The step-2 death is **Hoshiko Amagai**, and **Rin is the one Sammy saves** — he lets go of his sensei to keep his grip on her. **Rin survives the whole arc**, carries the guilt of having been chosen, and performs the field transplant at step 3. Do not kill her; she is worth more alive and damaged than dead, and she is still available to spend much later if the story ever earns it. The Sammy↔Rin relationship still has to be load-bearing by step 2 — not so a death lands, but so **the choice is real** and the poisoned aftermath has something to poison.
- **Check this section before writing any Sammy- or Tamarii-spotlight chapter from ch. 8 on**, and note progress in the current `chapters/state-at-N.md` "Open Threads" as a GM-private line (mark it `[GM-private]`).

**Baseline abilities at Tamarii's Rinnegan.** Full toolkit is **SA-1a** below (three tiers). Short version: throttled canon passives (chakra perception — his eyes now — technique comprehension, natures opening slowly); two bespoke abilities from step 5 (**Afterglow**, inherited off his mother's Mangekyō; **Push / Pull**, person-scale Deva Path); and a **Tier 3 ceiling — full gravity manipulation up to landscape scale, plus a full Susanoo — gated to the campaign's final arc only** and reached by whole-campaign training. Naturally awakened, so he can open and close it at will. The canon Six Paths as named techniques are not on the table before the endgame.

**Consent note.** Recorded here so a future GM does not treat the PvP as off-limits or as something to soften: the campaign owner (Sammy's player) and Tamarii's player have both agreed to this arc — Sammy awakening Mangekyō, taking Tamarii's eyes, unlocking EMS; Tamarii permanently blinded, then receiving his mother's eyes and the Rinnegan. It is scheduled, not optional, unless a player withdraws consent.

#### SA-1b — Sammy's Mangekyō / EMS ability: combat precognition (working name: *the Long Look*)

Sammy's Mangekyō does one thing: for a held moment, he **sees forward in time along his own line of sight** — every visible body's next actions playing out before they happen, so a fighter who could only ever "read one exchange" now reads the whole exchange in advance. His existing tell — *full stop, then everything at once* — becomes literal: the stop is him looking.

- **Core mechanic — the cost scales with how far ahead he looks.** The player sets the look-ahead depth; the cost is not flat. Rough scale (tune in play against `rules/chakra-tracking.md`):

  | Look-ahead | CP to open | Per-exchange to hold | Recoil after |
  |---|---|---|---|
  | **~1 exchange (a beat)** | 3 | 2 | vision swims 1 exchange |
  | **~2–3 exchanges** | 6 | 4 | vision swims 2–3 exchanges, headache |
  | **~a full fight's worth (5+ exchanges)** | 12 | 6 | half-blind rest of the chapter; migraine into the next; risk of a real vision injury if repeated |
  | **beyond that (minutes; events, not just moves)** | **never available** — permanent ceiling, not a locked tier | — | — |

  Deeper looks are also **less certain** — one beat ahead is near-exact; five exchanges ahead is a branching best-guess that decisions (his own included) can invalidate mid-look. The further out, the blurrier and the more it costs to keep resolving. **At Mangekyō he can barely reach the 1-exchange tier**; the 2–3 and 5+ tiers open across later arcs as he masters the eye, and should always hurt. The "minutes / events" row is a **permanent ceiling**, never reached. The −50% is a **cost** change only — the recoil and the vision-injury risk are unchanged.

- **Hard limits.**
  - **Line of sight only.** Nothing outside his vision cone, nothing behind him, nothing through smoke/walls/genjutsu. Blind him — or make him look away — and it is gone.
  - **It shows, it doesn't act.** He still has to physically make the counter. Against someone faster or stronger, knowing the strike is coming doesn't mean he can stop it — it means he knows how he's about to lose. Great with the interceptor forms (which are built for exactly this); near-useless when he's simply outclassed.
  - **No stacking with the deep look.** He can't hold a long look and fight at full output — the deeper the look, the more his actual body lags, slurs, telegraphs.
  - **Can be poisoned.** A feint, a clone, a delayed technique, or a genjutsu in his cone feeds the look false data and he commits to the wrong counter. Smart opponents who learn he has it will bait it.
- **Failure modes.** Opening a depth he can't afford still burns the CP and gives him only a smeared half-second. Pushing a deep look while already Strained/Critical is a collapse gamble and can leave a lasting vision defect (a permanent blur, light sensitivity, a dead patch) — injuries persist per `rules/house-rules.md`. Pre-EMS, every use also walks his eyesight down the canon Mangekyō degradation track.
- **EMS abilities (SA-1 step 5 onward).** Two things resolve when the EMS forms:
  - **A — degradation removed.** EMS ends the permanent eyesight loss from ordinary Long Look use, softens the recoil (swims shorter, headaches milder), and steadies the mid-depth looks so they read sharper. This is the core upgrade and the whole reason the eye-theft happened — he can now *use it often* without going blind, and the guilt that comes with that never goes away. It does **not** widen the Long Look itself: line-of-sight is still permanent, and "minutes ahead / events rather than moves" stays off the table. *(The deepest **5+ exchange** tier does open to him over later arcs as he masters the eye — it is the top rung of the table above, not a locked one. It should always hurt.)*
  - **B — the *flinch* (from Tamarii's inherited eye).** Once per fight, Sammy can make the future he just saw *not happen* for a single exchange — a hard reset of one action, his or an enemy's, in the last beat or two. It is precognition turned into a one-use undo. **Hard caps:** once per fight, exactly one exchange, cannot chain, cannot be used two fights running (the inherited eye needs the gap). **Cost:** high flat CP — Strained-band minimum after the −50% override — plus it burns a sliver of permanent Mangekyō hold-duration each time, canon-style, so it is a handful of uses ever, not a per-fight staple. The enemy still gets to react to the do-over; a smart opponent can bait it or punish the reset. This is the mirror of Tamarii's own outcome-changer (below) — the same idea sitting on both sides of the stolen eye.
- **Why it's his.** It completes the half-a-system his sheet already describes — the interceptor forms "built to pair with a Sharingan he doesn't have." He gets the reading the forms were designed around, but through a stolen eye and at a body-and-conscience cost, not as a birthright. A counter-fighter's dōjutsu for a counter-fighter.
- **Staging.** At Mangekyō (~ch. 25) he can barely reach one beat ahead and it costs him badly; the deep looks arrive across later arcs and should always hurt. Never let it become a flat "auto-dodge" — the line-of-sight limit, the "sees but can't always act," and the bait vulnerability are what keep it honest.

##### SA-1b (appearance) — what Sammy's eyes actually look like

*GM-private, same discipline as the rest of SA-1 — this never goes in a visible chapter setup, options list, or status block. Use it when a scene is close enough to see his face and the eye is open, and only once the arc has reached the beat in question. Written to match the mechanics above, not to add new ones.*

**Three-tomoe base (already awakened, pre-Mangekyō).** Ordinary Sharingan — deep red iris, three curved tomoe evenly spaced on the ring, crisp black. Nothing sets it apart from any other three-tomoe Uchiha eye. When he holds it a long time the white takes a faint bloodshot cast at the outer corner and the lower lid darkens — the visible edge of the concealment cost, the thing Hoshiko spent three years making sure nobody saw.

**The Mangekyō pattern (SA-1 step 1 onward).** When the Mangekyō opens over Hoshiko's death, the three tomoe *pull*: they stretch out of their curl and run together toward the centre, and what settles is —

> **A three-spoke pattern like a slow camera shutter caught half-closed.** Three broad tapering blades sweep out from the pupil, all curving the same way, each thick at the rim and drawn to a fine hooked point near the centre, so the black leaves a narrow triangular gap of red at the middle that never quite shuts. The whole figure looks *stopped mid-rotation* — an iris diaphragm frozen on its way closed. It is deliberately the same silhouette as his combat tell (**full stop, then everything at once**): the eye looks like a shutter pausing because that is exactly what the Long Look is — a held frame.

- **It is not symmetrical the way Sasuke's or Itachi's are.** One of the three blades is visibly longer and more hooked than the other two, so the eye reads as slightly *off-balance* — wound one notch past centre. That asymmetry is intentional: it is a counter-fighter's eye, built around being a half-beat ahead rather than around a clean design.
- **Both eyes, together.** Sammy's Mangekyō opens in **both eyes at once** — it fires on Hoshiko's death, and a grief-triggered Mangekyō is a both-eyes awakening (canon: Itachi, Shisui, Madara all woke both on a loss; the single-eye cases are the ones driven by something narrower). The same three-spoke shutter appears in each, mirrored left-to-right. Both carry the Long Look; the degradation track below runs on both together.
- **Colour under strain.** At rest the Mangekyō sits on the usual deep red. While a Long Look is *held*, the red brightens toward a hot ember-orange from the pupil outward and the black pattern looks almost backlit — the deeper the look, the further that glow spreads across the iris. On the deep-look recoil (half-blind the rest of the chapter) the colour drains the other way: the red goes flat and greyish, a coal that has gone out, until it recovers overnight.

**The degradation track (pre-EMS).** Every ordinary Long Look walks his eyesight down the canon Mangekyō path, and it should read *on his face* before it is ever a mechanical line item:

- **Early:** the eyes look permanently tired. A red rim that never fully clears. He squints at distance and pinches the bridge of his nose without noticing.
- **Mid:** a faint constant blur he stops mentioning. Bright light makes him flinch and turn his head. Reading a mission scroll takes him longer than it should and he covers for it.
- **The pattern itself dulls** — the crisp edges of the three blades soften and go ragged, the hooked points blunt, and the not-quite-closed gap at the centre widens, as though the shutter is losing its spring. A jōnin who knows Mangekyō degradation on sight (there are a few in Konoha) would clock it instantly — its own thread.

**EMS (SA-1 step 5 onward).** When **both** of Tamarii's transplanted Mangekyō eyes take and settle into an Eternal Mangekyō, the pattern **resolves and steadies**:

> **The pattern resolves and locks.** Sammy loses both of his own Mangekyō eyes when Tamarii blinds him (one stroke, both eyes — SA-1 step 3); Rin sets **both of Tamarii's Mangekyō eyes** into the empty sockets in the field. When they take and settle into an Eternal Mangekyō, the borrowed pattern and the after-image of Sammy's own overlay into a single sharper design worn in **both** eyes — the three blades now **even**, the off-balance longer blade brought into line with the other two, the hooked points crisp again, the centre gap a small exact triangle of red that holds its shape instead of drifting. It reads as *finished*: the wound-one-notch-past-centre look is gone, and what is left is a still, balanced version of the same shutter, identical in both eyes. Anyone who knew his old Sharingan — the deep-red three-tomoe, or the raw pre-theft Mangekyō — can see at a glance that these are not the eyes he had.

- **The degradation reverses on the face, slowly.** Over the arc after the transplant the permanent red rim fades, the light-sensitivity eases, the constant blur lifts. He looks *rested* for the first time in the campaign — and knows precisely whose eye bought him that, and never stops knowing.
- **The flinch (ability B).** When Sammy spends the once-per-fight flinch, the EMS pattern **snaps a few degrees backward** — the whole three-blade figure counter-rotates in one short jerk, a shutter kicked back open a notch — and for that one exchange the not-quite-closed centre gap flares wide and bright before clamping down again. A single visible tic, over in under a second. Anyone who has seen it before learns to watch for that backward kick, which is part of how a smart opponent baits or punishes the reset.
- **Deep Long Look at EMS.** The held-look ember-glow is still there but *steadier* — it comes up smooth instead of flickering, spreads evenly, and drains back without the dead-coal grey. The look still costs him; it just no longer visibly cooks the eye.

**⚠⚠ OWNER OVERRIDE, ch. 43 — Tamarii gets a tiny, one-time, unstable FIRST FLICKER of Susanoo now, at the Sammy-meeting.** This supersedes the ch. 41 "hard no, not until step 5+" ruling for this one specific, extreme-duress instance only — it does NOT open the Rinnegan-tier Tier 3 Susanoo path early, and does NOT make Susanoo a repeatable tool for Tamarii going forward. Use the **same "first manifestation" stage below** written for Sammy — "a flicker of ribcage only, one side, gone in a breath, no real colour, just a translucent shimmer" — applied to Tamarii instead, born of raw peak emotional overload (grief, exhaustion, a fight he can't otherwise win) rather than trained progression. **Treat it as a single-use, involuntary, terrifying thing that happens TO him, not a technique he commands** — it should cost him hard (push him further into Exhaustion, leave him unable to do it again for a long time) and should not resolve the fight by itself. Full Tier 3 Susanoo growth for Tamarii still does not begin until SA-1 step 5+, unchanged.

**Susanoo (ungated for Sammy — normal training curve to a full / perfect ceiling).** Sammy's Susanoo grows the ordinary way and stays **ahead of Tamarii's for most of the campaign** (SA-1b, Guard Rails). Appearance staging, so a GM can pace it visually:

- **First manifestation (post-EMS, early):** a flicker of ribcage only — a half-formed cage of lines around him, one side, gone in a breath. Cracks and re-forms. No real colour, just a translucent shimmer in the air.
- **Ribcage → torso-and-one-arm:** it holds now — skeletal ribcage and spine, then one arm with a hand, in a **cold pale blue** that runs brighter along the edges. Enough to block a blow or throw one.
- **Half-body / skeletal humanoid:** ribs, both arms, a skull-like head over his own, the lower body still trailing into nothing. It sits here a long stretch — a Kakashi-tier partial.
- **Full armoured Susanoo (later arc):** a complete humanoid warrior around him — plated, a face-plate with one fixed expression, and a weapon that is **an extension of his fighting style, not Sasuke's**: a long thin blade, or a drawn bow firing plain arrows of Susanoo light — something a counter-fighter would carry. The colour deepens from pale blue toward solid cobalt as it completes.
- **Perfect Susanoo:** the towering fully-realised form, a mountain-scale armoured giant. Ungated for Sammy, so it is a late-campaign achievement earned on the training curve rather than an endgame gate — but it still costs him hard to raise and sustain, and it is never a repeatable move.
- **Never:** black flame on the blade or armour, a Kagutsuchi shield, or Yasaka-bead payload on the arrows (that is Sasuke's — Sammy's arrows are plain light). Keep the palette blue-to-cobalt and the weapon honest to his kit. No Amaterasu, ever (SA-1b).

#### SA-1c — Tamarii's Mangekyō ability: the outcome-changer (working name: *the Second Cut*)

Tamarii's unstable Mangekyō does one thing, and it is frightening: once it fires, **one specific event from the last few seconds is undone and re-run once.** A cut that landed, a technique that connected, a step he took or didn't — that single moment is rewound and gets a second attempt. It is not "he wins": it is one moment, one do-over, and the other fighter gets to react to the change.

- **Cost.** High flat CP — **Strained-band minimum** even after the −50% GM override in `canon-exceptions.md` #9 — **and** each use permanently burns a sliver of his Mangekyō hold-duration (canon Mangekyō degradation). That non-CP cost is **not** reduced by #9. Net effect: a **handful of uses per eye, ever** — not per fight, ever. Before the eye-theft he realistically gets **one or two**.
- **Cooldown.** Once per fight, hard. Not a timed cooldown — a whole encounter. Two uses in one fight is not on the table at this scale regardless of CP.
- **Hard limits.**
  - Only an event **he personally witnessed**, and only within the **last few seconds** — no rewinding a decision from earlier in the fight, nothing off-screen, nothing he didn't see.
  - **Cannot undo a death.** If the event already killed someone (ally or enemy), it is out of reach — no resurrections, no "take back the killing blow."
  - The re-run is a **fresh roll, not a guaranteed better result** — the do-over can go worse. And the opponent, having just lived it once, can read it and punish the reset.
  - Unstable-Mangekyō strain applies on top: using it while already Strained/Critical is a collapse gamble and accelerates the slide toward blindness.
- **Why it's his.** His whole identity is "solves each exchange as a thing to be solved rather than repeated" and "won't fight with someone else's technique — if he can't make it his own, he won't use it." The Second Cut is that pride weaponised: the one exchange he *couldn't* solve, handed back to him once. It is also, structurally, the mirror of Sammy's EMS *flinch* (SA-1b, ability B) — the same power sitting on both halves of the stolen eye, which is the point.
- **After the eye-theft.** Tamarii loses this when Sammy takes the eyes. Sammy carries the mirror of it (the *flinch*) forward; Tamarii's own version is **gone** until — and unless — the Rinnegan gives him something new. Do not quietly hand it back with the mother's eyes; the Rinnegan's toolkit is SA-1a plus the throttled canon baseline, not a restored Mangekyō.

#### SA-1a — Tamarii's Rinnegan toolkit (REVISED ch. 26)

Tamarii's Rinnegan is **naturally awakened** (not transplanted-in — it *resolved* in his own sockets from the two Mangekyō, per `canon-exceptions.md` #6). Consequences of that:

- **He can turn it off.** It is not a permanent open eye like a transplant; it opens and closes at will, the way Nagato's and Madara's did. Closed, he reads as a blind man with scarred eyes.
- **A naturally-awakened Rinnegan has no built-in drawback** — the limiter is **not** the eye, it is **him.** See the ceiling note.

**What he carries, in three tiers:**

**TIER 1 — Base Rinnegan (from step 5, throttled):** the canon passive kit, slowed right down. Direct chakra/network perception (**this is how he fights blind** — chakra sources are points of light to him); comprehension of techniques he watches; the five natures opening *slowly* over later arcs (Lightning/Wind first, the rest a long climb). **No named Six Paths as techniques** at this scale — canon-accurate (even Nagato built the Six Paths of Pain using corpses and the Gedō Statue; a lone user does not get them passively).

**TIER 2 — His bespoke abilities (available from step 5, rough at first, Developing across later arcs):**

1. **Afterglow** *(inherited Mangekyō ability — from his mother's eye).* Once per fight, for one exchange after he moves, he leaves **one half-second echo of himself** — a visual-and-chakra afterimage standing where he stood a beat ago. An opponent committing to "where he is" strikes the echo.
   - **Cost:** Strained-band CP + it shaves a permanent sliver of hold-duration each use (canon Mangekyō degradation — a limited number of uses ever). **Limits:** one echo, lasts a blink, it's his *last* position so a fighter who leads him instead of chasing him beats it, and it does nothing against someone tracking his chakra rather than his outline.
   - **Why it's his:** Yuriko survived Renjirō by *never being where the blow landed*. This is a flicker of that, passed down.

2. **Push / Pull** *(bespoke Deva Path — his working gravity ability at genin-to-mid scale).* A directed shove or a directed yank along one line: stagger a person, deflect a thrown weapon, drag a blade from a grip, haul himself out of a strike's path, pin one target down for a beat.
   - **Cost:** 4–6 CP per use (post-#9). **Hard cooldown** of a few exchanges between pushes (the canon *Shinra Tensei* recharge, scaled down). **Limits at this tier:** one target or one narrow line; roughly person-scale mass; **no area effect, no omnidirectional blast, no Chibaku Tensei** — those are Tier 3. Fails to fire if he's past Winded. Overreaching (trying to move something chūnin-braced, or trying to widen it to an area) **blows back into him** — Strained for the chapter, `rules/house-rules.md`.

**TIER 3 — The ceiling: full gravity manipulation (ENDGAME ONLY — owner instruction, ch. 26).**

The Rinnegan's *true* Deva Path is here — **gravity control on himself, on others, on areas; large-scale attraction and repulsion; Chibaku Tensei; hypothetically, devastation on a landscape-to-planetary scale.** This is real and it is his. It is also **explicitly gated to the very end of the campaign** and reached only by dedicated training across the entire back half of the story.

- **⚠ NOT reachable before the campaign's final arc.** No amount of mid-story training, desperation, or emotional peak pulls it forward. A GM must not let Tamarii do an area-scale gravity effect, a *Shinra Tensei* that flattens terrain, or a Chibaku Tensei at any point before the designated endgame — the answer is "he isn't there yet," every time.
- **The limiter is his body, not the eye.** Naturally-awakened Rinnegan has no drawback of its own — so the wall is that **Tamarii is a teenager with a genin-scale chakra system and a few years of use.** Nagato at full Deva Path was frail and fed by the Gedō Statue; Madara needed Hashirama's body and, ultimately, the Ten-Tails. Tamarii has none of that. Reaching the ceiling is a whole-campaign progression of pool growth, control, and mastery — and even at the end, a landscape-scale effect should **cost him catastrophically** (near-death, days down, or permanent — GM/owner's call when the beat arrives), not become a repeatable move.
- **Staging across the back half:** Push/Pull (Tier 2) → wider single-target gravity (lift a person off the ground, pin a small group) → brief local gravity wells → a real *Shinra Tensei* shockwave → area lockdown → (endgame) the large-scale effects. Each rung is an arc, not a chapter. Track progress as a GM-private line in the state file; never surface the ceiling to the player as a promised reward — he discovers what he can do by doing it.
- **What this does NOT change:** the SA-1b caps on Sammy stand as written there (no Amaterasu/Kagutsuchi, no Kotoamatsukami, no Izanagi, no Kamui; his Susanoo grows on a *normal* training curve to a full/perfect ceiling — ungated, and ahead of Tamarii's for most of the campaign). Tamarii reaching a Tier 3 ceiling is a *finale* beat, not a general loosening of the setting. Until the final arc he fights at genin-to-chūnin scale like everyone else.

**Wood Release** remains **`canon-exceptions.md` #10** — separate, father-taught, gated behind an Earth nature he doesn't have, post-Rinnegan. Not part of this toolkit.

**Susanoo** — Tamarii has one, but it is **gated with Tier 3 (endgame only)** and deliberately lags Sammy's for most of the campaign; see Guard Rails.

**General staging for Tiers 1–2.** Rough from the Rinnegan (step 5) — first appearances misfire, vent into his arm, or fail to arm. *Developing* only across subsequent Tamarii arcs, never in the awakening chapter. By this point he has lost his own eyes and fights with his mother's and Ren'ya's — the counter-fighter's instinct (the grip-reset tell) carries over, but his blade timing is rebuilt from scratch, and Push/Pull and Afterglow leaning on *feel and chakra-sense* rather than sight is part of how he re-learns to fight.

---

## SA-2 — The Konoha Crush: Orochimaru's invasion of the Chūnin Exam finals (owner instruction, ch. 25 — GM-PRIVATE, DO NOT SURFACE)

*GM-only, same discipline as SA-1. Nothing about this goes in a chapter's visible setup, a Reality Check, an options list, a status table, or any player-facing summary until the moment it fires on the page. The players asked specifically for it to land the way canon's did — **unforeshadowed, mid-event, a shock.** Do not telegraph it. Do not "seed dread." Run the tournament straight until the trigger chapter, then run the invasion.*

**Owner instruction (ch. 25):** *"Make it fire sometime this tournament, at least after the semi-finals, but don't tell us when, like the anime's canon. Make it a GM note. Both PCs and bystanders can be there. Hiruzen still dies."*

### When it fires

- **Not before the semi-finals are complete.** The quarterfinals (ch. 26–2X) and the semi-finals run as clean tournament matches with real outcomes. Earliest possible ignition is **during a semi-final match** — mirroring canon, where the Crush kicks off *during* the marquee match (canon: Sasuke vs. Gaara). Latest is the final itself, or the medal ceremony.
- **The exact chapter is the GM's call, made in the moment, and is not pre-committed here** — that's the point of the instruction. Pick the chapter where it lands hardest dramatically once you see how the bracket resolves. Bias toward: *during a match one or more PCs are fighting in or watching from the floor*, so PCs are physically in it, not reading about it after.
- **No countdown, no "the air felt wrong," no proctor glancing at the Kage box.** It begins between one exchange and the next: the feather genjutsu falls over the stands, the barrier goes up on the roof, Suna moves on the walls. Same abruptness as canon.

### The canon spine (this campaign runs it, with PC-shaped divergence)

Researched canon, for reference — follow this skeleton, diverge only where the PCs make it diverge:

1. **Orochimaru is embedded as the "Kazekage"** — has killed the real Fourth Kazekage before the finals; sits in the Kage box beside Hiruzen the whole tournament. **Kabuto is in the stands as a Konoha-genin plant.** Neither has been on-page in this campaign yet — that's fine; they don't need a prior scene, canon didn't give the audience one either. The Cursed Seal on Sasuke never happened here (no Forest-of-Death Shiore encounter on-page), so **Sasuke is not seal-compromised** — a divergence, handled below.
2. **Ignition:** on Orochimaru's cue, **Kabuto casts the Temple of Nirvana feather genjutsu** — most of the civilian and rank-and-file shinobi audience falls asleep. Simultaneously the **Sound Four raise the four-corner barrier** on the arena roof, sealing the Kage box off. **Suna forces attack the village perimeter.** Giant summon (canon: the three-headed snake) breaches a wall.
3. **Orochimaru takes Hiruzen** — drops the Kazekage face, seizes him, they relocate to the barriered rooftop. **The Third Hokage vs. Orochimaru fight** happens up there, walled off, unreachable.
4. **Hiruzen dies.** Canon method: Shiki Fūjin (Reaper Death Seal) — he summons the First and Second via Edo Tensei (Orochimaru's own jutsu, turned), seals **Tobirama's and Hashirama's arms** off Orochimaru, cannot complete the full seal, and takes his own life finishing it. Orochimaru survives but **loses the use of both arms** (this is why he spends the next canon arc hunting Tsunade). **Keep all of this.** Hiruzen's death is a fixed point per owner instruction.
5. **The Suna team (Gaara, Kankurō, Temari, Baki) breaks out and flees** with Gaara mid-transformation. Canon sends a genin squad after them. In this campaign, **whoever is best-placed** — could be a PC, could be canon rooks — gets swept into or deliberately joins that chase, or doesn't; the PCs are not obligated to chase Gaara. If no PC chases, it happens off-page and is reported.
6. **The invasion is repelled at heavy cost.** Sound withdraws when Orochimaru breaks contact. Suna pulls back once the Kazekage-is-dead truth spreads. **Konoha holds, and is gutted** — the Hokage dead, the village damaged, a funeral, and the Fifth-Hokage question (canon: the hunt for Tsunade) opening.

### Divergences this campaign forces

- **No Cursed Seal Sasuke.** Sasuke vs. Gaara is not the canon ignition match here — the bracket already diverged (round-two match 3 is **Noah vs. Gaara**, round-two match 4 is **Sasuke vs. Gino**). Whichever match is live when the GM chooses to ignite becomes the ignition match. If it's **Noah vs. Gaara**, Gaara's panic-transformation trigger is whatever damage Noah has managed (or the genjutsu waking Shukaku), not a Chidori. If it's **Sasuke vs. Gino**, or a semi-final, adapt.
- **The PCs are genin in the middle of it, not protagonists of it.** The Hiruzen/Orochimaru fight is sealed behind the barrier — **no PC can reach it, affect it, or witness it directly.** They see the barrier, they see the purple flame later, they hear afterward. Their fight is *survive the arena, protect who's near them, get civilians out, or get clear.* Do not let a PC "help the Hokage." The barrier is the wall that makes this their story and not that one.
- **PC awakenings.** SA-1 step 0 (Sammy/Tamarii base Sharingan) is **still pending and still live** as of ch. 24 — it did not fire in the first round. An invasion mid-tournament is exactly the kind of genuine life-or-death chaos that can produce it *honestly* — but **do not force it to fire here just because the invasion is dramatic.** It fires if a specific PC hits their specific condition (Sammy: forced into the "Won't do" choice / tenacity breaking; Tamarii: the heritage truth + a loss together, OR a raw enough near-death). The invasion raises the odds; it does not pull the trigger by itself. Same for AW-2 (Noah's Hemorrhage Trigger — near-lethal blood loss in combat: an invasion is one of the few settings that could actually produce it) and AW-3 (Gino's chains — "hold on" moment protecting someone). **Let the chaos create real conditions; still only fire on the real condition.**
- **Casualties among named NPCs.** Hiruzen dies (fixed). Beyond that: the PC-side jōnin (Hoshiko, Jūzō, Ganta), the cell-NPCs (Rin, Kanna, Chiyo, Osamu), and rival genin are **at genuine risk but not pre-marked for death** — an invasion where the GM kills a beloved NPC lands harder if it's earned in the scene, not scheduled. Decide in the moment. Sammy is **benched in the stands with Rin and Hoshiko** when it starts (per ch. 24–25) — that trio is directly in the feather-genjutsu civilian-target zone, which is a deliberate hook, not a death sentence.

### On-page handling

- **Zero foreshadowing** in the chapters before it. The quarterfinal and semi-final Reality Checks say nothing. No options list hints at it. No "the Kazekage shifted in his seat." The tournament is a tournament until it isn't.
- **When it fires:** it starts mid-exchange, in the same paragraph rhythm as any other combat beat — feathers, then the barrier, then the ground shaking. The POV stays with the PCs on the floor. They learn what's happening the way genin would: incompletely, from shouted orders and what they can see.
- **After:** `entity-history.md` gets a major section. `chapters/state-at-N.md` resets hard — new Hokage question, village state, which NPCs made it. Hiruzen moves to deceased in any file that tracks him. The campaign's background clock (Akatsuki, Orochimaru-armless-and-hunting-Tsunade) advances to post-Crush canon.
- **Player consent:** the owner asked for this explicitly, including PCs being present and Hiruzen dying. It is a ratified event, not a GM imposition — same standing as SA-1.

### Tracking

- **Status: FIRED — Chapter 26.** Owner overrode the "no earlier than a semi-final" default by naming the ignition chapter directly (the note always reserved chapter choice as the owner's call). Ignition match: **Sasuke vs. Gino**, quarterfinal 4, mid-exchange. Feather genjutsu + four-corner barrier + Suna/Sound assault all landed on-page; Orochimaru (as Kazekage) took Hiruzen onto the barriered roof. The Hokage/Orochimaru fight is sealed off — no PC reaches or witnesses it.
- **Still to resolve on the page (canon spine, ch. 27+):** Hiruzen dies via Shiki Fūjin — **fixed point, not yet shown**; Orochimaru survives but loses the use of both arms; Sound withdraws when he breaks contact; the Suna team (Gaara, Kankurō, Temari, Baki) breaks out and flees with Gaara mid-transformation (no PC is obligated to chase); invasion repelled at heavy cost; Konoha holds and is gutted; funeral; the Fifth-Hokage / hunt-for-Tsunade question opens. The PCs' chapters stay genin-tier survive-and-protect on the arena floor and in the stands.
- **After it fully resolves:** `entity-history.md` gets a major section; `chapters/state-at-N.md` resets hard (new-Hokage question, village state, NPC survival); Hiruzen → deceased in every file that tracks him; the background clock (Akatsuki, Orochimaru armless and hunting Tsunade) advances to post-Crush canon.
- Keep checking this section while writing the post-Crush chapters until the canon spine above is fully discharged. Do not surface the parts not yet shown.

---

## AW — Noah's and Gino's bloodline awakenings (owner instruction ch. 8, REVISED — NOT scheduled)

*GM-private, same discipline as SA-1: nothing on a sheet, an options list, or narration as foreknowledge; each fires in the moment. These are **separate from SA-1** — Noah's and Gino's bloodlines have nothing to do with the Uchiha eye arc.*

**⚠ REVISED ch. 8:** the earlier instruction to make Noah and Gino awaken *during the Chūnin Exams arc* is **withdrawn.** Both stay dormant on their unchanged gates and fire **whenever the story genuinely produces those gates** — the appropriate moment, not a scheduled one. The AW-2 / AW-3 detail below is retained as the "how it goes when it happens" spec; only the *timing* changed.

**⚠ NOAH — AWAKENED ch. 26 (owner-ratified override).** The owner lifted the "unscheduled / not during the Exams" revision *for Noah specifically* and named the **Gaara quarterfinal** as the fight, judging a proctored arena a controlled-enough environment for a near-lethal wound. On the page: Noah went all-out to force it, got over Gaara's sand wall, and took a compressed-sand spike through the left side (penetrating, arterial). The Ketsuryūgan opened as he went down — uncontrolled: clotted his own blood against gravity, lifted one loose rope of it, one flash of blood-sight, **no attack, did not save the match, did not close the wound.** He is hospitalized (weeks). His clan-identity eyes were briefly visible on the sand before the Crush swallowed attention — exposure is an open thread, not yet resolved. **Sheet/ledger work still owed** (pending bookkeeping pass) — see the AW-2 post-awakening checklist below; apply it to `noah.md`, `entity-history.md`, and the state file. Gino's gate is unchanged and still inert (no bond yet).

| PC | Bloodline | Gate | Status | First-manifestation cap |
|---|---|---|---|---|
| Noah | Ketsuryūgan | **The Hemorrhage Trigger** — genuine near-lethal blood loss in combat | **AWAKENED ch. 26** (Gaara quarterfinal, sand-spike arterial wound). Now Developing (unstable). Sheet updates owed. | AW-2 below — cap was enforced on the page |
| Gino | Adamantine Sealing Chains | the desperate need to **hold on**, tags not enough | **DORMANT + gated behind a relationship that does not exist yet** — see the Gino prerequisite immediately below | AW-3 below (+ RF-1) |

### ⚠ Gino prerequisite — a bond first, then the gate can matter (owner instruction, ch. 8)

**Gino has not yet formed an attachment deep enough for his awakening gate to mean anything.** His gate is "the desperate need to physically hold on to someone he cannot stand to lose" — and as of ch. 7 there is **no such person on the page.** His relationships are all shallow or transactional: Sammy is an unexamined cellmate, Rin is someone he hasn't clocked as dangerous, the Uzumaki elders are watchers, Hoshiko is someone whose skill he wants. He cares about *winning* and *the chains*, not about a person.

**So, before AW-3 can fire, the story must first give Gino a real bond** — a teammate, an NPC, a friend made along the way — someone whose endangerment or loss he genuinely could not bear. Concretely:
- **This is a character-development prerequisite, not a countdown.** No chapter target. It happens when it happens, through ordinary play — shared missions, downtime, a scene that lands.
- **Gino must visibly change** for it to count. His current sheet flags him as a cheerful loudmouth who "turns everything into a scoreboard" and whose deepest investment is his own bloodline. The bond should cost him something of that — make him protective, make him afraid *for someone else*, make the scoreboard stop mattering for a scene. A GM should be able to point to the relationship and the shift before treating the gate as live.
- **Candidates the story can grow (GM's pick, or emergent):** Sammy (the "two kids carrying a wiped-out place" note on both sheets is unused fuel — and Team 11 gives them constant proximity); an NPC introduced for the purpose; a rival-turned-friend from another cell. **Rin Kaji is available but note the overlap — SA-1 step 2 has Sammy ↔ Rin growing toward a load-bearing bond, and Rin is the sanctioned candidate for the loss that fires *Sammy's* Mangekyō (~ch. 25).** Gino and Sammy both being deeply attached to the same person Rin, who then dies, is a legitimate and brutal choice — but it is a choice; if you'd rather keep Gino's bond separate, steer him to Sammy or a new NPC. Do not force a romance; a fierce friendship or a little-sibling dynamic works as well or better.
- **Once the bond exists and is real on the page, AW-3's gate is live on its own terms** — still the specific "must hold on / tags not enough / someone dies otherwise" crisis, still never on request, still one weak chain per RF-1. The relationship makes the gate *possible*; it does not pull the trigger.

**Shared discipline (both):**
- **The gate is real.** It fires when the story genuinely produces the condition — a fight that actually opens Noah's arteries; a moment where Gino physically cannot let go of someone he loves. Not dropped onto a calm beat by fiat, and (now) not rushed to hit an arc.
- **On-page as a shock, unlabelled.** No "at last," no setup flag, no options-list hint. It happens mid-scene and the reader meets it when the character does.
- **Real, persisting cost, shown immediately** (`rules/house-rules.md` — injuries persist). Noah's especially: see AW-2.
- **Post-awakening sheet work (once it fires, not before):** move the bloodline Theoretical → **Developing (unstable)**; add its cost line to the Chakra Budget; note chapter + trigger in Current State; `entity-history.md` row; advance the state file's `[GM-private]` line. Neither Noah nor Gino gets the `canon-exceptions.md` #9 dōjutsu discount — their costs are full.
- **A first awakening is not a power-tier jump.** One weak chain, a Ketsuryūgan the user can barely aim — each is a *liability as much as an asset* in the scene it appears in, and stays genin-tier. The tier table (`entities/npcs/antagonists.md`) is unchanged.

### AW-2 — Noah's Ketsuryūgan: The Hemorrhage Trigger — ✅ FIRED ch. 26

**Gate, verbatim from his sheet — unchanged, not softened.** The dōjutsu awakens during a combat encounter where Noah suffers **extreme, near-lethal blood loss**, his chakra seizing his remaining blood to keep him alive. Per his sheet's GM enforcement notes: the blood loss must be *real and near-lethal*, not a narrated close call; it cannot be self-inflicted on purpose, trained, or requested; it needs a genuine fight that gets away from him.

**What actually happened (ch. 26, owner-ratified).** Noah decided before the match that the Gaara fight was where he'd force it and went in all-out — over the sand wall, point-blank on Gaara's body — and Gaara's automatic sand answered a threat that close by *spearing* rather than walling: a compressed-sand lance through the left side, below the ribs, out the back, arterial. Genuine near-lethal blood loss in a fight that got away from him; met the gate honestly. The eye opened as his last resort while he was going down — clotting his own blood, one uncontrolled rope of it lifting, one flash of blood-sight over everyone in reach — **nothing aimed, no attack, no comeback.** Proctor stopped the match; medics stabilized him on the sand. He is hospitalized for weeks. The below "how it goes" spec was followed; the "when it happens (no schedule)" paragraph is now historical — the owner overrode it for this instance.

**How it goes on the page:**
- The wound comes first and it is **serious** — an arterial or deep torso/neck hit, the kind that ends fights and sometimes ends people. Noah is going down. This is played straight and frightening, not as a transformation cue.
- The Ketsuryūgan opens *as* his body's last resort — the bleeding slows wrongly, clots against gravity, the blood on the ground *moves*; his eyes go red-iris, black-sclera. First use he has **almost no control**: it keeps him conscious and on his feet a little longer, maybe flings a lash of his own blood, nothing aimed, nothing he chose.
- **The awakening does not heal him.** He leaves that chapter **critically wounded** — the injury persists into subsequent chapters and needs real medical attention and recovery time (`rules/house-rules.md`). Whatever it costs him in the moment — a mission failed, a match forfeited, a hospital arc — that cost is the point.
- **Exposure is immediate and permanent.** Anyone who sees red-iris/black-sclera and knows what a Ketsuryūgan is now knows Noah is Chinoike — a hunted bloodline. This lands the same beat as the wound and Noah does not get to choose it. Whoever is present sees it — David (mutual-protection pact stakes just changed), Jūzō (his unresolved disposition toward bloodline carriers is now *not* hypothetical), possibly Kanna, possibly strangers. Who witnesses depends entirely on where and when the triggering fight actually happens.
- **First cost line for the sheet, added at awakening:** Ketsuryūgan hold **Heavy — ~15 CP to open + ~6/exchange**, on his rough control it runs higher; involuntary at first (it opened without him and won't close on command until the bleeding is under control); using it while Critical-band or badly wounded is a collapse-and-worse gamble. No `#9` discount — Noah pays full.
- **Blood loss is tracked separately from CP.** Per his sheet's practical-read note — a fight that takes him to Critical *via blood* rather than chakra is the trigger. Run an injury/blood track in that fight, distinct from the chakra bands.

**What it is NOT.** Not iron-sand-tier blood control, not the mature Chinoike genjutsu, not a comeback button that turns the fight around. First manifestation is survival and horror, not power. The scorching blood attacks and the potent genjutsu are a long climb from here, earned the normal way.

### AW-3 — Gino's Adamantine Sealing Chains: the "hold on" moment (unscheduled, relationship-gated)

**Gate, from his sheet + RF-1 — unchanged.** The Chains surface the first time Gino has to *physically hold something that cannot be held*: a person dragged away, a blow aimed at someone he can't reach, a thing that must not move — when **binding is the only thing between someone and death and his tags aren't enough**. No study, design, or training path; never on request.

**Prerequisite (ch. 8 owner instruction): the bond first.** The gate is meaningless until Gino actually *loves someone he could lose* — and he doesn't yet. Before AW-3 can fire, the story must grow that relationship and Gino must visibly change through it (protective, afraid for someone else, the scoreboard going quiet). See the **Gino prerequisite** box above for the full note and candidate relationships. Until that bond is real on the page, the gate is inert no matter how dangerous a fight gets.

**When it happens — DURING THE TIMESKIP (owner, non-negotiable).** Once the bond exists: the trigger is a moment where Gino's structural weakness — **low personal kill pressure, he binds and outlasts, he needs others to convert** — collides with that person being about to die and no one else able to stop it. No tag drawn, no clone placed, nothing but the need to *grab*. **This fires inside the timeskip**, as a scene, when the bond and the peril are both real on the page.

**⚠ The Chains never kill.** They hold. **And there is no other technique either — RF-2 is CUT (owner, ch. 31). Gino has no way to kill anybody, ever, and does not acquire one.** If a crisis demands a kill, someone else does it in front of him. See § GINO, REVISED.

**How it goes on the page:**
- No warning. Gino reaches — actually reaches, arm out, the way you grab for someone falling — and a **single chain** tears out of his palm or his back. Per RF-1: weak, short, barely controlled, wrenching to sustain, and **"shaped like him"** — the tendency toward a branching/spreading form can be *visible* in it (a fray at the tip, a wire-like doubling) but the clean three-tail split, the independent whip control, the 360° spin, the wrap-and-seal are the **mastered end state**, chapters away, earned normally.
- It does **one thing**: it holds. It stops the person from being dragged, or catches the limb, or anchors the falling weight — for a few seconds, at real cost, and then it fails and he's wrung out. It is not offense; it does not hit; it does not win the fight. It buys the beat that saves the life.
- **Cost:** Heavy-to-Severe drain even on his big pool — call it **~25 CP to erupt + ~8/exchange to sustain**, and sustaining it *hurts* (the chain runs through his own chakra network raw). First use drops him toward Strained/Critical fast. It closes on its own when he can't hold it, not when he chooses.
- **Witnesses.** Amaya's people are "actively watching him" (his sheet) — if this happens in front of any Konoha eyes, it gets back to the Uzumaki community and to Hoshiko within the day. His old fixation on *forcing* the awakening makes the manner of it matter: he didn't grind it out or study it into being — it came from love and terror for a person, the one thing that actually triggers it. That distinction — that the chains answered a bond, not his ambition — is the whole point of the prerequisite, and worth playing when it lands.
- **First cost line for the sheet, added at awakening:** Adamantine Sealing Chains — **~25 CP erupt + ~8/exchange, painful to sustain, closes involuntarily, one chain only, holds but does not strike.** Developing (unstable). No `#9` discount.

**What it is NOT.** Not the three-tailed splitting chain (that's RF-1's mastered end state). Not a kill technique, ever — per `canon-exceptions.md` #7, the Chains buy battlefield control, not damage, and Gino's low kill pressure stays true. Not a thing he can now train freely toward the design — the gate for *deepening* it is still real story pressure, not practice. ~~The killing is RF-2's job, not theirs.~~ **VOID — there is no killing technique. See § GINO, REVISED.**

---

## TS-1 — The post-Crush timeskip: differential growth (owner instruction, ch. 8, UPDATED ch. 26) — DO NOT SURFACE

*GM-private authorial commitment, same discipline as SA-1: none of this — not the intent, not the "who gained what and why" — goes into a chapter's setup, narration, options, or any player-facing response. The timeskip's on-page results (new techniques, a rank change, a scar) simply exist when play resumes; the reasoning behind who grew and who didn't is never stated. **The skip is not started as of ch. 26 (Konoha Crush ongoing); this section is the target sheet-state for when it lands.**

Everyone gets **generally stronger across the skip — new jutsu, deeper pools, nature-transformation gains including latent natures coming online.** The divergence is in *degree and focus*: Sammy and Noah grow hard and jump the informal ranking; Gino barely trains (his arc is the bond + the chain awakening, not power); David and Tamarii get solid, honest growth. Every PC's specific new-technique list is staged when the skip resolves — the targets below are the floor, not a cap.*

**State check at ch. 26 (before skip):** Noah's Ketsuryūgan **has awakened** (ch. 26 vs. Gaara). Sammy's and Tamarii's Sharingans **have NOT** — both awaken *during* the skip (scenes, per each sheet's condition). Gino's Chains have NOT — they **awaken during the skip** through the bond (they hold; they never kill). David's Ice is still concealed unless the record shows otherwise.

### ⚠ HOW TO RUN THE SKIP — one chapter per PC (owner instruction, ch. 26)

**When the owner asks for the timeskip chapter, do not write one summary chapter.** Offer **five chapters — one each for Sammy, Noah, David, Tamarii, and Gino** — so each PC's growth, awakenings, and relationships get room to actually happen on the page instead of being asserted in a recap. Say this explicitly when the skip is requested. The load-bearing scenes below (both Sharingan awakenings, Gino's bond forming, Tamarii's father returning) are **scenes**, not summary lines, and they need the space.

**⚠ NO MANGEKYŌ IN THE SKIP — for either Sharingan PC.** The skip's ceiling is a **stable three-tomoe**. Every Mangekyō beat is post-skip, on a mission, per SA-1 step 2.

### Sammy — hard growth, rank jump

- **Chakra Pool: → 90 CP** (from 60). Big jump — Uchiha stamina + hard training.
- **Fire, realized:** Great Fireball cheap and reliable (**~8 CP, Mastered**); **Shield of Ash Mastered**; **Fire Release: Dragon Flame / Phoenix Flower (a real second named Fire technique) Developing→Mastered**.
- **Latent Lightning comes online:** first **Lightning Release** technique (Lightning-flow through a blade or a short-range bolt) at **Developing** — the fire-and-movement style gains a second nature to feint off.
- **⚠ The through-line for Sammy's skip is TRICKINESS, not raw power (owner instruction, ch. 26).** He comes back **harder to fight**, not simply stronger: a **bigger jutsu list** than anyone expects from a genin, **two natures to feint between**, misdirection, layered setups, clone-and-substitution play, baiting a read and punishing it. He wins by being *ahead* of people. Stack breadth and cleverness across the skip rather than one big hammer — the interceptor system rewards exactly this, and it makes the Long Look (SA-1b) land later as the natural extension of who he already was.
- **Sharingan:** **did NOT fire in the Exams arc** (Sammy was eliminated R1, genjutsu-hit and groggy through the Crush — STEP 0 never landed on-page). He **awakens it during the timeskip** — condition per his sheet (acute emotional peak / a real life-or-death fight) — shown as a **scene**, then trained to a **stable, fully-mature THREE-TOMOE** by skip's end (hold cost down toward ~2 CP/exch, the reading genuinely usable). This parallels Tamarii exactly and is the skip's ceiling for him. *(**Mangekyō is NOT a skip result** — it is SA-1 step 2, a scene ~2–3 chapters post-skip, triggered by **Rin's death**.)*
- **Rank:** if a nomination came out of the Exams/Crush, he holds **Chūnin**; the skip pushes him toward the top of that grade.

### Noah — hard growth, rank jump

- **Chakra Pool: → 110 CP** (from 75). The biggest pool in the party after the skip.
- **Control tightened:** the waste surcharge shrinks — his costs come closer to a clean build. Gunshot **Mastered** (~7 CP); **Water Release: Water Dragon / a real suppression technique Developing→Mastered**; brawler taijutsu genuinely dangerous; leg-weight conditioning finally paying out as **speed**.
- **Latent Lightning comes online:** first **Lightning Release** technique at **Developing** — and with a Water nature already Mastered this opens the *distant* door to **Storm Release** later (NOT in this skip; flag only).
- **Ketsuryūgan (awakened ch. 26 vs. Gaara, The Hemorrhage Trigger):** trained from the barely-controlled survival flare to a **usable** dōjutsu — aimed blood control, the first real Chinoike genjutsu, blood-sight in a fight. **Still costly, still exposing** (the ch. 26 sand-floor reveal is a live thread — who saw, who remembers). Hold cost down from ~15 CP open toward ~10.
- Noah reads as **one of the two strongest PCs** when play resumes.

These two are the skip's training beneficiaries — dedicated, mentored, hard work across the gap. Stage full new sheets when the skip lands.

### Gino — almost no training; the skip is his character arc, not his power arc

- **Chakra Pool: → 110 CP** (from 90) — this is the ONLY significant number that moves for him, and it's passive Uzumaki growth (constitution, not drills), not a capability jump. His *techniques* barely drift: a slightly better Barrier Tag, Four-Wire Rig nudged "low"→ordinary Developing, nothing tier-changing.
- **He loses the top spot and lands 3rd of five (owner ruling, ch. 26).** Even with 110 CP, **Sammy** (three-tomoe + two natures + a deep trick-bag) and **Noah** (110 + Ketsuryūgan + Mastered kit) pass him decisively; David and Tamarii sit below him. Pool size was always doing the heavy lifting for how strong Gino *looked*, and now it isn't enough. The kid who "narrates his own rankings" is no longer at the top of them — **but he is not a joke either.** Deliberate; it should sting without gutting him.
- **⚠ THE CHAINS AWAKEN IN THE SKIP — NON-NEGOTIABLE (owner, ch. 8, reaffirmed ch. 26).** The skip is the dedicated window for the **AW-3 prerequisite** to resolve: Gino gets genuinely close to people, that bond lands in **real mortal peril**, and the **Adamantine Sealing Chains awaken through it** — one weak chain, RF-1, ~25 CP erupt, **it holds, it does not strike.** He stopped chasing the chains and they came to him through a person. Play the irony; never state it. Staging: a *scene* in the skip, not a summary line.
- **⚠⚠ VOID (owner ruling, ch. 31) — NO OFFENSIVE ABILITY EVER ARRIVES. RF-2 is cut; Rin kills Tamarii. Superseded text follows for reference only:** ~~**A SECOND, OFFENSIVE ABILITY ARRIVES AT SA-1 STEP 3 (owner instruction, ch. 26).**~~ The chains he already has **cannot kill** — that limit holds (`canon-exceptions.md` #7). So when Sammy is blinded and a breath from death at step 3, what Gino reaches for is **something new**: a distinct offensive technique that surfaces for the first time in that moment, uncontrolled, because binding was not enough and someone he loves was dying. **Spec: RF-2 below.** It is separate from the Chains, it costs him, and it is the first time his hands do something that kills.
- **⚠⚠ VOID (owner ruling, ch. 31) — GINO DEFECTS DURING THE SKIP, AND NEVER KILLS ANYONE. See § GINO, REVISED at the end of this file. Superseded text follows for reference only:** ~~**GINO GOES ROGUE — HELD UNTIL AFTER HE KILLS TAMARII (owner instruction, ch. 27).**~~ The defection is **ratified but deliberately NOT consummated in the skip.** Gino finishes the timeskip as a Konoha shinobi and is still one at SA-1 step 3 — he must be travelling with Team 11 for that scene to happen at all. **The skip only seeds the pressure**: the Uzumaki community's watchfulness curdling into supervision, the village's post-Crush institutional grip tightening on bloodline carriers, his standing collapsing while everyone around him passes him, and a growing sense that Konoha values what he can be used for rather than who he is. **None of it resolves.** He leaves **after** step 3 — the Barbed Anchor, the execution of a boy who could not fight back, and Rin's field surgery are the things that finally break him loose, which makes the killing the *cause* of the defection rather than a coincidence beside it. Do not let him defect early; do not foreshadow the defection as a decision he has already made.
- **Net for Gino across skip + step 3:** behind on raw power (3rd of five), ahead on the thing that was blocking him — the chains came through a bond in the skip, and then step 3 cost him his hands' innocence with something else entirely.

### David — solid honest growth

- **Chakra Pool: → ~95 CP** (from 75). Modest bump, in line with the rest.
- **Water game up a full step:** rapid Water Bullet / Tendril Trap / Water Wall all **Mastered**; a bigger technique online (**Water Release: Water Prison or Great Waterfall, Developing**).
- **Kenjutsu finally real:** the greatsword goes **Theoretical → Developing** as an actual weapon — years of carrying it as a load pay off; it stops disrupting his water combo and starts complementing it.
- **Latent Earth comes online:** first **Earth Release** technique at **Developing** — and Water + Earth is a foundation the story can build toward later.
- **Ice Release:** still **active, still concealed** unless the Neji fight or the Crush already blew it (check the record). If still hidden, the skip is more of the same discipline — trained privately, used never. If it's out, that's a different sheet entirely; handle on the page.
- **⚠ NO AWAKENING BEAT FOR DAVID IN THE SKIP (owner ruling, ch. 27).** His Ice is already *active* — there is nothing dormant to open — and the owner has ruled his skip carries no awakening-shaped event. David's chapter is **craft, discipline, and the cost of the secret**: ordinary honest growth, the greatsword finally becoming a weapon, Earth coming online, and the Neji match's "he chose to lose rather than show it" sitting on him. Do not invent a bloodline moment to give him a beat.
- No rank jump assumed unless the story earned one.

### Tamarii — solid honest growth, and the Sharingan

- **Chakra Pool: → ~75 CP** (from 55). Real bump — hardest training of the "ordinary growth" three.
- **Blade + Lightning realized:** Kumo kenjutsu / iaijutsu razor-sharp; **Blade Channel Mastered** (cheaper, sustainable longer); **Lightning Release: Static Jolt Theoretical→Developing**; a second named Lightning technique (a ranged bolt or a blade-throw discharge) **Developing**.
- **Latent Wind comes online:** first **Wind Release** technique at **Developing** — Wind-edge on the blade, the reach-and-cut he never had. Lightning + Wind is the *distant* Storm-adjacent door (flag only; not this skip).
- **⚠ SHARINGAN → THREE TOMOE after training (owner instruction, ch. 26).** Tamarii did **not** awaken it in the Exams (won vs. Naruto with no dōjutsu). **He awakens it during the timeskip** — condition per his sheet / SA-1 § STEP 0 (a real life-or-death fight, or the heritage weight breaking through) — and then **trains it all the way to a stable, fully-mature three-tomoe** across the skip. Hold cost down toward ~2 CP/exch. This is a *proper* Sharingan now: full copy ability, movement prediction, chakra perception. The old "diluted = one unstable tomoe forever" line is lifted for the trained state — and per `canon-exceptions.md` #6 the real cause was never dilution but **suppression** (his mother's Izanagi death, with him in utero).
  - **⚠ MANGEKYŌ IS NOT A SKIP RESULT.** Three tomoe is the ceiling here. His Mangekyō fires **post-skip, on a mission, when Chiyo dies** — SA-1 step 2, a few chapters after Sammy's. Do not accelerate it into the skip.
  - **⚠ THE FATHER COMES HOME DURING THE SKIP (owner instruction, ch. 26).** He has been "overdue from a long trip" since ch. 5. **He returns in the skip and Tamarii bonds with him** — not a full confession, but real time together: training, the man's odd competences showing at the edges, the first honest father-son relationship Tamarii has had. **He does NOT reveal the Senju name, the theft, or the pills here.** The point is that by SA-1 step 4 the father is **someone Tamarii already loves and is already suspicious of**, not a stranger who arrives exactly when the plot needs a surgeon. This is the single most important non-combat scene in Tamarii's skip chapter.
  - **⚠ PLANT CHIYO'S PENDANT IN THE SKIP (owner instruction, ch. 26).** Chiyo's family are Kumo sword-smiths. Somewhere in Tamarii's skip chapter, **a pendant of theirs is established on the page** — she wears it, she shows it to him, she gives it to him, he handles it. It must **exist before it matters.** At SA-1 step 2 he takes it off her body and wears it; at step 3 **it is what keeps him alive** after Gino's chain. If the reader meets it for the first time at the moment it saves him, it is a cheat — plant it here.
  - **Ganta stays quiet about the three-tomoe** unless the secret gets out on its own (owner ruling) — his ch. 1–2 concealment instinct holds through the skip. See SA-1 § Open Threads for where that becomes untenable.
  - **Do NOT surface "three tomoe," the awakening, or the father's real history as foreknowledge** — all shown as scenes, per the same discipline as everything else here.
- No rank jump assumed unless the story earned one.

**Do not pre-announce any of this.** When the skip resolves, the sheets change and the state file's GM-private line advances. Chapters and responses show the *results* and never the authorial reason.

---

## GM-Private Reserved Forms — NOT scheduled arcs, NOT grants

*Distinct from SA-1 above: these are player-requested shapes for a dormant ability, noted here so that IF the awakening condition fires on its own (never on request, never from training), the manifestation honors what the player wanted it to become. Reserving a form is not granting the ability, changing its gate, or committing to a timeline.*

### RF-1 — Gino's Adamantine Sealing Chains: the three-tailed splitting chain (player-designed, ch. 5)

**Player's design (accepted as the eventual *mastered* form):** a single Adamantine Sealing Chain that **splits into three tails at the end**, each tail moving independently like a whip. Gino can spin all three around himself as a **360° barrier**, strike with them at range, or **wrap-and-seal** an opponent. It deliberately mirrors his established fighting style — bait, spread, control the space, lock it down.

**How this is bounded (all still in force — `rules/progression.md`, `canon-exceptions.md` #7, and Amaya's ch. 4–5 lines):**
- **The gate is unchanged.** The Chains remain **Theoretical / awakening-gated** on Gino's GM-private condition (the desperate "must physically hold on to someone/something that cannot otherwise be held" crisis). No design, study, meditation, or "picturing it clearly" path exists or will be added. A future GM must not let Gino train toward this.
- **First manifestation is nothing like the design.** Per his sheet and canon Uzumaki awakening: **one** chain, weak, brief, wrenching to sustain, barely controlled. It comes out "shaped like him" (per the ch. 5 clan-records scene) — so the *tendency* toward a branching/spreading form can be visible from the first — but the clean split into three, the independent whip control, the 360° spin, and the wrap-and-seal are the **mastered end state**, earned across multiple later development chapters the normal way (mission use, breaking past limits under pressure). **Per TS-1:** Gino does not train much across the coming timeskip, so his path to the mastered form is *slower* and runs through **live use in defense of people he loves**, not drills — the chains deepen when he's forced to hold something for someone, again and again, not when he practices. Do not accelerate it to compensate for the light training; behind-on-power is the intended shape of his arc.
- **Not a tier bump.** Even mastered, this is a control-and-battlefield tool, not a kill technique — consistent with `canon-exceptions.md` #7 ("the large pool buys endurance and grind, not power"). Gino's low personal kill pressure stays true; three chains that bind and wall still need the team to convert.
- **The honest parallel is fine to build now.** A three-*wire* version of his mundane Chakra-Wire Whip Drill (currently Theoretical, not fight-usable) is a legitimate non-bloodline project Gino may pursue and slowly develop. It is explicitly *not* a back-door to the Chains and should stay clearly worse than the real thing.
- **Check this note before writing any chapter where Gino's awakening condition might fire**, and when it does, stage the manifestation per the bullets above.

### ~~RF-2 — Gino's offensive technique: the Barbed Anchor~~ — ⚠⚠ **CUT FROM THE CAMPAIGN (owner ruling, ch. 31)**

> **DO NOT USE ANY OF THE FOLLOWING.** RF-2 does not exist. Gino Uzumaki never develops an offensive technique, never kills anyone, and ends the campaign's third year with no way to draw blood. **Rin Kaji kills Tamarii at SA-1 step 3.** The spec below is retained only so a future GM understands what was removed and does not reinvent it.

#### (retired spec)

**Why it exists.** The Chains (AW-3/RF-1) awaken in the timeskip and **hold; they never kill** — that limit is permanent. But at **SA-1 step 3** Sammy is blinded and a breath from death, binding is not enough, and Gino has nothing that ends a threat. **So something else comes out.** RF-2 is that thing: a **separate offensive technique**, distinct from the Chains, that manifests for the first time in that moment, uncontrolled, because someone he loves is dying and holding won't save them.

**What it is.** A **fūinjutsu-driven barbed spike** — his sealing craft turned into a weapon rather than a cage. Where a Chain erupts to *wrap*, this erupts to **drive through**: a single rigid, barbed length of chakra-forged metal launched from his palm or back along one line, punching into a target and **anchoring** there. It is his existing vocabulary (chains, anchoring, the Anchor-Mark Substitution on his sheet) pointed at killing for the first time. Not a chain — a **spike that does not let go.**

**How it goes on the page (step 3):**
- **No warning and no name.** He does not call it. He reaches for something to stop Tamarii and *this* is what answers.
- **He does NOT out-duel a Mangekyō user.** Tamarii is already on his knees — chakra-dead, Mangekyō strain, fresh slash-wound, unable to stand. The spike finishes **a man who cannot fight back.** Through the chest or the throat.
- **It is not a victory and Gino does not get to feel like one.** The first time his hands do something that kills, and it was an execution, not a duel.
- **Cost:** Severe. **~30 CP to erupt**, and it tears going out — his own chakra network takes the barb's shape on the way through. Leaves him toward Strained/Critical and physically hurt. **Not sustainable, not repeatable in the same fight.**

**Bounded by:**
- **Never on request, never from training.** Same discipline as every awakening in this file. It fires because the crisis demanded it, once.
- **It does not become his baseline.** After step 3 it is **Theoretical→Developing at best** and *should stay rare* — a thing he can do and is frightened of doing. Gino's identity (`canon-exceptions.md` #7 — the big pool buys control and grind, not damage) is unchanged; he still binds and outlasts and still needs the team to convert.
- **Not a tier bump.** One spike, one line, enormous cost, against a target who is already down. It does not make him a killer-class fighter; it makes him someone who *has killed*.
- **The aftermath is the point.** He spent his whole life chasing a bloodline to be the strongest, got the Chains through a bond instead — and then discovered the thing that actually kills was never the chains at all. **A door that does not close.** Play his discomfort with it for the rest of the campaign; do not let him reach for it casually.


---

## ⚠⚠ GINO, REVISED (owner rulings, ch. 31) — THIS SECTION WINS

Three rulings, given ch. 31, that **supersede every earlier Gino note in this file.** Where anything above disagrees with this section, **this section is correct.**

### 1. RF-2 / the Barbed Anchor is CUT from the campaign

Gino **never** develops an offensive technique. Not at SA-1 step 3, not later, not ever. He has no jutsu that cuts, pierces, burns, or kills, and he does not acquire one.

**What this makes him:** the most controlling shinobi of his generation and the only one of the five who **cannot finish a fight he has already won.** He can stop anyone. He can hold anyone. He cannot end anyone. That is now a permanent, defining, load-bearing character fact rather than a temporary weakness on the way to a power-up — and it should be *costly* on the page, repeatedly. Do not soften it and do not let a future crisis quietly grant him an exception.

### 2. Rin Kaji kills Tamarii at SA-1 step 3

Gino's chains go out first and do exactly what they do — **they bind Tamarii, on demand, and it works.** And then Gino is standing there holding a boy in place with nothing to follow it with.

**Rin ends it.** A medic, with a chakra scalpel or a flow-disruption into a chakra-dead body — the tools she was taught to heal with, used the other way, on a boy already on his knees and already bound. It is an execution and a fifteen-year-old girl performs it.

**Her reason is Sammy**, and it is not deliberated: she has spent weeks knowing her sensei died so that she could live, and Tamarii has just cut out Sammy's eyes.

**⚠ And then she does the transplant, minutes later, with the same hands.** The two acts are one act. She kills a boy and harvests his eyes and there is no gap between them in which she becomes a different person — first killing for Sammy, then rebuilding him out of what she killed. It is the darkest thing anyone in Team 11 does and it is the natural end point of "trying to be worth it." Play the aftermath on her for the rest of the campaign; she does not get to be the team's medic-conscience any more.

### 3. Gino defects DURING the timeskip — over a file, not a killing

**Fired: ch. 31, month 38 of the skip.** The ch. 27 "hold it until he kills Tamarii" ruling is void, because he no longer kills Tamarii.

**Why he leaves:** he finds a Konoha assessment folder with his own name on it. Not a threat — *thorough, reasonable, written by people doing their jobs.* Projected development curve, applications to village defense, a flagged recommendation for reassignment to a specialist track, a note about *ensuring continuity of the lineage*, another about *reducing exposure of the asset to field risk.* The word **asset** four times; his name twice. Plus a sub-file cataloguing all 211 Uzumaki refugees with **a column for consanguinity.**

**Keep the shape exactly:** not ambition, not guilt, not a grievance about rank, not a villain turn, and **not anti-Konoha as an idea.** A fifteen-year-old found out he was an entry.

**Load-bearing details:**
- **The exit is bloodless.** He bound two gate chūnin to a post, **apologised to both by name**, and walked. Released within the hour, unhurt. Both said so in their reports. Other characters should recall this later.
- **He told nobody on Team 11.** He wrote three letters and burned all three, because every version of *they have a file on me* was also *and now you know, which makes you a problem.* Hoshiko had been covering for him for months and telling her would have forced her to choose between a student and her village on a specific day. **Whether that was mercy or cowardice is unresolved and he does not know either.** Do not resolve it for him.
- **Amaya refused to come.** She is 86, she stays, and she is the reason he can carry it: *"You are the reason the file exists. If you go, the file has nothing in it."*
- **He left the plate on her table** so nobody could call her complicit.
- **He did not go far** — ninety kilometres, a border town in Fire Country, sealing work under a thin alias. He could not make himself go further.
- **Bingo listing: B-rank**, with an invented threat profile for a boy with no kills — *"fūinjutsu specialist — do not engage in enclosed terrain."*
- **The consanguinity column is never explained.** Do not confirm or deny what it was for. Benign contingency planning or something much worse — left open on purpose. Gino does not know either.

### 4. Chains on demand; +10 CP

**Adamantine Sealing Chains: Developing, ON DEMAND, ~20 CP.** Two chains reliably, three under fear. They no longer tear him going out.

The control came from a reframe, on the page: the chains never answered a *demand*, only a *reach*, so he stopped practising them like ninjutsu and started practising them like catching — a rig of falling sandbags, Rin falling off a wall two hundred times, and the same instruction every rep: *there is a person and they are going.*

**They still exclusively hold.** He tested it privately and thoroughly: driven at a post, a chain wraps it; a strike arrives like a thrown rope; the links will not take an edge. **This is not a limitation he can train out of. It is what they are.**

**Chakra: 130 CP** — the largest pool of the five, and doing him no good in a fight.

### 5. ⚠ TIMING — SA-1 IS POST-SKIP (owner correction, ch. 31)

**Hoshiko is ALIVE when the timeskip ends and Team 11 is intact minus Gino.** SA-1 steps 1–8 — Hoshiko's death, Sammy's Mangekyō, Chiyo, Osamu, the road, the blinding, the kill, the transplant — all fire **post-skip, on the next missions.** None of it happens in the skip.

**Gino is not present for step 1.** He is ninety kilometres away, alone, and does not learn his sensei has died until someone tells him.

**⚠ A REUNION CHAPTER IS OWED BETWEEN STEP 1 AND STEP 3.** Step 3 requires "Gino and Rin are with him" on the road — so before that, Sammy and Rin have to find him, or he them. Play it properly: a grieving Sammy, a dry-eyed Rin, and a missing-nin who left without a word and did not know. It is where he explains the file, and where the two of them decide **on the page** to let a wanted man travel with them.

**The resulting configuration** — Gino rogue, Sammy and Rin still Konoha, **Rin falsifying the reports that hide him** — is a deliberate mirror of Ganta covering for Tamarii and Hoshiko having covered for Sammy. Three concealments, three falsified records, three people who decided an institution was not owed the truth. **Do not resolve it.** It should be quietly getting worse in the background of every chapter until it isn't background any more.

---

## ⚠⚠⚠ GINO — CHAINS UNRESTRICTED (owner ruling, ch. 32) — THIS SECTION WINS OVER EVERYTHING ABOVE

**The hold-only restriction on the Adamantine Sealing Chains is LIFTED.**

Every line in this file — including § GINO, REVISED #1, AW-3, RF-1, and the SA-1 step-3 staging — that says the chains *only hold*, *never strike*, *cannot cut or kill*, or that Gino *cannot finish a fight he has already won*, is **superseded by this ruling.** Where anything above disagrees, this section is correct.

### What the chains are now

**Offensive or defensive, at Gino's intent.** One technique, one cost, chosen in the moment:

- **Defensive / control (unchanged):** bind, brace, anchor, arrest, catch, hold a beam, pin a person, span a doorway.
- **Offensive (new):** strike, pierce, crush, whip, drive through. The links take an edge and hold it. A chain driven at a post goes through the post.

There is no gate, no unlock, no separate form, and no training arc required. He already has this. **RF-2 / the Barbed Anchor stays cut** — not withheld, but redundant: the bloodline is the offensive technique.

### What did NOT change

- **Cost:** ~20 CP to erupt, +4/exchange to sustain. A committed piercing drive runs the sustain cost for the exchange it is driven. No `canon-exceptions.md` #9 discount.
- **Count and reach:** two chains reliably, three under fear. Short-to-mid range. The limit was never the tonnage and still isn't — it is how many and how far.
- **Tier:** unchanged. A fifteen-year-old with a bloodline, not a Kage. He is still beatable by speed, by draw time, by being rushed before the first tag lands.
- **Never on request in the "awakening" sense** is now moot — the chains awakened at ch. 31 and are on demand. This ruling is about *what they do*, not *whether they come*.

### How to play it on the page

- **He has still never killed anyone as of ch. 32.** That is biography, not a rule. Three years of instinct are built around *holding*, so the first several times Gino uses a chain as a weapon it should read as **a decision he has to make**, not a reflex he already owns. Let the hesitation be real and then let it stop being there.
- **Do not narrate the change as a power-up or an unlock.** Nobody announces it. He does not discover it in a training montage. When it first matters, a chain does what he means it to do, and the significant thing is what he meant.
- **The self-image lags the mechanics.** He spent month thirty-six deciding he had made peace with being the boy who cannot finish. That peace was load-bearing for who he became in the skip, and it is now built on something that isn't true any more. Play that, quietly, rather than resolving it.

### ⚠ Downstream: SA-1 step 3 is now an OPEN OWNER CALL

The step-3 staging as written assumed Gino binds Tamarii **and cannot follow it**, which is precisely why Rin ends it and why the two acts — the kill and the transplant — are one act on her hands. That assumption no longer holds mechanically: Gino can now finish it himself.

**Do not silently pick.** When the arc reaches that beat, ask the owner which it is:
- **Rin still kills him** — Gino chooses not to, or hesitates, or is not the one in position. The Rin material survives intact.
- **Gino kills him** — the chains do it, his first kill, and Rin's arc has to be rebuilt around the transplant alone.

Both are viable; they are different stories. This ruling changes what is *possible*, not what is *decided*.


---

## ⚠ OPEN COLLISION — TWO PCs CONVERGING ON THE AKATSUKI (flagged ch. 33, unresolved)

**Gino began pursuing Akatsuki membership at ch. 33** (player submission, granted as an *arc opening only*). He ended the chapter with one middleman's name, two towns over, and an intention. Nothing is resolved and he has joined nothing.

**Tamarii is scheduled to join the Akatsuki after SA-1 step 5** (owner's stated intent, § SA-1).

**These two facts have not been reconciled and a GM must not quietly reconcile them.** Ask the owner. The live questions:

- **Do they end up in the same organization?** If so, on what timeline — Gino years earlier, as an established member Tamarii is recruited into or assigned beside? That inverts their entire relationship and puts Gino in the room for Tamarii's arrival as a blinded, hunted fifteen-year-old.
- **Does Gino's pursuit succeed at all?** It is entirely legitimate for the answer to be no — an S-rank organization has no structural reason to take a B-rank fifteen-year-old, and the *attempt* is a rich arc whether or not it lands. What he walks toward should not be what he thinks it is.
- **Does SA-1 step 3 survive it?** If Gino is Akatsuki-affiliated before the road, his presence alongside Sammy and Rin needs a different justification than the ch. 32 reunion currently supplies.
- **Does Gino's stated reason hold up?** He is pitching the chains as useful for *capturing tailed beasts* — which is correct, uncomfortably so, and is exactly the reasoning the Konoha file used about him. **He has not noticed that.** That irony is load-bearing and should be played, not explained.

**Guard rails regardless of the answer:**
- **He is fifteen, B-rank, and has killed nobody.** Walking up to the Akatsuki is a survival problem before it is a recruitment problem. Do not make the approach safe.
- **The organization does not audition children.** Any path in runs through being *useful to someone specific* first — a middleman, a job, a debt, a demonstration — not through asking.
- **Gino's ch. 33 realization stands:** he has no principle about killing, only a former inability, and he found nothing underneath it that objected. Do not resolve that for him either.


---

## ⚠⚠⚠ GINO JOINED THE AKATSUKI (owner ruling, ch. 34–35) — RESOLVED, PAST TENSE

**The collision is decided and DONE: Gino went first, alone, and is now a full, hard, permanent member as of ch. 35 — ring assigned (Sky/Void, Orochimaru's vacated position), cloak issued, bound into the barrier seal.** This is no longer an open arc — it fired in full, compressed to two chapters at direct owner instruction (overriding the multi-chapter pacing note originally written below, which is retained for its factual content — the filter, Renji, the job, Zetsu's induction — but not its pacing assumption). **He is an established member by the time SA-1 reaches step 5. This is the standing assumption for every future chapter. Do not re-litigate it.**

**⚠ What is NOT resolved and needs a real owner call before it's written:** SA-1 step 3 has Gino traveling openly with Sammy and Rin, Konoha-adjacent, right before and during a PC-on-PC fight with a war-crime dimension. An active Akatsuki member in that scene is a fundamentally different premise than the unaffiliated missing-nin the original staging assumed. Plausible fixes (none chosen yet): he goes off-book / dark from the organization to be there; he hides the ring and lies to Sammy and Rin about his status; the organization tolerates or even directs his presence there for its own reasons; the step-3 reunion itself gets restaged. **Flag this explicitly when SA-1 is next approached and ask before assuming.**

**⚠ UPDATED, owner ruling ch. 36 — the eastern-pass thread has now been spent, but NOT on the Gino collision.** Sammy's side of the table picked up a real, in-fiction intelligence hook — a station-keeper's ledger logging **unattributed Akatsuki cloak traffic through the eastern pass, twice** (`entities/npcs/allies.md` § the station-keeper; `OGFile.md` ch. 36 § I). Per owner instruction, this thread is what pulls Team 11 toward the mountain-mine region and produces the **new Sammy/Tamarii convergence** detailed in § SA-1 step 2 above (Hoshiko's death moved up, Chiyo's death decoupled and fired at the mine, Sammy's team arriving exactly as Tamarii kills Osamu). **It is still deliberately NOT connected to Gino by name on the page** — the traffic logged is generic Akatsuki movement, and Sammy's players have no reason yet to think it's him. The step-3 collision above (Gino, an active member, traveling openly with Sammy/Rin) **remains exactly as unresolved as before** — the eastern-pass thread solved a different, newly-created problem (getting Sammy and Tamarii's stories to meet early), not this one. Do not treat the two as the same open question.

### How he actually got in — the record of what happened (ch. 34–35), kept for reference

He did **not** talk his way in. Nobody does. The middleman two towns over was not a door, he was a **filter** — Renji, a broker who has fielded a thousand missing-nin looking for exactly this, whose actual job is making sure nothing useless reaches the organization's attention. What happened, compressed to two chapters at owner instruction (the paragraph below describing a *longer* arc is superseded in pacing, not in content):

1. **The middleman does not believe him.** A B-rank missing-nin with no kills, fifteen years old, claiming a legendary bloodline, is the single most common lie that walks into that kind of office. Gino has to *demonstrate*, and demonstrating a bloodline that only just became able to kill, in front of a stranger, on command, for an audience — is itself a real character beat, not a formality.
2. **He is tested by being used, not interviewed.** The realistic path in is being handed a job too dangerous or too dirty for the broker's ordinary contacts, succeeding at it in a way that could only be explained by what he actually is, and having that report travel upward on its own. **He does not get to choose what the job is**, and it should cost him something specific and real — the first real test of whether "I have no principle about killing, only a former inability" survives contact with an actual person in front of him.
3. **Only after that does an actual member make contact.** Not Pain, not Konan — a mid-roster member sent to independently verify (Zetsu is the mechanically obvious choice per `entities/npcs/antagonists.md` — "the ideal way to have the Akatsuki notice a party without engaging them" — or another member if the story wants a face). This is the first point a PC-tier scene with an actual Akatsuki member becomes possible, and it should still read as **the party evaluating him, not welcoming him.**

### The initiation itself

**There is one**, and it is not mystical — the Akatsuki is not a cult with a shared ritual liturgy in canon, and this campaign should not invent one wholesale. What canon **does** establish, and what this campaign uses:

- **The ring.** Each member wears a specific ring on a specific finger, a piece of the seal that forms the barrier technique binding all ten members together (canon: the Gedō statue-summoning barrier requires all ten rings). **A new member's induction is, mechanically, being assigned a ring and a finger and folded into that seal** — a real fūinjutsu event, and the single detail Gino, of all people, would actually appreciate and understand the craft of. **Assign him whichever ring is unclaimed at this point in the timeline** — canon's roster is not fixed to ten members at every moment (Orochimaru's slot, Sasori's slot after his death, etc. all cycle) — GM's call at the time of writing, matched to whichever members are "active" in this campaign's version of the org at this point in its own internal clock.
- **The cloak.** The black-with-red-clouds cloak is issued, not earned symbolically — it is practical: a recognition uniform and, per canon, chakra-suppressing/concealing properties. Receiving it is the visual "he is in" beat.
- **No blood oath, no killing-as-initiation-rite, no mystical binding beyond the ring-seal mechanism above.** Do not invent a hazing ritual — it undersells what actually makes this heavy, which is everything in step 2 above (what he had to do to be believed) rather than a ceremony after the fact.
- **What it should cost on the page:** the moment he takes the ring is the moment "B-rank missing-nin who has never hurt anybody" stops being true of him in the way it's been true all campaign. Play the quiet of that. He is not being welcomed into a family. He is being filed, again — by a different institution, for the same reason as the first one, and this time he walked toward it.

### Guard rails, unchanged from the collision note above

- **He is fifteen and this should not be safe or easy.** The "job too dangerous to be a formality" in step 2 is a genuine survival risk, not a foregone success.
- **His stated reasoning — the chains are useful for capturing tailed beasts — is exactly the Konoha file's logic, and he still has not noticed.** Do not let a member point it out to him. Let the reader/player notice before he does, or let him almost notice and flinch from it.
- **He has killed nobody yet, as of ch. 33.** Whether the "job" in step 2 is the first time, or whether that's held for later, is an open call for whoever writes the scene — but it should not be incidental when it happens.
- **This does not retroactively change SA-1.** Steps 1–5 of SA-1 (Hoshiko's death, both Mangekyōs, the road, the blinding, Rin's kill, the transplant) are unaffected and unmoved. Gino's Akatsuki membership is background history by the time Tamarii's arc reaches him — the two threads meet later, deliberately, not here.

