import assert from 'node:assert/strict';
import { buildArtnetDryRunFrame } from '../src/output/artnet_live_tx_22do.js';

const rgb = Uint8Array.from({ length: 30 }, (_, i) => i);
function build(pixelCount, fastPath, artSync) {
  const routes = [6454, 6455, 6454].map((port, universe) => ({
    port, universe, outputIp: '127.0.0.1', pixelCount, stripIndex: 0
  }));
  return buildArtnetDryRunFrame({ rgb, stripCount: 1, pixelsPerStrip: 10,
    artnetPatch: { routes }, fastPath, artSync });
}

for (const artSync of [true, false]) {
  let previousBytes = 0;
  for (const length of [2, 6]) {
    const fast = build(length, true, artSync);
    const regular = build(length, false, artSync);
    assert.deepEqual(fast.summary, regular.summary);
    assert.equal(fast.summary.artDmxPackets, 3);
    assert.equal(fast.summary.lastUniverse, 2);
    assert.deepEqual(fast.packets.slice(3).map(p => p.targetPort), artSync ? [6454, 6455] : []);
    assert.deepEqual(fast.packets.map(p => [...p.packet]), regular.packets.map(p => [...p.packet]));
    const bytes = fast.packets.reduce((sum, p) => sum + p.packet.byteLength, 0);
    assert.ok(bytes > previousBytes);
    previousBytes = bytes;
  }
}
console.log('ARTNET_PACKET_PREP: PASS');
