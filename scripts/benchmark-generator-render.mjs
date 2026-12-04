import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';
import { renderGeneratorFrame, normalizeGeneratorPatch } from '../public/runtime/generator_engine.js';
import { createDefaultGeneratorGraph, graphToRenderPlan, graphToModuleFlags, normalizeGeneratorGraph } from '../public/runtime/generator_graph.js';
import { createDefaultGeneratorCurves } from '../public/runtime/generator_curves.js';
import { createGeneratorSceneMorphRuntime, armGeneratorSceneMorph, applyGeneratorSceneMorph } from '../public/runtime/generator_scene_morph.js';

const width = Number(process.env.GENERATOR_BENCH_WIDTH || 300);
const height = Number(process.env.GENERATOR_BENCH_HEIGHT || 8);
const warmup = Number(process.env.GENERATOR_BENCH_WARMUP || 10);
const samples = Number(process.env.GENERATOR_BENCH_SAMPLES || 60);
for (const [name, value] of Object.entries({ width, height, warmup, samples })) {
  assert.ok(Number.isSafeInteger(value) && value >= (name === 'warmup' ? 0 : 1), `${name} must be a valid integer`);
}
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
const graphPlan = graphToRenderPlan(graph);
const modules = graphToModuleFlags(graph);
const source = { patch, graph, curves: createDefaultGeneratorCurves() };
// Keep arming/storage outside the timed loop. No browser or output is started.
const storage = { getItem: () => null, setItem() {} };
const armed = armGeneratorSceneMorph(createGeneratorSceneMorphRuntime(),
  { current: source, now: 0, beat: 0, storage },
  { targetId: 'music:drop', durationBeats: 16, timeMode: 'beats' });
assert.equal(armed.ok, true);

function optionsAt(index) {
  const time = index / 60;
  return { time, beat: time * 145 / 60, bpm: 145, normalizedPatch: true };
}

const scenarios = [
  { name: 'rebuild-plan', render: index => renderGeneratorFrame({ ...optionsAt(index), patch, graph }) },
  { name: 'cached-plan-stable-patch', render: index => renderGeneratorFrame({ ...optionsAt(index), patch, graphPlan }) },
  { name: 'cached-plan-dynamic-patch', render: index => {
    // Match draw()'s fresh patch identity; deterministic modulation substitutes
    // for control/audio input, not for the actual audio detector workload.
    const livePatch = { ...patch, modules, energy: 0.5 + 0.25 * Math.sin(index / 30) };
    return renderGeneratorFrame({ ...optionsAt(index), patch: livePatch, graphPlan });
  } },
  { name: 'scene-morph-compose-render', render: index => {
    const options = optionsAt(index);
    const result = applyGeneratorSceneMorph(armed.runtime, source,
      { ...options, beat: (index % 240) / 15, now: options.time * 1000, storage, writeSnapshot: false });
    const renderGraph = normalizeGeneratorGraph(result.state.graph);
    const livePatch = normalizeGeneratorPatch({ ...result.state.patch,
      beatContext: patch.beatContext, modules: graphToModuleFlags(renderGraph), graph: renderGraph });
    return renderGeneratorFrame({ ...options, patch: livePatch, graphPlan: graphToRenderPlan(renderGraph) });
  } }
];

// A precompiled plan must preserve every RGB byte, not just timing/checksums.
for (let index = 0; index < 8; index += 1) {
  assert.deepEqual(scenarios[0].render(index).frame, scenarios[1].render(index).frame);
}
for (let index = 0; index < warmup; index += 1) {
  for (const scenario of scenarios) scenario.render(index);
}
const results = scenarios.map(({ name }) => ({ name, durations: [], checksum: 0 }));
for (let index = 0; index < samples; index += 1) {
  // Rotate order to reduce bias from warming, GC and other machine activity.
  for (let offset = 0; offset < scenarios.length; offset += 1) {
    const slot = (index + offset) % scenarios.length;
    const startedAt = performance.now();
    const rendered = scenarios[slot].render(warmup + index);
    results[slot].durations.push(performance.now() - startedAt);
    assert.equal(rendered.frame.length, width * height * 3);
    results[slot].checksum = (results[slot].checksum + rendered.frame[0] + rendered.frame.at(-1)) % 1000000;
  }
}
assert.equal(results[0].checksum, results[1].checksum);

console.log(JSON.stringify({
  scope: 'Offline Node render and selected composition paths; excludes audio detection, DOM, canvas, publish and transport',
  width, height, pixels: width * height, warmup, samples,
  rgbEquivalenceFrames: 8,
  scenarios: results.map(({ name, durations, checksum }) => {
    const sorted = durations.slice().sort((a, b) => a - b);
    const percentile = ratio => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * ratio))];
    return { name,
      avgMs: Number((durations.reduce((a, b) => a + b, 0) / samples).toFixed(3)),
      p50Ms: Number(percentile(0.5).toFixed(3)), p95Ms: Number(percentile(0.95).toFixed(3)),
      minMs: Number(sorted[0].toFixed(3)), maxMs: Number(sorted.at(-1).toFixed(3)), checksum };
  })
}, null, 2));
