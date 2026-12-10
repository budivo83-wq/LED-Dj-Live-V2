import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import { setTimeout as sleep } from 'node:timers/promises';
import { createStep22DqLiveSender } from '../src/output/artnet_sync_live_sender_22dq.js';
import { artnetMasterFrameStore22EJ as store } from '../src/output/artnet_master_frame_store_22ej.js';

function cliNumber(name, fallback) {
  const raw = process.argv.find((argument) => argument.startsWith(`--${name}=`))?.split('=')[1];
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function percentile(values, ratio) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * ratio) - 1))];
}

const targetFps = Math.min(60, cliNumber('fps', 60));
const durationSec = Math.min(900, cliNumber('seconds', 10));
const stripCount = Math.max(1, Math.min(64, Math.round(cliNumber('strips', 8))));
const pixelsPerStrip = Math.max(1, Math.min(1000, Math.round(cliNumber('pixels', 300))));
const frameCount = Math.max(1, Math.round(targetFps * durationSec));
const receiver = dgram.createSocket('udp4');
const sender = createStep22DqLiveSender();
const received = [];

receiver.on('message', (message, rinfo) => {
  if (message.length < 21 || message.subarray(0, 7).toString('ascii') !== 'Art-Net' || message[7] !== 0) return;
  const universe = message.readUInt16LE(14);
  const dataLength = message.readUInt16BE(16);
  const data = message.subarray(18, 18 + dataLength);
  if (data.length < 2) return;
  received.push({
    at: performance.now(),
    universe,
    frameId: data[0] | (data[1] << 8),
    sender: `${rinfo.address}:${rinfo.port}`
  });
});

await new Promise((resolve) => receiver.bind(0, '127.0.0.1', resolve));
const port = receiver.address().port;
const patch = {
  routes: Array.from({ length: stripCount }, (_, stripIndex) => ({
    outputIp: '127.0.0.1',
    port,
    universe: 1 + stripIndex * 2,
    stripIndex,
    pixelCount: pixelsPerStrip
  }))
};

try {
  store.publishPatch({ ...patch, width: pixelsPerStrip, height: stripCount });
  sender.start({
    mode: 'udp-armed', armed: true, bindIp: '127.0.0.1', outputIp: '127.0.0.1', port,
    stripCount, pixelsPerStrip, artnetPatch: patch, visualPattern: 'master-framebus',
    masterDriven: 'on', sourceMode: 'performance-master-only', masterMaxAgeMs: 250,
    blackoutAfterHold: false, artSyncMode: 'off', callbackMode: 'normal'
  });

  await sleep(50);
  const startedAt = performance.now();
  for (let frameId = 1; frameId <= frameCount; frameId += 1) {
    const dueAt = startedAt + ((frameId - 1) * 1000 / targetFps);
    const waitMs = dueAt - performance.now();
    if (waitMs > 0) await sleep(waitMs);
    const frame = new Uint8Array(stripCount * pixelsPerStrip * 3);
    for (let index = 0; index < frame.length; index += 3) {
      frame[index] = frameId & 0xff;
      frame[index + 1] = (frameId >> 8) & 0xff;
      frame[index + 2] = 0x5a;
    }
    sender.sendOneFrame({
      mode: 'udp-armed', armed: true, rgb: frame, frameId, width: pixelsPerStrip,
      height: stripCount, stripCount, pixelsPerStrip, artnetPatch: patch,
      sourceMode: 'performance-master-only', visualPattern: 'master-framebus',
      requireExplicitPatch: true
    });
  }
  await sleep(250);

  const expectedUniverses = patch.routes.map((route) => route.universe);
  const byFrame = new Map();
  for (const packet of received) {
    if (!byFrame.has(packet.frameId)) byFrame.set(packet.frameId, []);
    byFrame.get(packet.frameId).push(packet);
  }
  const frameAges = [];
  let missingFrames = 0;
  let missingUniverses = 0;
  let duplicatePackets = 0;
  for (let frameId = 1; frameId <= frameCount; frameId += 1) {
    const packets = byFrame.get(frameId) || [];
    const uniqueUniverses = new Set(packets.map((packet) => packet.universe));
    missingUniverses += expectedUniverses.filter((universe) => !uniqueUniverses.has(universe)).length;
    duplicatePackets += Math.max(0, packets.length - uniqueUniverses.size);
    if (!packets.length) missingFrames += 1;
    else {
      const dueAt = startedAt + ((frameId - 1) * 1000 / targetFps);
      frameAges.push(Math.max(0, Math.min(...packets.map((packet) => packet.at)) - dueAt));
    }
  }
  const uniqueSenders = new Set(received.map((packet) => packet.sender));
  const ageStats = {
    median: Number(percentile(frameAges, 0.5).toFixed(2)),
    p95: Number(percentile(frameAges, 0.95).toFixed(2)),
    max: Number(Math.max(...frameAges, 0).toFixed(2))
  };
  const report = {
    targetFps, durationSec, frameCount, stripCount, pixelsPerStrip,
    receivedPackets: received.length,
    expectedPackets: frameCount * stripCount,
    receivedFrames: frameCount - missingFrames,
    missingFrames, missingUniverses, duplicatePackets,
    uniqueSenders: [...uniqueSenders],
    frameAgeMs: ageStats,
    sender: {
      actualFps: sender.status().actualFps,
      sentFrameCount: sender.status().sentFrameCount,
      skippedFrameCount: sender.status().skippedFrameCount,
      udpPacketCallbackErrorCount: sender.status().udpPacketCallbackErrorCount,
      lastError: sender.status().lastError
    }
  };
  assert.equal(missingFrames, 0, `missing frames: ${missingFrames}`);
  assert.equal(missingUniverses, 0, `missing universe packets: ${missingUniverses}`);
  assert.equal(duplicatePackets, 0, `duplicate packets: ${duplicatePackets}`);
  assert.equal(uniqueSenders.size, 1, `unexpected UDP writers: ${[...uniqueSenders].join(',')}`);
  console.log(`ARTNET_BURNIN: PASS ${JSON.stringify(report)}`);
} finally {
  sender.stop();
  receiver.close();
}
