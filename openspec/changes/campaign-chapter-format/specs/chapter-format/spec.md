## ADDED Requirements

### Requirement: Story-level chapter format

A story SHALL have a chapter-format setting with exactly one of two values, `standard` (the default) or `campaign`, stored on the story's `turn_config`. The setting MUST be readable by the turn loop as a plain optional key with no assertion about the rest of `turn_config`'s shape. It MUST be settable at story creation and from story settings by a user holding role `owner` or `gm`. Changing it MUST NOT alter any existing chapter; it only affects chapters generated after the change.

#### Scenario: Default is standard

- **WHEN** a story is created without an explicit chapter-format choice
- **THEN** its chapter format is `standard` and its chapters generate exactly as they do today

#### Scenario: Owner sets campaign format

- **WHEN** an owner or GM sets a story's chapter format to `campaign`
- **THEN** `turn_config.chapter_format` records `campaign` and subsequent turns generate under the campaign structural requirements

#### Scenario: Non-manager cannot change it

- **WHEN** a member holding role `player` or `spectator` attempts to change the chapter format
- **THEN** the system rejects the request

#### Scenario: Existing chapters unaffected

- **WHEN** the chapter format is changed on a story that already has chapters
- **THEN** those chapters are unchanged; only later-generated chapters follow the new format

### Requirement: Campaign format imposes a chapter structure on every turn mode

When a story's chapter format is `campaign`, the narrator's system prompt for every registered turn mode SHALL additionally require the generated chapter to:

1. **Echo the round's player choices** at the top — a `**Player choices, this round:**` list with one line per participating character, quoting the submitted action text.
2. **Open with a Reality Check** — for each participating character's action, answer `Can they do this?` as one of `yes` / `yes, with limits` / `partially` / `no`, with in-fiction reasoning. When the Gatekeeper produced a verdict for that action (per the `gatekeeper` capability), that verdict is the Reality Check answer for it, rendered in this shape rather than as a separate instruction to "reflect the ruling".
3. **Give each participating PC its own titled section** — a heading of the form `## <ordinal>. <section title> — <character name>`.
4. **End with a `## STATUS` table** — one row per participating character with columns for the character, the universe's tracked resource, condition, location, and what changed for them this chapter — followed by a `**What moved:**` line and an `**Open threads:**` line.
5. **End with a `## Options` block** — 2–4 numbered options per participating PC, each with a one-clause statement of what it risks or costs, each grounded in that character's tracked entity data and the chapter's open threads, and never an open-ended "what do you do?" prompt.
6. **Reach full chapter length** — roughly 1500–3000 words — with an explicit instruction not to stop short or truncate the structure.

These requirements MUST be appended to every mode's prompt through a shared tail, with no branch on turn mode, genre, universe, or media type — the only condition is the `chapter_format` value.

#### Scenario: Campaign turn includes every structural element

- **WHEN** a turn is generated on a `campaign`-format story with two participating characters
- **THEN** the narrator prompt requires a player-choices echo, a Reality Check covering both actions, a titled section for each of the two characters, a `## STATUS` table with a row per character plus what-moved and open-threads lines, and a `## Options` block with 2–4 grounded numbered options for each character

#### Scenario: Gatekeeper verdict becomes the Reality Check answer

- **WHEN** the Gatekeeper returned `allow_with_limits` for a participating character's action on a `campaign`-format turn
- **THEN** the narrator prompt frames that as the Reality Check's "yes, with limits" answer for that action, with the imposed limits stated

#### Scenario: Same tail for every mode

- **WHEN** a `campaign`-format story's active mode is `action`, and separately `scene`
- **THEN** the same structural tail is appended to both modes' prompts, with no mode-specific variation of the structure and no conditional naming a mode

#### Scenario: Standard format is unchanged

- **WHEN** a turn is generated on a `standard`-format story
- **THEN** the narrator prompt is exactly what it is today for that mode, with none of the campaign structural requirements added
