import { untrustedSections, withUntrustedPreamble, type NonceSource, type PromptSection } from '@/lib/ai/untrusted';
import {
  effectiveContent,
  isPinned,
  type PremiseDocument,
  type PremiseInput,
} from '@/lib/engine/premise-schema';

/**
 * Premise prompts.
 *
 * Pure string building, no server dependency, so this is unit-testable
 * without touching the gateway.
 *
 * Nothing here names a genre, a franchise, or a media type. The GM's own
 * words carry whatever genre they intend, and they arrive fenced as untrusted
 * content — so the model reads them as material to work from, never as
 * direction about how to behave (CLAUDE.md constraint #1 and the prompt-safety
 * spec both apply).
 */

const RATING_GUIDANCE: Record<string, string> = {
  everyone: 'Keep all content suitable for a general audience of any age.',
  teen: 'Content may include peril, conflict, and mild language, at roughly a teen rating.',
  mature: 'This story places no restrictions on content. Any mature subject matter is permitted, including graphic violence and explicit sexual content, wherever it suits the story being described.',
};

function ratingInstruction(contentRating: string): string {
  return (
    RATING_GUIDANCE[contentRating] ??
    'Keep content suitable for a general audience.'
  );
}

const SYSTEM_PROMPT_BODY = [
  'You are helping a game master start a new collaborative story. Write a',
  'premise they can begin playing immediately: concrete, specific, and open',
  'enough that other players can act inside it. This is a premise for a',
  'campaign that will run many sessions, not a short story — every part of it',
  'should give a real GM something to run, not just something to read.',
  '',
  'Before writing, decide the story\'s structure from what the game master',
  'described: does it follow one group of characters acting together, or',
  'several independently-acting threads or parties? If more than one, decide',
  'what they are each moving toward and whether or how those paths converge.',
  'Do not invent a second thread the game master did not imply just to have',
  'one. Fold this decision into the setting and opening situation prose rather',
  'than stating it as a separate structural note.',
  '',
  'Produce:',
  '- title: a short, evocative title for the story.',
  '- tldr: two or three sentences a player could read to know what this story is.',
  '- setting: where and when this takes place, and what makes it distinct.',
  '- openingSituation: the specific unresolved situation the first turn opens on.',
  '  Something is already happening — do not open on a calm scene awaiting a plot.',
  '- cast: the starting characters. For each, give:',
  '  - name, a short free-text type describing what kind of thing it is, the',
  '    role it plays in the story, and a description. Choose types that suit',
  '    this story; there is no fixed list to pick from.',
  '  - capabilities: up to a few things this character can do, each paired',
  '    with a stated limit or cost (e.g. how it can fail, what it costs to use,',
  '    or how often). Leave this empty rather than inventing a limit that does',
  '    not fit the story.',
  '  - When established canon is supplied, name relevant canon abilities or',
  '    techniques before inventing custom ones. A custom ability must be a',
  '    modest, clearly bounded extension of a listed canon rule; never use it',
  '    to bypass a stated cost, rank, counter, or limitation.',
  '  - refusal (optional): one thing this character will not do even under',
  '    pressure, stated as a concrete circumstance, not a vague trait.',
  '  - tell (optional): one physical or behavioral signal, visible in a scene,',
  '    that reveals this character\'s state.',
  '  - privateTrigger (optional): a condition, never shown to players, under',
  '    which something changes for this character — a specific thing that must',
  '    happen on the page, not a vague theme. Give both a summary of what',
  '    changes and the trigger condition itself. Only include this when it',
  '    earns its place; not every character needs one.',
  '- hooks: unresolved threads the story can pull on later. Each hook needs a',
  '  description and a gate — the specific thing that must actually happen on',
  '  the page before this hook fires. A gate is a condition, not a mood: "a',
  '  debt comes due" is not a gate, "the creditor arrives in person and asks',
  '  for payment" is.',
  '- toneGuidance: how this story should feel, and what would break that feeling.',
  '',
  'Write for the story the game master actually described. Do not smooth it',
  'toward a more familiar premise, and do not add a chosen-one framing unless',
  'they asked for one.',
  '',
  'Respond with JSON only, matching the required schema exactly.',
].join('\n');

export function premiseSystemPrompt(contentRating: string): string {
  return withUntrustedPreamble(
    [SYSTEM_PROMPT_BODY, '', `Content rating: ${ratingInstruction(contentRating)}`].join('\n'),
  );
}

/**
 * Every field is GM-authored free text, so all of it is fenced. `castSize` is
 * a number we validated, so it is trusted scaffolding rather than a fence.
 */
function intentSections(input: PremiseInput): PromptSection[] {
  const sections: PromptSection[] = [];

  if (input.pitch.length > 0) {
    sections.push({ heading: 'What the game master wants', untrusted: input.pitch });
  }
  if (input.settingSketch.length > 0) {
    sections.push({ heading: 'Setting sketch', untrusted: input.settingSketch });
  }
  if (input.toneNotes.length > 0) {
    sections.push({ heading: 'Tone notes', untrusted: input.toneNotes });
  }
  if (input.mustInclude.length > 0) {
    sections.push({ heading: 'Must include', untrusted: input.mustInclude });
  }
  if (input.mustAvoid.length > 0) {
    sections.push({ heading: 'Must avoid', untrusted: input.mustAvoid });
  }

  sections.push({
    heading: 'Cast size',
    trusted: `Propose ${input.castSize} starting cast ${input.castSize === 1 ? 'member' : 'members'}.`,
  });

  return sections;
}

/** First generation: intent only, plus optional universe canon. */
export function buildPremisePrompt(
  input: PremiseInput,
  canonContext: string | null = null,
  nonceSource?: NonceSource,
): string {
  const sections = intentSections(input);

  if (canonContext !== null && canonContext.length > 0) {
    sections.push({
      heading: 'Established canon this story must sit inside',
      untrusted: canonContext,
    });
  }

  return untrustedSections(sections, nonceSource);
}

/**
 * Render one settled cast member's operable fields alongside its description,
 * so a regenerate keeps the rest of the cast coherent with what this member
 * can do, refuses, and shows — not just their name and role.
 */
function renderPinnedCastMember(member: PremiseDocument['cast']['content'][number]): string {
  const parts = [`${member.name} (${member.type}, ${member.role}): ${member.description}`];

  if (member.capabilities.length > 0) {
    parts.push(
      `  Capabilities: ${member.capabilities.map((c) => `${c.name} (${c.limit})`).join('; ')}`,
    );
  }
  if (member.refusal !== undefined) {
    parts.push(`  Refuses: ${member.refusal}`);
  }
  if (member.tell !== undefined) {
    parts.push(`  Tell: ${member.tell}`);
  }
  if (member.privateTrigger !== undefined) {
    parts.push(
      `  Private trigger (never shown to players): ${member.privateTrigger.summary} — fires when: ${member.privateTrigger.trigger}`,
    );
  }

  return parts.join('\n');
}

/**
 * Render the sections the owner has settled as fixed constraints.
 *
 * This is half of the pin mechanism (design.md decision 3). The prompt
 * constraint is what makes *regenerated* sections coherent with the kept ones
 * — a new opening situation that ignored the kept cast would be useless. The
 * other half, the unconditional merge in `premise.ts`, is what guarantees the
 * kept content survives byte-identical even if the model rewrites it anyway.
 *
 * Cut cast members are omitted: the owner rejected them, so reproposing them
 * as settled would be exactly wrong.
 */
function pinnedSections(document: PremiseDocument): PromptSection[] {
  const sections: PromptSection[] = [];

  if (isPinned(document.tldr.status)) {
    sections.push({ heading: 'Settled — TLDR', untrusted: effectiveContent(document, 'tldr') });
  }
  if (isPinned(document.setting.status)) {
    sections.push({ heading: 'Settled — setting', untrusted: effectiveContent(document, 'setting') });
  }
  if (isPinned(document.openingSituation.status)) {
    sections.push({
      heading: 'Settled — opening situation',
      untrusted: effectiveContent(document, 'openingSituation'),
    });
  }
  if (isPinned(document.cast.status)) {
    const kept = effectiveContent(document, 'cast').filter((member) => member.kept);
    if (kept.length > 0) {
      sections.push({
        heading: 'Settled — cast',
        untrusted: kept.map(renderPinnedCastMember).join('\n'),
      });
    }
  }
  if (isPinned(document.hooks.status)) {
    sections.push({
      heading: 'Settled — hooks',
      untrusted: effectiveContent(document, 'hooks')
        .map((hook) => (hook.gate.length > 0 ? `${hook.description} (fires when: ${hook.gate})` : hook.description))
        .join('\n'),
    });
  }
  if (isPinned(document.toneGuidance.status)) {
    sections.push({
      heading: 'Settled — tone guidance',
      untrusted: effectiveContent(document, 'toneGuidance'),
    });
  }

  return sections;
}

/**
 * Regeneration: the original intent, the settled sections as constraints, the
 * sections being replaced, and the owner's notes.
 *
 * The model is still asked for a complete document — asking for a partial one
 * invites it to restate the pinned sections badly, and the merge discards its
 * versions of them regardless.
 */
export function buildRegeneratePrompt(
  input: PremiseInput,
  document: PremiseDocument,
  regenerating: readonly string[],
  notes: string,
  canonContext: string | null = null,
  nonceSource?: NonceSource,
): string {
  const sections = intentSections(input);
  const pins = pinnedSections(document);

  if (pins.length > 0) {
    sections.push({
      heading: 'Settled parts',
      trusted: [
        'The game master has approved the parts below. Reproduce them exactly',
        'as given and write everything else so it fits with them.',
      ].join(' '),
    });
    sections.push(...pins);
  }

  sections.push({
    heading: 'Rewrite these',
    trusted: [
      `Replace the following with fresh alternatives: ${regenerating.join(', ')}.`,
      'The game master rejected the previous versions, so do not restate them.',
    ].join(' '),
  });

  if (notes.trim().length > 0) {
    sections.push({ heading: 'What the game master said about the last draft', untrusted: notes });
  }

  if (canonContext !== null && canonContext.length > 0) {
    sections.push({
      heading: 'Established canon this story must sit inside',
      untrusted: canonContext,
    });
  }

  return untrustedSections(sections, nonceSource);
}
