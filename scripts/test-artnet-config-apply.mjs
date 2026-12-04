import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerArtNetLiveConfigRoutes22DX } from '../src/server/artnet_live_config_routes_22dx.js';
import { createStep22DqLiveSender } from '../src/output/artnet_sync_live_sender_22dq.js';

const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'artnet-config-test-'));
const handlers = new Map();
const sender = createStep22DqLiveSender();
const app = { get() {}, post(route, parser, handler) { handlers.set(route, handler); } };
registerArtNetLiveConfigRoutes22DX(app, { rootDir, liveSender22DQ: sender });
function post(route, body) {
  let code = 200, result;
  handlers.get('/api/artnet/live-config' + route)({ body }, { status(value) { code = value; return this; }, json(value) { result = value; } });
  return { code, ...result };
}
try {
  post('', { outputIp: '127.0.0.1', bindIp: '127.0.0.1', fps: 25, blackoutAfterHold: 'off', artSyncEveryN: 3, masterDriven: 'off' });
  const applied = post('/apply', {});
  assert.equal(applied.applied, true);
  assert.equal(applied.senderStatus.options.fps, 25);
  assert.equal(applied.config.blackoutAfterHold, false);
  assert.equal(applied.config.artSyncEveryN, 3);
  assert.equal(applied.config.masterDriven, 'off');
  assert.equal(applied.senderStatus.running, false);
  sender.start({ mode: 'dry-run', sendImmediately: false });
  assert.equal(post('/apply', { fps: 10 }).code, 409);
  sender.stop();
  assert.equal(post('/apply', {}).config.fps, 25, 'rejected apply preserves saved configuration');
  console.log('ARTNET_CONFIG_APPLY: PASS');
} finally {
  sender.stop();
  fs.rmSync(rootDir, { recursive: true, force: true });
}
