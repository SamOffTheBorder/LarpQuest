export default {
 resolve: { alias: { '@': new URL('../../apps/web/src', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), 'server-only': new URL('../../apps/web/src/test/server-only-stub.ts', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1') } },
 test: { environment: 'node', include: ['../../handoffs/logs/gatekeeper-group8a-review-race.test.ts'] }
};
