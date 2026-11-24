import { fileURLToPath } from 'node:url';
export default {
 resolve: { alias: [
  { find: '@/lib/engine/turns', replacement: fileURLToPath(new URL('./gatekeeper-group8a-rereview-failfast.ts', import.meta.url)) },
  { find: '@', replacement: fileURLToPath(new URL('../../apps/web/src', import.meta.url)) },
  { find: 'server-only', replacement: fileURLToPath(new URL('../../apps/web/src/test/server-only-stub.ts', import.meta.url)) }
 ] },
 test: { environment: 'node', include: ['../../handoffs/logs/gatekeeper-group8a-rereview-mutation.test.ts'] }
};
