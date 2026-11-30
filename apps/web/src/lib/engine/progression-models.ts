import { CAPABILITY_STATUSES, type CapabilityStatus } from '@/lib/engine/schema';

/**
 * Progression model dispatch.
 *
 * Models resolve through this table, never through a conditional. Callers
 * resolve a universe version's `progression_model` slug once via
 * `resolveProgressionModel` and use what comes back; they contain no branch
 * on which model they got, and none on genre, universe, or media type — same
 * discipline as `turn-modes.ts`.
 *
 * Phase 2 registers exactly two models (build plan Part 10): `none` and
 * `ability_unlock`. Adding a later one (`numeric_scaling`, etc.) is a new
 * entry here and no change to any caller.
 */

/**
 * A model's capability-status ladder, for read-only display (progression-view
 * capability). Derived from the same transition table `validateTransition`
 * enforces, so the two cannot disagree.
 */
export interface ProgressionModelDescription {
  /** Every status this model recognizes. */
  statuses: readonly string[];
  /** status -> the statuses it may transition to. */
  transitions: Readonly<Record<string, readonly string[]>>;
  /** Statuses from which no further transition is allowed. */
  terminalStatuses: readonly string[];
  /** Narrative-cause tags a transition may cite; empty when the model does
   * not use them. Resolved from the universe version's `progression_config`. */
  causeTags: readonly string[];
}

export interface ProgressionModel {
  name: string;
  /**
   * Whether a value transition on a schema field is allowed under this
   * model. Absent means every transition is allowed. Only ever called for
   * fields the model cares about — `ability_unlock` and
   * `gated_capability_ladder` only inspect `capability_list` items; every
   * other field type passes through unchecked by the model (schema-level
   * typing still applies separately).
   *
   * `toItem` is the full incoming capability item (not just its `status`),
   * passed so a model can inspect item-level fields beyond status —
   * `gated_capability_ladder` reads a `cause` tag off it. `progressionConfig`
   * is the owning universe version's opaque config, passed so a model can
   * read its own declared settings (`gated_capability_ladder` reads the
   * allowed cause-tag set from it) without the dispatch table itself needing
   * to know any model's config shape. Both optional and additive:
   * `ability_unlock`/`none` ignore them, and the one existing call site
   * already had both values in scope, so passing them costs nothing.
   */
  validateTransition?(
    field: { type: string },
    from: unknown,
    to: unknown,
    toItem?: Record<string, unknown>,
    progressionConfig?: Record<string, unknown>,
  ): boolean;

  /**
   * A read-only description of this model's status ladder, for the
   * per-story Progression tab (progression-view capability). Returns null
   * for a model with no ladder (`none`). Additive — a caller that only
   * validates transitions never touches this.
   */
  describe?(progressionConfig?: Record<string, unknown>): ProgressionModelDescription | null;

  /**
   * Capability statuses in which a capability may be used in a submission.
   * Omitted means the model declares no usable-status vocabulary, so the
   * deterministic capability-gating check produces no finding for it
   * (model-call-reduction, slice 1). Every listed status MUST be one of the
   * model's own `statuses`.
   */
  usableStatuses?: readonly string[];
}

/** statuses whose transition list is empty — the single source for "terminal". */
function terminalOf(transitions: Readonly<Record<string, readonly string[]>>): readonly string[] {
  return Object.keys(transitions).filter((status) => transitions[status]!.length === 0);
}

const NONE: ProgressionModel = {
  name: 'none',
  describe() {
    return null;
  },
};

/**
 * The Part 3.3 capability status lifecycle:
 *   proposed -> developing -> available -> mastered | lost | sealed
 * mastered, lost, and sealed are terminal — no further transition is
 * accepted once a capability reaches one of them.
 */
const ABILITY_UNLOCK_TRANSITIONS: Record<CapabilityStatus, readonly CapabilityStatus[]> = {
  proposed: ['developing'],
  developing: ['available'],
  available: ['mastered', 'lost', 'sealed'],
  mastered: [],
  lost: [],
  sealed: [],
};

function isCapabilityStatus(value: unknown): value is CapabilityStatus {
  return typeof value === 'string' && (CAPABILITY_STATUSES as readonly string[]).includes(value);
}

const ABILITY_UNLOCK: ProgressionModel = {
  name: 'ability_unlock',
  usableStatuses: ['available', 'mastered'],
  validateTransition(field, from, to) {
    if (field.type !== 'capability_list') {
      return true;
    }

    if (!isCapabilityStatus(from) || !isCapabilityStatus(to)) {
      return false;
    }

    return ABILITY_UNLOCK_TRANSITIONS[from].includes(to);
  },
  describe() {
    return {
      statuses: CAPABILITY_STATUSES,
      transitions: ABILITY_UNLOCK_TRANSITIONS,
      terminalStatuses: terminalOf(ABILITY_UNLOCK_TRANSITIONS),
      causeTags: [],
    };
  },
};

/**
 * A campaign-import capability's three-rung lifecycle (import-markdown-
 * campaign spec, "gated-capability-ladder progression model"):
 *   theoretical -> developing -> mastered | lost
 * mastered and lost are terminal. Distinct from `ability_unlock`'s
 * six-state lifecycle — see schema.ts's note on why `capability_list`
 * items are not restricted to one model's status vocabulary at the schema
 * layer.
 */
const GATED_CAPABILITY_LADDER_STATUSES = ['theoretical', 'developing', 'mastered', 'lost'] as const;
type GatedCapabilityLadderStatus = (typeof GATED_CAPABILITY_LADDER_STATUSES)[number];

const GATED_CAPABILITY_LADDER_TRANSITIONS: Record<
  GatedCapabilityLadderStatus,
  readonly GatedCapabilityLadderStatus[]
> = {
  theoretical: ['developing'],
  developing: ['mastered', 'lost'],
  mastered: [],
  lost: [],
};

function isGatedCapabilityLadderStatus(value: unknown): value is GatedCapabilityLadderStatus {
  return (
    typeof value === 'string' &&
    (GATED_CAPABILITY_LADDER_STATUSES as readonly string[]).includes(value)
  );
}

/**
 * The set of narrative-cause tags a transition may cite, read from the
 * universe version's `progression_config.causeTags` (an array of strings).
 * Declared per-universe rather than hardcoded so this model stays generic —
 * NarutoLarp's import seeds `["training", "forced-by-fight", "near-death",
 * "discovery", "bloodline-trigger"]`, but nothing here names that set.
 */
function allowedCauseTags(progressionConfig: Record<string, unknown> | undefined): readonly string[] {
  const causeTags = progressionConfig?.causeTags;
  return Array.isArray(causeTags) ? causeTags.filter((tag): tag is string => typeof tag === 'string') : [];
}

const GATED_CAPABILITY_LADDER: ProgressionModel = {
  name: 'gated_capability_ladder',
  validateTransition(field, from, to, toItem, progressionConfig) {
    if (field.type !== 'capability_list') {
      return true;
    }

    if (!isGatedCapabilityLadderStatus(from) || !isGatedCapabilityLadderStatus(to)) {
      return false;
    }

    if (!GATED_CAPABILITY_LADDER_TRANSITIONS[from].includes(to)) {
      return false;
    }

    const cause = toItem?.cause;
    if (typeof cause !== 'string' || cause.length === 0) {
      return false;
    }

    return allowedCauseTags(progressionConfig).includes(cause);
  },
  describe(progressionConfig) {
    return {
      statuses: GATED_CAPABILITY_LADDER_STATUSES,
      transitions: GATED_CAPABILITY_LADDER_TRANSITIONS,
      terminalStatuses: terminalOf(GATED_CAPABILITY_LADDER_TRANSITIONS),
      causeTags: allowedCauseTags(progressionConfig),
    };
  },
};

const PROGRESSION_MODELS: Record<string, ProgressionModel> = {
  none: NONE,
  ability_unlock: ABILITY_UNLOCK,
  gated_capability_ladder: GATED_CAPABILITY_LADDER,
};

export const DEFAULT_PROGRESSION_MODEL = 'none';

export class UnknownProgressionModelError extends Error {
  constructor(readonly progressionModel: string) {
    super(
      `Unknown progression model "${progressionModel}". Registered models: ${Object.keys(PROGRESSION_MODELS).join(', ')}.`,
    );
    this.name = 'UnknownProgressionModelError';
  }
}

export function resolveProgressionModel(progressionModel: string): ProgressionModel {
  const resolved = PROGRESSION_MODELS[progressionModel];

  if (resolved === undefined) {
    throw new UnknownProgressionModelError(progressionModel);
  }

  return resolved;
}

export function registeredProgressionModels(): readonly string[] {
  return Object.keys(PROGRESSION_MODELS);
}
