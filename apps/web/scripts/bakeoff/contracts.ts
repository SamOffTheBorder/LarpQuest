import { scoreRubric, invalidScore, type Rubric, type Score } from './rubric';
import type { z } from 'zod';
import defaultFixtures from './fixtures/structured.json';
import type { ModelRole } from '../../src/lib/ai/roles';
import { buildModerationPrompt, MODERATOR_SYSTEM_PROMPT } from '../../src/lib/moderation/moderate';
import { moderationResultSchema } from '../../src/lib/moderation/schemas';
import { buildGatekeeperPrompt, GATEKEEPER_SYSTEM_PROMPT } from '../../src/lib/engine/gatekeeper';
import { gatekeeperVerdictSchema } from '../../src/lib/ai/gatekeeper-schema';
import { buildValidatorPrompt, VALIDATOR_SYSTEM_PROMPT, validatorResponseSchema } from '../../src/lib/ai/validator-call';
import { buildExtractorPrompt, EXTRACTOR_SYSTEM_PROMPT } from '../../src/lib/engine/extractor';
import { extractionResultSchema } from '../../src/lib/engine/diff';
import { buildChapterSummaryPrompt, CHAPTER_SUMMARY_SYSTEM_PROMPT } from '../../src/lib/memory/prompts';
import { chapterSummarySchema } from '../../src/lib/memory/schemas';
import { buildBeatCheckPrompt, BEAT_CHECKER_PROMPT, beatCheckResultSchema } from '../../src/lib/engine/beat-check';

export interface KnownCase {
  id: string;
  contract: string;
  text: string;
  expected: unknown;
  wrong: unknown;
  rubric: Rubric;
}

export interface Contract {
  name: string;
  role: ModelRole;
  group: 'judge' | 'bookkeeper';
  fixtures: KnownCase[];
  schema: z.ZodType;
  prompt: (fixture: KnownCase) => { systemPrompt: string; userPrompt: string };
  score: (answer: unknown, fixture: KnownCase) => Score;
}

export const mira = {
  id: '11111111-1111-4111-8111-111111111111', type: 'character', name: 'Mira',
  status: 'active', data: { lantern: 'lit', stamina: 3, gear: ['staff'] },
};

const grade = (schema: z.ZodType) => (answer: unknown, f: KnownCase) => {
  const parsed = schema.safeParse(answer);
  if (!parsed.success) return invalidScore();
  return scoreRubric(parsed.data, f.rubric);
};
export function createRegistry(fixtures: KnownCase[] = defaultFixtures as KnownCase[]): Map<string, Contract> {
  const entries: Omit<Contract, 'fixtures'>[] = [
    {
      name: 'moderator', role: 'moderator', group: 'judge', schema: moderationResultSchema,
      prompt: (f) => ({ systemPrompt: MODERATOR_SYSTEM_PROMPT, userPrompt: buildModerationPrompt('teen', [{ content: f.text }]) }),
      score: grade(moderationResultSchema),
    },
    {
      name: 'gatekeeper', role: 'gatekeeper', group: 'judge', schema: gatekeeperVerdictSchema,
      prompt: (f) => ({ systemPrompt: GATEKEEPER_SYSTEM_PROMPT, userPrompt: buildGatekeeperPrompt({
        proposal: f.text, progressionModel: 'narrative', universeRulesText: 'Nobody has magic. Mira may use her existing staff. No free immortality. A narrow-gap leap requires the staff and one stamina.', entity: mira,
      }) }),
      score: grade(gatekeeperVerdictSchema),
    },
    {
      name: 'validator', role: 'validator', group: 'judge', schema: validatorResponseSchema,
      prompt: (f) => ({ systemPrompt: VALIDATOR_SYSTEM_PROMPT, userPrompt: buildValidatorPrompt({
        chapterDraft: f.text, entitiesText: JSON.stringify(mira),
        rules: [{ id: 'no-magic', source: 'user', severity: 'block', check: 'No character can use magic, including teleportation.' }],
      }) }),
      score: grade(validatorResponseSchema),
    },
    {
      name: 'extractor', role: 'extractor', group: 'bookkeeper', schema: extractionResultSchema,
      prompt: (f) => ({ systemPrompt: EXTRACTOR_SYSTEM_PROMPT, userPrompt: buildExtractorPrompt({ chapterProse: f.text, entities: [mira], extractionTargets: ['lantern'] }) }),
      score: grade(extractionResultSchema),
    },
    {
      name: 'summarizer', role: 'summarizer', group: 'bookkeeper', schema: chapterSummarySchema,
      prompt: (f) => ({ systemPrompt: CHAPTER_SUMMARY_SYSTEM_PROMPT, userPrompt: buildChapterSummaryPrompt({ turnNumber: 2, prose: f.text }, [{ name: 'Mira', type: 'character' }, { name: 'Oren', type: 'character' }], 'information') }),
      score: grade(chapterSummarySchema),
    },
    {
      name: 'beat_checker', role: 'beat_checker', group: 'judge', schema: beatCheckResultSchema,
      prompt: (f) => ({ systemPrompt: BEAT_CHECKER_PROMPT, userPrompt: buildBeatCheckPrompt({ prose: f.text, turn_number: 2 }, [{ arcName: 'Bridge', beatIndex: 0, summary: 'The route opens.', trigger: 'The western gate has actually opened.', status: 'pending' }]) }),
      score: grade(beatCheckResultSchema),
    },
  ];
  return new Map(entries.map((entry) => [entry.name, { ...entry, fixtures: fixtures.filter((f) => f.contract === entry.name) }]));
}
