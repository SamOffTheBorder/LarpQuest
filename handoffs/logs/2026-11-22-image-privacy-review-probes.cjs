// Read-only probes: actual modules, synthetic responses, no network/database.
const path = require('node:path');
const Module = require('node:module');
require('./import-polish-typescript-loader.cjs');
const root = path.resolve(__dirname, '../../apps/web');
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, ...rest) {
  if (request.startsWith('@/')) request = path.join(root, 'src', request.slice(2));
  return originalResolve.call(this, request, parent, ...rest);
};
const originalLoad = Module._load;
Module._load = function (request, parent, ...rest) {
  if (request === 'server-only') return {};
  if (request === '@/lib/env') return { serverEnv: () => ({ AI_REQUEST_TIMEOUT_MS: 1000 }) };
  return originalLoad.call(this, request, parent, ...rest);
};
const { z } = require(path.join(root, 'node_modules/zod'));
const { callStructured } = require(path.join(root, 'src/lib/ai/gateway.ts'));
const { generateImage } = require(path.join(root, 'src/lib/ai/media-gateway.ts'));
const { projectImageRenderPrompt, projectImageContext } = require(path.join(root, 'src/lib/engine/image-context.ts'));
async function main() {
  for (const [name, prompt] of [
    ['recognized note', '**GM note:** SYNTHETIC_SECRET\n\nScene.'],
    ['unrecognized format', 'GM note: SYNTHETIC_SECRET\n\nScene.'],
    ['split paragraph continuation', '**GM note:** setup\n\nSYNTHETIC_SECRET\n\nScene.'],
    ['legacy paraphrased secret', 'The masked visitor is secretly SYNTHETIC_SECRET.'],
  ]) console.log(JSON.stringify({ projection: name, output: projectImageRenderPrompt(prompt) }));
  console.log(JSON.stringify({ metadataNotRead: projectImageContext({ storyId: 's', chapterProse: 'Scene.', chapterTitle: 'SYNTHETIC_SECRET', chapterSummary: 'SYNTHETIC_SECRET', touchedEntityIds: [], entities: [] }) }));
  for (const kind of ['http-billed', 'invalid-json', 'transport', 'schema-retry']) {
    let calls = 0, budgets = 0;
    const entries = [];
    const fetchImpl = async () => {
      calls++;
      if (kind === 'transport') throw new Error('synthetic transport failure');
      if (kind === 'invalid-json') return new Response('not json');
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"prompts":[]}' } }], usage: { prompt_tokens: 9, completion_tokens: 2, cost: 0.04 } }), { status: kind === 'http-billed' ? 400 : 200 });
    };
    let failure;
    try {
      await callStructured({ apiKey: 'synthetic', fetchImpl, timeoutMs: 1000, budget: { assertWithinBudget: async () => { budgets++; } }, usage: { record: async e => { entries.push(e); } } }, { role: 'summarizer', modelConfig: { summarizer: 'custom/text' }, systemPrompt: 'synthetic', userPrompt: 'Scene.', storyId: 's', schema: z.object({ prompts: z.array(z.string()).min(1) }) });
    } catch (error) { failure = error.name; }
    console.log(JSON.stringify({ text: kind, calls, budgets, entries, failure }));
  }
  for (const kind of ['invalid-json', 'transport']) {
    const entries = []; let calls = 0;
    try {
      await generateImage({ openRouterApiKey: 'synthetic', videoProviderApiKey: '', fetchImpl: async () => { calls++; if (kind === 'transport') throw new Error('synthetic'); return new Response('not json'); }, budget: { assertWithinBudget: async () => {} }, usage: { record: async e => { entries.push(e); } } }, { modelConfig: { illustrator: 'custom/image' }, prompt: 'Scene.', storyId: 's' });
    } catch (error) { console.log(JSON.stringify({ image: kind, calls, entries, failure: error.name })); }
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
