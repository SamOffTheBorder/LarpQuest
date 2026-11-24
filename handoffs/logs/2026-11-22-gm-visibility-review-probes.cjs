// Read-only review probes. All model, auth and database dependencies are stubbed.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '../..');
const webRequire = createRequire(path.join(root, 'apps/web/package.json'));
const ts = webRequire('typescript');
require('./import-polish-typescript-loader.cjs');
function isolated(relative, dependencies = {}) {
  const filename = path.join(root, relative);
  const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    fileName: filename,
  }).outputText;
  const module = { exports: {} };
  const localRequire = (id) => {
    if (id === 'server-only') return {};
    if (Object.hasOwn(dependencies, id)) return dependencies[id];
    if (id.startsWith('@/')) return {};
    return webRequire(id);
  };
  new Function('require', 'module', 'exports', output)(localRequire, module, module.exports);
  return module.exports;
}
async function main() {
  let capturedPin = null;
  const z = webRequire('zod').z;
  const stories = isolated('apps/web/src/lib/engine/stories.ts', {
    '@/lib/ai/roles': { modelConfigSchema: z.record(z.string(), z.unknown()), fastDefaultModelConfig: () => ({}), localModelConfig: () => ({}), mergeModelPreset: (a, b) => ({ ...a, ...b }) },
    '@/lib/engine/content-ratings': { CONTENT_RATINGS: ['teen'] },
    '@/lib/engine/chapter-formats': { CHAPTER_FORMATS: ['standard'], readChapterFormat: () => 'standard' },
    '@/lib/engine/turn-modes': { readCombatPause: () => 'off', readResourceRegen: () => 'off', readTalkativeness: () => 1 },
    '@/lib/engine/membership': { isMember: () => { throw new Error('Unexpected membership check'); }, isOwner: () => { throw new Error('Unexpected ownership check'); } },
    '@/lib/engine/universes': { getLatestUniverseVersion: async (id) => ({ universeId: id, version: 1 }) },
    '@/lib/supabase/json': { toJson: (value) => value },
    '@/lib/supabase/server': { createServiceRoleClient: () => ({ rpc: async (name, args) => {
      assert.equal(name, 'create_story'); capturedPin = args;
      return { error: null, data: { id: 'new-story', title: args.p_title, universe_id: args.p_universe_id, universe_version: args.p_universe_version } };
    } }) },
  });
  const arbitraryUniverse = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  await stories.createStory('player', { title: 'Probe', contentRating: 'teen', universeId: arbitraryUniverse });
  assert.equal(capturedPin.p_universe_id, arbitraryUniverse);
  assert.equal(capturedPin.p_owner_id, 'player');
  console.log('REPRO mocked boundary: createStory accepts an arbitrary universe ID and sends create_story with the requesting player as owner, without checking source ownership or membership. No database write made.');
  const { buildMemberArchiveDocuments } = require(path.join(root, 'apps/web/src/lib/import/public-archive.ts'));
  const archive = buildMemberArchiveDocuments({
    'canon-exceptions.md': 'Secret fixture text.',
    'notes.md': 'See canon-exceptions.md #1. Secret fixture text.',
  });
  assert.equal(archive['canon-exceptions.md'], undefined);
  assert.match(archive['notes.md'], /Secret fixture text/);
  console.log('REPRO: archive omits canon-exceptions.md but retains its unmarked secret in notes.md referencing that source.');

  const folderModule = isolated('apps/web/src/lib/import/campaign-folder.ts');
  const folder = folderModule.readCampaignFolder(path.join(root, 'NarutoLarp'));
  const builder = require(path.join(root, 'apps/web/src/lib/import/universe-builder.ts'));
  const realRules = builder.buildCampaignValidationRules(folder.rulesFiles, folder.canonExceptions);
  const memberRules = realRules.filter((rule) => rule.visibility !== 'gm');
  const privateRules = realRules.filter((rule) => rule.visibility === 'gm');
  assert.equal(memberRules.length, 30);
  assert.equal(privateRules.length, 12);
  assert.ok(memberRules.every((rule) => rule.severity === 'warn'));
  assert.ok(privateRules.every((rule) => rule.severity === 'block'));
  const realCanon = builder.buildCampaignCanonBible({ ...folder.rulesFiles, 'canon-exceptions.md': folder.canonExceptions });
  const realArchive = buildMemberArchiveDocuments(folder.sourceDocuments);
  for (const value of [memberRules, realCanon, realArchive]) assert.doesNotMatch(JSON.stringify(value), /Senju father|eye arc|SA-1/i);
  console.log(`PASS real-source sinks: 30 member/warn rules; 12 GM/block rules; ${Object.keys(realArchive).length} archive documents; zero prohibited phrases in member rules, canon or archive.`);

  const { extractEntityBlocks } = require(path.join(root, 'apps/web/src/lib/import/entity-block-parser.ts'));
  const faction = extractEntityBlocks('- **The Three Wardens** - A named guild led by Ada, Bea, and Cyra.', 'entities/factions.md');
  assert.equal(faction.entities.length, 0);
  assert.equal(faction.skipped[0].reason, 'aggregate-counted-enumeration');
  console.log('REPRO: counted-name/comma heuristic drops a named guild (The Three Wardens) as an aggregate.');
  const actual = extractEntityBlocks(fs.readFileSync(path.join(root, 'NarutoLarp/entities/locations.md'), 'utf8'), 'entities/locations.md');
  for (const name of ['Training Grounds (numbered)', 'Clan compounds']) assert.ok(actual.entities.some((entity) => entity.name === name));
  console.log('OBSERVED real-source aggregates kept: Training Grounds (numbered); Clan compounds.');

  const images = isolated('apps/web/src/lib/engine/image-prompts.ts', {
    '@/lib/ai/untrusted': { withUntrustedPreamble: (text) => text, untrustedSections: (sections) => JSON.stringify(sections) },
  });
  const imagePrompt = images.buildImagePromptUserPrompt({
    chapterProse: '**GM note on this chapter\'s shape:** PRIVATE_NOTE_FIXTURE\n\nThe gate opens.',
    entities: [{ id: 'entity', type: 'character', name: 'Ada', data: { gm_secret: 'PRIVATE_ENTITY_FIXTURE' } }],
  });
  assert.match(imagePrompt, /PRIVATE_NOTE_FIXTURE/);
  assert.match(imagePrompt, /PRIVATE_ENTITY_FIXTURE/);
  console.log('REPRO: image prompt builder includes both a GM-note paragraph and unfiltered entity fields. No provider call made.');

  const calls = [];
  const validator = isolated('apps/web/src/lib/engine/validator.ts', {
    '@/lib/engine/rule-engine': { applicableRules: (rules) => rules, evaluateRules: () => [] },
    '@/lib/ai/validator-call': { runValidatorCall: async (args) => { calls.push(args); return []; } },
    '@/lib/ai/usage': { createUsageRecorder: () => ({}) },
    '@/lib/ai/spend': { createBudgetGuard: () => ({}) },
  });
  const member = { id: 'canon', source: 'user', severity: 'block', check: 'Respect established canon.' };
  const base = { storyId: 'story', chapterDraft: 'Draft.', canonText: 'PUBLIC_CANON and PRIVATE_CANON', privateContext: true,
    attemptCount: 1, progressionModel: 'none', entities: [], canonExceptions: [], modelConfig: null, userId: 'user' };
  await validator.runValidation({ ...base, researchRules: [member] });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].canonText, undefined);
  console.log('REPRO: a private-canon-only version sends no canon to any validator call.');
  calls.length = 0;
  await validator.runValidation({ ...base, researchRules: [member, { ...member, id: 'private', visibility: 'gm' }] });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].canonText, undefined);
  assert.match(calls[1].canonText, /PUBLIC_CANON/);
  console.log('REPRO: with GM rules, member rules lose public canon; only the GM-rule batch receives it.');
  console.log('All read-only probes reproduced the recorded behavior; no model/provider/database calls made.');
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
