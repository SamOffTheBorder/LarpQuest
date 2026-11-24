import { defineCloudflareConfig } from '@opennextjs/cloudflare';

// No incrementalCache override: this app has no static/ISR pages that need
// revalidation (every data page is dynamic and reads Supabase per request), and
// SSR routes work with no cache config. Add an R2 cache here only if ISR or
// `use cache` is introduced. See docs/architecture/cloudflare-deployment.md.
const config = defineCloudflareConfig();

// Cloudflare builds with webpack. With Turbopack (the Next 16 default) the
// instrumentation chunk that loads Sentry is not copied into the standalone
// output, so every request on the Worker fails with a ChunkLoadError. The
// regular `npm run build` (Vercel, local) is unchanged and still uses Turbopack.
config.buildCommand = 'npx next build --webpack';

export default config;
