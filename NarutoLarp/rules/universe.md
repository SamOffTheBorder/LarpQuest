# Canon Bible — Naruto LARP

Source: Naruto (Masashi Kishimoto) canon, compiled from Narutopedia, Wikipedia, and general canon reference, plus rulings made in-play once play begins. This is the universe's `entity_schema`-equivalent for how chakra, rank, and the world work — the fixed backdrop every chapter must respect.

Companion files: `../entities/locations.md` (the map in detail) and `../entities/factions.md` (clans, organizations, tailed beasts, war history). This file is the *rules* layer; those two are the *world* layer.

## Classification

- **Media/genre/tone:** Manga & anime by Masashi Kishimoto. Ninja action-adventure, shonen. Loud, earnest, escalating, with real stakes and real grief — deaths matter and are not undone. Core themes: found family; the cycle of hatred and whether it can be broken; the gap between a village's stated ideals and its actual politics; what it costs to protect people; children made into soldiers.
- **Primary conflict mode:** Combat (taijutsu/ninjutsu/genjutsu), wrapped in village politics, mission structure, and interpersonal drama. Infiltration, escort, and investigation are standard mission shapes.
- **Power ceiling (full canon, for reference):** Six Paths tier at the top — Kaguya, the Sage of Six Paths, post-war Naruto and Sasuke. Below that: tailed-beast jinchūriki, Kage-tier shinobi, S-rank missing-nin (Akatsuki tier), then jonin, chunin, genin.
- **This campaign's ceiling:** **Chūnin Exam performance.** The party are five age-12 genin across three villages (`../canon-exceptions.md` #2); the near-term gate is the Chūnin Exams and the escalation the exams justify. Four PCs carry ratified kekkei genkai (#3–#6) — three dormant, one active-and-concealed — and **a bloodline does not raise a PC's tier.** Dormant means Theoretical and awakening-gated; David's active Ice Release costs him more chakra than it wins him at this scale. Against the tier table in `../entities/npcs/antagonists.md`, these are still genin: they lose to a jōnin, and S-rank figures are narrative forces rather than winnable fights. Climb slowly — the same discipline BlackCloverLarp applies in never letting its PCs approach Wizard King tier on request.

## Chakra — The Core System

- **Chakra** is the fusion of **physical energy** (from the body's cells) and **spiritual energy** (from mind and experience). Molding the two together and shaping the result produces jutsu. Everyone has chakra; reserves and control vary enormously by individual, bloodline, and training.
- **Hand seals** shape and direct chakra. Twelve basic seals, named for zodiac animals. Longer sequences generally mean more complex techniques; skilled users shorten or skip them.
- **Chakra control** is a separate skill from chakra *volume* — and the two are frequently inversely distributed. The canonical training ladder: **leaf-sticking → tree-walking → water-walking**. A large-reserve, poor-control shinobi and a small-reserve, precise one are different builds, not better and worse ones. This distinction is a good source of honest "yes, with limits" rulings.
- **Chakra exhaustion is real and dangerous.** Overdraw and a shinobi collapses — sometimes for days, sometimes fatally. Treat this the way BlackCloverLarp treats mana burnout: a hard, enforced resource limit that no amount of determination talks past.

### The Three Jutsu Classes

| Class | What it is |
|---|---|
| **Ninjutsu** | Chakra shaped into an external effect — elemental attacks, clones, summoning, most of what "ninja technique" evokes. |
| **Genjutsu** | Chakra applied to a target's senses/nervous system to create illusion. Countered by disruption (pain, an external chakra spike, or dispelling with the "kai" release). Rarer and harder than ninjutsu; the Uchiha and Kurama clans are its notable specialists. |
| **Taijutsu** | Physical combat. Requires no chakra shaping, though chakra can enhance it. The one class an unusually low-chakra shinobi can still excel at (Rock Lee is the canonical case) — worth remembering as a legitimate build option. |

Two further disciplines sit alongside these: **Fūinjutsu** (sealing — binding chakra, objects, or beings; the Uzumaki specialty, powerful and slow to master) and **Kinjutsu** (forbidden techniques — banned for the harm they do their own user, not merely for being dangerous).

### The Five Chakra Natures

Fire, Wind, Lightning, Earth, Water. Every shinobi has an innate **affinity** for at least one, discoverable with chakra-sensitive paper. The natures form a strength/weakness cycle:

**Fire → Wind → Lightning → Earth → Water → Fire** (each beats the next)

A shinobi typically masters one nature well; a second usually comes with experience and jonin-level skill. Mastery of all five is exceptionally rare and is a Kage-tier marker (Hiruzen and Kakashi being canonical examples).

### Kekkei Genkai (Bloodline Limits)

Genetic traits, **inherited and not learnable**, granting either a dōjutsu (eye technique) or the ability to fuse two natures into a new one:

| Kekkei Genkai | Combination | Holder |
|---|---|---|
| **Wood Release** | Earth + Water | Hashirama Senju (unique to him; replicated only by experimentation) |
| **Ice Release** | Water + Wind | Yuki clan (Haku) |
| **Lava Release** | Fire + Earth | Various (Kumo, Iwa, Son Gokū's chakra) |
| **Storm Release** | Lightning + Water | Kumo |
| **Boil Release** | Fire + Water | Kiri |
| **Scorch Release** | Fire + Wind | Konoha (Pakura of Suna, canonically) |
| **Magnet Release** | Wind + Earth | Suna (Third Kazekage's Iron Sand; Gaara's lineage) |
| **Explosion Release** | Earth + Lightning | Deidara, Gari |
| **Dark Release** | — | Rare, Kakuzu-adjacent |

**Dōjutsu:** **Sharingan** (Uchiha — copying, movement-reading, chakra perception; escalates to Mangekyō at severe emotional cost, with its own blindness price), **Byakugan** (Hyūga — near-360° vision, chakra pathway sight), **Rinnegan** (the Sage's own eye; the setting's apex dōjutsu).

**Kekkei Tota** fuses *three* natures — **Dust Release** (Earth + Fire + Wind), the Tsuchikage's technique, is the canonical example. Vanishingly rare.

> **Campaign rule:** an original PC **does not get a canon clan's bloodline by default.** If a PC has a kekkei genkai, it should be an original one with a stated cost, ruled on explicitly at character creation. Sharingan/Byakugan/Rinnegan are off the table absent a deliberate, logged campaign-owner ruling in `../canon-exceptions.md`.

### Other Structural Powers

- **Summoning contracts** bind a shinobi to an animal clan (toads, snakes, slugs, dogs...). Acquired through a real in-story event — a trial, an inheritance, a signed contract scroll — never simply declared.
- **Senjutsu / Sage Mode** — drawing natural energy from the environment. Enormously powerful, requires perfect stillness to gather, and **failure petrifies the user**. Learnable only at specific sites (Mount Myōboku, Ryūchi Cave, Shikkotsu Forest) and not by everyone.
- **Tailed beasts and jinchūriki** — see `../entities/factions.md`. **This campaign diverges from canon here** (`../canon-exceptions.md` #8): only **three** beasts are sealed (Shukaku/Gaara/Suna, Gyūki/Killer B/Kumo, Kurama/Naruto/Konoha). The other **six roam free** — Matatabi, Isobu, Son Gokū, Kokuō, Saiken, Chōmei — with no jinchūriki. They are world-scale hazards and terrain, never encounterable enemies at genin scale.
- **Yin and Yang release** — the non-elemental natures; Yin governs imagination/form (genjutsu's basis), Yang governs vitality/life. Yin-Yang together can create life. Rare and mostly late-canon.

## Progression Ladder (Technique)

Academy basics (clone, transformation, substitution) → chakra control fundamentals (leaf/tree/water) → learned jutsu within a nature or class → **nature transformation mastery** → combination and original techniques → S-rank signature techniques → senjutsu/jinchūriki/Six-Paths tier (near-mythical).

See `progression.md` for how this campaign gates advancement.

## Rank Ladder

**Academy Student → Genin → Chūnin → Jōnin → Kage**, with side-tracks:

| Rank | Meaning |
|---|---|
| **Genin** | Entry rank after Academy graduation. Assigned in **three-genin cells under one jōnin sensei**. Runs D-ranks, graduating to C-ranks with experience. |
| **Chūnin** | Squad-leader grade. Judged on leadership, judgment, and tactical thinking — **not raw power**; canonically a genin can win their tournament matches and not be promoted, or lose and be promoted. Earned via the **Chūnin Exams**. |
| **Tokubetsu Jōnin** | "Special jōnin" — jōnin-level ability in one specific domain (interrogation, sensing, a weapon) without full jōnin breadth. |
| **Jōnin** | Captain grade. Highly experienced, typically leads missions and mentors a genin cell. A-rank work. |
| **ANBU** | Not a rank but an assignment — masked black ops, direct to the Kage. |
| **Kage** | Village leader. One per great village. |

**Mission ranks:** **D** (chores, no real risk — genin work), **C** (first genuine field risk; low chance of enemy shinobi), **B** (likely combat against shinobi), **A** (dangerous, jōnin-standard), **S** (extreme; experienced jōnin and above). Pay scales with rank. A C-rank that turns out to be an A-rank in disguise is a canonical and entirely fair story move.

**Promotion is never granted on request** — it requires an exam, a nomination, or an extraordinary act. See `progression.md`.

### The Chūnin Exams

The first major progression gate, held jointly between allied villages and rotating between host villages. The canonical Konoha structure runs three stages:

1. **Written exam** — questions deliberately too hard for genin, invigilated by proctors watching for cheating. The real test is *espionage*: obtain the answers without being caught. A final tenth question functions as a psychological loyalty/resolve test.
2. **Survival test** — canonically the **Forest of Death**: each team is issued a Heaven or Earth scroll and must obtain the complementary scroll and reach the central tower within a time limit. Teams are explicitly encouraged to take scrolls from each other by force.
3. **Tournament** — one-on-one matches before the daimyō, feudal lords, and village leadership. A **preliminary round** is inserted when too many teams survive stage two. Promotion is judged on displayed chūnin-quality judgment, not on winning.

Exact format varies between canonical iterations — treat the structure as flexible and rule it per-campaign rather than assuming it fixed.

## Hard Rules

- Everyone with chakra can learn to mold it; **one or two natures is standard**, three or more is rare and plot-significant. New natures and jutsu arrive at narratively earned moments, not on request (`progression.md`).
- **Kekkei genkai are inherited, never learned.**
- **Death is real and permanent.** No casual resurrection. Edo Tensei and comparable techniques exist but are forbidden, costly, and not a tool for undoing a PC death.
- **Chakra exhaustion is real.** Overdraw and you collapse.
- **Missing-nin** (defectors) are hunted; villages field hunter-nin to eliminate them and destroy the bodies so their techniques and bloodlines can't be harvested. Defection is a permanent, life-altering choice, not a plot convenience.
- **Villages answer to civilian daimyō who fund them.** Military power and financial power sit in different hands — a standing source of political friction.
- **Genjutsu is countered by disruption, not by strength** — pain, an ally's chakra spike, or an active release. Raw power does not break an illusion.
- **Medical ninjutsu** heals injury; it does not raise the dead, regrow what's genuinely lost, or instantly restore chakra. Tsunade-tier healing is the realistic ceiling and it is rare.

## Villages

Full geography, character, and specialties: `../entities/locations.md`.

| Village | Country | Kage | Character |
|---|---|---|---|
| **Konohagakure** (Leaf) | Fire | Hokage | The first hidden village; forested, prosperous, "Will of Fire" ideology; clan-heavy politics |
| **Sunagakure** (Sand) | Wind | Kazekage | Desert, resource-poor, puppetry tradition, Wind affinity |
| **Kirigakure** (Mist) | Water | Mizukage | Island/mist, "Bloody Mist" history, Water affinity, Seven Swordsmen |
| **Kumogakure** (Cloud) | Lightning | Raikage | Mountain peaks, wealthiest, aggressive acquisition, Lightning affinity |
| **Iwagakure** (Stone) | Earth | Tsuchikage | Rocky fortress terrain, hard loyalty, Earth affinity, Konoha's historic rival |

Minor villages (Oto, Ame, Taki, Kusa, Yugakure) and the destroyed Uzushiogakure: see `../entities/locations.md`.

### The Hokage, in order

1. **Hashirama Senju** — co-founder, Wood Release, "God of Shinobi"
2. **Tobirama Senju** — his brother; Water Release, created Edo Tensei and the Shadow Clone technique; died in the First War
3. **Hiruzen Sarutobi** — "The Professor," all five natures; the long-serving Third; dies in Orochimaru's invasion
4. **Minato Namikaze** — "Yellow Flash," Flying Raijin; dies sealing Kurama into Naruto
5. **Tsunade Senju** — Sannin, medical ninjutsu's founder
6. **Kakashi Hatake** — the Copy Ninja
7. **Naruto Uzumaki**

(Danzō Shimura was named Sixth candidate but never formally took office.)

## Antagonist Threads (canon reference)

**Zabuza/Land of Waves → Orochimaru and Otogakure → the Akatsuki → the Fourth Great Shinobi War → Kaguya.** Full detail in `../entities/factions.md`.

**For this campaign:** an original genin team is **not assumed to intersect with this ladder** unless the campaign owner deliberately steers there. Treat canon's top-tier plot as distant background pressure — the same relationship BlackCloverLarp's PCs have with their setting's apex threats until proximity is earned.

## Campaign Timeline Anchor

**RULED: Pre-Chūnin Exams.** Ratified as entry #1 in `../canon-exceptions.md`. Canon Team 7 and the rest of the Rookie 9 are freshly-graduated genin of the same year; Hiruzen Sarutobi is alive and in office; Orochimaru is circling but has not moved; the Akatsuki are not yet visible; the Uchiha Massacre occurred **~6 years before this anchor** (canon timing — see `../canon-exceptions.md` #1), not weeks.

The party is split across **Konoha, Kiri, and Kumo** (`../canon-exceptions.md` #2), so all three villages are live settings from chapter 1. The Chūnin Exams are the intended convergence arc.

*(Chapter 1 written — `../OGFile.md` lines 7–504.)*

The full option table is retained below for reference:

| Anchor option | What's live |
|---|---|
| **Pre-Chunin Exams** (canon Team 7 are fresh genin) | Third Hokage alive; Orochimaru circling; Akatsuki not yet visible; the Chunin Exams as a natural first arc |
| **Post-Exams / Tsunade era** | Third dead; Sasuke defected; Akatsuki surfacing; Tsunade in office |
| **Shippūden era** | Akatsuki actively hunting jinchūriki; the war approaching |
| **Post-war** | Peace; Kakashi or Naruto as Hokage; original antagonists needed since canon's are spent |
| **Fully original era** (no canon overlap) | Free hand; canon cast historical or absent |

**Record the actual ruling here with a line citation into `../OGFile.md` once made**, and add it to `../canon-exceptions.md` as the campaign's first ratified entry.

## Confidence Report

- **High confidence:** the five-village structure, chakra-nature wheel and its cycle, the three jutsu classes, the rank and mission-rank ladders, the Hokage succession, the major Konoha clans and their signature techniques, the tailed-beast/jinchūriki roster, the Akatsuki roster and pairings, the broad war timeline.
- **Medium confidence:** exact Chūnin Exam mechanics (they vary between canonical iterations); precise year-counts between the Great Wars (canon is loose — treat spans as approximate); minor-village internal politics.
- **Low confidence / invent as needed:** minor and side-character details, exact ages and heights canon never states, small-country governance, the internal life of villages other than Konoha. **Flag inventions explicitly** per `house-rules.md` rather than silently asserting them.
- **Out of scope unless deliberately chosen:** Boruto-era material, the Land of Snow/movie-only continuities, and anything post-Kaguya.
