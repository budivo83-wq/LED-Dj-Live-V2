import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../public/runtime/artnet_performance_transport_v1.js', import.meta.url), 'utf8');
const html = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
assert.match(html, /<script\s+src="runtime\/artnet_performance_transport_v1\.js(?:\?[^\"]*)?"\s*><\/script>/,
  'Performance must load the transport, not merely keep an unused implementation');
assert.doesNotMatch(html, /<script\s+src="runtime\/artnet_master_framebus_mirror_22ej\.js/,
  'Do not load a second competing Art-Net mirror');
const sent = [];
const requests = [];
class FakeWebSocket {
  static OPEN = 1;
  constructor() { this.readyState = 0; queueMicrotask(() => { this.readyState = 1; this.onopen?.(); }); }
  send(bytes) { sent.push(new Uint8Array(bytes)); }
  close() { this.readyState = 3; this.onclose?.(); }
}
const context = {
  window: {}, location: { protocol: 'http:', host: '127.0.0.1:3000', search: '' },
  localStorage: { getItem: () => '1' }, URLSearchParams, WebSocket: FakeWebSocket,
  setTimeout, clearTimeout, queueMicrotask, Uint8Array, DataView, ArrayBuffer, console,
  fetch: async (url, options) => { requests.push({ url, options }); return { ok: true, status: 204 }; }
};
context.window = context;
vm.runInNewContext(source, context, { filename: 'artnet_performance_transport_v1.js' });
assert.equal(context.__ledFrameBusDirectConsumers.length, 1);
context.__ledFrameBusDirectConsumers[0].handler({ frameId: 7, width: 1, height: 1, frame: new Uint8Array([1, 2, 3]) });
await new Promise((resolve) => setTimeout(resolve, 5));
assert.equal(sent.length + requests.length, 1);
if (sent.length) {
  assert.deepEqual(Array.from(sent[0].slice(0, 4)), [0x41, 0x50, 0x46, 0x31]);
  assert.equal(new DataView(sent[0].buffer).getUint32(4, true), 7);
  assert.deepEqual(Array.from(sent[0].slice(24)), [1, 2, 3]);
} else {
  assert.match(requests[0].url, /frame-bin/);
  assert.deepEqual(Array.from(new Uint8Array(requests[0].options.body)), [1, 2, 3]);
}

const originalGlobals = {
  localStorageDescriptor: Object.getOwnPropertyDescriptor(globalThis, 'localStorage'),
  fetch: globalThis.fetch,
  directConsumers: globalThis.__ledFrameBusDirectConsumers,
  directPreference: globalThis.__ledFrameBusPreferDirectPublish,
  artnetTransport: globalThis.__ledArtNetPerformanceTransportV1,
  legacyMirror: globalThis.__budilightArtNetMasterMirror22EJ,
  mirrorRuntime: globalThis.__budilightArtnetMirrorRuntime22GV
};
const authorityRequests = [];
try {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: { getItem: (key) => key === 'budilightArtNetMasterMirrorFps22EJ' ? '60' : '1' }
  });
  globalThis.fetch = async (...args) => {
    authorityRequests.push(args);
    return { ok: true, status: 204 };
  };
  globalThis.__ledFrameBusDirectConsumers = [{ name: 'artnet-performance-transport-v1', handler() {} }];
  globalThis.__ledFrameBusPreferDirectPublish = true;
  globalThis.__ledArtNetPerformanceTransportV1 = { enabled: true };
  globalThis.__budilightArtNetMasterMirror22EJ = null;
  globalThis.__budilightArtnetMirrorRuntime22GV = {
    inFlight: false, lastFrameId: 0, lastSentAt: 0, sent: 0, skipped: 0, errors: 0, lastError: ''
  };
  const { createFrameAuthority, FRAME_PRODUCERS } = await import('../public/runtime/frame_authority.js');
  let authorityFrameId = 0;
  const authority = createFrameAuthority({
    frameBus: {
      publishFrame: (packet) => ({ ...packet, frameId: ++authorityFrameId, timestamp: 1 })
    }
  });
  const publishPreviewFrame = () => authority.publishFrame({
    frame: new Uint8Array([10, 20, 30, 40, 50, 60]),
    width: 2, height: 1, source: FRAME_PRODUCERS.PREVIEW_RENDER
  });

  publishPreviewFrame();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(authorityRequests.length, 0, 'direct WebSocket transport must prevent a duplicate HTTP mirror');

  globalThis.__ledArtNetPerformanceTransportV1.enabled = false;
  await new Promise((resolve) => setTimeout(resolve, 20));
  publishPreviewFrame();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(authorityRequests.length, 1, 'HTTP mirror remains available when the direct transport is disabled');
} finally {
  if (originalGlobals.localStorageDescriptor) {
    Object.defineProperty(globalThis, 'localStorage', originalGlobals.localStorageDescriptor);
  } else {
    delete globalThis.localStorage;
  }
  globalThis.fetch = originalGlobals.fetch;
  globalThis.__ledFrameBusDirectConsumers = originalGlobals.directConsumers;
  globalThis.__ledFrameBusPreferDirectPublish = originalGlobals.directPreference;
  globalThis.__ledArtNetPerformanceTransportV1 = originalGlobals.artnetTransport;
  globalThis.__budilightArtNetMasterMirror22EJ = originalGlobals.legacyMirror;
  globalThis.__budilightArtnetMirrorRuntime22GV = originalGlobals.mirrorRuntime;
}

console.log('Art-Net Performance transport v1 passed.');
