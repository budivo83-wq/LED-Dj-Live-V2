import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import { setTimeout as sleep } from 'node:timers/promises';
import { createStep22DqLiveSender } from '../src/output/artnet_sync_live_sender_22dq.js';
import { artnetMasterFrameStore22EJ as store } from '../src/output/artnet_master_frame_store_22ej.js';

const receiver = dgram.createSocket('udp4');
const packets = [];
receiver.on('message', bytes => packets.push(Buffer.from(bytes)));
await new Promise(resolve => receiver.bind(0, '127.0.0.1', resolve));
const sender = createStep22DqLiveSender();
const port = receiver.address().port;
const patch = { routes: [{ outputIp: '127.0.0.1', port, universe: 7, stripIndex: 0, pixelCount: 2 }] };
async function until(predicate, label) {
  const end = Date.now() + 2000;
  while (!predicate() && Date.now() < end) await sleep(10);
  assert.ok(predicate(), label);
}
try {
  store.publishPatch({ ...patch, width: 2, height: 1 });
  const status = sender.start({ mode: 'udp-armed', armed: true, bindIp: '127.0.0.1', outputIp: '127.0.0.1', port,
    stripCount: 1, pixelsPerStrip: 2, artnetPatch: patch, visualPattern: 'master-framebus',
    masterDriven: 'on', sourceMode: 'performance-master-only', masterMaxAgeMs: 150,
    blackoutAfterHold: true, artSyncMode: 'off', callbackMode: 'normal' });
  assert.equal(status.running, true);
  assert.equal(sender.configure({ fps: 12 }).ok, false);
  await until(() => sender.status().network.socketReady, 'socket binds');
  store.publish({ frame: Uint8Array.of(10, 20, 30, 40, 50, 60), frameId: 1,
    source: 'performance-master', stripCount: 1, pixelsPerStrip: 2, artnetPatch: patch });
  sender.sendLatestMasterEvent({ frameId: 1, latest: store.getLatest() });
  await until(() => packets.some(p => p[18] === 10), 'actual master UDP packet received');
  assert.ok(sender.status().lastPacketSummary?.dmxNonZeroBytes > 0, 'sender packet summary reports non-zero DMX payload');
  const color = packets.find(p => p[18] === 10);
  assert.equal(color.subarray(0, 8).toString(), 'Art-Net\0');
  assert.equal(color.readUInt16LE(8), 0x5000);
  assert.equal(color.readUInt16BE(10), 14);
  assert.equal(color.readUInt16LE(14), 7);
  assert.equal(color.readUInt16BE(16), 6);
  assert.deepEqual([...color.subarray(18)], [10, 20, 30, 40, 50, 60]);
  await until(() => packets.some(p => p.length === 24 && p.subarray(18).every(v => v === 0)), 'source loss sends blackout');
  const beforeRecovery = packets.length;
  store.publish({ frame: Uint8Array.of(60, 50, 40, 30, 20, 10), frameId: 2,
    source: 'performance-master', stripCount: 1, pixelsPerStrip: 2 });
  sender.sendLatestMasterEvent({ frameId: 2, latest: store.getLatest() });
  await until(() => packets.slice(beforeRecovery).some(p => p[18] === 60), 'master resumes after source loss');
  sender.stop();
  await sleep(30);
  const count = packets.length;
  await sleep(250);
  assert.equal(packets.length, count, 'stop cancels watchdog and transmission');
  assert.equal(sender.configure({ fps: 25 }).options.fps, 25);
  packets.length = 0;
  sender.start({ mode: 'udp-armed', armed: true, artnetPatch: patch, blackoutAfterHold: false });
  await sleep(400);
  assert.equal(packets.length, 0, 'disabled source-loss blackout sends nothing');
  console.log('ARTNET_LIVE_LOOPBACK: PASS (master RGB, header, universe, source-loss blackout, stop, configure)');
} finally {
  sender.stop();
  receiver.close();
}
