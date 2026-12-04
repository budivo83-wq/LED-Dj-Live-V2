import assert from 'node:assert/strict';

let now = 100;
const timers = [];
const sent = [];
let socket;
globalThis.self = { location: { origin: 'http://localhost' } };
globalThis.postMessage = () => {};
Object.defineProperty(globalThis, 'performance', { value: { now: () => now }, configurable: true });
globalThis.setTimeout = (callback, delay = 0) => {
  timers.push({ callback, at: now + delay });
  return timers.length;
};
globalThis.WebSocket = class {
  static OPEN = 1;
  constructor() { socket = this; this.readyState = 0; }
  send(bytes) { sent.push({ at: now, bytes: [...bytes] }); }
};
await import('../public/serial_output_worker.js');
function publish(value) {
  self.onmessage({ data: {
    type: 'frame', frame: new Uint8Array([value, 0, 0]).buffer,
    payload: { width: 1, height: 1, outputMode: 'preview', rows: {},
      serialSettings: { fps: 10, simpleAaPixels: 1 } }
  } });
}
async function settle() { for (let i = 0; i < 20; i++) await Promise.resolve(); }
async function advance(time) {
  for (let count = 0; ; count++) {
    assert.ok(count < 100, 'timer must not spin');
    timers.sort((a, b) => a.at - b.at);
    if (!timers.length || timers[0].at > time) break;
    const timer = timers.shift();
    now = Math.max(now, timer.at);
    timer.callback();
    await settle();
  }
  now = time;
  await settle();
}

publish(1);
publish(2);
socket.readyState = WebSocket.OPEN;
socket.onopen();
await settle();
assert.deepEqual(sent.map(x => x.bytes), [[0xAA, 1, 0, 2, 0, 0]],
  'connection opening must send the latest frame, with unchanged AA wire format');
now = 110;
publish(3);
await settle();
now = 150;
publish(4);
await settle();
await advance(199);
assert.equal(sent.length, 1, 'configured serial pacing must remain intact');
await advance(200);
assert.deepEqual(sent.map(x => x.bytes[3]), [2, 4], 'send slot must use latest frame instead of the frame prepared at 110ms');
await advance(500);
assert.equal(sent.length, 2, 'idle worker must not replay old frames');
socket.readyState = 3;
socket.onclose();
publish(5);
socket.onerror();
await settle();
assert.equal(timers.length, 0, 'failed connection must not repeatedly retry a stale snapshot');
publish(6);
socket.readyState = WebSocket.OPEN;
socket.onopen();
await settle();
assert.deepEqual(sent.map(x => x.bytes[3]), [2, 4, 6], 'fresh producer frame must recover after connection failure');
console.log('SERIAL_WORKER_LATEST_FRAME: PASS (frame age 50ms instead of 90ms in pacing scenario)');
