// Actual-module re-review probes; all provider/database operations are fakes.
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
require('./import-polish-typescript-loader.cjs');
const root = path.resolve(__dirname, '../../apps/web');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, ...rest) {
  return resolve.call(this, request.startsWith('@/') ? path.join(root, 'src', request.slice(2)) : request, parent, ...rest);
};
const load = Module._load;
const entries = [], rendered = [], inserts = [], images = new Map();
const client = { from(table) {
  let id;
  const builder = {
    select() { return builder; }, eq(key, value) { if (key === 'id') id = value; return builder; },
    insert(value) { const next = `image-${inserts.length}`; const row = { id: next, ...value }; inserts.push(row); images.set(next, row); id = next; return builder; },
    update(value) { builder.patch = value; return builder; },
    async single() {
      if (table === 'stories') return { data: { owner_id: 'owner', model_config: {}, turn_config: { media: { illustration: true } } }, error: null };
      const row = images.get(id); if (builder.patch) Object.assign(row, builder.patch);
      return { data: row, error: null };
    },
  }; return builder;
}, storage: { from() { return { upload: async () => ({ error: null }) }; } } };
Module._load = function (request, parent, ...rest) {
  if (request === 'server-only') return {};
  if (request === '@/lib/env') return { serverEnv: () => ({ AI_REQUEST_TIMEOUT_MS: 1000 }) };
  if (request === '@/lib/supabase/server') return { createServiceRoleClient: () => client };
  if (request === '@/lib/ai/api-key') return { resolveUserApiKey: async () => ({ key: 'synthetic' }) };
  if (request === '@/lib/ai/spend') return { createBudgetGuard: () => ({ assertWithinBudget: async () => {} }) };
  if (request === '@/lib/ai/usage') return { createUsageRecorder: () => ({ record: async e => entries.push(e) }) };
  if (request === '@/lib/engine/membership') return { requireRole: async () => {} };
  if (request === '@/lib/ai/media-gateway' && parent.filename.endsWith('chapter-illustration.ts')) return { generateImage: async (_deps, args) => { rendered.push(args.prompt); return { imageBytes: new Uint8Array([1]), contentType: 'image/png' }; } };
  return load.call(this, request, parent, ...rest);
};
const { z } = require(path.join(root, 'node_modules/zod'));
const gateway = require(path.join(root, 'src/lib/ai/gateway.ts'));
const { MODEL_ROLES } = require(path.join(root, 'src/lib/ai/roles.ts'));
const media = require(path.join(root, 'src/lib/ai/media-gateway.ts'));
async function matrix() {
  let scenarios = 0;
  for (const role of MODEL_ROLES) {
    for (const kind of ['success', 'retry-success', 'schema-exhaust', 'transport', 'invalid-json', 'http-billed']) {
      let calls = 0, budgets = 0, hooks = 0; const usage = [], bodies = []; let error;
      const deps = { apiKey: 'synthetic', timeoutMs: 1000, strictRouting: true,
        beforeAttempt: async model => { hooks++; assert.equal(model, 'custom/test'); },
        budget: { assertWithinBudget: async () => { budgets++; } }, usage: { record: async e => usage.push(e) },
        fetchImpl: async (_url, init) => {
          calls++; bodies.push(JSON.parse(init.body));
          if (kind === 'transport') throw new Error('synthetic');
          if (kind === 'invalid-json') return new Response('invalid');
          const content = kind === 'schema-exhaust' || (kind === 'retry-success' && calls === 1) ? '{}' : '{"ok":true}';
          return new Response(JSON.stringify({ choices: [{ message: { content } }], usage: { prompt_tokens: 9, completion_tokens: 2, cost: 0.04 } }), { status: kind === 'http-billed' ? 400 : 200 });
        } };
      try { await gateway.callStructured(deps, { role, modelConfig: { [role]: 'custom/test' }, systemPrompt: 'sys', userPrompt: 'scene', storyId: 's', schema: z.object({ ok: z.literal(true) }) }); } catch (e) { error = e; }
      const count = ['retry-success', 'schema-exhaust'].includes(kind) ? 2 : 1;
      assert.equal(calls, count); assert.equal(usage.length, count); assert.equal(budgets, count); assert.equal(hooks, count);
      assert(usage.every(e => e.role === role));
      assert(bodies.every(b => b.model === 'custom/test' && b.provider.allow_fallbacks === false && b.response_format.type === 'json_schema' && b.max_tokens === 8000 && b.temperature === 0.1));
      if (kind === 'schema-exhaust') assert(error instanceof gateway.StructuredOutputError);
      if (kind === 'http-billed') assert.equal(usage[0].costUsd, 0.04);
      if (kind === 'retry-success') { assert(!error); assert.equal(usage[0].succeeded, false); assert.equal(usage[1].succeeded, true); assert.match(bodies[1].messages[1].content, /failed validation/); }
      scenarios++;
    }
  }
  console.log(JSON.stringify({ structuredRoleMatrix: 'PASS', roles: MODEL_ROLES, scenarios, cases: 'success/retry-success/schema-exhaust/transport/invalid-json/http-billed; exact entry, budget, hook counts; strict routing; schema and request fields' }));
  for (const kind of ['success', 'transport', 'json', 'http', 'download']) {
    let calls = 0; const usage = [];
    try { await media.generateVideo({ openRouterApiKey: 'synthetic', videoProviderApiKey: 'synthetic', budget: { assertWithinBudget: async () => {} }, usage: { record: async e => usage.push(e) }, fetchImpl: async () => {
      calls++;
      if (kind === 'transport' || (kind === 'download' && calls === 2)) throw new Error('synthetic');
      if (kind === 'json') return new Response('invalid');
      if (calls === 2) return new Response('bytes');
      return new Response(JSON.stringify({ status: 'complete', video_url: 'https://synthetic.invalid/asset', usage: { prompt_tokens: 9, completion_tokens: 2, cost: 0.04 } }), { status: kind === 'http' ? 400 : 200 });
    } }, { modelConfig: { videographer: 'custom/video' }, sourceImageBytes: new Uint8Array([1]), sourceImageContentType: 'image/png', prompt: 'scene', storyId: 's' }); } catch {}
    assert.equal(usage.length, 1);
    console.log(JSON.stringify({ video: kind, calls, entries: usage }));
  }
}
async function provenance() {
  const contextPath = path.join(root, 'src/lib/engine/image-context.ts');
  const chapterPath = path.join(root, 'src/lib/engine/chapter-illustration.ts');
  const context = require(contextPath);
  const chapters = require(chapterPath);
  const legacy = 'LEGACY_UNMARKED_SECRET copied from an old stored prompt';
  const proof = context.projectGeneratedImagePrompts('c', 's', [legacy]);
  assert(context.hasProjectedPromptProvenance('c', 's', proof));
  await chapters.queueChapterIllustration('c', 's', proof);
  await chapters.queueChapterIllustration('c', 's', proof);
  assert.deepEqual(rendered, [legacy, legacy]);
  console.log(JSON.stringify({ provenance: 'arbitrary legacy string minted without generation; same proof reused', insertCount: inserts.length, rendered, freshTextCalls: 0 }));
  delete require.cache[require.resolve(contextPath)]; delete require.cache[require.resolve(chapterPath)];
  const restarted = require(chapterPath); let refused = false;
  try { await restarted.queueChapterIllustration('c', 's', proof); } catch { refused = true; }
  assert(refused);
  const result = await restarted.generateChapterImage('image-0');
  assert.equal(result.status, 'failed');
  assert.equal(rendered.length, 2);
  console.log(JSON.stringify({ restart: 'old proof rejected; stored-row direct render fails closed', status: result.status, reason: result.error, additionalRenders: rendered.length - 2 }));
}
matrix().then(provenance).catch(error => { console.error(error); process.exitCode = 1; });
