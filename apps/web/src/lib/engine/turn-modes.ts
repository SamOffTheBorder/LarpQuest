/**
 * Turn mode dispatch.
 *
 * Modes resolve through this table, never through a conditional. The turn loop
 * calls `resolveTurnMode(story.turn_config.mode)` and uses what comes back; it
 * contains no branch on which mode it got, and none on genre, universe, or
 * media type — those are not inputs to the engine at all.
 *
 * Phase 1 registered exactly one mode, `freeform`. Phase 7 added the other
 * five from build plan Part 9 (`action`, `scene`, `investigation`,
 * `dialogue`, `montage`). Adding a later one is a new entry here and no
 * change to the turn loop.
 */

import { UNTRUSTED_CONTENT_PREAMBLE } from '@/lib/ai/untrusted';
import {
  DEFAULT_CHAPTER_FORMAT,
  type ChapterFormat,
} from '@/lib/engine/chapter-formats';

/**
 * Turning-point marker (fight-chapter-split capability). Narration stays a
 * streaming, plain-text call for every mode — there is no structured-output
 * variant of narration in this codebase, and building one would cost every
 * `action` turn its live streaming just to carry one boolean. Instead, an
 * eligible turn's prompt asks the narrator to end its prose with this exact
 * line when signaling a turning point rather than a resolution; the engine
 * detects and strips it from the final streamed prose (turns.ts) before the
 * chapter is validated or persisted, so it is never shown to a reader.
 */
export const TURNING_POINT_MARKER = '[TURNING_POINT]';

/**
 * Detect and strip the turning-point marker from streamed narration prose.
 * Only recognizes the marker as the last non-empty line, exact and
 * case-sensitive — deliberately narrow, so player-submitted content (fenced
 * as untrusted input in the *prompt*, never in the model's *output*) cannot
 * coincidentally trigger it, and a near-miss from the model simply fails to
 * signal a turning point rather than being force-matched.
 *
 * `eligible: false` always strips the marker if present and never reports a
 * turning point, regardless of what the model emitted — the eligibility
 * check is enforced here in code, not left to the prompt alone.
 */
export function extractTurningPoint(prose: string, eligible: boolean): { prose: string; turningPoint: boolean } {
  const lines = prose.split('\n');

  let lastNonEmptyIndex = -1;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    if (lines[i]?.trim().length !== 0) {
      lastNonEmptyIndex = i;
      break;
    }
  }

  if (lastNonEmptyIndex === -1 || lines[lastNonEmptyIndex]?.trim() !== TURNING_POINT_MARKER) {
    return { prose, turningPoint: false };
  }

  const strippedLines = lines.slice(0, lastNonEmptyIndex);
  while (strippedLines.length > 0 && strippedLines[strippedLines.length - 1]?.trim().length === 0) {
    strippedLines.pop();
  }

  return { prose: strippedLines.join('\n'), turningPoint: eligible };
}

/**
 * Whether a turn is eligible for the turning-point marker: submissions come
 * from at most one distinct submitting entity, and the turn is not itself a
 * continuation of an earlier fight-split chapter.
 *
 * A fight's opponent does not have to be another submitting player — it can
 * be any established character in the story (an NPC, a monster, a rival who
 * never submits anything). Only one *side* of the fight is guaranteed to
 * have a submission at all, so the structural check can no longer count two
 * submitting entities; it only rules out the cases that are clearly not a
 * 1v1 (a turn with two or more distinct submitting entities is presumed to
 * be several player characters acting independently or against each other
 * in ways this capability doesn't adjudicate, and a continuation turn can
 * never split again). Whether a single-submitter turn is actually a fight,
 * and who the opponent is, is left entirely to the model's own reading of
 * the submission and the established entities — the prompt only offers the
 * marker when this structural check passes.
 */
export function isTurningPointEligible(
  submissionEntityIds: readonly (string | null)[],
  continuesChapterId: string | null,
  combatPause: string,
): boolean {
  if (continuesChapterId !== null) {
    return false;
  }

  const distinctEntityIds = new Set(submissionEntityIds.filter((id): id is string => id !== null));
  return distinctEntityIds.size <= 1 && combatPauseAllowsAutoSplit(combatPause);
}

/** Story-level policy inputs a turn mode's prompt may fold in. Multiplayer,
 * Phase 5 — resolved through fixed lookups keyed by value, never a branch on
 * genre or universe identity. */
export interface TurnModeStoryContext {
  contentRating: string;
  conflictPolicy: string;
  /** Story-level pacing preference — how far the narrator should push plot
   * progression each turn vs. holding on downtime, filler, and training
   * beats. Fixed lookup keyed by value, same as contentRating/conflictPolicy;
   * never a branch on genre or universe. */
  pacing?: string;
  /** Story-level dialogue density multiplier; 1 is balanced. */
  talkativeness?: number;
  /** Story-level combat-pause preference — how a fight is broken up for
   * player input instead of resolved end-to-end. Fixed lookup keyed by
   * value, same as pacing. */
  combatPause?: string;
  previousFightStop?: number | null;
  /** Story-level passive resource regeneration. Fixed lookup keyed by
   * value; the pools themselves are defined by the universe schema, never
   * by engine code. */
  resourceRegen?: string;
  /** Story-level output shape. Absent means `standard` so existing callers
   * and stories retain byte-identical system prompts. */
  chapterFormat?: ChapterFormat;
  /** Characters with submissions on this turn, in submission order. */
  participants?: readonly { name: string }[];
  /** Label of the first resource field on the universe's character schema. */
  resourceLabel?: string | null;
  /** Gatekeeper rulings for this turn's proposals, pre-formatted as prose
   * lines. Empty when no submission this turn carried a proposal — see the
   * gatekeeper capability. Never a branch on genre or universe; this is
   * per-turn data, not a policy-value lookup like the other two fields. */
  gatekeeperRulings?: string[];
  /** Whether this turn is eligible for the fight-chapter-split turning-point
   * marker (fight-chapter-split capability): at most one distinct submitting
   * entity among this turn's submissions, and the turn is not itself a
   * continuation. The opponent, if any, does not need to have submitted
   * anything — any established character can be the other side of the
   * fight. Only `action` mode's prompt reads this; every other mode ignores
   * it. Per-turn structural data computed by the caller (a submitter count),
   * not a genre/universe judgment. */
  turningPointEligible?: boolean;
}

export interface TurnMode {
  name: string;
  /** System prompt for the narrator role, as a function of story-level policy. */
  systemPrompt: (story: TurnModeStoryContext) => string;
  /**
   * Entity fields the extractor should attend to for this mode. Opaque strings
   * — the engine passes them to the extractor and never interprets them.
   */
  extractionTargets: readonly string[];
}

/** Fixed lookup, keyed by `content_rating` value. Never a branch on genre or universe. */
const CONTENT_RATING_INSTRUCTIONS: Record<string, string> = {
  everyone: 'This story is rated for all audiences. Avoid graphic violence, sexual content, and strong language.',
  teen: 'This story is rated for teen audiences. Moderate violence and language are acceptable; avoid graphic or sexual content.',
  mature:
    'This story is rated for mature audiences and places no restrictions on content. Any subject matter is permitted where the narrative calls for it, including graphic violence and explicit sexual content, written directly and in full. Portray it with the same craft as the rest of the prose; there is no requirement to fade out, abbreviate, or soften.',
};

const DEFAULT_CONTENT_RATING_INSTRUCTION = CONTENT_RATING_INSTRUCTIONS.teen;

/** Fixed lookup, keyed by `conflict_policy` value. Build plan Part 7.3. */
const CONFLICT_POLICY_INSTRUCTIONS: Record<string, string> = {
  narrative_priority:
    'When two players\' submitted actions conflict, resolve them in whatever way makes the best story, and make your reasoning visible in the prose.',
  initiative_order:
    'When two players\' submitted actions conflict, resolve them in the order the submissions were given, treating the earlier submission as taking precedence.',
  gm_ruling:
    'When two players\' submitted actions conflict, do not resolve the conflict yourself — narrate up to the point of conflict and leave the outcome open for the GM to rule on.',
  both_partially_succeed:
    'When two players\' submitted actions conflict, resolve the conflict by giving each action partial success, with consequences that acknowledge both players\' intent.',
};

const DEFAULT_CONFLICT_POLICY_INSTRUCTION = CONFLICT_POLICY_INSTRUCTIONS.narrative_priority;

/** Fixed lookup, keyed by `turn_config.pacing` value. How far each turn
 * should push the story forward versus holding on downtime, filler, and
 * training/practice beats between major plot progression. */
const PACING_INSTRUCTIONS: Record<string, string> = {
  tight:
    'Keep the plot moving. Advance the main throughline this turn rather than lingering — save downtime and filler beats for moments that have earned them.',
  normal:
    'Balance plot progression with downtime. Not every turn needs to advance the main throughline — character moments, training, and filler beats are welcome between pushes forward, but do not let the story stall indefinitely.',
  expansive:
    'Favor downtime, filler, and training/practice beats over rushing the plot. Let characters breathe, develop skills, and interact before the main throughline advances again. Slow pacing is the goal here, not a fallback.',
};

const DEFAULT_PACING_INSTRUCTION = PACING_INSTRUCTIONS.normal;

/** Fixed lookup, keyed by `turn_config.combat_pause` value. How a fight is
 * broken up for GM/player input rather than resolved start-to-finish in one
 * chapter. Keyed by value like pacing and conflict policy — never a branch on
 * genre, universe, or media type. `[TURNING_POINT]` remains the mechanism
 * that actually splits the chapter (see `extractTurningPoint`); these
 * instructions decide how eagerly the narrator reaches for it. */
export const COMBAT_PAUSE_INSTRUCTIONS: Record<string, string> = {
  never:
    'Resolve fights to their conclusion within this chapter. Do not stop partway to ask for further input.',
  turning_point:
    'When a fight reaches a genuine dramatic turning point rather than its resolution, you may stop there and leave the outcome open for the next chapter. A fight takes at most 5 player stops.',
  before_first_blow:
    'Treat a fight as something the players steer. Write the approach and positioning, then STOP BEFORE THE FIRST BLOW LANDS. Once underway, resolve it one exchange at a time, stopping again whenever the situation meaningfully changes. A serious fight takes 2 to 5 player stops, counting the stop before the first blow.',
  opening_call:
    'Stop before the first blow lands, then resolve the fight in phases. Stop again only at a real turning point where the next player choice changes the result: a reversal, a new threat, or a choice between costs. A serious fight takes 1 to 5 player stops, counting the stop before the first blow.',
};

const SERIOUS_FIGHT_BUDGET = 'A serious fight matters to the plot, a participating player character’s own story, or the GM’s story direction. Any other fight, such as a random street encounter or an inconsequential spar, resolves in this chapter without a stop. When unsure, a named established character with history is serious; an unnamed one is trivial. A player’s submitted choice to yield, flee or surrender may end a fight before the minimum; never end a serious fight early on your own initiative. A turning-point marker split is not a player stop.';
export const COMBAT_PAUSE_BUDGET_LINES: Record<string, string> = {
  never: '', turning_point: SERIOUS_FIGHT_BUDGET, before_first_blow: SERIOUS_FIGHT_BUDGET, opening_call: SERIOUS_FIGHT_BUDGET,
};
export const COMBAT_PAUSE_ALLOWS_AUTO_SPLIT: Record<string, boolean> = {
  never: true, turning_point: true, before_first_blow: false, opening_call: false,
};
function ownTableValue<T>(table: Record<string, T>, key: string, fallback: T): T {
  return Object.hasOwn(table, key) ? table[key]! : fallback;
}
export function combatPauseAllowsAutoSplit(value: string): boolean {
  return ownTableValue(COMBAT_PAUSE_ALLOWS_AUTO_SPLIT, value, COMBAT_PAUSE_ALLOWS_AUTO_SPLIT.turning_point ?? true);
}

export function readPreviousFightStop(prose: string | null): number | null {
  if (typeof prose !== 'string') return null;
  const lines = prose.split(/\r?\n/);
  const status = lines.lastIndexOf('## STATUS');
  if (status < 0) return null;
  const fight = lines.slice(status + 1).filter(line => line.startsWith('**Fight:**')).at(-1);
  if (!fight || /\bover\s*:/i.test(fight)) return null;
  const match = /\bstop\s+(\d+)\b/i.exec(fight);
  return match ? Math.max(1, Math.min(5, Number(match[1]))) : null;
}

const DEFAULT_COMBAT_PAUSE_INSTRUCTION: string = COMBAT_PAUSE_INSTRUCTIONS.turning_point ?? '';

/** Fixed lookup for tracked pools or untracked tiredness bands, keyed by
 * `turn_config.resource_regen`. Recovery is narrated in the status block;
 * the engine does not tick resources or conditions itself. */
const RESOURCE_REGEN_INSTRUCTIONS: Record<string, Record<string, string>> = {
  tracked: {
    none: '',
    slow:
      'Tracked pools recover slowly on their own. On a turn with no fighting, restore roughly 5% of each character\'s maximum, and none at all during a fight. Show the new value in the status block.',
    standard:
      'Tracked pools recover on their own between fights. On a turn with no fighting, restore roughly 10% of each character\'s maximum, and none at all during a fight. Show the new value in the status block.',
    fast:
      'Tracked pools recover quickly on their own. On a turn with no fighting, restore roughly 25% of each character\'s maximum, and none at all during a fight. Show the new value in the status block.',
  },
  untracked: {
    none: '',
    slow: 'Characters recover on their own between fights. After every third turn with no fighting, move each character one tiredness band toward fresh, and none at all during a fight. Show the new band in the status block.',
    standard: 'Characters recover on their own between fights. After every second turn with no fighting, move each character one tiredness band toward fresh, and none at all during a fight. Show the new band in the status block.',
    fast: 'Characters recover on their own between fights. After each turn with no fighting, move each character one tiredness band toward fresh, and none at all during a fight. Show the new band in the status block.',
  },
};

export const DEFAULT_COMBAT_PAUSE = 'turning_point';
export const DEFAULT_RESOURCE_REGEN = 'none';

export function registeredCombatPauseValues(): readonly string[] {
  return Object.keys(COMBAT_PAUSE_INSTRUCTIONS);
}

export function registeredResourceRegenValues(): readonly string[] {
  return Object.keys(RESOURCE_REGEN_INSTRUCTIONS.tracked ?? {});
}

/** A story's combat-pause preference, per `turn_config.combat_pause`. Same
 * read pattern as `readActiveMode`/`readPacing`. */
export function readCombatPause(turnConfig: unknown): string {
  if (turnConfig === null || typeof turnConfig !== 'object') return DEFAULT_COMBAT_PAUSE;
  const value = (turnConfig as Record<string, unknown>).combat_pause;
  return typeof value === 'string' && value.length > 0 ? value : DEFAULT_COMBAT_PAUSE;
}

/** A story's resource-regen preference, per `turn_config.resource_regen`. */
export function readResourceRegen(turnConfig: unknown): string {
  if (turnConfig === null || typeof turnConfig !== 'object') return DEFAULT_RESOURCE_REGEN;
  const value = (turnConfig as Record<string, unknown>).resource_regen;
  return typeof value === 'string' && value.length > 0 ? value : DEFAULT_RESOURCE_REGEN;
}

function campaignFormatLines(story: TurnModeStoryContext): string[] {
  if ((story.chapterFormat ?? DEFAULT_CHAPTER_FORMAT) !== 'campaign') {
    return [];
  }

  const participantNames = story.participants?.map((participant) => participant.name) ?? [];
  const participants = participantNames.length > 0 ? participantNames.join(', ') : '(none)';
  const resourceLabel = story.resourceLabel?.trim();
  const statusHeader = resourceLabel
    ? `| PC | ${resourceLabel} | Condition | Location | This chapter |`
    : '| PC | Condition | Location | This chapter |';
  const statusDivider = resourceLabel
    ? '|---|---|---|---|---|'
    : '|---|---|---|---|';
  const fightHeader = resourceLabel
    ? `| Character | Side | ${resourceLabel} | Condition | Standing |`
    : '| Character | Side | Condition | Standing |';

  return [
    '',
    '## Required chapter structure (campaign format)',
    '',
    `Participating player characters this turn: ${participants}.`,
    '',
    'Open the chapter with:',
    '',
    '*<place> | <event> | <moment>*',
    'This scene line names the start, never the ending.',
    '**Player choices, this round:**',
    '- **<character name>:** "<their submitted action>"',
    '(one line per participating character, copied from Player Choices This Turn)',
    'A player choice consisting only of a number or an "n"/"and" list of numbers',
    'picks from that character\'s ## Options in the previous chapter. Treat it as',
    'the chosen option and copy the chosen option into the Player choices line.',
    '',
    'Then write a Reality Check. For every participating character action,',
    'answer **Can they do this?** as **Yes**, **Yes, with limits**,',
    '**Partially**, or **No**. Explain each answer through the world\'s rules or a precedent already known in the story, and name the catch, if any, in one line. Never say whether the move will succeed or how the action ends; the prose shows that. When a',
    'Gatekeeper ruling for that action appears above, that ruling is the',
    'Reality Check answer; render it in this shape and preserve every limit.',
    '',
    'A chapter mainly about a fight involving a participating player character is a fight chapter. For a fight chapter, the following instructions take precedence over the per-character sections and PC STATUS table below:',
    'Immediately after the Reality Check write **Before the fight:** in 3 to 6 lines: terrain, injuries and tiredness each side brings, what each side knows, and shared history.',
    'Replace per-character sections with numbered ## <ordinal>. <phase title> sections following the whole exchange in order. A participating character outside the fight keeps a ## <ordinal>. <short scene title> — <character name> section after the phases.',
    `Start ## STATUS with fight standings: ${fightHeader}`,
    'Include one row per combatant, including opponents. Use the established Condition bands; Standing is Fighting, Down, Out, Fled, Yielded, Won or Lost.',
    'Below the standings write **Fight:** <short fight name> — stop <N> of at most 5 while continuing, or **Fight:** <short fight name> — over: <winner> won when it ends.',
    'Include the PC STATUS table only for participating characters outside the fight, below the fight table. What moved, Open threads and Options follow; Options remains last.',
    'In any other campaign chapter ending mid-fight or ending a fight, also write the appropriate fight line directly above **What moved:**.',
    'When a fight ends, end its prose with a paragraph stating who won and lost, fled or yielded, matching the fight line. In a fight chapter this closing call is the last paragraph of the final phase section, after any coda; in another chapter it ends the fight. Do not write a closing call while the fight continues.',
    'Headings, phase titles, the scene line and pre-fight block describe the moment and never reveal the result: for example The Rooftop Opening, not Ben Falls.',
    'The choice echo, Reality Check, pre-fight block, STATUS and Options together take about a fifth of the chapter.',
    '',
    'Then write one section per participating character, headed exactly like:',
    '## <ordinal>. <a short scene title> — <character name>',
    '',
    'End the chapter with this status block:',
    '',
    '## STATUS',
    '',
    statusHeader,
    statusDivider,
    '(one row per participating character)',
    '',
    '**What moved:** <one or two sentences on what changed>',
    '**Open threads:** <the unresolved situations going forward>',
    '',
    'If a "Story Direction (GM-authored)" section is present in the context (it',
    'may describe one or more concurrent arcs), let it inform the open threads',
    'and the options — nudge toward those arcs where they fit, but do not force',
    'any to begin this turn. If that section lists scheduled beats, never name,',
    'foreshadow, or hint at them in the status block, the open threads, or the',
    'options — they surface only inside the prose, and only if the scene',
    'genuinely produces the trigger.',
    '',
    'Then end with:',
    '',
    '## Options',
    '',
    'For each participating character, give 2–4 numbered options for what',
    'they could do next, starting each character block with a heading line',
    '### <character name> followed by the numbered list.',
    'Each option must be a concrete action grounded in that character\'s current state and the open threads above. No risk labels.',
    'Each option differs in approach, target or risk; none is another reworded.',
    'Never end with an open-ended "what do you do?" prompt.',
    '',
    'Write a full chapter of roughly 1500–3000 words. Do not stop short,',
    'truncate the response, or omit any required section above.',
  ];
}

/** Shared by every mode's systemPrompt: content-rating/conflict-policy
 * instructions plus, when present, the Gatekeeper rulings section. Mode
 * prompts differ only in the lines that precede this common tail. */
function policyAndRulingLines(story: TurnModeStoryContext): string[] {
  const contentInstruction = CONTENT_RATING_INSTRUCTIONS[story.contentRating] ?? DEFAULT_CONTENT_RATING_INSTRUCTION;
  const conflictInstruction = CONFLICT_POLICY_INSTRUCTIONS[story.conflictPolicy] ?? DEFAULT_CONFLICT_POLICY_INSTRUCTION;
  const pacingInstruction =
    story.pacing !== undefined ? (PACING_INSTRUCTIONS[story.pacing] ?? DEFAULT_PACING_INSTRUCTION) : DEFAULT_PACING_INSTRUCTION;

  const talkativeness = story.talkativeness ?? 1;
  const talkInstruction = talkativeness >= 3.5
    ? 'Make dialogue the dominant mode of the chapter. Use sustained, natural back-and-forth exchanges and let characters react verbally to important beats, while still preserving action and scene clarity. Do not pad scenes with repetitive or needless lines.'
    : talkativeness >= 2
      ? 'Use frequent, substantial character dialogue and back-and-forth exchanges. Dramatize important beats through what characters say and ask; do not replace interaction with narrator summary.'
    : talkativeness >= 1.15
      ? 'Favor character dialogue and conversational exchanges when characters are present. Use narration to connect beats, not summarize interactions that could be spoken.'
      : talkativeness <= 0.85
        ? 'Keep dialogue selective and purposeful; narration may carry more of the scene while important character voices remain distinct.'
        : 'Balance narration with direct character dialogue. Let characters speak for themselves during important interactions instead of summarizing every exchange.';
  const combatPauseInstruction =
    story.combatPause !== undefined
      ? ownTableValue(COMBAT_PAUSE_INSTRUCTIONS, story.combatPause, DEFAULT_COMBAT_PAUSE_INSTRUCTION)
      : DEFAULT_COMBAT_PAUSE_INSTRUCTION;
  const resourceRegenTable = ownTableValue(RESOURCE_REGEN_INSTRUCTIONS, story.resourceLabel?.trim() ? 'tracked' : 'untracked', {});
  const resourceRegenInstruction = ownTableValue(resourceRegenTable, story.resourceRegen ?? DEFAULT_RESOURCE_REGEN, '');
  const pause = story.combatPause ?? DEFAULT_COMBAT_PAUSE;
  const budget = ownTableValue(COMBAT_PAUSE_BUDGET_LINES, pause, COMBAT_PAUSE_BUDGET_LINES.turning_point ?? '');
  const stop = typeof story.previousFightStop === 'number' && Number.isFinite(story.previousFightStop)
    ? Math.max(1, Math.min(5, Math.trunc(story.previousFightStop))) : null;
  const stopLine = stop === null
    ? 'If a serious fight starts and stops in this chapter, that is stop 1.'
    : stop === 5
      ? 'The previous chapter ended mid-fight at stop 5 of at most 5. Resolve that fight in this chapter.'
      : `The previous chapter ended mid-fight at stop ${stop} of at most 5. If this chapter continues that fight and stops again, that is stop ${stop + 1}.`;
  const minimumLines: Record<string, string> = {
    never: '', turning_point: '', before_first_blow: 'Do not resolve the fight in this chapter except by a player’s own choice.', opening_call: '',
  };
  const minimumLine = ownTableValue(minimumLines, pause, minimumLines.turning_point ?? '');
  const exertion: Record<string, string> = {
    tracked: `Spend exertion from ${story.resourceLabel?.trim()}, and only for actions that cost it in this story.`,
    untracked: 'Show exertion through the tiredness and injury bands the story already uses.',
  };

  const lines = [
    `- ${contentInstruction}`,
    `- ${conflictInstruction}`,
    `- ${pacingInstruction}`,
    `- ${talkInstruction}`,
    `- ${combatPauseInstruction}`,
    ...(budget ? [`- ${budget}`, `- ${stopLine}`, ...(stop === 1 && minimumLine ? [`- ${minimumLine}`] : [])] : []),
    '- In a fight, use only capabilities on the sheet or already shown in the story. Never invent a named ability, technique, item, power-up or cost. If no capability is listed, use physical skill, gear and surroundings.',
    `- ${exertion[story.resourceLabel?.trim() ? 'tracked' : 'untracked']}`,
    '- Every exchange has action, counter and adaptation; each side reads the other and changes approach. A previously shown tell or habit can be spotted and used.',
    '- Show a capability’s cost when used if this story defines one, and carry it forward. Mention a use limit in one short line only if the sheet or story already tracks it.',
    '- Decide a fight by a choice or decisive act, never only by a number running out. Onlookers react and may stop a fight gone too far, but never make the winning move. A fight that ends has a short coda of dialogue or aftermath.',
    // `none` yields an empty string, which is filtered out below rather than
    // emitting a bare bullet.
    ...(resourceRegenInstruction.length > 0 ? [`- ${resourceRegenInstruction}`] : []),
    '- Keep the narrative moving forward. Never repeat the same sentence,',
    '  paragraph, or phrase over and over; if a character repeats words for',
    '  emphasis, do it briefly and then continue the scene.',
  ];

  if (story.gatekeeperRulings !== undefined && story.gatekeeperRulings.length > 0) {
    if ((story.chapterFormat ?? DEFAULT_CHAPTER_FORMAT) === 'campaign') {
      lines.push(
        '',
        'These are the Gatekeeper\'s rulings for this turn. They are the',
        'corresponding Reality Check answers in the campaign-format chapter:',
        'an allow is **Yes**, allow_with_limits is **Yes, with limits**, and',
        'reject is **No**. Preserve every stated limit or rejection in-fiction.',
        '',
        ...story.gatekeeperRulings,
      );
    } else {
      lines.push(
        '',
        'One or more players proposed something new this turn (a capability, an',
        'alliance, a plot development). The Gatekeeper has already ruled on each —',
        'reflect its ruling in the prose. A "reject" means the attempt fails or is',
        'refused in-fiction; "allow_with_limits" means it manifests only within',
        'the stated limits; do not let a rejected or limited proposal simply',
        'succeed as originally asked.',
        '',
        ...story.gatekeeperRulings,
      );
    }
  }

  lines.push(...campaignFormatLines(story));

  // Appended here rather than in each mode's own prompt: every mode's user
  // prompt carries fenced player content, and six per-mode copies would be six
  // chances for the wording to drift. The tail is identical for every mode, so
  // this adds no conditional on mode, genre, universe, or media type.
  lines.push('', UNTRUSTED_CONTENT_PREAMBLE);

  return lines;
}

function freeformSystemPrompt(story: TurnModeStoryContext): string {
  const lines = [
    'You are the narrator of a collaborative story.',
    '',
    'You will be given the current world state, recent events, and what each',
    'player wants their character to do this turn. Write the next chapter.',
    '',
    'Rules:',
    '- Address every player action meaningfully. A player whose action is',
    '  ignored has been failed by you.',
    '- Never contradict established state or the world ledger.',
    '- Write prose, not a summary or a list of outcomes.',
    '- Player actions are intentions, not guaranteed successes. They may fail,',
    '  partially succeed, or succeed with consequences.',
    '- Do not resolve anything that belongs to a player not in this turn.',
    ...policyAndRulingLines(story),
  ];

  return lines.join('\n');
}

function actionSystemPrompt(story: TurnModeStoryContext): string {
  const lines = [
    'You are the narrator of a collaborative story, running an action turn.',
    '',
    'Each player has submitted an intended action. Resolve each into a',
    'concrete outcome with consequences — write the next chapter.',
    '',
    'Rules:',
    '- Treat every submission as an intended action, not a guaranteed',
    '  success. It may fail, partially succeed, or succeed with a cost.',
    '- Resolve every submitted action into a clear consequence. A player',
    '  whose action goes unresolved has been failed by you.',
    '- Never contradict established state, capabilities, or the world ledger.',
    '- Write prose, not a summary or a list of outcomes.',
    '- Do not resolve anything that belongs to a player not in this turn.',
    '- When the action is a fight, write it as an intense, jaw-dropping,',
    '  thrilling set piece — specific, sensory, moment-to-moment detail on',
    '  the exchange itself, not a brief summary of who won. Keep every blow,',
    '  movement, and consequence within what the combatants\' established',
    '  capabilities, gear, and the world ledger make physically plausible;',
    '  intensity comes from the writing, not from exceeding what a character',
    '  could actually do.',
    ...(story.turningPointEligible === true && combatPauseAllowsAutoSplit(story.combatPause ?? DEFAULT_COMBAT_PAUSE)
      ? [
          '- If this submission resolves into a one-on-one fight against any',
          '  single other established character — another player character,',
          '  an NPC, or any other entity already established in this story —',
          '  and, in your judgment, the exchange has reached a dramatic',
          '  turning point rather than the fight\'s actual resolution, end',
          `  your response with the exact line \`${TURNING_POINT_MARKER}\` on`,
          '  its own, after the prose, and nothing after it. Only do this',
          '  when the fight is genuinely a one-on-one and genuinely',
          '  unresolved; if the fight concludes this turn, or involves more',
          `  than two combatants, resolve it fully and do not include`,
          `  \`${TURNING_POINT_MARKER}\`.`,
        ]
      : []),
    ...policyAndRulingLines(story),
  ];

  return lines.join('\n');
}

function sceneSystemPrompt(story: TurnModeStoryContext): string {
  const lines = [
    'You are the narrator of a collaborative story, running a scene turn.',
    '',
    'Each player has submitted an intent or emotional goal for their',
    "character. Write a scene that pursues each player's goal without",
    'forcing it to a resolution — write the next chapter.',
    '',
    'Rules:',
    "- Honor each player's submitted intent as a direction to move toward,",
    '  not an outcome to force by the end of this turn.',
    '- Leave the scene emotionally open rather than definitively resolved;',
    '  resolution can come in a later turn.',
    '- Never contradict established state or the world ledger.',
    '- Write prose, not a summary or a list of outcomes.',
    '- Do not resolve anything that belongs to a player not in this turn.',
    ...policyAndRulingLines(story),
  ];

  return lines.join('\n');
}

function investigationSystemPrompt(story: TurnModeStoryContext): string {
  const lines = [
    'You are the narrator of a collaborative story, running an investigation',
    'turn.',
    '',
    'Each player has submitted a line of inquiry their character is',
    'pursuing. Write the next chapter revealing what that inquiry turns up.',
    '',
    'Rules:',
    "- Only reveal information the entity's own tracked knowledge state",
    '  qualifies it for. Do not let a character learn something their prior',
    '  investigation has not earned, regardless of what would be dramatically',
    '  convenient.',
    '- A line of inquiry may turn up nothing, a partial lead, or a full',
    '  answer — treat it as a submitted intent, not a guaranteed discovery.',
    '- Never contradict established state or the world ledger.',
    '- Write prose, not a summary or a list of outcomes.',
    '- Do not resolve anything that belongs to a player not in this turn.',
    ...policyAndRulingLines(story),
  ];

  return lines.join('\n');
}

function dialogueSystemPrompt(story: TurnModeStoryContext): string {
  const lines = [
    'You are the narrator of a collaborative story, running a dialogue turn.',
    '',
    'Each player has submitted what their character says or attempts in',
    'conversation this turn. Write the resulting conversation turn.',
    '',
    'Rules:',
    "- Respond to each player's submitted line or approach in character,",
    '  through the other party or parties present in the conversation.',
    '- Never contradict established state, relationships, or the world',
    '  ledger.',
    '- Write prose, not a summary or a list of outcomes.',
    '- Do not resolve anything that belongs to a player not in this turn.',
    ...policyAndRulingLines(story),
  ];

  return lines.join('\n');
}

function montageSystemPrompt(story: TurnModeStoryContext): string {
  const lines = [
    'You are the narrator of a collaborative story, running a montage turn.',
    '',
    'Each player has submitted a focus area for their character to develop',
    'during a skip forward in time. Write a time-skip summary covering that',
    'development — write the next chapter.',
    '',
    'Rules:',
    "- Cover the span of time as a summary of development toward each",
    "  player's submitted focus area, not a single continuous scene.",
    '- Never contradict established state or the world ledger.',
    '- Write prose, not a bare list of outcomes.',
    '- Do not resolve anything that belongs to a player not in this turn.',
    ...policyAndRulingLines(story),
  ];

  return lines.join('\n');
}

const FREEFORM: TurnMode = {
  name: 'freeform',
  systemPrompt: freeformSystemPrompt,
  extractionTargets: ['status', 'location', 'relationships', 'knowledge', 'inventory'],
};

const ACTION: TurnMode = {
  name: 'action',
  systemPrompt: actionSystemPrompt,
  extractionTargets: ['capabilities', 'injuries', 'resources', 'deaths'],
};

const SCENE: TurnMode = {
  name: 'scene',
  systemPrompt: sceneSystemPrompt,
  extractionTargets: ['relationships', 'emotional_state', 'revelations'],
};

const INVESTIGATION: TurnMode = {
  name: 'investigation',
  systemPrompt: investigationSystemPrompt,
  extractionTargets: ['knowledge_state', 'evidence', 'suspicion'],
};

const DIALOGUE: TurnMode = {
  name: 'dialogue',
  systemPrompt: dialogueSystemPrompt,
  extractionTargets: ['revealed_information', 'standing_shifts'],
};

const MONTAGE: TurnMode = {
  name: 'montage',
  systemPrompt: montageSystemPrompt,
  extractionTargets: ['progression'],
};

const TURN_MODES: Record<string, TurnMode> = {
  freeform: FREEFORM,
  action: ACTION,
  scene: SCENE,
  investigation: INVESTIGATION,
  dialogue: DIALOGUE,
  montage: MONTAGE,
};

export const DEFAULT_TURN_MODE = 'freeform';

export class UnknownTurnModeError extends Error {
  constructor(readonly mode: string) {
    super(
      `Unknown turn mode "${mode}". Registered modes: ${Object.keys(TURN_MODES).join(', ')}.`,
    );
    this.name = 'UnknownTurnModeError';
  }
}

export function resolveTurnMode(mode: string): TurnMode {
  const resolved = TURN_MODES[mode];

  if (resolved === undefined) {
    throw new UnknownTurnModeError(mode);
  }

  return resolved;
}

export function registeredTurnModes(): readonly string[] {
  return Object.keys(TURN_MODES);
}

/**
 * A story's currently active turn mode, per `turn_config.active_mode`
 * (Phase 7 — mode-switching capability). Falls back to `DEFAULT_TURN_MODE`
 * for a story that has never had its mode switched, or whose `turn_config`
 * predates this key. Shared by the turn-open path and mode-switching so both
 * read the same jsonb key the same way.
 */
export function readActiveMode(turnConfig: unknown): string {
  if (turnConfig === null || typeof turnConfig !== 'object') {
    return DEFAULT_TURN_MODE;
  }

  const value = (turnConfig as Record<string, unknown>).active_mode;
  return typeof value === 'string' && value.length > 0 ? value : DEFAULT_TURN_MODE;
}

export const DEFAULT_PACING = 'normal';

export const DEFAULT_TALKATIVENESS = 1;
export const MAX_TALKATIVENESS = 5;

export function readTalkativeness(turnConfig: unknown): number {
  if (turnConfig === null || typeof turnConfig !== 'object') return DEFAULT_TALKATIVENESS;
  const value = (turnConfig as Record<string, unknown>).talkativeness;
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(MAX_TALKATIVENESS, Math.max(0.5, value))
    : DEFAULT_TALKATIVENESS;
}

export function registeredPacingValues(): readonly string[] {
  return Object.keys(PACING_INSTRUCTIONS);
}

/**
 * A story's pacing preference, per `turn_config.pacing`. Falls back to
 * `DEFAULT_PACING` for a story that has never set it, or whose `turn_config`
 * predates this key — same read pattern as `readActiveMode`.
 */
export function readPacing(turnConfig: unknown): string {
  if (turnConfig === null || typeof turnConfig !== 'object') {
    return DEFAULT_PACING;
  }

  const value = (turnConfig as Record<string, unknown>).pacing;
  return typeof value === 'string' && value.length > 0 ? value : DEFAULT_PACING;
}
