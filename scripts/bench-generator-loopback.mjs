import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { renderGeneratorFrame, normalizeGeneratorPatch } from '../public/runtime/generator_engine.js';
import { createDefaultGeneratorGraph, graphToRenderPlan } from '../public/runtime/generator_graph.js';
import { buildArtnetDryRunFrame } from '../src/output/artnet_live_tx_22do.js';

// Measure one frame at a time. Only the local ephemeral receiver can be targeted.
const receiver = dgram.createSocket('udp4');
const sender = dgram.createSocket('udp4');
const routes = Array.from({length:16}, (_, universe) => ({
  universe, stripIndex: universe >> 1, sourcePixelOffset: universe % 2 ? 170 : 0,
  physicalPixelCount: 300, pixelCount: universe % 2 ? 130 : 170, outputIp: '127.0.0.1'
}));
const artnetPatch = { routes };
const graph = createDefaultGeneratorGraph();
const digest = createHash('sha256');
const results = { switch: [], steady: [] };
let patch, graphPlan;
try {
  receiver.bind(0, '127.0.0.1');
  await once(receiver, 'listening');
  receiver.setRecvBufferSize(1024 * 1024);
  const port = receiver.address().port;
  for (let i = 0; i < 1000; i++) {
    const switching = i % 8 === 0;
    const start = performance.now();
    if (switching) {
      patch = normalizeGeneratorPatch({ energy: i % 16 ? 0.85 : 0.45, density: i % 16 ? 0.7 : 0.3 });
      graphPlan = graphToRenderPlan(graph);
    }
    const {frame} = renderGeneratorFrame({patch, normalizedPatch:true, graphPlan, time:i / 60});
    const rendered = performance.now();
    const {packets} = buildArtnetDryRunFrame({rgb:frame, artnetPatch, fastPath:true, includeMap:false, sequence:i % 255 + 1});
    const built = performance.now();
    assert.equal(packets.length, 17);
    await new Promise((resolve, reject) => {
      let received = 0;
      const timer = setTimeout(() => reject(new Error('Loopback frame incomplete')), 1500);
      function onMessage() {
        if (++received === packets.length) {
          clearTimeout(timer);
          receiver.off('message', onMessage);
          resolve();
        }
      }
      receiver.on('message', onMessage);
      for (const {packet} of packets) sender.send(packet, port, '127.0.0.1');
    });
    const end = performance.now();
    if (i >= 200) results[switching ? 'switch' : 'steady'].push([rendered-start, built-rendered, end-start]);
    digest.update(frame);
  }
} finally {
  receiver.close();
  sender.close();
}
for (const [name, rows] of Object.entries(results)) {
  console.log(name, rows.length, 'frames; ms p50/p95/p99');
  for (const [col, label] of ['setup+render','packets','total'].entries()) {
    const sorted = rows.map(row => row[col]).sort((a,b) => a-b);
    console.log(label, ...[50,95,99].map(p => sorted[Math.ceil(p*rows.length/100)-1].toFixed(3)));
  }
}
console.log('RGB SHA256', digest.digest('hex'));
