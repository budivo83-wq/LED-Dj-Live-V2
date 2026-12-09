import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import { setTimeout as sleep } from 'node:timers/promises';
import { createStep22DqLiveSender } from '../src/output/artnet_sync_live_sender_22dq.js';
import { artnetMasterFrameStore22EJ as store } from '../src/output/artnet_master_frame_store_22ej.js';

function cliNumber(name, fallback) {
  const value = Number(process.argv.find((argument) => argument.startsWith(`--${name}=`))?.split('=')[1]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

const targetFps = Math.min(60, cliNumber('fps', 30));
const frameCount = Math.max(12, Math.round(cliNumber('frames', targetFps === 60 ? 60 : 24)));
const frameIntervalMs = Math.round(1000 / targetFps);
const clockMode = process.argv.find((argument) => argument.startsWith('--clock='))?.split('=')[1] === 'deadline'
  ? 'deadline'
  : 'interval';
const pathMode = process.argv.find((argument) => argument.startsWith('--path='))?.split('=')[1] === 'direct'
  ? 'direct'
  : 'master';
const stripCount = Math.max(1, Math.min(64, Math.round(cliNumber('strips', 1))));
const pixelsPerStrip = Math.max(1, Math.min(1000, Math.round(cliNumber('pixels', 2))));
const totalPixels = stripCount * pixelsPerStrip;
const receiver = dgram.createSocket('udp4');
const packets = [];
const sender = createStep22DqLiveSender();

receiver.on('message', (message) => {
  packets.push({ at: performance.now(), bytes: Buffer.from(message) });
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

function percentile(values, ratio) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * ratio) - 1)];
}

try {
  store.publishPatch({ ...patch, width: pixelsPerStrip, height: stripCount });
  sender.start({
    mode: 'udp-armed',
    armed: true,
    bindIp: '127.0.0.1',
    outputIp: '127.0.0.1',
    port,
    stripCount,
    pixelsPerStrip,
    artnetPatch: patch,
    visualPattern: 'master-framebus',
    masterDriven: 'on',
    sourceMode: 'performance-master-only',
    masterMaxAgeMs: 250,
    blackoutAfterHold: false,
    artSyncMode: 'off',
    callbackMode: 'normal'
  });

  const startedAt = performance.now();
  for (let frameId = 1; frameId <= frameCount; frameId += 1) {
    if (clockMode === 'deadline') {
      const dueAt = startedAt + ((frameId - 1) * 1000 / targetFps);
      const waitMs = dueAt - performance.now();
      if (waitMs > 0) await sleep(waitMs);
    }
    const frame = new Uint8Array(totalPixels * 3);
    for (let index = 0; index < frame.length; index += 3) {
      frame[index] = frameId;
      frame[index + 1] = (index / 3) % 256;
      frame[index + 2] = 60;
    }
    if (pathMode === 'direct') {
      sender.sendOneFrame({
        mode: 'udp-armed',
        armed: true,
        rgb: frame,
        frameId,
        width: pixelsPerStrip,
        height: stripCount,
        stripCount,
        pixelsPerStrip,
        artnetPatch: patch,
        sourceMode: 'performance-master-only',
        visualPattern: 'master-framebus',
        requireExplicitPatch: true
      });
    } else {
      store.publish({ frame, frameId, source: 'performance-master', stripCount, pixelsPerStrip, artnetPatch: patch });
      sender.sendLatestMasterEvent({ frameId, latest: store.getLatest() });
    }
    if (clockMode === 'interval' && frameId < frameCount) await sleep(frameIntervalMs);
  }
  await sleep(120);

  const packetsPerFrame = Math.max(1, Math.round(packets.length / Math.max(1, frameCount - 1)));
  const framePackets = packets.filter((_, index) => index % packetsPerFrame === 0).slice(0, Math.max(0, frameCount - 1));
  const packetIntervals = packets.slice(1).map((packet, index) => packet.at - packets[index].at).filter((value) => value > 0);
  const frameIntervals = framePackets.slice(1).map((packet, index) => packet.at - framePackets[index].at).filter((value) => value > 0);
  const nonZeroPackets = packets.filter(({ bytes }) => bytes.subarray(18).some((value) => value !== 0)).length;
  const elapsedMs = framePackets.length > 1 ? framePackets.at(-1).at - framePackets[0].at : 0;
  const senderStatus = sender.status();
  const report = {
    targetFps,
    clockMode,
    pathMode,
    stripCount,
    pixelsPerStrip,
    totalPixels,
    frameCount,
    packetsPerFrame,
    packetCount: packets.length,
    nonZeroPackets,
    measuredFps: elapsedMs > 0 ? Number(((framePackets.length - 1) * 1000 / elapsedMs).toFixed(2)) : 0,
    packetIntervalMs: {
      median: Number(percentile(packetIntervals, 0.5).toFixed(2)),
      p95: Number(percentile(packetIntervals, 0.95).toFixed(2)),
      max: Number((Math.max(...packetIntervals, 0)).toFixed(2))
    },
    frameIntervalMs: {
      median: Number(percentile(frameIntervals, 0.5).toFixed(2)),
      p95: Number(percentile(frameIntervals, 0.95).toFixed(2)),
      max: Number((Math.max(...frameIntervals, 0)).toFixed(2))
    },
    sender: {
      lastFrameBuildMs: senderStatus.lastFrameBuildMs,
      frameClock: senderStatus.frameClock,
      liveProfiler: senderStatus.liveProfiler,
      backpressure: senderStatus.backpressure
    }
  };
  assert.ok(report.packetCount >= frameCount * 0.8, `too few loopback packets: ${report.packetCount}/${frameCount}`);
  assert.equal(report.nonZeroPackets, report.packetCount, 'loopback packets must contain non-zero DMX data');
  console.log(`ARTNET_LOOPBACK_BENCHMARK: PASS ${JSON.stringify(report)}`);
} finally {
  sender.stop();
  receiver.close();
}
