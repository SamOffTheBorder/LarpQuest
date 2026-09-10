// Next replaces `server-only` at build time. Standalone maintenance scripts
// run in Node instead, so preload an empty marker module before tsx loads any
// server-side engine code.
const marker = require.resolve('server-only');
require.cache[marker] = {
  id: marker,
  filename: marker,
  loaded: true,
  exports: {},
};

// `next dev` loads these before module evaluation; a direct `tsx` invocation
// does not. Load them in the same preloader so server modules can validate
// their environment before the script body runs.
require('@next/env').loadEnvConfig(process.cwd());
