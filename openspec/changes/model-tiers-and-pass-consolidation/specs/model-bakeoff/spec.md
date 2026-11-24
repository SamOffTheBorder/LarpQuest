## ADDED Requirements

### Requirement: Evaluation uses production prompts and gateways without database effects
The model-bakeoff script SHALL use real prompt builders and gateway functions with fixed database-free context, file-only usage and in-memory budget dependencies. It MUST NOT write any database, change story state, invoke publication or expose credentials. Candidate ids MUST come from editable research-derived config and be checked by a free live catalog request before generation.

#### Scenario: Fixture run leaves databases untouched
- **WHEN** an evaluation runs with mock providers and traps for all database access
- **THEN** outputs and usage go only to the run directory, no database access occurs, and gateway role resolution/structured parsing still execute

#### Scenario: Candidate id retires
- **WHEN** an exact configured id is absent or has incompatible modality
- **THEN** preflight reports the failure and no substitute is silently run

### Requirement: Paid execution needs explicit per-run consent and ceiling
Without BOTH --confirm-spend and a finite positive --max-usd, the script SHALL print preflight estimates and send zero model requests. The planned upper bound MUST include repeats, references and structured retries. Every physical attempt MUST reserve within the ceiling before spending, including retry/fallback. Unknown prices MUST block that candidate unless a documented owner-supplied conservative bound and provider limit are recorded. Missing/excess billing MUST stop subsequent requests and be reported as uncertain.

#### Scenario: One consent flag missing
- **WHEN** either required spend flag is missing
- **THEN** the script performs only free preflight and exits before model requests

#### Scenario: Retry would exceed ceiling
- **WHEN** the reservation for a second structured attempt would exceed max-usd
- **THEN** the retry is refused and no HTTP generation request is sent

#### Scenario: Router price is unknown
- **WHEN** Jev's listed price is dynamic/negative with no approved conservative bound
- **THEN** preflight prints UNKNOWN and the candidate cannot execute a paid request

### Requirement: Writer results are comparable and blind
Every writer candidate SHALL receive identical assembled prompt bytes per fixture. Reading artifacts MUST hide model identities behind randomized letters, with organizer mapping separate from the blind bundle. Metrics MUST include first nonempty-token TTFT, total duration, tokens, actual cost, hashes, settings, finish/failure and actual route/fallback. Owner selection MUST precede default promotion.

#### Scenario: Owner reads blind outputs
- **WHEN** a multi-model writer run finishes
- **THEN** the reading bundle contains letter-labelled chapters without identifying metadata and organizer files preserve mapping/metrics separately

#### Scenario: Stream returns no token
- **WHEN** a writer stream fails before prose
- **THEN** TTFT is null, failure and any billed usage are recorded, and no fabricated timing/quality is emitted

### Requirement: Structured candidates have known-answer scores
Judge and bookkeeper candidates SHALL run fixed known-answer fixture sets through actual schemas, including current moderation/Gatekeeper/validator and extraction/summary contracts in round 1; supplemental batch/digest schemas only after they exist. Reports MUST separate first-attempt/eventual Zod pass, semantic/label agreement, latency distribution, degradation/refusal/timeout and actual cost. Decision cases MUST run at least three repetitions with cost included in preflight.

#### Scenario: Well-formed wrong answer
- **WHEN** a judge returns valid JSON but misses a known mandatory block
- **THEN** parse succeeds but agreement and the promotion-blocking error are reported separately

#### Scenario: Summary wording differs
- **WHEN** a summary preserves required facts using different prose
- **THEN** scoring uses the recorded semantic assertions rather than exact string equality

### Requirement: Artist comparisons include reference support and actual asset costs
Artist evaluation SHALL use the same three prompts both with and without identical fixed references, six cases per candidate, through generateImage. It MUST save image files, reference/prompt hashes, supported settings, actual size, usage and actual cost per image. Unsupported references MUST be marked unsupported rather than dropped.

#### Scenario: Reference-capable artist
- **WHEN** a candidate accepts the fixture references
- **THEN** the real gateway sends those image inputs and saves both reference and text-only case results with actual costs

#### Scenario: Reference input unsupported
- **WHEN** a candidate cannot support a required reference case
- **THEN** that case is reported unsupported and is not silently evaluated as text-only

### Requirement: Runs are reproducible and promotion is explicit
Run manifests SHALL retain fixture/candidate/parameter hashes, random seed, price timestamp, explicit bound sources and local usage for successes/billed failures. Existing artifacts MUST NOT be overwritten/deleted. Jev/default adoption MUST follow design D8's evidence thresholds and owner's writer/artist decision; catalog presence alone MUST NOT count as fitness.

#### Scenario: Repeated run uses existing output path
- **WHEN** a requested output directory already contains a run
- **THEN** the script refuses collision or creates a distinct run directory, preserving originals

#### Scenario: Jev is listed but unproven
- **WHEN** catalog validation succeeds but identity/schema/policy requirements are unresolved
- **THEN** the report keeps Jev experimental and does not change defaults

### Requirement: Jev promotion proves identity and has a fallback
Jev default promotion SHALL require response-metadata/provider-header identity of intended System One, known-answer batch reliability at P=1,4,8 across three repeats, policy block/flag/injection accuracy, p95 latency and actual routed billed price. Design D8 thresholds and owner approval MUST apply. An explicit eligible non-router judge fallback for router-unavailable/auth errors MUST exist before default activation, preserving moderator completion and actual-model usage.

#### Scenario: Router is listed without identity evidence
- **WHEN** catalog contains the requested router id but no verified response identity or routed billing exists
- **THEN** Jev stays experimental and defaults remain unchanged

#### Scenario: Promoted router unavailable
- **WHEN** an approved Jev default fails availability/auth routing
- **THEN** only configured authorized fallback may run, logging actual model; no missing moderation is treated as pass
