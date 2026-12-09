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
const receiver = dgram.createSocket('udp4');
const packets = [];
const sender = createStep22DqLiveSender();

receiver.on('message', (message) => {
  packets.push({ at: performance.now(), bytes: Buffer.from(message) });
});

await new Promise((resolve) => receiver.bind(0, '127.0.0.1', resolve));
const port = receiver.address().port;
const patch = { routes: [{ outputIp: '127.0.0.1', port, universe: 1, stripIndex: 0, pixelCount: 2 }] };

function percentile(values, ratio) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * ratio) - 1)];
}

try {
  store.publishPatch({ ...patch, width: 2, height: 1 });
  sender.start({
    mode: 'udp-armed',
    armed: true,
    bindIp: '127.0.0.1',
    outputIp: '127.0.0.1',
    port,
    stripCount: 1,
    pixelsPerStrip: 2,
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
    const frame = Uint8Array.of(frameId, 20, 30, 40, 50, 60);
    if (pathMode === 'direct') {
      sender.sendOneFrame({
        mode: 'udp-armed',
        armed: true,
        rgb: frame,
        frameId,
        width: 2,
        height: 1,
        stripCount: 1,
        pixelsPerStrip: 2,
        artnetPatch: patch,
        sourceMode: 'performance-master-only',
        visualPattern: 'master-framebus',
        requireExplicitPatch: true
      });
    } else {
      store.publish({ frame, frameId, source: 'performance-master', stripCount: 1, pixelsPerStrip: 2, artnetPatch: patch });
      sender.sendLatestMasterEvent({ frameId, latest: store.getLatest() });
    }
    if (clockMode === 'interval' && frameId < frameCount) await sleep(frameIntervalMs);
  }
  await sleep(120);

  const intervals = packets.slice(1).map((packet, index) => packet.at - packets[index].at).filter((value) => value > 0);
  const nonZeroPackets = packets.filter(({ bytes }) => bytes.subarray(18).some((value) => value !== 0)).length;
  const elapsedMs = packets.length > 1 ? packets.at(-1).at - packets[0].at : 0;
  const report = {
    targetFps,
    clockMode,
    pathMode,
    frameCount,
    packetCount: packets.length,
    nonZeroPackets,
    measuredFps: elapsedMs > 0 ? Number(((packets.length - 1) * 1000 / elapsedMs).toFixed(2)) : 0,
    intervalMs: {
      median: Number(percentile(intervals, 0.5).toFixed(2)),
      p95: Number(percentile(intervals, 0.95).toFixed(2)),
      max: Number((Math.max(...intervals, 0)).toFixed(2))
    },
    sender: sender.status().longRun
  };
  assert.ok(report.packetCount >= frameCount * 0.8, `too few loopback packets: ${report.packetCount}/${frameCount}`);
  assert.equal(report.nonZeroPackets, report.packetCount, 'loopback packets must contain non-zero DMX data');
  console.log(`ARTNET_LOOPBACK_BENCHMARK: PASS ${JSON.stringify(report)}`);
} finally {
  sender.stop();
  receiver.close();
}
