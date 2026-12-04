import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync(new URL('../public/settings.js', import.meta.url), 'utf8');
function functionSource(name) {
  const start = source.indexOf(`async function ${name}(`);
  assert.ok(start >= 0);
  const end = source.indexOf('\n}\n', start) + 2;
  return source.slice(start, end);
}
function context(fetchJson) {
  const status = [];
  const sandbox = { state: {}, ui: { artnetStatus: {} }, window: {}, setTimeout, localStorage: { setItem() {} },
    ARTNET_SYNC_LIVE_API: { primeSocket: 'prime', start: 'start', sendOne: 'send' }, jsonHeaders: {},
    requireExplicitBindIp37CM: async () => {}, artnetPayload: extra => ({ ...extra }), saveArtnetConfig: async () => {},
    publishSavedArtnetPatch: async () => ({ targetCount: 1 }), writeStored() {}, applyStateToDom() {},
    refreshHealth: async () => {}, setStatus: (_, value) => status.push(value), buildSolidFrame: rgb => rgb, fetchJson };
  vm.createContext(sandbox);
  vm.runInContext(functionSource('startArtnet') + '\n' + functionSource('waitForArtnetSocketReady') + '\n' + functionSource('sendArtnetSolid'), sandbox);
  return { sandbox, status };
}
const calls = [];
let test = context(async url => { calls.push(url); throw new Error('BIND_FAILED'); });
await test.sandbox.startArtnet();
assert.deepEqual(calls, ['prime'], 'failed prime does not continue to start');
assert.match(test.status.at(-1), /START ERROR.*BIND_FAILED/);
assert.notEqual(test.sandbox.state.artnetEnabled, true);
test = context(async url => url === 'prime' ? { ok: true } : { ok: false, blocked: true, reason: 'NO_PATCH' });
await test.sandbox.startArtnet();
assert.match(test.status.at(-1), /START ERROR.*NO_PATCH/);
test = context(async () => ({ ok: true, running: true, network: { socketReady: false } }));
await test.sandbox.startArtnet();
assert.match(test.status.at(-1), /SOCKET WAIT/);
test = context(async (url, options) => {
  assert.equal(JSON.parse(options.body).operatorIntent, true);
  return { ok: true, sent: false, lastSendResult: { reason: 'socket-not-ready-yet' } };
});
await test.sandbox.sendArtnetSolid([1, 2, 3]);
assert.match(test.status.at(-1), /TEST FRAME ERROR/);
assert.ok(!test.status.some(s => s.includes('FRAME SENT')));
console.log('ARTNET_SETTINGS_ACTIONS: PASS');
