import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Campaign importer write path — tested against a fake database using the
 * same hoisted in-memory-mock convention as `entities.test.ts`, extended to
 * cover the additional tables/RPCs this module touches (`universes`,
 * `universe_versions`, `stories`, `chapters`, `create_universe_with_version`,
 * `create_story`).
 */

const state = vi.hoisted(() => ({
  members: new Set<string>(),
  storyMembers: new Map<string, string>(), // `${storyId}:${userId}` -> role
  stories: new Map<string, Record<string, unknown>>(),
  universes: new Map<string, Record<string, unknown>>(),
  privateVersions: new Map<string, Record<string, unknown>>(),
  universeVersions: new Map<string, Record<string, unknown>>(),
  entities: new Map<string, Record<string, unknown>>(),
  chapters: new Map<string, Record<string, unknown>>(),
  history: [] as Record<string, unknown>[],
  failReplay: false,
  failCounter: false,
  failChapter: false,
  failPin: false,
  pinCalls: [] as Record<string, unknown>[],
  plainPins: 0,
  tablesWritten: new Set<string>(),
  usageRows: [] as Record<string, unknown>[],
  failCombined: false,
  budgetArgs: [] as unknown[][],
}));

vi.mock('server-only', () => ({}));

vi.mock('@/lib/ai/api-key', () => ({
  resolveStoryApiKey: async () => ({ key: 'test-key', source: 'platform' }),
  resolvePlatformApiKey: () => ({ key: 'test-key', source: 'platform' }),
}));

vi.mock('@/lib/env', () => ({
  serverEnv: () => ({ OPENROUTER_API_KEY: 'test-key' }),
  clientEnv: {},
}));

vi.mock('@/lib/ai/spend', () => ({
  createBudgetGuard: (...args: unknown[]) => { state.budgetArgs.push(args); return { assertWithinBudget: async () => {} }; },
  nullBudgetGuard: { check: async () => {} },
}));

vi.mock('@/lib/ai/gateway', async () => {
  const actual = await vi.importActual<typeof import('@/lib/ai/gateway')>('@/lib/ai/gateway');
  return {
    ...actual,
    callStructured: vi.fn(async (deps: { usage: { record: (entry: unknown) => Promise<void> } }, args: { systemPrompt: string }) => {
      await deps.usage.record({ role: 'summarizer', model: 'test-model', promptTokens: 1, completionTokens: 1, costUsd: 0, succeeded: !(state.failCombined && args.systemPrompt.includes('Produce two things')), usedFallbackModel: false });
      if (state.failCombined && args.systemPrompt.includes('Produce two things')) {
        await deps.usage.record({ role: 'summarizer', model: 'test-model', promptTokens: 1, completionTokens: 1, costUsd: 0, succeeded: false, usedFallbackModel: false });
        throw new actual.StructuredOutputError('summarizer', 2, '', null);
      }
      return ({
      data: args.systemPrompt.includes('rules')
        ? { rules: ['Campaign rules compressed for the turn.'] }
        : { summary: 'Campaign canon compressed for the turn.' },
      resolvedModel: 'test-model',
      usedFallbackModel: false,
    }); }),
  };
});

vi.mock('@/lib/supabase/server', () => {
  function from(table: string) {
    const builder = {
      _filters: {} as Record<string, unknown>,
      _limit: undefined as number | undefined,
      select() {
        return builder;
      },
      eq(column: string, value: unknown) {
        builder._filters[column] = value;
        return builder;
      },
      limit(n: number) {
        builder._limit = n;
        return builder;
      },
      async maybeSingle() {
        if (table === 'story_members') {
          const key = `${builder._filters.story_id}:${builder._filters.user_id}`;
          const role = state.storyMembers.get(key);
          if (role === undefined) return { data: null, error: null };
          if (builder._filters.role !== undefined && builder._filters.role !== role) {
            return { data: null, error: null };
          }
          return { data: { user_id: builder._filters.user_id, role }, error: null };
        }
        if (table === 'stories') {
          return { data: state.stories.get(builder._filters.id as string) ?? null, error: null };
        }
        if (table === 'universe_versions') {
          const row = [...state.universeVersions.values()].find(
            (v) => v.universe_id === builder._filters.universe_id && v.version === builder._filters.version,
          );
          return { data: row ?? null, error: null };
        }
        if (table === 'entities') {
          return { data: state.entities.get(builder._filters.id as string) ?? null, error: null };
        }
        return { data: null, error: null };
      },
      async single() {
        return builder.maybeSingle();
      },
      async then(resolve: (result: { data: unknown; error: null }) => void) {
        // Supports `await supabase.from(...).select(...).eq(...).limit(...)`
        // (no terminal .maybeSingle()/.single()), used for the chapters
        // existence check.
        if (table === 'chapters') {
          const rows = [...state.chapters.values()].filter(
            (c) => c.story_id === builder._filters.story_id,
          );
          resolve({ data: rows, error: null });
          return;
        }
        resolve({ data: [], error: null });
      },
      insert(row: Record<string, unknown>) {
        state.tablesWritten.add(table);
        if (table === 'usage_log') state.usageRows.push(row);
        if (table === 'chapters') {
          if (state.failChapter) return { select: () => ({ single: async () => ({ data: null, error: { message: 'chapter unavailable' } }) }) };
          expect(Number(state.stories.get(row.story_id as string)?.current_turn)).toBeGreaterThanOrEqual(Number(row.turn_number));
          const id = `chapter-${state.chapters.size + 1}`;
          const inserted = { id, extraction_status: 'pending', memory_status: 'pending', ...row };
          state.chapters.set(id, inserted);
          return {
            select() {
              return {
                async single() {
                  return { data: inserted, error: null };
                },
              };
            },
            // Also awaitable directly, in case a caller never chains .select().single().
            then(resolve: (result: { error: null }) => void) {
              resolve({ error: null });
            },
          };
        }
        return {
          select() {
            return { async single() { return { data: null, error: null }; } };
          },
          then(resolve: (result: { error: null }) => void) {
            resolve({ error: null });
          },
        };
      },
      update(row: Record<string, unknown>) {
        state.tablesWritten.add(table);
        const updateBuilder = {
          async eq(column: string, value: unknown) {
            if (table === 'stories') {
              if ('universe_id' in row) state.plainPins++;
              if (state.failCounter && 'current_turn' in row) return { error: { message: 'counter unavailable' } };
              const existing = state.stories.get(value as string);
              if (existing !== undefined) {
                state.stories.set(value as string, { ...existing, ...row });
              }
              return { error: null };
            }
            if (table === 'chapters') {
              const existing = state.chapters.get(value as string);
              if (existing !== undefined) state.chapters.set(value as string, { ...existing, ...row });
            }
            return { error: null };
          },
        };
        return updateBuilder;
      },
    };

    return builder;
  }

  return {
    createServiceRoleClient: () => ({
      from,
      async rpc(name: string, args: Record<string, unknown>) {
        if (name === 'create_story') {
          const id = `story-${state.stories.size + 1}`;
          const row = { id, owner_id: args.p_owner_id, title: args.p_title,
            content_rating: args.p_content_rating, model_config: args.p_model_config,
            universe_id: null, universe_version: null, inherits_private_universe: false, turn_config: {} };
          state.stories.set(id, row);
          state.storyMembers.set(`${id}:${args.p_owner_id}`, 'owner');
          return { data: row, error: null };
        }
        if (name === 'pin_first_universe_for_story') {
          state.pinCalls.push(args);
          const story = state.stories.get(args.p_story_id as string);
          if (state.failPin) return { data: null, error: { code: '23514', message: 'pin unavailable' } };
          if (!story || story.universe_id !== null || story.owner_id !== args.p_owner_id
            || state.universes.get(args.p_universe_id as string)?.owner_id !== args.p_owner_id
            || !state.universeVersions.has(`${args.p_universe_id}:${args.p_version}`)
            || [...state.chapters.values()].some((chapter) => chapter.story_id === args.p_story_id)) {
            return { data: null, error: { code: '23514', message: 'first_universe_pin_refused' } };
          }
          const row = { ...story, universe_id: args.p_universe_id,
            universe_version: args.p_version, inherits_private_universe: true };
          state.stories.set(args.p_story_id as string, row);
          return { data: row, error: null };
        }
        const privateData = name === 'save_universe_version' ? args.p_private_data as Record<string, unknown> : null;
        if (privateData) {
          name = args.p_universe_id === null ? 'create_universe_with_version' : 'publish_universe_version';
          args = { ...args, ...Object.fromEntries(Object.entries(args.p_version_data as Record<string, unknown>).map(([key, value]) => [`p_${key}`, value])) };
        }
        if (name === 'create_universe_with_version') {
          const universeId = `universe-${state.universes.size + 1}`;
          state.universes.set(universeId, { id: universeId, owner_id: args.p_owner_id, name: args.p_name });
          const versionRow = {
            id: `version-${universeId}-1`,
            universe_id: universeId,
            version: 1,
            entity_schema: args.p_entity_schema,
            progression_model: args.p_progression_model,
            progression_config: args.p_progression_config,
            context_policy: args.p_context_policy,
            canon_bible_summary: args.p_canon_bible_summary,
            canon_bible_rules_only: args.p_canon_bible_rules_only,
            validation_rules: args.p_validation_rules,
            published_at: '2026-09-05T00:00:00Z',
          };
          state.universeVersions.set(`${universeId}:1`, versionRow);
          if (privateData) state.privateVersions.set(`${universeId}:1`, privateData);
          return { data: versionRow, error: null };
        }

        if (name === 'create_entity_with_history') {
          const id = `entity-${state.entities.size + 1}`;
          const row = {
            id,
            story_id: args.p_story_id,
            type: args.p_type,
            name: args.p_name,
            data: args.p_data,
            controlled_by: args.p_controlled_by ?? null,
            status: 'active',
            updated_at: '2026-09-05T00:00:00Z',
          };
          state.entities.set(id, row);
          state.history.push({ kind: 'create', entity_id: id });
          return { data: row, error: null };
        }

        if (name === 'apply_entity_update') {
          if (state.failReplay) return { data: null, error: { message: 'replay unavailable' } };
          const id = args.p_entity_id as string;
          const existing = state.entities.get(id);
          if (existing === undefined) {
            return { data: null, error: { message: 'not found' } };
          }
          const updated = { ...existing, data: args.p_data };
          state.entities.set(id, updated);
          state.history.push({ kind: 'update', entity_id: id, diff: args.p_diff, chapter_id: args.p_chapter_id ?? null });
          return { data: updated, error: null };
        }

        return { data: null, error: null };
      },
    }),
    createClient: async () => ({}),
  };
});

import { createStory } from '@/lib/engine/stories';
import { importCampaign, resolveCharacterName, buildChapterDiffs, NotOwnerError, AlreadyImportedError } from './campaign-importer';

const OWNER = 'user-owner';
const NOT_OWNER = 'user-not-owner';
const STORY_ID = 'story-1';

const SAMMY_SHEET = `# Sammy Uchiha

**Type:** Player Character
**Village / Team:** Konohagakure
**Rank:** Genin
**Age:** 15
**Clan:** Uchiha

## Jutsu

| Jutsu | Class | Status | Notes |
|---|---|---|---|
| Great Fireball | Ninjutsu | Mastered | — |

## Chakra Budget

- **Chakra Pool: 55 CP** (Standard).

## Current State (as of campaign start)

- **Location:** Konohagakure
- **Condition:** Healthy.
- **Chakra:** Full (55/55).
`;

const GINO_SHEET = `# Gino Uzumaki

**Type:** Player Character
**Village / Team:** Konohagakure
**Rank:** Genin
**Age:** 15
**Clan:** Uzumaki

## Jutsu

| Jutsu | Class | Status | Notes |
|---|---|---|---|
| Barrier Tag | Fūinjutsu | Mastered | — |

## Chakra Budget

- **Chakra Pool: 90 CP** (Enormous).

## Current State (as of campaign start)

- **Location:** Konohagakure
- **Condition:** Healthy.
- **Chakra:** Full (90/90).
`;

const TRANSCRIPT = `# Chapter 1 — The Start

Some narrative.

## STATUS
| Character | Chakra | Condition | Location | Notable Change |
|---|---|---|---|---|
| Sammy | 45/55 (Winded) | Bruised ribs. | Konohagakure | Fought a bandit. |
| Gino | Full (90/90) | Healthy. | Konohagakure | — |

# Chapter 2 — Full Names Later

More narrative.

## STATUS
| Character | Chakra | Condition | Location | Notable Change |
|---|---|---|---|---|
| Sammy Uchiha | 30/55 (Strained) | Ribs healing. | En route | Kept moving. |
| Gino Uzumaki | 84/90 (Fresh) | Healthy. | Konohagakure | Trained. |
`;

const RULE_FILES = {
  'universe.md': '# Canon\nDeaths remain permanent.',
  'house-rules.md': '# House rules\nResolve player actions honestly.',
  'progression.md': '# Progression\nCapabilities must be earned.',
  'chakra-tracking.md': '# Chakra\nExhaustion is real.',
};

describe('resolveCharacterName', () => {
  const sheetNames = ['Sammy Uchiha', 'Gino Uzumaki', 'Tamarii'];

  it('matches an exact full name', () => {
    expect(resolveCharacterName('Sammy Uchiha', sheetNames)).toBe('Sammy Uchiha');
  });

  it('matches a first-name-only row against the full sheet name', () => {
    expect(resolveCharacterName('Sammy', sheetNames)).toBe('Sammy Uchiha');
    expect(resolveCharacterName('Gino', sheetNames)).toBe('Gino Uzumaki');
  });

  it('matches a sheet with no surname against its own bare name', () => {
    expect(resolveCharacterName('Tamarii', sheetNames)).toBe('Tamarii');
  });

  it('does not partial-match an unrelated prefix', () => {
    expect(resolveCharacterName('Sam', sheetNames)).toBeNull();
  });

  it('returns null for a name with no matching sheet', () => {
    expect(resolveCharacterName('Someone Else', sheetNames)).toBeNull();
  });
});

describe('NPC STATUS replay resolution', () => {
  it('resolves a first-name STATUS row against an imported NPC entity', async () => {
    const chapter = (await import('./chapter-parser')).parseChapterTranscript(`
# Chapter 1 — Start
## STATUS
| Character | Chakra | Condition | Location | Notable Change |
|---|---|---|---|---|
| Rin | — | Healthy | Konoha | — |
`).chapters[0]!;
    const state = {
      dataByEntityId: new Map([['npc-1', { description: 'Rin' }]]),
      entityIdByName: new Map([['Rin Kaji', 'npc-1']]),
    };
    const result = buildChapterDiffs(chapter, state, ['Rin Kaji']);
    expect(result.unresolvedRows).toEqual([]);
    expect(result.diffs).toContainEqual(expect.objectContaining({ entity_id: 'npc-1', field: 'current_state_location', to: 'Konoha' }));
  });
});

describe('importCampaign', () => {
  beforeEach(() => {
    state.members.clear();
    state.storyMembers.clear();
    state.stories.clear();
    state.universes.clear();
    state.universeVersions.clear();
  state.privateVersions.clear();
    state.entities.clear();
    state.chapters.clear();
    state.history.length = 0;
    state.failReplay = false;
    state.failCounter = false;
    state.failChapter = false;
    state.failPin = false;
    state.pinCalls.length = 0;
    state.plainPins = 0;
    state.tablesWritten.clear();
    state.usageRows.length = 0;
    state.budgetArgs.length = 0;
    state.failCombined = false;
    vi.clearAllMocks();

    state.stories.set(STORY_ID, { id: STORY_ID, owner_id: OWNER, universe_id: null, universe_version: null, inherits_private_universe: false, turn_config: {} });
    state.storyMembers.set(`${STORY_ID}:${OWNER}`, 'owner');
  });

  it.each(['fresh', 'existing-empty'] as const)('stamps private inheritance via the protected first-pin RPC for a %s story', async (kind) => {
    const storyId = kind === 'fresh'
      ? (await createStory(OWNER, { title: 'Fresh campaign', contentRating: 'teen', universeId: null })).id
      : STORY_ID;
    const result = await importCampaign(OWNER, storyId, {
      transcript: '', characterSheets: {}, rulesFiles: RULE_FILES,
      canonExceptions: '### #1 Private ruling\nSecret rule.',
    });
    expect(state.pinCalls).toEqual([{
      p_story_id: storyId, p_owner_id: OWNER,
      p_universe_id: result.universeId, p_version: result.universeVersion,
    }]);
    expect(state.stories.get(storyId)?.inherits_private_universe).toBe(true);
    expect(state.privateVersions.has(`${result.universeId}:1`)).toBe(true);
    expect(state.plainPins).toBe(0);
  });

  it('stops on a first-pin error without a plain-update fallback or entity/chapter writes', async () => {
    state.failPin = true;
    await expect(importCampaign(OWNER, STORY_ID, {
      transcript: TRANSCRIPT, characterSheets: { 'sammy.md': SAMMY_SHEET }, rulesFiles: RULE_FILES,
    })).rejects.toThrow('Failed to pin story to imported universe: pin unavailable');
    expect(state.pinCalls).toHaveLength(1);
    expect(state.plainPins).toBe(0);
    expect(state.stories.get(STORY_ID)).toMatchObject({ universe_id: null, inherits_private_universe: false, turn_config: {} });
    expect(state.entities.size).toBe(0);
    expect(state.chapters.size).toBe(0);
    expect(state.history).toEqual([]);
  });

  it('rejects a non-owner caller before writing anything', async () => {
    await expect(
      importCampaign(NOT_OWNER, STORY_ID, { transcript: TRANSCRIPT, characterSheets: { 'sammy.md': SAMMY_SHEET }, rulesFiles: RULE_FILES }),
    ).rejects.toThrow(NotOwnerError);
    expect(state.entities.size).toBe(0);
    expect(state.chapters.size).toBe(0);
  });

  it('uses the target story model config for both canon compression calls', async () => {
    const { localModelConfig } = await import('@/lib/ai/roles');
    const { callStructured } = await import('@/lib/ai/gateway');
    const modelConfig = localModelConfig();
    state.stories.set(STORY_ID, { ...state.stories.get(STORY_ID), model_config: modelConfig });

    await importCampaign(OWNER, STORY_ID, {
      transcript: '',
      characterSheets: {},
      rulesFiles: RULE_FILES,
    });

    expect(callStructured).toHaveBeenCalledTimes(2);
    for (const [, args] of vi.mocked(callStructured).mock.calls) {
      expect(args.role).toBe('summarizer');
      expect(args.modelConfig).toEqual(modelConfig);
    }
  });

  it('persists each canon compression usage entry against the imported story and owner', async () => {
    await importCampaign(OWNER, STORY_ID, { transcript: '', characterSheets: {}, rulesFiles: RULE_FILES });
    expect(state.usageRows).toHaveLength(2);
    expect(state.usageRows).toEqual(Array(2).fill(expect.objectContaining({ story_id: STORY_ID, user_id: OWNER, role: 'summarizer' })));
    expect(state.budgetArgs).toEqual([[STORY_ID, OWNER]]);
  });

  it('persists both failed combined attempts and both fallback calls', async () => {
    state.failCombined = true;
    state.stories.set(STORY_ID, { ...state.stories.get(STORY_ID), model_config: { passes: { canon: 'combined' } } });
    await importCampaign(OWNER, STORY_ID, { transcript: '', characterSheets: {}, rulesFiles: RULE_FILES });
    expect(state.usageRows).toHaveLength(4);
    expect(state.usageRows.every((row) => row.story_id === STORY_ID && row.user_id === OWNER)).toBe(true);
  });

  it('rejects re-import against a story that already has chapters', async () => {
    state.chapters.set('existing-chapter', { id: 'existing-chapter', story_id: STORY_ID });

    await expect(
      importCampaign(OWNER, STORY_ID, { transcript: TRANSCRIPT, characterSheets: { 'sammy.md': SAMMY_SHEET }, rulesFiles: RULE_FILES }),
    ).rejects.toThrow(AlreadyImportedError);
  });

  it('creates a universe, seeds entities, and backfills chapters for a fresh story', async () => {
    const result = await importCampaign(OWNER, STORY_ID, {
      transcript: TRANSCRIPT,
      characterSheets: { 'sammy.md': SAMMY_SHEET, 'gino.md': GINO_SHEET },
      rulesFiles: RULE_FILES,
    });

    expect(result.chaptersCreated).toBe(2);
    expect(Object.keys(result.entityIds)).toEqual(['Sammy Uchiha', 'Gino Uzumaki']);
    expect(state.chapters.size).toBe(2);
    expect(state.entities.size).toBe(2);

    const pinnedStory = state.stories.get(STORY_ID);
    expect(pinnedStory?.universe_id).toBe(result.universeId);
    expect(pinnedStory?.universe_version).toBe(result.universeVersion);
    expect(pinnedStory?.turn_config).toEqual({ chapter_format: 'campaign' });
  });

  it('advances to the highest imported chapter, including gaps, and completes replay without memory work', async () => {
    await importCampaign(OWNER, STORY_ID, {
      transcript: TRANSCRIPT.replace('# Chapter 2', '# Chapter 7'),
      characterSheets: { 'sammy.md': SAMMY_SHEET, 'gino.md': GINO_SHEET },
      rulesFiles: RULE_FILES,
    });
    expect(state.stories.get(STORY_ID)?.current_turn).toBe(7);
    expect([...state.chapters.values()].map((chapter) => chapter.extraction_status)).toEqual(['complete', 'complete']);
    expect([...state.chapters.values()].every((chapter) => chapter.memory_status === 'pending')).toBe(true);
    expect(state.tablesWritten.has('memory_queue')).toBe(false);
    expect(state.tablesWritten.has('extraction_queue')).toBe(false);
  });

  it('inserts no chapter if the counter fails and refuses a second pin on retry', async () => {
    const contents = { transcript: TRANSCRIPT, characterSheets: {}, rulesFiles: RULE_FILES };
    state.failCounter = true;
    await expect(importCampaign(OWNER, STORY_ID, contents)).rejects.toThrow('counter unavailable');
    expect(state.chapters.size).toBe(0);
    state.failCounter = false;
    await expect(importCampaign(OWNER, STORY_ID, contents)).rejects.toThrow('first_universe_pin_refused');
    expect(state.chapters.size).toBe(0);
    expect(state.plainPins).toBe(0);
  });

  it('preserves the counter after insertion failure and refuses a second pin on retry', async () => {
    const contents = { transcript: TRANSCRIPT.replace('# Chapter 2', '# Chapter 7'), characterSheets: {}, rulesFiles: RULE_FILES };
    state.failChapter = true;
    await expect(importCampaign(OWNER, STORY_ID, contents)).rejects.toThrow('chapter unavailable');
    expect(state.chapters.size).toBe(0);
    expect(state.stories.get(STORY_ID)?.current_turn).toBe(1);
    state.failChapter = false;
    await expect(importCampaign(OWNER, STORY_ID, contents)).rejects.toThrow('first_universe_pin_refused');
    expect(state.chapters.size).toBe(0);
    expect(state.stories.get(STORY_ID)?.current_turn).toBe(1);
    expect(state.plainPins).toBe(0);
  });

  it('does not mark a failed replay complete, but covers its inserted turn number', async () => {
    state.failReplay = true;
    await expect(importCampaign(OWNER, STORY_ID, {
      transcript: TRANSCRIPT,
      characterSheets: { 'sammy.md': SAMMY_SHEET },
      rulesFiles: RULE_FILES,
    })).rejects.toThrow('replay unavailable');
    expect(state.stories.get(STORY_ID)?.current_turn).toBe(1);
    expect([...state.chapters.values()][0]?.extraction_status).toBe('pending');
  });

  it('filters canon before compression and checks, and shares cross-file entity merges with the dry run', async () => {
    const { callStructured } = await import('@/lib/ai/gateway');
    const result = await importCampaign(OWNER, STORY_ID, {
      transcript: '', characterSheets: {},
      rulesFiles: { 'guide.md': '## Public\nKeep.\n\n## GM-private\nSecret rule.' },
      canonExceptions: '### #1 Public\nVisible.\n\n**GM-private:**\n\nSecret canon.',
      entitySources: {
        'entities/npcs/one.md': '| Name | Notes |\n|---|---|\n| Alex | Short |\n| Alex Vale (as "Raven") | A long description here |',
        'entities/npcs/two.md': '| Name | Notes |\n|---|---|\n| Raven | Another longer description here |',
      },
    });
    expect(Object.keys(result.entityIds)).toEqual(['Alex Vale']);
    expect([...state.entities.values()][0]!.data).toMatchObject({ description: expect.stringContaining('Aliases:') });
    const rules = state.universeVersions.get(`${result.universeId}:1`)!.validation_rules;
    expect(JSON.stringify(rules)).not.toMatch(/gm-private|secret/iu);
    expect(JSON.stringify(vi.mocked(callStructured).mock.calls.slice(0, 2))).not.toMatch(/gm-private|secret/iu);
    expect(JSON.stringify(state.privateVersions.get(`${result.universeId}:1`))).toContain('Secret canon.');
    expect(JSON.stringify(vi.mocked(callStructured).mock.calls)).toContain('Keep.');
  });

  it('imports root canon departures as section rules rather than suppression overrides', async () => {
    const result = await importCampaign(OWNER, STORY_ID, {
      transcript: '', characterSheets: {}, rulesFiles: RULE_FILES,
      canonExceptions: '# Canon Exceptions\n## Ratified\n### #1 — The departure\nKeep this truth.',
    });
    const rules = state.universeVersions.get(`${result.universeId}:1`)!.validation_rules as { check: string }[];
    expect(rules).toHaveLength(4);
    expect(rules.some((rule) => rule.check.includes('Keep this truth.'))).toBe(false);
    const privateVersion = state.privateVersions.get(`${result.universeId}:1`)!;
    expect(privateVersion.validation_rules).toEqual([expect.objectContaining({ visibility: 'gm', severity: 'block', check: expect.stringContaining('Keep this truth.') })]);
    expect(JSON.stringify(privateVersion.canon_documents)).toContain('Keep this truth.');
  });

  it('publishes supplied rule files as compressed canon and validation rules', async () => {
    const result = await importCampaign(OWNER, STORY_ID, {
      transcript: TRANSCRIPT,
      characterSheets: { 'sammy.md': SAMMY_SHEET },
      rulesFiles: {
        'universe.md': '# Canon\nChakra is finite.',
        'house-rules.md': '# House Rules\nIntent is not outcome.',
        'progression.md': '# Progression\nPower must be earned.',
        'chakra-tracking.md': '# Chakra\nExhaustion has a lasting cost.',
      },
    });

    const version = state.universeVersions.get(`${result.universeId}:1`)!;
    expect(version.canon_bible_summary).toEqual({ summary: 'Campaign canon compressed for the turn.' });
    expect(version.canon_bible_rules_only).toEqual({ rules: ['Campaign rules compressed for the turn.'] });
    expect(version.validation_rules).toHaveLength(4);
    expect(version.validation_rules).toEqual(expect.arrayContaining([
      expect.objectContaining({ source: 'user', severity: 'warn', check: expect.stringContaining('chakra-tracking.md') }),
    ]));
  });

  it('resolves both first-name-only (ch. 1) and full-name (ch. 2) STATUS rows to the same entity', async () => {
    const result = await importCampaign(OWNER, STORY_ID, {
      transcript: TRANSCRIPT,
      characterSheets: { 'sammy.md': SAMMY_SHEET, 'gino.md': GINO_SHEET },
      rulesFiles: RULE_FILES,
    });

    const sammyId = result.entityIds['Sammy Uchiha']!;
    const finalSammy = state.entities.get(sammyId)!;
    // Chapter 2's diff (30/55, Strained, En route) should be the final state,
    // proving both chapters' rows applied against the same entity despite
    // using different name forms.
    expect((finalSammy.data as Record<string, unknown>).current_state_location).toBe('En route');
    expect((finalSammy.data as Record<string, unknown>).chakra_pool).toEqual({ current: 30, max: 55 });
  });

  it('applies diffs chronologically through entity_history, not as a single bulk row', async () => {
    await importCampaign(OWNER, STORY_ID, {
      transcript: TRANSCRIPT,
      characterSheets: { 'sammy.md': SAMMY_SHEET, 'gino.md': GINO_SHEET },
      rulesFiles: RULE_FILES,
    });

    const updateEntries = state.history.filter((h) => h.kind === 'update');
    // 2 chapters x 2 characters x up to 3 fields (location/condition/chakra),
    // applied one diff at a time — at minimum more than one row per entity,
    // proving this isn't a single synthetic bulk-state write.
    expect(updateEntries.length).toBeGreaterThan(2);
  });

  it('reports zero conflicts when the source data is internally consistent', async () => {
    const result = await importCampaign(OWNER, STORY_ID, {
      transcript: TRANSCRIPT,
      characterSheets: { 'sammy.md': SAMMY_SHEET, 'gino.md': GINO_SHEET },
      rulesFiles: RULE_FILES,
    });
    expect(result.conflicts).toEqual([]);
  });

  it('sets chapter_id on every applied diff\'s history row, not null', async () => {
    // Real bug caught by task 6.3's cross-check against a real database:
    // an earlier version of this loop applied diffs before the chapter row
    // existed, so every imported entity_history row ended up with a null
    // chapter_id — valid, but far less useful than a live-generated diff's.
    await importCampaign(OWNER, STORY_ID, {
      transcript: TRANSCRIPT,
      characterSheets: { 'sammy.md': SAMMY_SHEET, 'gino.md': GINO_SHEET },
      rulesFiles: RULE_FILES,
    });

    const updateEntries = state.history.filter((h) => h.kind === 'update');
    expect(updateEntries.length).toBeGreaterThan(0);
    for (const entry of updateEntries) {
      expect(entry.chapter_id).not.toBeNull();
    }
  });
});
