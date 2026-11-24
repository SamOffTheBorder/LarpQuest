## ADDED Requirements

### Requirement: Story section navigation
Every page under a story SHALL render inside a shared story layout. The layout MUST show the story title, the current turn and the spend, and a section navigation with Play, Chapters, Cast, World, Rules, and, for owner and gm members only, Voice and Settings. Section visibility MUST depend only on the member's role, never on genre, universe or media type. Story sub-pages MUST NOT carry their own "Back to story" button.

#### Scenario: Moving between sections
- **WHEN** a member on the World page selects Rules in the section navigation
- **THEN** the Rules page opens with the same story bar, and Rules is marked as current

#### Scenario: Player view
- **WHEN** a player member opens a story
- **THEN** the navigation shows Play, Chapters, Cast, World and Rules, and hides Voice and Settings

#### Scenario: Mobile
- **WHEN** the viewport is narrower than the small breakpoint
- **THEN** the sections appear as a horizontally scrollable row under the story bar

### Requirement: Play home puts the turn first
The story home SHALL show, in order: a preflight warning only when there is a problem, the current turn panel, and the latest chapter. Earlier chapters MUST be reached through the Chapters page. Navigation, tools and destructive actions MUST NOT appear as equal-weight buttons in the story header. Archive and Delete MUST appear only in a Settings danger zone.

#### Scenario: Open a story with a turn in progress
- **WHEN** a player opens the story home
- **THEN** their action box is the first content below the story bar, without scrolling on a 1366x768 screen

#### Scenario: Delete moved
- **WHEN** a gm looks for Delete
- **THEN** it is found under Settings, Danger zone, and nowhere on the home page

### Requirement: Turn panel shows one state at a time
The turn panel SHALL show exactly one of three states (writing actions, waiting or generating, failed with retry), each with a single primary action. Each character input MUST be labelled with the character and the controlling member. The failed state MUST say that submissions are kept.

#### Scenario: Failed turn
- **WHEN** generation fails
- **THEN** the panel shows that submissions are saved and offers one Retry, which reuses them

### Requirement: Cast page is searchable
The Cast (entities) page SHALL offer a text search, a type filter built from the universe entity schema, and a Mine/All toggle. Creating an entity MUST start from a single "New" action.

#### Scenario: Filter my characters
- **WHEN** a player selects Mine and the type filter shows "character"
- **THEN** only characters the player controls are listed

### Requirement: Grouped Settings and Rules
The Settings page SHALL group its controls into Play, Models, Voice and Danger zone sections, with an in-page table of contents. The Rules page SHALL have an in-page table of contents linking to each section.

#### Scenario: Jump to models
- **WHEN** a gm selects Models in the Settings table of contents
- **THEN** the page scrolls to the model settings section

### Requirement: Model picker shows the resolved model and cost kind
Every model picker SHALL show the effective model and route for the role, including when the role inherits from its tier or default. It MUST show a cost kind (paid, free, subscription or local), derived from the route prefix table rather than from per-model branches. Per-role choices MUST be visible, grouped by tier, without opening a hidden disclosure.

#### Scenario: Inherited role
- **WHEN** the `summarizer` role has no override and its tier resolves to an Ollama model
- **THEN** its picker shows "Tier default", the Ollama model name and the cost kind "local"

#### Scenario: Paid route marked
- **WHEN** a gm picks an OpenRouter paid model for the writer role
- **THEN** the picker shows the cost kind "paid" next to the choice before saving

### Requirement: No new dependency without approval
The redesign SHALL use Tailwind and the UI components already present. Any new UI component file MUST wrap a primitive from a package already in `package.json`, and MUST be added only after owner approval. No `package.json` dependency MAY be added by this change.

#### Scenario: Tabs not approved
- **WHEN** the owner has not approved new component files
- **THEN** the World page uses headed sections with anchor links instead of tabs
