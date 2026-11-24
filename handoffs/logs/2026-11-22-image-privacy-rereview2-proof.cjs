// Reuse only the earlier probe's fake-service/module-loader setup, not its tests.
const fs = require('node:fs');
const previous = fs.readFileSync(require('node:path').join(__dirname, '2026-11-22-image-privacy-rereview1-extra.cjs'), 'utf8');
const setup = previous.slice(0, previous.indexOf('const { z }'));
module._compile(setup + String.raw`
const oldFrom = client.from;
client.from = function (table) {
  if (table !== 'chapters') return oldFrom.call(client, table);
  const builder = { select() { return builder; }, eq() { return builder; }, single: async () => ({
    error: null, data: { prose: '**GM note:** GM_SECRET\n\nA public scene.', entity_ids: [], story_id: 's', image_prompts: ['LEGACY_SECRET'] },
  }) }; return builder;
};
const textInputs = [];
global.fetch = async (_url, init) => {
  const body = JSON.parse(init.body);
  textInputs.push(body.messages[1].content);
  assert(!body.messages[1].content.includes('GM_SECRET'));
  assert(!body.messages[1].content.includes('LEGACY_SECRET'));
  return new Response(JSON.stringify({ choices: [{ message: { content: '{"prompts":["A public scene."]}' } }], usage: { cost: 0.01 } }));
};
async function main() {
  const context = require(path.join(root, 'src/lib/engine/image-context.ts'));
  const api = require(path.join(root, 'src/lib/engine/image-prompts.ts'));
  const chapters = require(path.join(root, 'src/lib/engine/chapter-illustration.ts'));
  assert(!('projectGeneratedImagePrompts' in context));
  assert(!('projectGeneratedImagePrompts' in api));
  console.log(JSON.stringify({ contextExports: Object.keys(context).sort(), promptExports: Object.keys(api).sort() }));
  const legacy = ['LEGACY_SECRET'];
  const beforeInserts = inserts.length;
  assert.equal(api.consumeProjectedPromptProvenance('c', 's', legacy), false);
  await assert.rejects(chapters.queueChapterIllustration('c', 's', legacy), /provenance/);
  assert.equal(inserts.length, beforeInserts);
  const fresh = await Reflect.apply(api.generatePrompts, undefined, ['c', 's', legacy]);
  assert.deepEqual(fresh, ['A public scene.']); assert(Object.isFrozen(fresh)); assert.equal(textInputs.length, 1);
  await assert.rejects(chapters.queueChapterIllustration('c2', 's', fresh), /provenance/);
  await assert.rejects(chapters.queueChapterIllustration('c', 's2', fresh), /provenance/);
  await assert.rejects(chapters.queueChapterIllustration('c', 's', [...fresh]), /provenance/);
  const concurrent = await Promise.allSettled([chapters.queueChapterIllustration('c', 's', fresh), chapters.queueChapterIllustration('c', 's', fresh)]);
  assert.deepEqual(concurrent.map(r => r.status).sort(), ['fulfilled', 'rejected']);
  assert.equal(inserts.length, 1); assert.deepEqual(rendered, ['A public scene.']);
  await assert.rejects(chapters.queueChapterIllustration('c', 's', fresh), /consumed/);
  assert.equal(inserts.length, 1); assert.equal(rendered.length, 1);
  const direct = await chapters.generateChapterImage('image-0', 'LEGACY_SECRET');
  assert.equal(direct.status, 'failed'); assert.match(direct.error, /provenance/); assert.equal(rendered.length, 1);
  console.log(JSON.stringify({ passed: 'old mint absent; legacy, extra generator argument, copied array, wrong chapter/story, replay and extra direct-render argument cannot bypass; one concurrent winner', freshTextCalls: textInputs.length, newRows: inserts.length, renders: rendered }));
  const second = await api.generatePrompts('c', 's');
  await chapters.queueChapterIllustration('c', 's', second);
  assert.equal(rendered.length, 2);
  console.log(JSON.stringify({ normalSeparateFreshGeneration: 'renders once', textCalls: textInputs.length, imageCalls: rendered.length }));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
`, __filename);
