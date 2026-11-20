import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { buildArtnetDryRunFrame } from '../src/output/artnet_live_tx_22do.js';

const rgb = Uint8Array.from({ length: 8 * 300 * 3 }, (_, i) => i % 256);
const routes = Array.from({ length: 16 }, (_, universe) => ({
  stripIndex: Math.floor(universe / 2), universe, pixelCount: universe % 2 ? 130 : 170,
  physicalPixelCount: 300, sourcePixelOffset: universe % 2 ? 170 : 0,
  outputIp: '127.0.0.1'
}));
const options = { rgb, artnetPatch: { routes }, fastPath: true, includeMap: false };
const samples = [];
for (let i = 0; i < 12000; i++) {
  options.sequence = i % 255 + 1;
  const start = performance.now();
  const frame = buildArtnetDryRunFrame(options);
  const elapsed = performance.now() - start;
  if (i === 0) assert.equal(frame.packets.length, 17);
  if (i >= 2000) samples.push(elapsed);
}
samples.sort((a, b) => a - b);
for (const p of [50, 95, 99]) {
  console.log(`p${p}: ${(samples[Math.ceil(samples.length * p / 100) - 1] * 1000).toFixed(2)} us/frame`);
}
