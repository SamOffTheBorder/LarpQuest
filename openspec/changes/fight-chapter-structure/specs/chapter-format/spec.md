## ADDED Requirements

### Requirement: Campaign scene line
When a story's chapter format is `campaign`, the narrator prompt SHALL instruct that the chapter's first line is a scene line of the form `*<place> | <event> | <moment>*`, written above the `**Player choices, this round:**` echo. The scene line MUST name where and when the chapter starts and MUST NOT reveal how the chapter ends. A `standard`-format story MUST NOT receive the instruction.

#### Scenario: Campaign prompt asks for a scene line first
- **WHEN** a turn is generated on a `campaign`-format story
- **THEN** the narrator prompt instructs a first line of the form `*<place> | <event> | <moment>*` above the player-choices echo, naming the start and never the ending

#### Scenario: Standard format gets no scene line
- **WHEN** a turn is generated on a `standard`-format story
- **THEN** the narrator prompt contains no scene-line instruction

### Requirement: Campaign scaffolding budget and distinct options
When a story's chapter format is `campaign`, the narrator prompt SHALL instruct that the structural blocks (the player-choices echo, the Reality Check, any pre-fight block, `## STATUS` and `## Options`) together take up about a fifth of the chapter, leaving the rest to story prose. The prompt MUST keep 2 to 4 options per participating character, and MUST instruct that each option differs from the others in approach, target or risk, and that no option is another option reworded. The prompt MUST NOT ask for a clause stating what each option risks or costs, and MUST instruct that options carry no risk labels (owner decision 2026-11-30, matching GM rules v2).

#### Scenario: Campaign prompt states the scaffolding budget
- **WHEN** a turn is generated on a `campaign`-format story
- **THEN** the narrator prompt instructs that the structural blocks together take about a fifth of the chapter

#### Scenario: Options must differ
- **WHEN** a turn is generated on a `campaign`-format story
- **THEN** the narrator prompt asks for 2 to 4 options per participating character, each differing in approach, target or risk, with no option a rewording of another, and asks for no per-option risk or cost clause and no risk labels
