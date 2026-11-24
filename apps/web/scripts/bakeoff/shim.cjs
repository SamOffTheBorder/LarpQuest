// Standalone evaluation: stub the marker only; never load .env files.
const marker = require.resolve('server-only');
require.cache[marker] = { id: marker, filename: marker, loaded: true, exports: {} };

// Match the web tsconfig alias for the fallback in-process TypeScript loader.
const Module = require('node:module');
const path = require('node:path');
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  return originalResolve.call(this, request.startsWith('@/') ? path.resolve(__dirname, '../../src', request.slice(2)) : request, ...rest);
};

// Production modules import these boundaries; evaluation may never invoke them.
const deny = () => { throw new Error('Database/environment boundary unavailable in model bake-off'); };
for (const [name, exports] of Object.entries({
  'env': { serverEnv: deny, clientEnv: {} },
  'supabase/server': { createServiceRoleClient: deny, createClient: deny },
  'ai/api-key': { resolveStoryApiKey: deny, resolvePlatformApiKey: deny },
  'ai/spend': { createBudgetGuard: deny },
  'ai/usage': { createUsageRecorder: deny, nullUsageRecorder: { record: deny } },
})) {
  const filename = require.resolve(path.resolve(__dirname, '../../src/lib', name));
  require.cache[filename] = { id: filename, filename, loaded: true, exports };
}
