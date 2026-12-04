import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../public/runtime/artnet_master_framebus_mirror_22ej.js', import.meta.url), 'utf8');
function harness() {
  let now = 100;
  const uploads = [];
  const timers = [];
  const storage = new Map([['budilightArtNetMasterMirrorWs22NH', '0']]);
  const context = {
    Uint8Array, URLSearchParams, Date, encodeURIComponent,
    performance: { now: () => now },
    location: { search: '', protocol: 'http:', host: 'localhost' },
    localStorage: { getItem: (key) => storage.get(key) ?? null },
    addEventListener() {},
    setInterval() {},
    setTimeout(callback) { timers.push(callback); return timers.length; },
    fetch(url, options) {
      return new Promise((resolve, reject) => uploads.push({
        id: Number(new URL(url, 'http://localhost').searchParams.get('frameId')),
        bytes: [...options.body], resolve, reject
      }));
    }
  };
  context.window = context;
  vm.runInNewContext(source, context);
  while (timers.length) timers.shift()();
  return {
    uploads, storage,
    publish(id) { context.__ledFrameBusDirectConsumers[0].handler({
      frameId: id, frame: new Uint8Array([id, 0, 0]), width: 1, height: 1, source: 'render-pipeline'
    }); },
    async settle() {
      for (let i = 0; i < 10; i++) {
        await Promise.resolve();
        while (timers.length) timers.shift()();
      }
    },
    advance() { now += 1000; }
  };
}

for (const failed of [false, true]) {
  const h = harness();
  h.publish(1);
  h.publish(2);
  h.publish(3);
  assert.deepEqual(h.uploads.map(x => x.id), [1], 'only one HTTP upload may be in flight');
  if (failed) h.uploads[0].reject(new Error('simulated network error'));
  else h.uploads[0].resolve({ ok: true, status: 200 });
  await h.settle();
  assert.deepEqual(h.uploads.map(x => x.id), [1, 3], 'latest pending frame must drain without another producer event');
  assert.deepEqual(h.uploads[1].bytes, [3, 0, 0]);
  h.publish(3);
  h.uploads[1].resolve({ ok: true, status: 200 });
  await h.settle();
  assert.equal(h.uploads.length, 2, 'duplicate publication must not resend a frame');
}

const disabled = harness();
disabled.publish(1);
disabled.publish(2);
disabled.storage.set('budilightArtNetMasterMirror22EJ', '0');
disabled.advance();
disabled.uploads[0].resolve({ ok: true, status: 200 });
await disabled.settle();
assert.equal(disabled.uploads.length, 1, 'disabling output must discard the pending upload');
console.log('ARTNET_MIRROR_QUEUE: PASS');
