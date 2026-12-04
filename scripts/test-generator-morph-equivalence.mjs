import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import * as current from '../public/runtime/generator_scene_morph.js';
import { createDefaultGeneratorGraph } from '../public/runtime/generator_graph.js';
import { renderGeneratorFrame } from '../public/runtime/generator_engine.js';

// Run the same public API with the frozen original graph algorithm as oracle.
// Resolve imports before loading the isolated module; no Git checkout needed.
const moduleUrl = new URL('../public/runtime/generator_scene_morph.js', import.meta.url);
const source = readFileSync(moduleUrl, 'utf8');
const start = source.indexOf('function blendGraph(');
const end = source.indexOf('function curveLaneMap(', start);
assert.ok(start >= 0 && end > start);
const referenceUrl = new URL('./fixtures/generator-morph-graph-reference.mjs', import.meta.url);
const referenceSource = (source.slice(0, start) + `import { blendGraph } from '${referenceUrl.href}';\n` + source.slice(end))
  .replace(/from '(\.\/[^']+)'/g, (_, path) => `from '${new URL(path, moduleUrl).href}'`);
const reference = await import(`data:text/javascript;base64,${Buffer.from(referenceSource).toString('base64')}`);
const storage = { setItem() {} };
const timings = [[], []];
let frames = 0;
const originalNow = Date.now;
Date.now = () => 123456; // Graph timestamps are part of the equality contract.
try {
  for (const custom of [false, true]) {
    const graph = createDefaultGeneratorGraph();
    if (custom) {
      graph.nodes.reverse();
      graph.nodes.forEach((node, i) => { node.order = i; node.enabled = i % 3 !== 0; });
      graph.nodes.push({ id: 'custom-plasma', moduleId: 'plasma', order: 2, mix: 0.9, intensity: 0.4 });
      graph.nodes.push({ id: 'deleted-grid', moduleId: 'grid', order: 3, deleted: true });
    }
    const state = { graph, patch: { width: 48, height: 4, energy: 0.2 } };
    for (const curve of ['linear', 'smooth', 'ease-in', 'ease-out', 'ease-in-out']) {
      const armed = current.armGeneratorSceneMorph(current.createGeneratorSceneMorphRuntime(),
        { current: state, beat: 0, now: 0, storage }, { targetId: 'music:drop', durationBeats: 16, curve });
      assert.equal(armed.ok, true);
      // Exercise a target-only node too; existing semantics must stay intact.
      if (custom) armed.runtime.target.state.graph.nodes.push({ id: 'target-only', moduleId: 'tunnel', order: 1 });
      const untouched = structuredClone(armed.runtime);
      for (const progress of [0, 0.02, 0.021, 0.25, 0.5, 0.75, 0.979, 0.98, 0.999, 1]) {
        const context = { beat: progress * 16, time: progress, now: progress * 1000, writeSnapshot: false };
        const expected = reference.applyGeneratorSceneMorph(armed.runtime, state, context);
        const actual = current.applyGeneratorSceneMorph(armed.runtime, state, context);
        assert.deepEqual(actual, expected, `state: custom=${custom}, curve=${curve}, progress=${progress}`);
        const render = result => renderGeneratorFrame({ ...result.state, time: progress, beat: context.beat }).frame;
        assert.deepEqual(render(actual), render(expected));
        assert.deepEqual(armed.runtime, untouched, 'morph must not mutate input runtime');
        frames++;
      }
      if (process.argv.includes('--benchmark')) {
        for (let i = 0; i < 100; i++) {
          const context = { beat: (i % 60) / 4, time: i / 60, now: i, writeSnapshot: false };
          for (const slot of i % 2 ? [1, 0] : [0, 1]) {
            const started = performance.now();
            [reference, current][slot].applyGeneratorSceneMorph(armed.runtime, state, context);
            if (i >= 20) timings[slot].push(performance.now() - started);
          }
        }
      }
    }
  }
} finally { Date.now = originalNow; }
console.log(`Morph equivalence: PASS (${frames} complete states and RGB frames; inputs unchanged).`);
if (timings[0].length) console.log(JSON.stringify(timings.map((values, slot) => {
  values.sort((a, b) => a - b);
  return { variant: slot ? 'optimized' : 'original', samples: values.length,
    p50Ms: values[Math.floor(values.length * 0.5)], p95Ms: values[Math.floor(values.length * 0.95)] };
}), null, 2));
