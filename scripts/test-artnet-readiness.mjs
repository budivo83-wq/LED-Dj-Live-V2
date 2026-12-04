import assert from 'node:assert/strict';
import { registerArtNetSyncLiveRoutes22DQ } from '../src/server/artnet_sync_live_routes_22dq.js';
import { artnetMasterFrameStore22EJ as store } from '../src/output/artnet_master_frame_store_22ej.js';
const routes = new Map();
registerArtNetSyncLiveRoutes22DQ({ get(route, handler) { routes.set(route, handler); }, post() {} }, {
  liveSender22DQ: { status: () => ({ options: { visualPattern: 'master-framebus' }, network: {} }) }
});
store.publish({ frame: Uint8Array.of(1, 2, 3), stripCount: 1, pixelsPerStrip: 1, source: 'performance-master' });
for (const suffix of ['readiness', 'guided-run', 'preflight', 'field-decision', 'truth-smoke']) {
  let code = 200, result;
  routes.get('/api/artnet/sync-live/' + suffix)({}, { status(value) { code = value; return this; }, json(value) { result = value; } });
  assert.equal(code, 200, `${suffix}: ${result?.error}`);
  if (suffix === 'readiness') assert.equal(result.master?.fresh, true);
  if (suffix === 'truth-smoke') assert.equal(result.checks.find(c => c.id === 'master-fresh').ok, true);
}
console.log('ARTNET_READINESS: PASS');
