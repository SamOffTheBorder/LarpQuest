// Independent, read-only re-review probes. No real auth, database or model calls.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '../..');
const webRequire = createRequire(path.join(root, 'apps/web/package.json'));
const ts = webRequire('typescript');
require('../../apps/web/scripts/server-only-shim.cjs');
require('./import-polish-typescript-loader.cjs');
function isolated(relative, dependencies) {
  const filename = path.join(root, relative);
  const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', output)((id) => {
    if (id === 'server-only') return {};
    if (Object.hasOwn(dependencies, id)) return dependencies[id];
    if (id.startsWith('@/')) return {};
    return webRequire(id);
  }, module, module.exports);
  return module.exports;
}
async function main() {
  const { readCampaignFolder } = require(path.join(root, 'apps/web/src/lib/import/campaign-folder.ts'));
  const { stripPrivateSections } = require(path.join(root, 'apps/web/src/lib/import/private-content.ts'));
  const { buildMemberArchiveDocuments } = require(path.join(root, 'apps/web/src/lib/import/public-archive.ts'));
  const folder = readCampaignFolder(path.join(root, 'NarutoLarp'));
  const before = Object.fromEntries(Object.entries(folder.sourceDocuments).filter(([p, c]) =>
    !/^(?:canon-exceptions|gm)\.md$/i.test(p.replaceAll('\\', '/').split('/').at(-1)) && !/\bGM\.md\b/i.test(c)
  ).map(([p,c]) => [p, stripPrivateSections(c).markdown]));
  const after = buildMemberArchiveDocuments(folder.sourceDocuments);
  console.log(`ARCHIVE before ${Object.keys(before).length}, after ${Object.keys(after).length}`);
  for (const p of Object.keys(before).filter(p => !Object.hasOwn(after, p))) {
    console.log(`DROPPED ${p}`);
    for (const [i, line] of folder.sourceDocuments[p].split(/\r?\n/).entries()) {
      if (/canon-exceptions\.md|gm\.md/i.test(line)) console.log(`  ${i+1}: ${line}`);
    }
  }
  console.log(`RETAINED ${Object.keys(after).join(', ')}`);
  const harmless = { 'public.md': 'For file naming only, do not call a public file canon-exceptions.md.', 'slug.md': 'See public-canon-exceptions.md for public help.' };
  assert.deepEqual(buildMemberArchiveDocuments(harmless), {});
  console.log('OBSERVED F4 breadth: harmless filename prose and a different public-canon-exceptions.md filename are both omitted.');

  const visibility = require(path.join(root, 'apps/web/src/lib/engine/rule-visibility.ts'));
  const ownership = { storyOwner: 'source-owner', universeOwner: 'source-owner', version: 1, privateReads: 0, transferBetweenReads: false };
  const service = { from(table) { const q = { select: () => q, eq: () => q, maybeSingle: async () => {
    if (table === 'stories') {
      const data = { owner_id: ownership.storyOwner, universe_id: 'u', universe_version: ownership.version };
      if (ownership.transferBetweenReads) ownership.storyOwner = 'attacker';
      return { data, error: null };
    }
    if (table === 'universes') return { data: { owner_id: ownership.universeOwner }, error: null };
    ownership.privateReads++;
    return { data: { validation_rules: [], canon_documents: { source: 'SECRET' } }, error: null };
  } }; return q; } };
  const loader = isolated('apps/web/src/lib/engine/private-universe.ts', {
    '@/lib/supabase/server': { createServiceRoleClient: () => service }, './rule-visibility': visibility,
  });
  const read = () => loader.loadPrivateUniverseForEngine('u', 1, { storyId: 's' });
  assert.ok(await read());
  ownership.storyOwner = 'attacker'; ownership.privateReads = 0;
  assert.equal(await read(), null); assert.equal(ownership.privateReads, 0);
  ownership.universeOwner = 'attacker'; assert.ok(await read());
  ownership.version = 2; assert.equal(await read(), null);
  ownership.version = 1; ownership.storyOwner = 'source-owner'; ownership.universeOwner = 'source-owner';
  assert.ok(await read());
  console.log('PASS F1 fixed-state checks: transfer away denied, later equality restored inheritance, mismatched version denied, transfer back restored inheritance.');
  ownership.transferBetweenReads = true;
  const raced = await read();
  assert.equal(ownership.storyOwner, 'attacker');
  assert.ok(raced);
  console.log('REPRO F1 race: transfer after stories SELECT but before private SELECT leaves the service loader using the previous owner and loading private content.');

  const rules = require(path.join(root, 'apps/web/src/lib/engine/rules/standard-pack.ts')).STANDARD_RULE_PACK;
  const calls = [];
  const validator = isolated('apps/web/src/lib/engine/validator.ts', {
    '@/lib/engine/rule-engine': { applicableRules: research => [...rules, ...research], evaluateRules: ({rules, violations}) => violations.flatMap(v => {
      const r = rules.find(r => r.id === v.rule_id); return r ? [{ruleId:r.id,severity:r.severity,description:v.description}] : [];
    }) },
    '@/lib/ai/validator-call': { runValidatorCall: async args => { calls.push(args); return calls.length === 2 ? [{rule_id:'standard.canon_contradiction', violated:true, description:'PRIVATE_SECOND_BATCH_DETAIL'}] : []; } },
    '@/lib/ai/usage': {createUsageRecorder:()=>({})}, '@/lib/ai/spend':{createBudgetGuard:()=>({})},
  });
  const result = await validator.runValidation({storyId:'s',chapterDraft:'Draft',canonText:'PUBLIC',privateCanonText:'PRIVATE',attemptCount:1,progressionModel:'none',researchRules:[],entities:[],canonExceptions:[],modelConfig:null,userId:null});
  assert.equal(calls.length,2); assert.equal(calls[0].canonText,'PUBLIC'); assert.match(calls[1].canonText,/PRIVATE/);
  assert.equal(result.flags[0].visibility,'gm');
  assert.doesNotMatch(JSON.stringify(visibility.splitPrivateFlags(result.flags).memberFlags), /PRIVATE_SECOND_BATCH_DETAIL/);
  console.log('PASS F3: private-canon-only row adds a second canon check; second-batch standard-rule detail is redacted by actual splitter.');

  const { extractEntityBlocks } = require(path.join(root,'apps/web/src/lib/import/entity-block-parser.ts'));
  const parsed = extractEntityBlocks('- **The Three Wardens** - A named guild led by Ada, Bea, and Cyra.','entities/factions.md');
  assert.equal(parsed.entities[0].name,'The Three Wardens');
  console.log('PASS F5: original false-positive guild retained.');
}
main().catch(e => { console.error(e); process.exitCode=1; });
