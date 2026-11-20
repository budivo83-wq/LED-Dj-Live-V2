import { performance } from 'node:perf_hooks';
import { renderGeneratorFrame, normalizeGeneratorPatch } from '../public/runtime/generator_engine.js';
import { createDefaultGeneratorGraph } from '../public/runtime/generator_graph.js';

const width = Number(process.env.GENERATOR_BENCH_WIDTH || 300);
const height = Number(process.env.GENERATOR_BENCH_HEIGHT || 8);
const warmup = Number(process.env.GENERATOR_BENCH_WARMUP || 10);
const samples = Number(process.env.GENERATOR_BENCH_SAMPLES || 60);
const patch = normalizeGeneratorPatch({
  width,
  height,
  modules: {
    audioPulseField: true,
    liquidGlass: true,
    electricVeins: true,
    digitalRain: true,
    magneticParticles: true
  },
  beatContext: { enabled: true, accent: 0.7, dropAccent: 0.35, phraseAccent: 0.4 }
});
const graph = createDefaultGeneratorGraph();
const graphPlan = undefined;

for (let index = 0; index < warmup; index += 1) {
  renderGeneratorFrame({ patch, graph, graphPlan, normalizedPatch: true, time: index / 60, beat: index * 2.4, bpm: 145 });
}

const durations = [];
let checksum = 0;
for (let index = 0; index < samples; index += 1) {
  const startedAt = performance.now();
  const rendered = renderGeneratorFrame({ patch, graph, graphPlan, normalizedPatch: true, time: (warmup + index) / 60, beat: (warmup + index) * 2.4, bpm: 145 });
  durations.push(performance.now() - startedAt);
  checksum = (checksum + rendered.frame[0] + rendered.frame[rendered.frame.length - 1]) % 1000000;
}

const sorted = durations.slice().sort((a, b) => a - b);
const sum = durations.reduce((total, value) => total + value, 0);
const percentile = (ratio) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * ratio))];
console.log(JSON.stringify({
  width,
  height,
  pixels: width * height,
  warmup,
  samples,
  avgMs: Number((sum / durations.length).toFixed(3)),
  p50Ms: Number(percentile(0.50).toFixed(3)),
  p95Ms: Number(percentile(0.95).toFixed(3)),
  minMs: Number(sorted[0].toFixed(3)),
  maxMs: Number(sorted[sorted.length - 1].toFixed(3)),
  checksum
}, null, 2));
