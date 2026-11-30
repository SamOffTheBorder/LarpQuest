import 'server-only';

import { z } from 'zod';

import { callStructured, StructuredOutputError } from '@/lib/ai/gateway';
import { resolveStoryApiKey } from '@/lib/ai/api-key';
import { withUntrustedPreamble, untrustedSections } from '@/lib/ai/untrusted';
import { createBudgetGuard } from '@/lib/ai/spend';
import { createUsageRecorder } from '@/lib/ai/usage';
import { assertMember, holdsRole, requireRole } from '@/lib/engine/membership';
import { worldLedgerOperationSchema } from '@/lib/engine/world-advisor-schema';
import type { WorldAdvisorRequest } from '@/lib/engine/world-advisor';
import { getStory } from '@/lib/engine/stories';
import { listEntities } from '@/lib/engine/entities';
import { listLiveChapterProse } from '@/lib/memory/live-chapter-prose';
import { getUniverseVersion } from '@/lib/engine/universes';
import { stripGmNotes } from '@/lib/markdown/gm-notes';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { toJson } from '@/lib/supabase/json';

/**
 * GM-authored world state (Phase 8 — world-authoring capability).
 *
 * Two direct-authoring paths that never call a model:
 *   - `applyGmCanonEdit` — a GM sets/removes top-level world-ledger keys with a
 *     required note, applied atomically via the `apply_gm_canon_edit` RPC, which
 *     also records the change in the World tab's request history and as a
 *     `gm_canon_edit` canon-exception.
 *   - `getArcPlan` / `setArcPlan` — a structured story-trajectory plan stored on
 *     `stories.turn_config.arc_plan`, owner/GM-writable (non-GMs read only shared
 *     arcs with fired beats), feeding
 *     the narrator's context via `readArcPlan` / `liveArcs`.
 *
 * Plus `draftArcPlan` / `reviseArcPlan` — model-assisted arc planning that
 * returns a candidate plan for the GM to review; nothing is persisted until the
 * GM saves it through `setArcPlan`.
 */

// --- Direct canon edit ---

const gmCanonEditOperationsSchema = z
  .array(worldLedgerOperationSchema)
  .min(1, 'A canon edit must carry at least one operation.')
  .max(10, 'A canon edit can carry at most ten operations.')
  .superRefine((operations, context) => {
    const keys = new Set<string>();
    for (const operation of operations) {
      if (keys.has(operation.key)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate ledger key: ${operation.key}`,
        });
      }
      keys.add(operation.key);
    }
  });

const gmCanonEditNoteSchema = z
  .string()
  .trim()
  .min(1, 'A canon edit needs a note saying why.')
  .max(500, 'Keep the canon edit note under 500 characters.');

export type GmCanonEditOperation = z.infer<typeof worldLedgerOperationSchema>;

function recordOrEmpty(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/**
 * Apply a direct GM canon edit: set/remove top-level world-ledger keys with a
 * note, no model call. Owner/GM only. Returns the resulting request shaped like
 * an approved World Advisor edit so the World history renders it identically.
 */
export async function applyGmCanonEdit(
  storyId: string,
  userId: string,
  operations: unknown,
  note: unknown,
): Promise<WorldAdvisorRequest> {
  await requireRole(storyId, userId, ['owner', 'gm']);

  const parsedOperations = gmCanonEditOperationsSchema.parse(operations);
  const parsedNote = gmCanonEditNoteSchema.parse(note);

  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.rpc('apply_gm_canon_edit', {
    p_story_id: storyId,
    p_user_id: userId,
    p_operations: toJson(parsedOperations),
    p_note: parsedNote,
  });

  if (error !== null || data === null || data.length === 0) {
    throw new Error(`Failed to apply canon edit: ${error?.message ?? 'no row returned'}`);
  }

  const result = data[0]!;
  return {
    id: result.request_id,
    storyId,
    requesterId: userId,
    question: parsedNote,
    answer: 'Direct GM canon edit.',
    grounding: 'grounded',
    proposedPatch: parsedOperations,
    status: 'applied',
    failureMessage: null,
    appliedBy: userId,
    beforeLedger: recordOrEmpty(result.before_ledger),
    afterLedger: recordOrEmpty(result.after_ledger),
    createdAt: new Date().toISOString(),
    appliedAt: new Date().toISOString(),
  };
}

// --- Arc plan ---

/** Statuses match the reference campaigns' beat lifecycle (NarutoLarp GM.md). */
export const BEAT_STATUSES = ['pending', 'armed', 'fired', 'void'] as const;
export type BeatStatus = (typeof BEAT_STATUSES)[number];

/**
 * One scheduled beat inside an arc.
 *
 * `trigger` is free text describing the narrative condition that fires the
 * beat ("a cell NPC dies in a fight the PC couldn't reach"). Nothing branches
 * on its content — it is fed verbatim to the narrator and the `beat_checker`.
 *
 * Lifecycle: `pending` → `armed` (only the post-publish beat check) → `fired`
 * (only an explicit owner/GM confirmation). `void` supersedes a beat without
 * deleting its text, mirroring the campaigns' struck-through / dead-canon
 * convention. `locked` marks a beat that fired on real play; a locked beat's
 * text survives any later AI revision of the plan verbatim.
 */
const beatSchema = z.object({
  summary: z.string().trim().min(1).max(2_000),
  trigger: z.string().trim().min(1).max(1_000),
  status: z.enum(BEAT_STATUSES).default('pending'),
  locked: z.boolean().default(false),
  /** An append-only audit line for each GM ruling / arming that touched this beat. */
  revisionNote: z.string().trim().max(1_000).optional(),
});

export type Beat = z.infer<typeof beatSchema>;

const arcEntrySchema = z.object({
  name: z.string().trim().min(1).max(120),
  summary: z.string().trim().min(1).max(2_000),
  characters: z.array(z.string().trim().min(1)).max(30).default([]),
  kind: z.enum(['downtime', 'plot']),
  chaptersAway: z.number().int().min(0).max(999),
  /** The GM's "this arc is happening now" flag. Every arc with `active === true`
   * feeds the narrator each turn, concurrently — story arcs and character arcs
   * alike. Absent/false ⇒ planned but not yet running. */
  active: z.boolean().optional(),
  /** A free-text label grouping related arcs (a character's name, a region, a
   * campaign phase). Purely organisational — it does NOT gate what is live. */
  track: z.string().trim().min(1).max(60).optional(),
  /** A planning hint: names an earlier arc this one is meant to follow. Advisory
   * only — it does not gate `liveArcs` (marking an arc `active` is the signal). */
  startsAfter: z.string().trim().min(1).max(120).optional(),
  /** `shared` feeds every surface; `gm_private` feeds the narrator and the beat
   * check but is stripped from member views and all player-facing context. It
   * does NOT gate `liveArcs` — a private arc still drives the narrator. */
  visibility: z.enum(['shared', 'gm_private']).default('shared'),
  /** Ordered scheduled beats. Optional — an arc with no beats behaves exactly
   * as an arc did before this field existed. A `beats` value that fails
   * validation degrades to no beats (see `readArcPlan`), never a broken plan. */
  beats: z.array(beatSchema).max(50).optional(),
});

export const arcPlanSchema = z
  .array(arcEntrySchema)
  .max(20)
  .superRefine((plan, context) => {
    plan.forEach((arc, index) => {
      if (arc.startsAfter === undefined) {
        return;
      }
      if (arc.startsAfter === arc.name) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Arc "${arc.name}" cannot start after itself.`,
          path: [index, 'startsAfter'],
        });
        return;
      }
      // Must reference an arc that appears earlier in the list — this rejects a
      // missing name, a forward reference, and (transitively) a cycle.
      const referencedEarlier = plan
        .slice(0, index)
        .some((candidate) => candidate.name === arc.startsAfter);
      if (!referencedEarlier) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Arc "${arc.name}" starts after "${arc.startsAfter}", which must be an arc listed before it.`,
          path: [index, 'startsAfter'],
        });
      }
    });
  });

export type ArcPlan = z.infer<typeof arcPlanSchema>;
export type ArcEntry = ArcPlan[number];

function turnConfigOf(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/**
 * The story's arc plan, with GM-private arcs stripped for anyone who is not
 * the owner or a GM. Member-gated. Never throws — a malformed stored plan
 * reads as an empty plan, so a bad write can't break the World tab.
 *
 * This is the member-facing read. The narrator / beat-check path uses
 * `getArcPlanForEngine`, which keeps every arc regardless of visibility.
 */
export async function getArcPlan(storyId: string, userId: string): Promise<ArcPlan> {
  await assertMember(storyId, userId);
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('stories')
    .select('turn_config')
    .eq('id', storyId)
    .single();

  if (error !== null || data === null) {
    return [];
  }

  const plan = readArcPlan(data.turn_config);
  const privileged = await holdsRole(storyId, userId, ['owner', 'gm']);
  // Strict player view: shared arcs, fired beats only. Applied here, on the
  // server, so unfired beats never enter a client component's props.
  return privileged ? plan : stripPrivateArcDirection(plan);
}

/**
 * The full arc plan for engine-internal use (context assembly, the post-publish
 * beat check). Service-role, no member check, GM-private arcs retained. Never
 * expose this result on a player-facing surface — that is `getArcPlan`'s job.
 */
export async function getArcPlanForEngine(storyId: string): Promise<ArcPlan> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('stories')
    .select('turn_config')
    .eq('id', storyId)
    .single();

  if (error !== null || data === null) {
    return [];
  }
  return readArcPlan(data.turn_config);
}

/**
 * Replace the story's arc plan. Owner/GM only. Merges one key into opaque
 * `turn_config` (the `setChapterFormat` pattern); no model call, no chapter
 * change.
 */
export async function setArcPlan(storyId: string, userId: string, plan: unknown): Promise<ArcPlan> {
  await requireRole(storyId, userId, ['owner', 'gm']);
  return persistArcPlan(storyId, plan, { editorId: userId, source: 'gm' });
}

/**
 * Opaque-jsonb accessor for `buildTurnContext`, alongside `readPacing` etc.
 *
 * A whole-plan parse failure still yields `[]` (a bad write can't break the
 * World tab). But a single arc whose `beats` list is malformed degrades to
 * *that arc with no beats* rather than collapsing the entire plan — the beats
 * field is advisory structure, and losing every arc because one beat is
 * wrong-shaped would be a far worse failure than losing one arc's beats.
 */
export function readArcPlan(turnConfig: unknown): ArcPlan {
  const config = turnConfigOf(turnConfig);

  const parsed = arcPlanSchema.safeParse(config.arc_plan);
  if (parsed.success) {
    return parsed.data;
  }

  // Retry once with each arc's beats dropped; if that parses, we lost only the
  // beats on whichever arcs were malformed, not the plan.
  if (Array.isArray(config.arc_plan)) {
    const withoutBeats = config.arc_plan.map((arc) =>
      arc !== null && typeof arc === 'object' && !Array.isArray(arc)
        ? (() => {
            const { beats: _dropped, ...rest } = arc as Record<string, unknown>;
            void _dropped;
            return rest;
          })()
        : arc,
    );
    const retried = arcPlanSchema.safeParse(withoutBeats);
    if (retried.success) {
      return retried.data;
    }
  }

  return [];
}

export const DEFAULT_TRACK = 'main';

// --- Unconfirmed starter arc-plan draft ---
//
// `draftArcPlan` / `reviseArcPlan` normally hand the candidate plan straight to
// the World-tab editor, which holds it in client state until the GM saves. The
// one case that needs a server-side stash is the starter plan drafted in the
// background at premise approval: the GM is being redirected into the new
// story and won't see the World tab for a while. It lands on
// `turn_config.arc_plan_draft` — NOT `arc_plan`, so it never feeds `liveArcs`
// or the narrator — and the World tab pre-loads its draft-review state from it.

/**
 * Stash an unconfirmed candidate arc plan on the story. Service-role, no role
 * check (the only caller is premise approval, acting as the story owner it
 * just created). Overwrites any existing stash. Never touches `arc_plan`.
 */
export async function stashArcPlanDraft(storyId: string, plan: unknown): Promise<void> {
  const parsed = arcPlanSchema.parse(plan);
  const supabase = createServiceRoleClient();
  const { data: story, error: readError } = await supabase
    .from('stories')
    .select('turn_config')
    .eq('id', storyId)
    .single();
  if (readError !== null) {
    throw new Error(`Failed to read story turn_config: ${readError.message}`);
  }
  const turnConfig = turnConfigOf(story.turn_config);
  const { error: writeError } = await supabase
    .from('stories')
    .update({ turn_config: toJson({ ...turnConfig, arc_plan_draft: parsed }) })
    .eq('id', storyId);
  if (writeError !== null) {
    throw new Error(`Failed to stash the arc-plan draft: ${writeError.message}`);
  }
}

/** Read the unconfirmed starter draft, if one is waiting. Member-gated. */
export async function getArcPlanDraft(storyId: string, userId: string): Promise<ArcPlan | null> {
  await assertMember(storyId, userId);
  // The unconfirmed draft is authorial material with unfired beats: GM only.
  if (!(await holdsRole(storyId, userId, ['owner', 'gm']))) {
    return null;
  }
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('stories')
    .select('turn_config')
    .eq('id', storyId)
    .single();
  if (error !== null || data === null) {
    return null;
  }
  const config = turnConfigOf(data.turn_config);
  const parsed = arcPlanSchema.safeParse(config.arc_plan_draft);
  return parsed.success && parsed.data.length > 0 ? parsed.data : null;
}

/** Clear the unconfirmed starter draft (GM saved it, or dismissed it). Owner/GM only. */
export async function clearArcPlanDraft(storyId: string, userId: string): Promise<void> {
  await requireRole(storyId, userId, ['owner', 'gm']);
  const supabase = createServiceRoleClient();
  const { data: story, error: readError } = await supabase
    .from('stories')
    .select('turn_config')
    .eq('id', storyId)
    .single();
  if (readError !== null) {
    throw new Error(`Failed to read story turn_config: ${readError.message}`);
  }
  const turnConfig = turnConfigOf(story.turn_config);
  if (!('arc_plan_draft' in turnConfig)) {
    return;
  }
  const { arc_plan_draft: _removed, ...rest } = turnConfig;
  void _removed;
  const { error: writeError } = await supabase
    .from('stories')
    .update({ turn_config: toJson(rest) })
    .eq('id', storyId);
  if (writeError !== null) {
    throw new Error(`Failed to clear the arc-plan draft: ${writeError.message}`);
  }
}

/**
 * Every arc the GM has marked `active` — all of them, in list order. Story arcs
 * and character arcs run concurrently, so there is no per-track winnowing: an
 * arc is live iff `active === true`. `track` is a label; `startsAfter` is an
 * advisory ordering hint. Pure function of the plan.
 *
 * If the GM has marked nothing active, the narrator simply gets no story
 * direction — an explicit, not accidental, state.
 */
export function liveArcs(plan: ArcPlan): ArcEntry[] {
  return plan.filter((arc) => arc.active === true);
}

/**
 * The first active arc, or null. Retained for callers that only need one.
 */
export function currentArc(plan: ArcPlan): ArcEntry | null {
  return liveArcs(plan)[0] ?? null;
}

// --- Visibility ---
//
// `visibility` is applied at read time (member views) and at context-assembly
// time (player-facing surfaces), NEVER in `liveArcs` — a `gm_private` arc that
// is `active` still drives the narrator. Mirrors how `stripGmNotes` splits
// chapter prose for readers vs. the model.

/** Arcs the GM has marked private. Pure. */
export function gmPrivateArcs(plan: ArcPlan): ArcEntry[] {
  return plan.filter((arc) => arc.visibility === 'gm_private');
}

/** Arcs visible to every member. Pure. */
export function sharedArcs(plan: ArcPlan): ArcEntry[] {
  return plan.filter((arc) => arc.visibility !== 'gm_private');
}

/**
 * A plan with every `gm_private` arc removed. NOT sufficient for a player view
 * on its own (shared arcs keep their unfired beats): member-facing reads use
 * `stripPrivateArcDirection`. Single named stripping point, the same discipline
 * `stripGmNotes` applies to prose.
 */
export function stripPrivateArcs(plan: ArcPlan): ArcPlan {
  return sharedArcs(plan);
}

/**
 * The arc direction a player-facing surface (recap, summaries, options) may
 * see: shared arcs only, and within them only `fired` beats. An `armed` or
 * `pending` beat is authorial foreknowledge and never reaches a player.
 */
export function stripPrivateArcDirection(plan: ArcPlan): ArcPlan {
  return sharedArcs(plan).map((arc) => {
    const { beats, ...rest } = arc;
    // Fired beats only, without the GM's audit trail (`revisionNote`). When no
    // beat has fired the `beats` key is omitted entirely, so even an empty
    // array can't reveal that beats were scheduled.
    const fired = (beats ?? [])
      .filter((beat) => beat.status === 'fired')
      .map(({ revisionNote: _note, ...beat }) => {
        void _note;
        return beat;
      });
    return fired.length > 0 ? { ...rest, beats: fired } : rest;
  });
}

// --- AI drafting & revision ---

/** The model's arc-plan output could not be validated after a retry. */
export class ArcPlanGenerationError extends Error {
  constructor(message = 'The arc planner could not produce a usable plan.') {
    super(message);
    this.name = 'ArcPlanGenerationError';
  }
}

const ARC_PLANNER_PROMPT = withUntrustedPreamble(
  [
    'You are StoryForge\'s arc planner: a senior GM sketching where a running',
    'campaign is heading. Return ONLY a JSON array matching the arc-plan schema —',
    'no prose, no chapter text, no commentary.',
    '',
    'Each arc entry has:',
    '- name: a short title.',
    '- summary: one paragraph on what this arc is and where it takes the story.',
    '- characters: the arc\'s main characters — the ones it centers on, not everyone who appears (free text; may include not-yet-introduced names).',
    '- kind: "plot" for a driving storyline, "downtime" for a low-stakes interlude.',
    '- chaptersAway: your integer estimate of how many chapters until this arc starts (0 = now/next).',
    '- active (optional boolean): true if this arc is already running right now.',
    '  Multiple arcs can be active at once — whole-story plot arcs and individual',
    '  character arcs run in parallel. Mark the ones clearly underway; leave the',
    '  rest for later.',
    '- track (optional): a free-text label grouping related arcs (a character name,',
    '  a region, a campaign phase). Organisational only — it does not decide what',
    '  is running.',
    '- startsAfter (optional): the name of an earlier arc in this list this one is',
    '  meant to follow. A planning hint; never point it at a later arc or at itself.',
    '- visibility (optional): "shared" (default) or "gm_private". Preserve whatever',
    '  an existing arc already has; do not flip an arc\'s visibility.',
    '- beats (optional): an ordered list of scheduled beats, each with a summary, a',
    '  trigger (the narrative condition that fires it), a status, and a locked flag.',
    '  Preserve every existing beat. NEVER alter the summary, trigger, status, or',
    '  locked flag of a beat whose "locked" is true — reproduce it exactly.',
    '',
    'Do not invent established canon, change the world ledger, or alter any',
    'published chapter. Keep the plan to at most a handful of arcs.',
  ].join('\n'),
);

async function buildArcPlannerContext(storyId: string, userId: string): Promise<string> {
  const [story, entities, chapters, plan] = await Promise.all([
    getStory(storyId, userId),
    listEntities(storyId, userId),
    listLiveChapterProse(storyId),
    getArcPlan(storyId, userId),
  ]);

  const universeVersion =
    story.universeId !== null && story.universeVersion !== null
      ? await getUniverseVersion(story.universeId, story.universeVersion)
      : null;
  const canon = universeVersion?.canonBibleSummary ?? universeVersion?.canonBibleRulesOnly ?? null;

  const recentChapters = chapters.slice(-5).map((chapter) => ({
    chapter: chapter.turnNumber,
    prose: stripGmNotes(chapter.prose).slice(-8_000),
  }));

  return untrustedSections([
    { heading: 'Story', untrusted: story.title },
    { heading: 'Pinned canon', untrusted: canon === null ? '(none)' : JSON.stringify(canon, null, 2) },
    {
      heading: 'Active characters',
      untrusted: JSON.stringify(
        entities.filter((entity) => entity.status === 'active').map((entity) => entity.name),
        null,
        2,
      ),
    },
    { heading: 'Recent chapters', untrusted: JSON.stringify(recentChapters, null, 2) },
    { heading: 'Existing arc plan', untrusted: JSON.stringify(plan, null, 2) },
  ]);
}

/**
 * One structured arc-plan generation. Uses the `arc_planner` role — a
 * configurable text role with a hosted default (a full arc-plan JSON is a
 * single large one-shot call, too heavy for the local strict-schema model). A
 * GM can repoint it per story in Model Settings.
 */
async function runArcPlannerCall(
  storyId: string,
  userId: string,
  userPrompt: string,
): Promise<ArcPlan> {
  const story = await getStory(storyId, userId);
  try {
    const result = await callStructured(
      {
        apiKey: (await resolveStoryApiKey(storyId)).key,
        usage: createUsageRecorder(storyId, userId),
        budget: createBudgetGuard(storyId, userId),
      },
      {
        role: 'arc_planner',
        modelConfig: story.modelConfig,
        systemPrompt: ARC_PLANNER_PROMPT,
        userPrompt,
        schema: arcPlanSchema,
        storyId,
      },
    );
    return arcPlanSchema.parse(result.data);
  } catch (error) {
    if (error instanceof StructuredOutputError) {
      throw new ArcPlanGenerationError();
    }
    throw error;
  }
}

/**
 * Draft a candidate arc plan with the model from an optional seed. Owner/GM
 * only. Returns the parsed plan for the GM to review — it is NOT persisted.
 */
export async function draftArcPlan(
  storyId: string,
  userId: string,
  seed?: string,
): Promise<ArcPlan> {
  await requireRole(storyId, userId, ['owner', 'gm']);
  const trimmedSeed = (seed ?? '').trim().slice(0, 1_000);

  const context = await buildArcPlannerContext(storyId, userId);
  const ask = untrustedSections([
    {
      heading: 'Task',
      untrusted:
        trimmedSeed.length > 0
          ? `Draft or extend the arc plan per this direction from the GM:\n${trimmedSeed}`
          : 'No seed given — propose a fresh plan of 2–4 arcs that fits where the story stands.',
    },
  ]);

  return runArcPlannerCall(storyId, userId, `${context}\n\n${ask}`);
}

/**
 * Restore every `locked` beat from `before` into `revised` verbatim, matched
 * by arc name + beat trigger. This is the second half of the lock mechanism:
 * the prompt tells the model not to touch a locked beat, and this guarantees
 * it even if the model rewrites one anyway — the same belt-and-braces the
 * premise pin uses.
 */
function restoreLockedBeats(before: ArcPlan, revised: ArcPlan): ArcPlan {
  const lockedByArc = new Map<string, Beat[]>();
  for (const arc of before) {
    const locked = (arc.beats ?? []).filter((beat) => beat.locked);
    if (locked.length > 0) {
      lockedByArc.set(arc.name, locked);
    }
  }
  if (lockedByArc.size === 0) {
    return revised;
  }

  return revised.map((arc) => {
    const locked = lockedByArc.get(arc.name);
    if (locked === undefined) {
      return arc;
    }
    const lockedTriggers = new Set(locked.map((beat) => beat.trigger));
    const kept = (arc.beats ?? []).filter((beat) => !lockedTriggers.has(beat.trigger));
    return { ...arc, beats: [...locked, ...kept] };
  });
}

/**
 * Revise the existing arc plan with the model per a free-text instruction.
 * Owner/GM only. Returns the parsed revised plan for review — NOT persisted.
 * Any `locked` beat in the current plan is restored verbatim afterward.
 */
export async function reviseArcPlan(
  storyId: string,
  userId: string,
  instruction: string,
): Promise<ArcPlan> {
  await requireRole(storyId, userId, ['owner', 'gm']);
  const trimmed = instruction.trim();
  if (trimmed.length === 0 || trimmed.length > 1_000) {
    throw new Error('Give a revision instruction between 1 and 1,000 characters.');
  }

  const before = await getArcPlanForEngine(storyId);

  const context = await buildArcPlannerContext(storyId, userId);
  const ask = untrustedSections([
    {
      heading: 'Task',
      untrusted: `Apply this change to the existing arc plan and return the ENTIRE revised plan:\n${trimmed}`,
    },
  ]);

  const revised = await runArcPlannerCall(storyId, userId, `${context}\n\n${ask}`);
  return restoreLockedBeats(before, revised);
}

// --- Beat lifecycle writers ---
//
// pending → armed  (only `armBeat`, called by the post-publish beat check)
// armed   → fired  (only `fireBeat`, an explicit owner/GM confirmation)
// any     → void   (`voidBeat`, an owner/GM supersede — text is retained)
//
// All owner/GM-only. Each appends a timestamped line to the beat's
// `revisionNote` rather than overwriting it, so the ruling trail survives.

/** A beat address inside a story's plan. */
export interface BeatRef {
  arcName: string;
  beatIndex: number;
}

function appendRevisionNote(existing: string | undefined, line: string): string {
  const stamped = `[${new Date().toISOString()}] ${line}`;
  const next = existing === undefined || existing.length === 0 ? stamped : `${existing}\n${stamped}`;
  // Keep within the schema cap, dropping the oldest lines first.
  return next.length <= 1_000 ? next : next.slice(next.length - 1_000);
}

async function mutateBeat(
  storyId: string,
  userId: string,
  ref: BeatRef,
  mutate: (beat: Beat) => Beat,
  source: ArcPlanEditSource,
): Promise<ArcPlan> {
  await requireRole(storyId, userId, ['owner', 'gm']);

  const plan = await getArcPlanForEngine(storyId);
  const arcIndex = plan.findIndex((arc) => arc.name === ref.arcName);
  if (arcIndex === -1) {
    throw new Error(`No arc named "${ref.arcName}" in this story's plan.`);
  }
  const arc = plan[arcIndex]!;
  const beats = arc.beats ?? [];
  if (ref.beatIndex < 0 || ref.beatIndex >= beats.length) {
    throw new Error(`No beat at index ${ref.beatIndex} on arc "${ref.arcName}".`);
  }

  const nextBeats = beats.map((beat, index) => (index === ref.beatIndex ? mutate(beat) : beat));
  const nextPlan: ArcPlan = plan.map((entry, index) =>
    index === arcIndex ? { ...entry, beats: nextBeats } : entry,
  );

  // Persist through the same validated write `setArcPlan` uses, but skip its
  // role check (already done) — write directly.
  return persistArcPlan(storyId, nextPlan, { editorId: userId, source });
}

/** Where a live arc-plan write came from; recorded on its `story_plan_edits` row. */
type ArcPlanEditSource = 'gm' | 'beat_check' | 'story_creation';

/**
 * Shared write path for `setArcPlan` and the beat writers. Assumes the caller
 * checked the role.
 *
 * The `apply_arc_plan_edit` RPC sets only `turn_config->'arc_plan'` under a row
 * lock and writes the before/after history row in the same transaction. The
 * previous read-then-write of the whole `turn_config` could lose a concurrent
 * write of another key (`arc_plan_draft`, dice settings).
 */
async function persistArcPlan(
  storyId: string,
  plan: unknown,
  edit: { editorId: string; source: ArcPlanEditSource },
): Promise<ArcPlan> {
  const parsed = arcPlanSchema.parse(plan);
  const supabase = createServiceRoleClient();
  const { error } = await supabase.rpc('apply_arc_plan_edit', {
    p_story_id: storyId,
    p_user_id: edit.editorId,
    p_source: edit.source,
    p_plan: toJson(parsed),
  });
  if (error !== null) {
    throw new Error(`Failed to save the arc plan: ${error.message}`);
  }
  return parsed;
}

/**
 * Move a `pending` beat to `armed`. Called by the post-publish beat check when
 * the beat's trigger condition holds. A no-op mutation is applied to a beat
 * that is already past `pending` (idempotent re-arm).
 */
export async function armBeat(
  storyId: string,
  userId: string,
  ref: BeatRef,
  note: string,
): Promise<ArcPlan> {
  return mutateBeat(storyId, userId, ref, (beat) =>
    beat.status === 'pending'
      ? { ...beat, status: 'armed', revisionNote: appendRevisionNote(beat.revisionNote, note) }
      : beat,
    'beat_check',
  );
}

/**
 * Confirm an `armed` beat as `fired`. Owner/GM only. `locked` marks a beat
 * that ran on real play so later AI revision preserves it verbatim.
 */
export async function fireBeat(
  storyId: string,
  userId: string,
  ref: BeatRef,
  options: { locked?: boolean; note?: string } = {},
): Promise<ArcPlan> {
  return mutateBeat(storyId, userId, ref, (beat) => ({
    ...beat,
    status: 'fired',
    locked: options.locked ?? beat.locked,
    revisionNote: appendRevisionNote(beat.revisionNote, options.note ?? 'Confirmed fired by GM.'),
  }), 'gm');
}

/**
 * Supersede a beat: status `void`, text retained. Owner/GM only. Mirrors the
 * campaigns' struck-through / dead-canon convention — a compensating state,
 * not a delete.
 */
export async function voidBeat(
  storyId: string,
  userId: string,
  ref: BeatRef,
  reason: string,
): Promise<ArcPlan> {
  return mutateBeat(storyId, userId, ref, (beat) => ({
    ...beat,
    status: 'void',
    revisionNote: appendRevisionNote(beat.revisionNote, `Voided: ${reason}`),
  }), 'gm');
}

/**
 * Ensure a `gm_private` arc tracked under `arcName` exists and append one
 * `armed` beat to it. Used by the character generator to schedule an
 * awakening condition. Owner/GM only. Idempotent on the arc; the beat is
 * always appended (the caller decides whether to call it).
 */
export async function addPrivateArmedBeat(
  storyId: string,
  userId: string,
  arcName: string,
  beat: { summary: string; trigger: string; note?: string },
): Promise<ArcPlan> {
  await requireRole(storyId, userId, ['owner', 'gm']);

  const plan = await getArcPlanForEngine(storyId);
  const newBeat: Beat = {
    summary: beat.summary,
    trigger: beat.trigger,
    status: 'armed',
    locked: false,
    revisionNote: appendRevisionNote(undefined, beat.note ?? 'Scheduled at character creation.'),
  };

  const existingIndex = plan.findIndex((arc) => arc.name === arcName);
  if (existingIndex !== -1) {
    const arc = plan[existingIndex]!;
    const nextPlan: ArcPlan = plan.map((entry, index) =>
      index === existingIndex ? { ...entry, beats: [...(arc.beats ?? []), newBeat] } : entry,
    );
    return persistArcPlan(storyId, nextPlan, { editorId: userId, source: 'story_creation' });
  }

  const nextPlan: ArcPlan = [
    ...plan,
    {
      name: arcName,
      summary: `${arcName}'s scheduled progression.`,
      characters: [arcName],
      kind: 'plot',
      chaptersAway: 0,
      active: true,
      track: arcName,
      visibility: 'gm_private',
      beats: [newBeat],
    },
  ];
  return persistArcPlan(storyId, nextPlan, { editorId: userId, source: 'story_creation' });
}
