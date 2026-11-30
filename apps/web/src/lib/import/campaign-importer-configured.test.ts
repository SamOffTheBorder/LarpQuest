import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface Call { table: string; op: string; payload: unknown }
const state = vi.hoisted(() => ({
  calls: [] as { table: string; op: string; payload: unknown }[],
  rpcs: [] as { name: string; args: unknown }[],
  uploads: [] as { bucket: string; path: string }[],
  events: [] as string[],
  story: {} as Record<string, unknown>,
  universeCalls: [] as unknown[],
  entityCalls: [] as unknown[],
  ownerChecks: 0,
  breakTargetAfterUniverse: false,
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/env', () => ({ serverEnv: () => ({}), clientEnv: {} }));
vi.mock('@/lib/ai/api-key', () => ({ resolveStoryApiKey: async () => ({ key: 'k', source: 'platform' }), resolvePlatformApiKey: () => ({ key: 'k', source: 'platform' }) }));
vi.mock('@/lib/ai/spend', () => ({ createBudgetGuard: () => ({ assertWithinBudget: async () => {} }), nullBudgetGuard: { check: async () => {} } }));
vi.mock('@/lib/ai/usage', () => ({ createUsageRecorder: () => ({ record: async () => {} }) }));
vi.mock('@/lib/engine/membership', () => ({ isOwner: async () => { state.ownerChecks += 1; return true; } }));
vi.mock('@/lib/engine/stories', () => ({ getStory: async () => ({ id: 'story-1', currentTurn: 0, modelConfig: { marker: 'story-models' } }) }));
vi.mock('@/lib/engine/universes', () => ({
  createUniverse: async (...args: unknown[]) => {
    state.events.push('createUniverse');
    state.universeCalls.push(args);
    if (state.breakTargetAfterUniverse) state.story = { ...state.story, universe_id: 'someone-else' };
    return { universeId: 'uni-1', version: 1 };
  },
}));
vi.mock('@/lib/engine/entities', () => ({
  createEntity: async (...args: unknown[]) => {
    state.events.push('createEntity');
    state.entityCalls.push(args);
    return { id: `entity-${state.entityCalls.length}` };
  },
}));
vi.mock('@/lib/supabase/server', () => {
  function from(table: string) {
    const b: Record<string, unknown> & { op: string; payload: unknown } = { op: 'select', payload: undefined };
    const result = () => {
      if (table === 'stories' && b.op === 'select') return { data: state.story, error: null };
      if (table === 'chapters' && b.op === 'insert') return { data: { id: 'chapter-1' }, error: null };
      if (b.op === 'select') return { data: [], error: null };
      return { data: null, error: null };
    };
    for (const m of ['select', 'eq', 'limit']) b[m] = () => b;
    for (const m of ['insert', 'update', 'upsert']) {
      b[m] = (payload: unknown) => { b.op = m; b.payload = payload; state.calls.push({ table, op: m, payload }); state.events.push(`${table}.${m}`); return b; };
    }
    b.maybeSingle = async () => result();
    b.single = async () => result();
    b.then = (resolve: (value: unknown) => unknown) => resolve(result());
    return b;
  }
  return {
    createServiceRoleClient: () => ({
      from,
      rpc: async (name: string, args: unknown) => { state.rpcs.push({ name, args }); state.events.push(`rpc.${name}`); return { error: null }; },
      storage: { from: (bucket: string) => ({ upload: async (path: string) => { state.uploads.push({ bucket, path }); return { error: null }; } }) },
    }),
  };
});

import { buildNarutoLarpEntitySchema } from './universe-builder';
import { preflightCampaign } from './campaign-preflight';
import { buildPrivateCanonBible, importConfiguredCampaign, ConfiguredPlanRequiredError } from './campaign-importer-configured';
import { importCampaign } from './campaign-importer';
import { DEFAULT_CONTEXT_POLICY } from '@/lib/memory/schemas';
import { selectCampaignImporter } from './campaign-cli';

const SECRETS = {
  whole: 'wholeSecret', heading: 'headingSecret', labelPara: 'labelParaSecret', inlineTail: 'inlineTailSecret',
  list: 'listSecret', row: 'rowSecret', label: 'labelSecret', sheet: 'sheetSecret', transcript: 'transcriptSecret', lastSection: 'lastSectionSecret',
};
const EXCLUDED = 'excludedContentSecret';

function build(withChapter: boolean, badEntity = false, entitySchema: unknown = buildNarutoLarpEntitySchema()): { plan: ReturnType<typeof preflightCampaign> } {
  const folder = mkdtempSync(join(tmpdir(), 'configured-write-'));
  const put = (path: string, content: string | Buffer) => { const target = join(folder, path); mkdirSync(join(target, '..'), { recursive: true }); writeFileSync(target, content); };
  put('OGFile.md', withChapter ? `Introduction\n\n# Chapter 1 — Opening\nThe story begins.\n\nGM-private: ${SECRETS.transcript}\n\nMore public prose.\n` : 'Introduction\n');
  put('GM.md', `${SECRETS.whole}\n`);
  put('entities/locations.md', `## 1. Harbor [C]\nPublic harbor.\n### GM-private\n${SECRETS.heading}\n${badEntity ? '' : ''}`);
  put('rules/law.md', [
    '## Law', 'Public law text.', '', `GM-private: ${SECRETS.list}`, '',
    `- GM-private: ${SECRETS.list}`, '', '| Name | Value |', '| --- | --- |', `| GM-private: ${SECRETS.row} | x |`, '',
    `Next, if nobody interferes: ${SECRETS.label}`, '',
    `GM-private: ${SECRETS.labelPara}`, '', `Public sentence. GM-private: ${SECRETS.inlineTail}`, '',
  ].join('\n'));
  put('rules/last.md', `## Last Law
Public last law.

### GM-private
${SECRETS.lastSection}`);
  put('excluded/file.md', `${EXCLUDED}\n`);
  put('private/imageSecret.png', 'image-private');
  put('public/pic.png', 'image-public');
  put('entities/characters/alice.md', `# Alice\n\n## Description\nPublic description\n\n## Current State\nPublic state\n\nGM-private: ${SECRETS.sheet}\n`);
  put('storyforge-import.json', JSON.stringify({
    version: 1,
    universe: { name: 'Test', entitySchema, progressionModel: 'gated_capability_ladder', progressionConfig: { causeTags: ['training'] }, resolutionModel: 'none', resolutionConfig: {} },
    allowEmptyTranscript: true,
    sources: {
      exclude: ['excluded/**'],
      private: ['GM.md', 'private/**'],
      privateLabels: ['Next, if nobody interferes'],
      characterSheets: {
        directory: 'entities/characters', exclude: ['_TEMPLATE.md'], type: 'character', preambleField: 'description',
        sections: [{ heading: 'Description', field: 'description' }, { heading: 'Current State', field: 'current_state_notes' }],
      },
      entitySources: [{ path: 'entities/locations.md', type: 'location' }],
    },
    storyDefaults: { title: 'Test', chapterFormat: 'campaign', combatPause: 'before_first_blow', resourceRegen: 'none' },
  }));
  return { plan: preflightCampaign(folder) };
}

beforeEach(() => {
  state.calls.length = 0; state.rpcs.length = 0; state.uploads.length = 0; state.events.length = 0;
  state.universeCalls.length = 0; state.entityCalls.length = 0; state.ownerChecks = 0;
  state.breakTargetAfterUniverse = false;
  state.story = { owner_id: 'owner', universe_id: null, universe_first_pinned_at: null, current_turn: 0 };
});

describe('importConfiguredCampaign canary matrix', () => {
  it('keeps every secret out of public sinks and every non-excluded secret in private canon', async () => {
    const { plan } = build(true);
    const result = await importConfiguredCampaign('owner', 'story-1', plan);
    expect(result.universeId).toBe('uni-1');
    const [, input, , , modelConfig] = state.universeCalls[0] as [string, Record<string, unknown>, unknown, unknown, unknown];
    expect(modelConfig).toEqual({ marker: 'story-models' });
    const publicSinks = JSON.stringify({
      canon: input.canonBible,
      rules: input.validationRules,
      entities: state.entityCalls.map((c) => (c as unknown[]).slice(2)),
      chapters: state.calls.filter((c) => c.table === 'chapters' && c.op === 'insert').map((c) => c.payload),
      archive: state.calls.filter((c) => c.table === 'story_import_sources').map((c) => c.payload),
      assetRows: state.calls.filter((c) => c.table === 'story_import_assets').map((c) => c.payload),
      uploads: state.uploads,
    });
    const privateBible = JSON.stringify(input.privateCanonBible);
    for (const secret of Object.values(SECRETS)) {
      expect(publicSinks, secret).not.toContain(secret);
      expect(privateBible, secret).toContain(secret);
    }
    expect(publicSinks).not.toContain(EXCLUDED);
    expect(privateBible).not.toContain(EXCLUDED);
    expect(publicSinks).not.toContain('imageSecret');
    expect(privateBible).not.toContain('imageSecret');
    expect(state.uploads.map((u) => u.path)).toEqual(['story-1/public/pic.png']);
    expect(JSON.stringify(state.calls)).not.toContain('private/imageSecret.png');
  });

  it('passes the explicit summary context policy to createUniverse', async () => {
    const { plan } = build(false);
    await importConfiguredCampaign('owner', 'story-1', plan);
    const input = (state.universeCalls[0] as [string, Record<string, unknown>])[1];
    expect(input.contextPolicy).toEqual({ ...DEFAULT_CONTEXT_POLICY, canon_compression: 'summary' });
  });

  it('hands createUniverse the exact private canon shape', async () => {
    const { plan } = build(false);
    await importConfiguredCampaign('owner', 'story-1', plan);
    const input = (state.universeCalls[0] as [string, Record<string, unknown>])[1];
    const docs = plan.configuredSinks!.partition.privateDocuments;
    expect(input.privateCanonBible).toEqual(buildPrivateCanonBible(docs));
    const pieces = (input.privateCanonBible as { source_pieces: Record<string, { section: string; ordinal: number; markdown: string }[]> }).source_pieces;
    expect(Object.keys(pieces).length).toBeGreaterThan(0);
    for (const list of Object.values(pieces)) for (const piece of list) {
      expect(Object.keys(piece).sort()).toEqual(['markdown', 'ordinal', 'section']);
    }
    expect(input.name).toBe('Test');
    expect(input.validationRules).toEqual(plan.configuredSinks!.rules);
  });
});

describe('base character fields on the configured universe (profile-character-library 1.3)', () => {
  it('stores the base fields on a character-like type and nothing from another universe', async () => {
    const custom = { entity_types: {
      character: { label: 'Character', fields: [{ key: 'rank', type: 'string' }, { key: 'description', type: 'text' }, { key: 'current_state_notes', type: 'text' }] },
      location: { label: 'Location', fields: [{ key: 'region', type: 'string' }] },
    } };
    const { plan } = build(false, false, custom);
    await importConfiguredCampaign('owner', 'story-1', plan);
    const input = (state.universeCalls[0] as [string, { entitySchema: { entity_types: Record<string, { fields: { key: string }[] }> } }])[1];
    const keys = input.entitySchema.entity_types.character!.fields.map((f) => f.key);
    expect(keys).toEqual(['rank', 'current_state_notes', 'description', 'appearance', 'personality', 'attitudes', 'ambitions', 'backstory', 'notes']);
    expect(input.entitySchema.entity_types.location!.fields.map((f) => f.key)).toEqual(['region']);
    expect(JSON.stringify(input.entitySchema)).not.toContain('chakra');
  });
});

describe('order and safety', () => {
  it('checks the target before createUniverse and again before the pin', async () => {
    const { plan } = build(false);
    await importConfiguredCampaign('owner', 'story-1', plan);
    expect(state.ownerChecks).toBeGreaterThanOrEqual(2);
    const e = state.events;
    expect(e.indexOf('createUniverse')).toBeLessThan(e.indexOf('rpc.pin_first_universe_for_story'));
    expect(e.indexOf('rpc.pin_first_universe_for_story')).toBeLessThan(e.indexOf('createEntity'));
  });

  it('an ineligible target causes no model call and no write', async () => {
    const { plan } = build(true);
    state.story = { ...state.story, universe_id: 'taken' };
    await expect(importConfiguredCampaign('owner', 'story-1', plan)).rejects.toThrow(/pin/);
    expect(state.universeCalls).toHaveLength(0);
    expect(state.entityCalls).toHaveLength(0);
    expect(state.calls).toHaveLength(0);
    expect(state.rpcs).toHaveLength(0);
  });

  it('a target that becomes ineligible during universe creation is not pinned or written', async () => {
    const { plan } = build(true);
    state.breakTargetAfterUniverse = true;
    await expect(importConfiguredCampaign('owner', 'story-1', plan)).rejects.toThrow();
    expect(state.universeCalls).toHaveLength(1);
    expect(state.rpcs).toHaveLength(0);
    expect(state.entityCalls).toHaveLength(0);
    expect(state.calls).toHaveLength(0);
  });

  it('an entity that fails validation causes no entity write and no model call', async () => {
    const { plan } = build(false);
    const sinks = plan.configuredSinks!;
    const bad = { ...plan, configuredSinks: { ...sinks, sheetEntities: [...sinks.sheetEntities, { name: 'Broken', sourcePath: 'entities/characters/broken.md', type: 'no_such_type', data: {} }] } } as typeof plan;
    await expect(importConfiguredCampaign('owner', 'story-1', bad)).rejects.toThrow(/Broken.*broken\.md/);
    expect(state.universeCalls).toHaveLength(0);
    expect(state.entityCalls).toHaveLength(0);
    expect(state.calls).toHaveLength(0);
    const badData = { ...plan, configuredSinks: { ...sinks, sheetEntities: [...sinks.sheetEntities, { name: 'Wrong', sourcePath: 'entities/characters/wrong.md', type: 'character', data: { description: 42 } }] } } as unknown as typeof plan;
    await expect(importConfiguredCampaign('owner', 'story-1', badData)).rejects.toThrow(/Wrong.*wrong\.md/);
    expect(state.entityCalls).toHaveLength(0);
  });
});

describe('chapters', () => {
  it('writes one chapter, sets the turn counter, completes extraction and never replays', async () => {
    const { plan } = build(true);
    expect(plan.chapters.chapters).toHaveLength(1);
    const result = await importConfiguredCampaign('owner', 'story-1', plan);
    const inserts = state.calls.filter((c) => c.table === 'chapters' && c.op === 'insert');
    expect(inserts).toHaveLength(1);
    expect((inserts[0]!.payload as { prose: string }).prose).toContain('The story begins.');
    expect(state.calls.filter((c) => c.table === 'stories' && c.op === 'update').map((c) => c.payload)).toEqual([{ current_turn: 1 }]);
    expect(state.calls.filter((c) => c.table === 'chapters' && c.op === 'update').map((c) => c.payload)).toEqual([{ extraction_status: 'complete' }]);
    expect(state.rpcs.map((r) => r.name)).toEqual(['pin_first_universe_for_story']);
    expect(state.rpcs.some((r) => r.name === 'apply_entity_update')).toBe(false);
    expect(result.counts.chapters).toBe(1);
    expect(result.counts.replayDiffs).toBe(0);
  });

  it('with no chapters makes no chapter call and leaves the turn counter untouched', async () => {
    const { plan } = build(false);
    expect(plan.chapters.chapters).toHaveLength(0);
    const result = await importConfiguredCampaign('owner', 'story-1', plan);
    expect(state.calls.filter((c) => c.table === 'chapters')).toHaveLength(0);
    expect(state.calls.filter((c) => c.table === 'stories')).toHaveLength(0);
    expect(result.counts.chapters).toBe(0);
  });
});

describe('importer separation', () => {
  it('the configured importer refuses a legacy plan', async () => {
    const { plan } = build(false);
    const legacy = { ...plan, mode: 'legacy', configuredSinks: undefined } as unknown as typeof plan;
    await expect(importConfiguredCampaign('owner', 'story-1', legacy)).rejects.toBeInstanceOf(ConfiguredPlanRequiredError);
    const noSinks = { ...plan, configuredSinks: undefined } as unknown as typeof plan;
    await expect(importConfiguredCampaign('owner', 'story-1', noSinks)).rejects.toBeInstanceOf(ConfiguredPlanRequiredError);
    expect(state.calls).toHaveLength(0);
    expect(state.universeCalls).toHaveLength(0);
  });

  it('a configured plan is routed to the configured importer, a legacy plan to the legacy one', () => {
    const { plan } = build(false);
    expect(selectCampaignImporter(plan)).toBe('configured');
    expect(selectCampaignImporter({ ...plan, mode: 'legacy' } as typeof plan)).toBe('legacy');
    expect(typeof importCampaign).toBe('function');
  });
});

export type { Call };
